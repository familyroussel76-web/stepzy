package fr.stepzy.connect

import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.widget.*
import androidx.activity.ComponentActivity
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.CancellationException

class MainActivity : ComponentActivity() {
    private lateinit var keyInput: EditText
    private lateinit var status: TextView
    private lateinit var layout: LinearLayout
    private val permissions = registerForActivityResult(PermissionController.createRequestPermissionResultContract()) {
        lifecycleScope.launch { showPermissions() }
    }
    private fun label(text: String, size: Float = 16f): TextView =
        TextView(this).apply { this.text = text; textSize = size; setTextColor(Color.rgb(25, 50, 37)); setPadding(0, 10, 0, 10) }
    private fun button(text: String, action: () -> Unit) {
        layout.addView(Button(this).apply { this.text = text; isAllCaps = false; setOnClickListener { action() } })
    }
    private fun refresh() {
        val active = Sync.prefs(this).getBoolean("active", false)
        val linked = Sync.token(this) != null
        status.text = (if (linked) "Clé enregistrée" else "Aucune clé") + " • " +
            (if (active) "Automatique activé" else "Automatique désactivé") +
            "\n" + (Sync.prefs(this).getString("status", "Pas encore synchronisé.") ?: "")
    }
    override fun onResume() { super.onResume(); if (::status.isInitialized) refresh() }
    private suspend fun showPermissions() {
        if (!Sync.available(this)) { status.text = "Santé Connect n’est pas disponible ou doit être mis à jour."; return }
        val hc = HealthConnectClient.getOrCreate(this)
        val granted = hc.permissionController.getGrantedPermissions()
        status.text = if (Sync.STEPS !in granted) "Lecture des pas non autorisée."
        else if (Sync.supportsBackground(hc) && Sync.BACKGROUND in granted) "Pas et lecture en arrière-plan : autorisés."
        else "Pas autorisés, mais lecture en arrière-plan indisponible ou refusée. Synchronisation manuelle uniquement."
    }
    private fun task(block: suspend () -> Unit) {
        lifecycleScope.launch {
            try { block() } catch (e: CancellationException) { throw e }
            catch (_: Exception) { status.text = "Action impossible. Vérifie la clé, la connexion et les autorisations." }
        }
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val scroll = ScrollView(this).apply { setBackgroundColor(Color.rgb(239, 248, 240)); clipToPadding = false }
        layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; setPadding(24, 44, 24, 32)
        }
        scroll.addView(layout)
        layout.addView(label("stepzy  ·  connect", 30f))
        layout.addView(label("Synchronise tes pas avec ton personnage, même si le jeu est fermé, sur les téléphones compatibles."))
        button("1. Ouvrir Stepzy") { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(Sync.SITE))) }
        layout.addView(label("Dans Stepzy : Synchroniser mes pas → Connecter Android → créer et copier la clé."))
        keyInput = EditText(this).apply {
            hint = "Colle ta clé privée"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            setSingleLine()
        }
        layout.addView(keyInput)
        button("Enregistrer la clé") {
            try {
                Sync.saveToken(this, keyInput.text.toString())
                keyInput.text.clear()
                refresh()
            } catch (_: Exception) { status.text = "Clé invalide ou enregistrement impossible." }
        }
        button("2. Autoriser Santé Connect") {
            task {
                if (!Sync.available(this)) {
                    status.text = "Installe ou mets à jour Santé Connect dans les paramètres ou le Play Store."
                    return@task
                }
                val hc = HealthConnectClient.getOrCreate(this@MainActivity)
                val requested = mutableSetOf(Sync.STEPS)
                if (Sync.supportsBackground(hc)) requested.add(Sync.BACKGROUND)
                permissions.launch(requested)
            }
        }
        button("3. Activer la synchronisation automatique") {
            task {
                if (Sync.token(this@MainActivity) == null || !Sync.available(this@MainActivity)) {
                    status.text = "Enregistre une clé et configure Santé Connect."; return@task
                }
                val hc = HealthConnectClient.getOrCreate(this@MainActivity)
                val granted = hc.permissionController.getGrantedPermissions()
                if (!(Sync.STEPS in granted && Sync.supportsBackground(hc) && Sync.BACKGROUND in granted)) {
                    status.text = "Il manque l’autorisation des pas ou la lecture en arrière-plan."; return@task
                }
                if (Sync.send(this@MainActivity, false)) Sync.start(this@MainActivity)
                refresh()
            }
        }
        button("Synchroniser maintenant") { task { Sync.send(this@MainActivity, false); refresh() } }
        button("Mettre en pause") { Sync.pause(this); refresh() }
        button("Oublier la clé et arrêter") { Sync.pause(this, true); refresh() }
        status = label("", 17f).apply { gravity = Gravity.CENTER_VERTICAL }
        layout.addView(status)
        layout.addView(label("Envois périodiques : Android peut les retarder (batterie, réseau, arrêt forcé). Aucun GPS, nom ni autre donnée Santé n’est envoyé. Seuls la date, le total quotidien de pas et ta clé de compte sont transmis à Stepzy. Déconnecte aussi la clé depuis Stepzy si tu veux la révoquer."))
        layout.addView(label("Version de test • Android 9+ avec Santé Connect compatible ; une source de pas doit alimenter Santé Connect."))
        setContentView(scroll)
        refresh()
    }
}

class PermissionRationaleActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(TextView(this).apply {
            textSize = 17f; setPadding(24, 48, 24, 24)
            text = "Stepzy Connect lit uniquement le total quotidien de pas dans Santé Connect après ton autorisation. La lecture en arrière-plan permet de mettre à jour Stepzy sans ouvrir le jeu. Seuls le total et sa date sont envoyés à ton compte, pour tes récompenses et les classements de tes amis. Tu peux arrêter la synchronisation dans Stepzy Connect, révoquer les autorisations dans Santé Connect et révoquer la clé depuis Stepzy."
        })
    }
}
