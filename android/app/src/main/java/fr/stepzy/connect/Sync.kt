package fr.stepzy.connect

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.time.TimeRangeFilter
import androidx.work.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.CancellationException
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.KeyStore
import java.time.Instant
import java.time.ZoneId
import java.util.concurrent.TimeUnit
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

object Sync {
    private const val JOB = "stepzy-daily-steps"
    const val BACKGROUND = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND"
    val STEPS = HealthPermission.getReadPermission(StepsRecord::class)
    private val zone = ZoneId.of("Europe/Paris")
    private const val keyAlias = "StepzySyncKeyV1"
    fun prefs(c: Context) = c.getSharedPreferences("stepzy", Context.MODE_PRIVATE)
    private fun key(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(keyAlias, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder(keyAlias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        }.generateKey()
    }
    fun saveToken(c: Context, entered: String) {
        val token = entered.trim().removePrefix("Bearer ").trim()
        require(Regex("stz_[a-f0-9]{64}").matches(token)) { "Clé Stepzy invalide." }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()) }
        val encrypted = cipher.doFinal(token.toByteArray(Charsets.UTF_8))
        check(prefs(c).edit().putString("token", Base64.encodeToString(encrypted, Base64.NO_WRAP))
            .putString("iv", Base64.encodeToString(cipher.iv, Base64.NO_WRAP)).commit())
    }
    fun token(c: Context): String? {
        val p = prefs(c)
        val enc = p.getString("token", null) ?: return null
        val iv = p.getString("iv", null) ?: return null
        return try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)))
            String(cipher.doFinal(Base64.decode(enc, Base64.NO_WRAP)), Charsets.UTF_8)
        } catch (_: Exception) { null }
    }
    fun available(c: Context) = HealthConnectClient.getSdkStatus(c) == HealthConnectClient.SDK_AVAILABLE
    fun supportsBackground(hc: HealthConnectClient) =
        hc.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND) ==
            HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
    fun status(c: Context, msg: String) {
        prefs(c).edit().putString("status", msg).apply()
    }
    fun start(c: Context) {
        prefs(c).edit().putBoolean("active", true).apply()
        val work = PeriodicWorkRequestBuilder<StepWorker>(15, TimeUnit.MINUTES)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(c).enqueueUniquePeriodicWork(JOB, ExistingPeriodicWorkPolicy.UPDATE, work)
    }
    fun pause(c: Context, forget: Boolean = false) {
        prefs(c).edit().putBoolean("active", false).apply()
        WorkManager.getInstance(c).cancelUniqueWork(JOB)
        if (forget) prefs(c).edit().remove("token").remove("iv").apply()
        status(c, if (forget) "Clé oubliée. Synchronisation arrêtée." else "Synchronisation en pause.")
    }
    suspend fun send(c: Context, background: Boolean): Boolean = withContext(Dispatchers.IO) {
        val tok = token(c) ?: throw IllegalStateException("Reconnecte tes pas.")
        check(available(c)) { "Santé Connect absent ou à mettre à jour." }
        val hc = HealthConnectClient.getOrCreate(c)
        val granted = hc.permissionController.getGrantedPermissions()
        check(STEPS in granted) { "Autorise la lecture des pas." }
        if (background) {
            check(prefs(c).getBoolean("active", false)) { "Synchronisation en pause." }
            check(supportsBackground(hc) && BACKGROUND in granted) { "Lecture en arrière-plan non autorisée." }
        }
        val now = Instant.now()
        val date = now.atZone(zone).toLocalDate()
        val start = date.atStartOfDay(zone).toInstant()
        val steps = if (now == start) 0L else hc.aggregate(
            AggregateRequest(metrics = setOf(StepsRecord.COUNT_TOTAL),
                timeRangeFilter = TimeRangeFilter.between(start, now))
        )[StepsRecord.COUNT_TOTAL] ?: 0L
        check(steps in 0L..100000L) { "Total hors limites." }
        // Refuse to send after midnight; the server also validates the date.
        check(Instant.now().atZone(zone).toLocalDate() == date) { "Nouvelle journée : réessaie." }
        if (token(c) != tok) return@withContext false
        if (background && !prefs(c).getBoolean("active", false)) return@withContext false
        val conn = URL("https://omovflwchivbvxtahnlw.supabase.co/functions/v1/stepzy").openConnection() as HttpURLConnection
        try {
            conn.requestMethod = "POST"
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 15000
            conn.readTimeout = 15000
            conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/json")
            conn.setRequestProperty("Authorization", "Bearer $tok")
            val body = JSONObject().put("action", "android-sync").put("total", steps).put("date", date.toString()).toString()
            conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            val code = conn.responseCode
            if (code == 401 || code == 403) {
                pause(c, true)
                status(c, "Clé refusée ou compte suspendu. Reconnecte Stepzy.")
                return@withContext false
            }
            if (code == 409 || code == 429 || code >= 500) throw java.io.IOException("Serveur temporairement indisponible.")
            check(code in 200..299) { "Envoi refusé (HTTP $code)." }
            val result = conn.inputStream.bufferedReader().use { JSONObject(it.readText()) }
            check(result.optBoolean("ok")) { "Confirmation Stepzy manquante." }
            status(c, "$steps pas envoyés · " + java.time.ZonedDateTime.now(zone).format(java.time.format.DateTimeFormatter.ofPattern("dd/MM HH:mm")))
            true
        } finally { conn.disconnect() }
    }
}

class StepWorker(c: Context, p: WorkerParameters) : CoroutineWorker(c, p) {
    override suspend fun doWork(): Result {
        if (!Sync.prefs(applicationContext).getBoolean("active", false)) return Result.success()
        return try {
            Sync.send(applicationContext, true)
            Result.success()
        } catch (e: CancellationException) {
            throw e
        } catch (_: java.io.IOException) {
            Sync.status(applicationContext, "Envoi reporté : réseau ou serveur indisponible.")
            Result.retry()
        } catch (_: Exception) {
            Sync.status(applicationContext, "Synchronisation impossible. Vérifie Santé Connect et les autorisations.")
            Result.success()
        }
    }
}
