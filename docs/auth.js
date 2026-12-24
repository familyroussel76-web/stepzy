const cfg=window.STEPZY,endpoint=cfg.url+'/functions/v1/stepzy',homeUrl=deviceSteps?location.href.split('#')[0]:new URL('./',location.href).href;
let client;
async function api(url,opts){
 const {data:{session}}=await client.auth.getSession();
 if(!session){deviceSend("stop");deviceSteps?location.reload():location.replace(homeUrl);throw Error('Session expirée')}
 return fetch(url,{...opts,credentials:'omit',headers:{...opts.headers,Authorization:'Bearer '+session.access_token,apikey:cfg.key}})
}
async function logout(){deviceSend("stop");await client.auth.signOut({scope:'local'});deviceSteps?location.reload():location.replace(homeUrl)}
async function boot(){
 loading();
 const configured=!cfg.url.includes('PROJET')&&cfg.key!=='CLE_PUBLIQUE';
 let recovery=location.hash.includes('type=recovery');
 if(configured){
 client=window.supabase.createClient(cfg.url,cfg.key);
 const {data:{session}}=await client.auth.getSession();
 if(!session)deviceSend("stop");if(session&&!recovery){if(!deviceSteps)history.replaceState(null,'',homeUrl);await refresh();return}
 }
 app.innerHTML=`<main class="welcome"><div class="welcome-art"><div class="welcome-sprite"></div></div><div class="welcome-body"><div class="logo"><span class="logo-mark">✦</span>step<b>zy</b></div><h1>Ton club de marche</h1><form id="auth">
 ${recovery?'':'<label>E-mail<input id="mail" type="email" autocomplete="email" required></label>'}
 <label>${recovery?'Nouveau mot de passe':'Mot de passe'}<input id="pass" type="password" minlength="8" required autocomplete="${recovery?'new-password':'current-password'}"></label>
 <div id="notice" role="status"></div><button class="btn primary full" value="login">${recovery?'Enregistrer':'Me connecter'}</button>
 ${recovery?'':'<button class="btn outline full" value="signup">Créer mon compte</button><button type="button" class="link" id="reset">Mot de passe oublié ?</button>'}</form></div></main>`;
 const note=$('#notice'),form=$('#auth');
 if(!configured){note.textContent='Configure d’abord Supabase dans docs/config.js.';form.querySelectorAll('button').forEach(b=>b.disabled=true);return}
 async function send(mode){
 if(busy)return;busy=true;note.textContent='Connexion…';
 try{
 const email=$('#mail')?.value.trim(),password=$('#pass').value;
 const {data,error}=recovery?await client.auth.updateUser({password}):mode==='reset'?await client.auth.resetPasswordForEmail(email,{redirectTo:deviceSteps?undefined:homeUrl}):mode==='signup'?await client.auth.signUp({email,password,options:{emailRedirectTo:deviceSteps?undefined:homeUrl}}):await client.auth.signInWithPassword({email,password});
 if(error)throw error;
 if(mode==='reset'||(mode==='signup'&&!data.session)){note.textContent='Vérifie tes e-mails pour continuer.';return}
 deviceSteps?location.reload():location.replace(homeUrl)
 }catch(e){note.textContent=e.message==='Invalid login credentials'?'E-mail ou mot de passe incorrect.':e.message}finally{busy=false}
 }
 form.onsubmit=e=>{e.preventDefault();e.stopPropagation();send(e.submitter?.value||'login')};
 if($('#reset'))$('#reset').onclick=()=>{if($('#mail').reportValidity())send('reset')};
}
