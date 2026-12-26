package fr.stepzy.connect

import android.os.Bundle
import android.webkit.*
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import androidx.webkit.WebViewAssetLoader
import kotlinx.coroutines.launch
import org.json.JSONObject

class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private var waiting = ""
    private fun report(msg:String, updated:Boolean=false) {
        val linked = Sync.token(this)!=null
        web.evaluateJavascript("deviceStatus($linked,"+JSONObject.quote(msg)+",$updated)",null)
    }
    private val permissions = registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { granted ->
        if (Sync.STEPS in granted && waiting.isNotEmpty())
            web.evaluateJavascript("deviceReady("+JSONObject.quote(waiting)+")",null)
        else report("Lecture non autorisée. Vérifie Santé Connect.")
    }
    private fun sendNow() {
        lifecycleScope.launch {
            try {
                val ok = Sync.send(this@MainActivity,false)
                report(Sync.prefs(this@MainActivity).getString("status","") ?: "",ok)
            } catch(e:Exception) { report("Vérifie Internet et la lecture des pas dans Santé Connect.") }
        }
    }
    private fun stopSteps(){
        waiting=""
        Sync.pause(this,true)
        Sync.prefs(this).edit().remove("owner").apply()
        report("Synchronisation désactivée sur ce téléphone.")
    }
    private fun message(m:JSONObject){
        val owner=m.optString("owner")
        val p=Sync.prefs(this)
        when(m.optString("op")){
            "invite" -> {
                val token=m.optString("token")
                if(!Regex("SZ-[A-F0-9]{12}[.][a-f0-9]{32}").matches(token))return
                val share=android.content.Intent(android.content.Intent.ACTION_SEND).apply {
                    type="text/plain"
                    putExtra(android.content.Intent.EXTRA_TEXT,"Rejoins-moi dans Stepzy ! https://familyroussel76-web.github.io/stepzy/#ami="+token)
                }
                startActivity(android.content.Intent.createChooser(share,"Inviter un ami"))
            }
            "ask" -> {
                if(!Sync.available(this)){report("Installe ou mets à jour Santé Connect.");return}
                waiting=owner
                val hc=HealthConnectClient.getOrCreate(this)
                val requested=mutableSetOf(Sync.STEPS)
                if(Sync.supportsBackground(hc)) requested.add(Sync.BACKGROUND)
                permissions.launch(requested)
            }
            "save" -> if(owner.isNotBlank() && owner==waiting){
                waiting=""
                Sync.saveToken(this,m.getString("token"))
                p.edit().putString("owner",owner).apply()
                Sync.start(this)
                sendNow()
            }
            "check","now" -> if(owner==p.getString("owner",null)&&Sync.token(this)!=null) sendNow() else stopSteps()
            "stop" -> stopSteps()
        }
    }
    override fun onResume(){
        super.onResume()
        if(::web.isInitialized && Sync.token(this)!=null && Sync.prefs(this).contains("owner"))sendNow()
    }
    override fun onCreate(savedInstanceState:Bundle?){
        super.onCreate(savedInstanceState)
        val assetsLoader=WebViewAssetLoader.Builder().addPathHandler("/assets/",WebViewAssetLoader.AssetsPathHandler(this)).build()
        web=WebView(this)
        web.settings.apply { javaScriptEnabled=true;domStorageEnabled=true;allowFileAccess=false;allowContentAccess=false }
        web.webViewClient=object:WebViewClient(){
            override fun shouldOverrideUrlLoading(view:WebView,request:WebResourceRequest):Boolean {
                val uri=request.url
                if(request.isForMainFrame && request.hasGesture() && uri.scheme=="https" &&
                    ((uri.host=="wa.me" && uri.path=="/") ||
                    (uri.host=="familyroussel76-web.github.io" && uri.path=="/stepzy/installer.html"))){
                    try { startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW,uri)) }
                    catch(e:android.content.ActivityNotFoundException){report("Copie le lien pour le partager.")}
                }
                return uri.toString()!="https://appassets.androidplatform.net/assets/index.html"
            }
            override fun shouldInterceptRequest(view:WebView,request:WebResourceRequest):WebResourceResponse? {
                return assetsLoader.shouldInterceptRequest(request.url)
            }
        }
        web.addJavascriptInterface(object{
            @JavascriptInterface fun send(json:String){
                runOnUiThread { try { message(JSONObject(json)) } catch(e:Exception){report("Connexion impossible. Réessaie.")} }
            }
        },"StepzyDevice")
        web.setOnApplyWindowInsetsListener { v,i ->
            v.setPadding(i.systemWindowInsetLeft,i.systemWindowInsetTop,i.systemWindowInsetRight,i.systemWindowInsetBottom); i
        }
        setContentView(web)
        web.loadUrl("https://appassets.androidplatform.net/assets/index.html")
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
