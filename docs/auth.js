const cfg=window.STEPZY,endpoint=cfg.url+'/functions/v1/stepzy',homeUrl=deviceSteps?location.href.split('#')[0]:new URL('./',location.href).href;
const validInvite=x=>typeof x==='string'&&/^SZ-[A-F0-9]{12}\.[a-f0-9]{32}$/.test(x);
let incomingInvite='',signupInvitation='';
function clearInvitation(){
 incomingInvite=signupInvitation='';
 try{window.localStorage.removeItem('stepzy.invite16')}catch{}
}
function readInvitation(){
 const fragment=location.hash||'';
 if(fragment.startsWith('#ami=')&&validInvite(fragment.slice(5))){
  incomingInvite=fragment.slice(5);
  try{window.localStorage.setItem('stepzy.invite16',incomingInvite)}catch{}
  history.replaceState(null,'',homeUrl);
 }else{
  try{const v=window.localStorage.getItem('stepzy.invite16');if(validInvite(v))incomingInvite=v}catch{}
 }
}
readInvitation();
let client;
function stepzyStorage(){
 for(const name of ['localStorage','sessionStorage']){
  try{
   const store=window[name];
   if(!store)continue;
   store.setItem('stepzy.storage.test','1');
   store.removeItem('stepzy.storage.test');
   return {store,durable:name==='localStorage'};
  }catch{}
 }
 return {store:null,durable:false}
}
async function api(url,opts){
 const {data:{session}}=await client.auth.getSession();
 const invite=session?.user?.user_metadata?.stepzyInvite;signupInvitation=validInvite(invite)?invite:"";
 if(!session){deviceSend("stop");deviceSteps?location.reload():location.replace(homeUrl);throw Error('Session expirée')}
 return fetch(url,{...opts,credentials:'omit',headers:{...opts.headers,Authorization:'Bearer '+session.access_token,apikey:cfg.key}})
}
async function logout(){clearInvitation();deviceSend("stop");await client.auth.signOut({scope:'local'});deviceSteps?location.reload():location.replace(homeUrl)}
async function boot(){
 loading();
 const configured=!cfg.url.includes('PROJET')&&cfg.key!=='CLE_PUBLIQUE';
 const persistence=stepzyStorage();
 let recovery=location.hash.includes('type=recovery');
 if(configured){
 client=window.supabase.createClient(cfg.url,cfg.key,{auth:{
  persistSession:true,autoRefreshToken:true,detectSessionInUrl:!deviceSteps,
  ...(persistence.store?{storage:persistence.store}:{})
 }});
 if(!recovery)client.auth.onAuthStateChange?.((event,current)=>{
  if(event==='SIGNED_IN'&&current&&document.getElementById('auth')&&!busy){
   setTimeout(()=>{if(document.getElementById('auth')&&!busy)refresh()},0)
  }
 });
 const {data:{session}}=await client.auth.getSession();
 if(!session)deviceSend("stop");if(session&&!recovery){if(!deviceSteps)history.replaceState(null,'',homeUrl);await refresh();return}
 }
 app.innerHTML=`<main class="welcome"><div class="welcome-art"><div class="welcome-sprite"></div></div><div class="welcome-body"><div class="logo"><img class="stepzy-mark" width="40" height="40" src="./game/icon-192.png" alt="">step<b>zy</b></div><h1>Bienvenue sur Stepzy !</h1>${incomingInvite&&!recovery?'<p>Ton ami t’invite ! Demande à un adulte de t’aider à créer ton compte.</p>':''}<form id="auth">
 ${recovery?'':'<label>E-mail<input id="mail" type="email" autocomplete="email" required></label>'}
 <label>${recovery?'Nouveau mot de passe':'Mot de passe'}<input id="pass" type="password" minlength="8" placeholder="8 caractères minimum" required autocomplete="${recovery?'new-password':'current-password'}"></label>
 <small style="color:#625a77;line-height:1.45;font-weight:400;text-transform:none;letter-spacing:normal">${persistence.durable?'Sur un appareil partagé, déconnecte-toi après le jeu.':'Stockage limité. Ta connexion risque de ne pas être conservée.'}</small>
 <div id="notice"  role="status"></div>${recovery?'<button class="btn primary full" value="login">Enregistrer</button>':incomingInvite?'<button class="btn primary full" value="signup">Créer mon compte</button><button class="btn outline full" value="login">J’ai déjà un compte</button>':'<button class="btn primary full" value="login">Me connecter</button><button class="btn outline full" value="signup">Créer mon compte</button>'}
 ${recovery?'':'<button type="button" class="link" id="reset">Mot de passe oublié ?</button>'}</form></div></main>`;
 const note=$('#notice'),form=$('#auth');
 if(!configured){note.textContent='Configure d’abord Supabase dans docs/config.js.';form.querySelectorAll('button').forEach(b=>b.disabled=true);return}
 async function send(mode){
 if(busy)return;busy=true;note.textContent='Connexion…';
 try{
 const email=$('#mail')?.value.trim(),password=$('#pass').value;
 const {data,error}=recovery?await client.auth.updateUser({password}):mode==='reset'?await client.auth.resetPasswordForEmail(email,{redirectTo:deviceSteps?undefined:homeUrl}):mode==='signup'?await client.auth.signUp({email,password,options:{...(incomingInvite?{data:{stepzyInvite:incomingInvite}}:{}),emailRedirectTo:deviceSteps?undefined:homeUrl}}):await client.auth.signInWithPassword({email,password});
 if(error)throw error;
 if(mode==='reset'||(mode==='signup'&&!data.session)){note.textContent=mode==='reset'?'Vérifie tes e-mails pour continuer.':'Confirme ton adresse par e-mail. Si le lien ouvre un autre navigateur, connecte-toi ensuite ici une première fois.';return}
 if(!recovery&&data.session){busy=false;await refresh();return}
 deviceSteps?location.reload():location.replace(homeUrl)
 }catch(e){note.textContent=e.message==='Invalid login credentials'?'E-mail ou mot de passe incorrect.':e.message}finally{busy=false}
 }
 form.onsubmit=e=>{e.preventDefault();e.stopPropagation();return send(e.submitter?.value||'login')};
 if($('#reset'))$('#reset').onclick=()=>{if($('#mail').reportValidity())send('reset')};
}
