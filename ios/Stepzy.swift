import UIKit
import WebKit
import HealthKit
import Security

@main
class App: UIResponder, UIApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    var window: UIWindow?
    let health = HKHealthStore()
    let steps = HKQuantityType.quantityType(forIdentifier: .stepCount)!
    let web = WKWebView()
    var pending = ""
    var loaded = false
    var observer: HKObserverQuery?
    var item: [String:Any] {
        [kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:"Stepzy.steps.v8",kSecAttrAccount as String:"device"]
    }
    func key() -> String? {
        var query = item
        query[kSecReturnData as String] = true
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary,&result) == errSecSuccess, let d = result as? Data else { return nil }
        return String(data:d,encoding:.utf8)
    }
    func report(_ msg:String,_ updated:Bool=false) {
        guard loaded else {return}
        let args:[Any] = [key() != nil,msg,updated]
        guard let data = try? JSONSerialization.data(withJSONObject:args),let json = String(data:data,encoding:.utf8) else{return}
        web.evaluateJavaScript("deviceStatus(..."+json+")")
    }
    func stop(){
        pending = ""
        UserDefaults.standard.removeObject(forKey:"owner")
        SecItemDelete(item as CFDictionary)
        if let q = observer {health.stop(q); observer = nil}
        if HKHealthStore.isHealthDataAvailable(){health.disableBackgroundDelivery(for:steps){_,_ in }}
        report("Synchronisation arrêtée sur cet iPhone.")
    }
    func application(_ application:UIApplication,didFinishLaunchingWithOptions options:[UIApplication.LaunchOptionsKey:Any]?) -> Bool {
        let vc = UIViewController()
        vc.view.backgroundColor = .systemBackground
        let w = UIWindow(frame:UIScreen.main.bounds)
        window = w
        w.rootViewController = vc
        web.configuration.userContentController.add(self,name:"steps")
        web.navigationDelegate = self
        vc.view.addSubview(web)
        web.translatesAutoresizingMaskIntoConstraints = false
        let g = vc.view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([web.topAnchor.constraint(equalTo:g.topAnchor),web.bottomAnchor.constraint(equalTo:g.bottomAnchor),web.leadingAnchor.constraint(equalTo:g.leadingAnchor),web.trailingAnchor.constraint(equalTo:g.trailingAnchor)])
        w.makeKeyAndVisible()
        let dir = Bundle.main.resourceURL!.appendingPathComponent("docs")
        web.loadFileURL(dir.appendingPathComponent("index.html"),allowingReadAccessTo:dir)
        if UserDefaults.standard.string(forKey:"owner") != nil && key() != nil {observe()}
        return true
    }
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void){
        decisionHandler(action.request.url?.isFileURL == true ? .allow : .cancel)
    }
    func applicationDidBecomeActive(_ application:UIApplication){
        if loaded && key() != nil {sync()}
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage){
        guard message.frameInfo.isMainFrame,let m = message.body as? [String:String],let owner = m["owner"] else{return}
        loaded = true
        switch m["op"] {
        case "invite":
            guard let token=m["token"], token.range(of:"^SZ-[A-F0-9]{12}[.][a-f0-9]{32}$",options:.regularExpression) != nil,
                  let url=URL(string:"https://familyroussel76-web.github.io/stepzy/#ami="+token),
                  let vc=window?.rootViewController else{return}
            let share=UIActivityViewController(activityItems:["Rejoins-moi dans Stepzy !",url],applicationActivities:nil)
            share.popoverPresentationController?.sourceView=vc.view
            vc.present(share,animated:true)
        case "ask":
            guard HKHealthStore.isHealthDataAvailable() else{report("Santé indisponible sur cet appareil.");return}
            pending = owner
            health.requestAuthorization(toShare:[],read:[steps]){ok,_ in
                DispatchQueue.main.async {
                    guard ok,self.pending == owner,let data = try? JSONEncoder().encode(owner) else{self.report("Vérifie les autorisations Santé.");return}
                    self.web.evaluateJavaScript("deviceReady("+String(decoding:data,as:UTF8.self)+")")
                }
            }
        case "save":
            guard !owner.isEmpty,owner == pending,let t = m["token"],t.range(of:"^stz_[a-f0-9]{64}$",options:.regularExpression) != nil else{return}
            pending = ""
            SecItemDelete(item as CFDictionary)
            var q = item
            q[kSecValueData as String] = Data(t.utf8)
            q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            guard SecItemAdd(q as CFDictionary,nil) == errSecSuccess else{report("Enregistrement impossible. Réessaie.");return}
            UserDefaults.standard.set(owner,forKey:"owner")
            observe()
            sync()
        case "now","check":
            guard owner == UserDefaults.standard.string(forKey:"owner"),key() != nil else{stop();return}
            observe()
            sync()
        case "stop":stop()
        default:break
        }
    }
    func observe(){
        guard observer == nil,HKHealthStore.isHealthDataAvailable() else{return}
        let q = HKObserverQuery(sampleType:steps,predicate:nil){_,finish,error in
            guard error == nil else{finish();return}
            DispatchQueue.main.async {self.sync {finish()}}
        }
        observer = q
        health.execute(q)
        health.enableBackgroundDelivery(for:steps,frequency:.hourly){ok,_ in
            if !ok {DispatchQueue.main.async {self.report("Ouvre Stepzy pour actualiser les pas.")}}
        }
    }
    func sync(_ done:@escaping()->Void = {}){
        guard let token = key(),UserDefaults.standard.string(forKey:"owner") != nil else{done();return}
        var cal = Calendar(identifier:.gregorian)
        cal.timeZone = TimeZone(identifier:"Europe/Paris")!
        let now = Date()
        let f = DateFormatter()
        f.locale = Locale(identifier:"en_US_POSIX")
        f.timeZone = cal.timeZone
        f.dateFormat = "yyyy-MM-dd"
        let day = f.string(from:now)
        let filter = HKQuery.predicateForSamples(withStart:cal.startOfDay(for:now),end:now,options:.strictStartDate)
        let query = HKStatisticsQuery(quantityType:steps,quantitySamplePredicate:filter,options:.cumulativeSum){_,stats,_ in
            guard let count = stats?.sumQuantity()?.doubleValue(for:.count()),count >= 0,count <= 100000 else{
                DispatchQueue.main.async {self.report("Aucun pas lisible. Vérifie Santé, puis réessaie après avoir marché.");done()}
                return
            }
            guard self.key() == token,f.string(from:Date()) == day else{done();return}
            var req = URLRequest(url:URL(string:"https://omovflwchivbvxtahnlw.supabase.co/functions/v1/stepzy")!)
            req.httpMethod = "POST"
            req.timeoutInterval = 15
            req.setValue("Bearer "+token,forHTTPHeaderField:"Authorization")
            req.setValue("application/json",forHTTPHeaderField:"Content-Type")
            let payload:[String:Any] = ["action":"health-sync","date":day,"total":Int(count.rounded())]
            req.httpBody = try? JSONSerialization.data(withJSONObject:payload)
            URLSession.shared.dataTask(with:req){data,response,_ in
                DispatchQueue.main.async {
                    defer {done()}
                    guard self.key() == token else{return}
                    let code = (response as? HTTPURLResponse)?.statusCode ?? 0
                    if code == 401 || code == 403 {self.stop();self.report("Reconnecte tes pas.");return}
                    let json = (try? JSONSerialization.jsonObject(with:data ?? Data())) as? [String:Any]
                    let ok = (200..<300).contains(code) && json?["ok"] as? Bool == true
                    self.report(ok ? "Pas synchronisés avec Santé." : "Envoi différé. Réessaie depuis l’accueil.",ok)
                }
            }.resume()
        }
        health.execute(query)
    }
}
