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
 const details=deviceLinked?'<button class="btn primary" data-action="device-now">Actualiser mes pas</button><button class="btn outline" data-action="device-stop">Arrêter</button>':'<button class="btn primary" data-action="device-allow">Connecter mes pas</button>';
 return '<div class="sync-panel"><strong>👟 '+(iosSteps?'Apple Santé':'Santé Connect')+'</strong><p>'+esc(deviceNote||status)+'</p>'+(deviceLinked?'':permissionText())+'<div class="sync-buttons">'+details+'</div></div>'
}
function permissionText(){
 return '<p>Avec un adulte, autorise la lecture de tes pas. Stepzy envoie la date et ton total du jour à ton compte, même en arrière-plan si possible. Tes amis voient ton score. Tu peux arrêter ici.</p>'+(snapshot.syncConnected?'<p>La connexion précédente sera remplacée.</p>':'')
}
function deviceConsent(){
 openModal('<h2>On compte tes pas ?</h2>'+permissionText()+'<button class="btn primary full" data-action="device-allow">Connecter mes pas</button><button class="btn outline full" data-action="close">Plus tard</button>')
}
const seenDevices=new Set();
function firstWalk(s){
 if(!deviceSteps||!s.registered||s.blocked||s.syncConnected||deviceLinked||modal.open)return;
 const key='stepzy.walk17.'+s.profile.code;
 if(seenDevices.has(key))return;
 seenDevices.add(key);
 try{if(window.localStorage.getItem(key))return;window.localStorage.setItem(key,'1')}catch{}
 deviceConsent()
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
