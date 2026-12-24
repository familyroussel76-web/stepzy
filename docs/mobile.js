const iosSteps=window.webkit?.messageHandlers?.steps;
const deviceSteps=iosSteps?'apple':window.StepzyDevice?'android':null;
let deviceLinked=false,deviceNote='',deviceOwner='';
function deviceSend(op,token=''){
 if(!deviceSteps)return;
 const m={op,token,owner:deviceOwner};
 if(iosSteps)iosSteps.postMessage(m);else window.StepzyDevice.send(JSON.stringify(m));
}
function deviceStatus(active,note,updated){
 deviceLinked=active;deviceNote=note;
 if(snapshot?.registered)render();
 if(updated)setTimeout(()=>refresh(true),400);
}
function devicePanel(status){
 return '<div class="sync-panel"><strong>Mes pas · '+(iosSteps?'Apple Santé':'Santé Connect')+'</strong><p>'+esc(deviceNote||status)+'</p><div class="sync-buttons">'+
 (deviceLinked?'<button class="btn primary" data-action="device-now">Actualiser mes pas</button><button class="btn outline" data-action="device-stop">Arrêter</button>':'<button class="btn primary" data-action="device-start">Connecter mes pas</button>')+'</div></div>';
}
function deviceConsent(){
 openModal('<h2>Mes pas dans Stepzy</h2><p>Stepzy lira uniquement tes pas et enverra la date et le total du jour à ton compte, même en arrière-plan lorsque le téléphone le permet. Tes amis acceptés pourront voir ton score. Tu peux arrêter depuis l’accueil.</p>'+
 (snapshot.syncConnected?'<p>La connexion précédente sera remplacée.</p>':'')+
 '<button class="btn primary full" data-action="device-allow">Autoriser mes pas</button><button class="btn outline full" data-action="close">Plus tard</button>');
}
function deviceReady(owner){
 if(!owner||owner!==deviceOwner||!snapshot?.registered)return;
 action('sync-connect',{consent:true,provider:deviceSteps});
}
if(deviceSteps){
 window.nativePanel=devicePanel;
 window.deviceSave=t=>deviceSend('save',t);
 window.deviceInit=s=>{
  if(s.blocked||!s.registered){deviceSend('stop');return}
  if(deviceOwner!==s.profile.code){
   deviceOwner=s.profile.code;deviceLinked=false;
   deviceSend(s.syncConnected&&s.syncProvider===deviceSteps?'check':'stop');
  }else if(deviceLinked&&!s.syncConnected)deviceSend('stop');
 };
}
