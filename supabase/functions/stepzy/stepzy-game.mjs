export const catalog = [
['black','outfits','Black street','🖤',0,'Sweat noir, jean baggy et baskets crème.'],['lilac','outfits','Lilac drip','💜',45,'Hoodie lilas et jean clair.'],['green','outfits','Varsity sage','💚',65,'Veste streetwear verte.'],
['skate','accessories','Skate violet','🛹',80,'Ton skate de promenade.'],['headphones','accessories','Casque audio','🎧',50,'Pour marcher en musique.'],['cap','accessories','Casquette','🧢',25,'Le détail streetwear.'],['bag','accessories','Sac à dos','🎒',35,'Pour partir à l’aventure.'],['glasses','accessories','Lunettes cool','🕶️',30,'La touche finale de ton look.'],
['forest','worlds','Forêt','🌳',0,'Au milieu des arbres.'],['retro','worlds','Années 80','🌴',40,'Néons et palmiers.'],['future','worlds','Futuriste','🏙️',65,'Une ville du futur.'],['space','worlds','Espace','🪐',90,'Une promenade sur la Lune.'],
['boost','boosters','Boost x2','⚡',15,'Double tes pièces pour 1 000 pas.'],['chest','boosters','Coffre surprise','🎁',30,'Débloque un objet encore inconnu.']
].map(([id,cat,name,icon,cost,desc])=>({id,cat,name,icon,cost,desc}));
export const collectibles=catalog.filter(i=>i.cat!=='boosters');
export const defaultSettings={rate:100,prices:{}};
export function day(){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
export function fail(message,status=400){const e=new Error(message);e.status=status;throw e}
export function int(value,min=0,max=100000000){if(typeof value!=='number'||!Number.isSafeInteger(value)||value<min||value>max)fail('Nombre invalide.');return value}
export function name(value){if(typeof value!=='string')fail('Pseudo invalide.');let n=value.trim();if(n.length<2||n.length>20)fail('Choisis un pseudo de 2 à 20 caractères.');return n}
export function gender(value){if(value!=='boy'&&value!=='girl')fail('Personnage invalide.');return value}
export function fresh(pseudo,sex){return {name:name(pseudo),gender:gender(sex),steps:0,lifetime:0,coins:120,carry:0,goal:8000,boosts:0,boost:0,inventory:['black','forest','skate'],outfit:'black',accessory:'none',world:'forest',history:{},day:day(),gift:false,dailyClaim:false}}
export function normalize(data){if(data.day!==day()){data.history[data.day]=data.steps;data.steps=0;data.day=day();data.gift=false;data.dailyClaim=false;for(const k of Object.keys(data.history).sort().slice(0,-90))delete data.history[k]}return data}
export function price(i,settings){return settings.prices?.[i.id]??i.cost}
export function addSteps(s,n,settings){int(n,1,100000);let boosted=Math.min(n,s.boost),credit=s.carry+n+boosted,gain=Math.floor(credit/settings.rate);s.steps+=n;s.lifetime+=n;s.boost-=boosted;s.coins+=gain;s.carry=credit%settings.rate;return gain}
export function equip(s,id){if(id==='none'){s.accessory='none';return}let item=collectibles.find(i=>i.id===id);if(!item||!s.inventory.includes(id))fail('Objet non débloqué.');s[{outfits:'outfit',accessories:'accessory',worlds:'world'}[item.cat]]=id}
export function purchase(s,id,settings){let i=catalog.find(x=>x.id===id);if(!i)fail('Objet inconnu.');if(s.inventory.includes(id))fail('Déjà débloqué.');let cost=price(i,settings);if(s.coins<cost)fail('Pas assez de pièces.');if(id==='chest'){let pool=collectibles.filter(x=>['outfits','accessories'].includes(x.cat)&&!s.inventory.includes(x.id));if(!pool.length)fail('Collection complète.');let chosen=pool[Math.floor(Math.random()*pool.length)];s.inventory.push(chosen.id);s.coins-=cost;return '🎁 '+chosen.name+' débloqué !'}s.coins-=cost;if(id==='boost'){s.boosts++;return '⚡ Booster acheté.'}s.inventory.push(id);equip(s,id);return i.name+' débloqué !'}
export function playerView(row){const s=normalize(JSON.parse(row.data));return {id:row.id,code:row.code,name:s.name,gender:s.gender,outfit:s.outfit,steps:s.steps,week:period(s,7),month:period(s,30),lifetime:s.lifetime,blocked:!!row.blocked}}
export function period(s,days){const cutoff=Date.parse(day())-days*86400000;return s.steps+Object.entries(s.history).filter(([k])=>Date.parse(k)>cutoff).reduce((a,[,n])=>a+Number(n),0)}
export function adminChange(s,body){if(body.name!==undefined)s.name=name(body.name);if(body.gender!==undefined)s.gender=gender(body.gender);for(const key of ['steps','coins','boosts','boost'])if(body[key]!==undefined){const val=int(body[key]);if(key==='steps')s.lifetime+=Math.max(0,val-s.steps);s[key]=val}if(body.goal!==undefined)s.goal=int(body.goal,100,100000);if(body.unlock===true)s.inventory=collectibles.map(i=>i.id);if(body.grant){if(!collectibles.some(i=>i.id===body.grant))fail('Objet inconnu.');if(!s.inventory.includes(body.grant))s.inventory.push(body.grant)}if(body.equip){if(body.equip!=='none'&&!s.inventory.includes(body.equip)){if(!collectibles.some(i=>i.id===body.equip))fail('Objet inconnu.');s.inventory.push(body.equip)}equip(s,body.equip)}return s}
// Treat Health imports as a cumulative daily total, not a new increment.
// A daily high-water mark prevents replayed/lower readings from re-awarding currency.
export function syncHealth(s,total,date,settings,now=Date.now(),source='apple-shortcuts'){
  int(total,0,100000);if(date!==day())fail('La date doit correspondre à aujourd’hui (heure de Paris).');
  normalize(s);
  let high=s.healthHighDay===date?Math.max(s.healthHigh||0,s.steps||0):s.steps;
  let delta=Math.max(0,total-high),gain=0;
  if(delta)gain=addSteps(s,delta,settings);
  s.steps=total;s.healthHighDay=date;s.healthHigh=Math.max(high,total);
  s.stepSource=source;s.stepSourceDay=date;s.lastSync=now;
  return {steps:total,delta,gain};
}
export function motionSteps(s,n,settings,now=Date.now()){
  int(n,1,100);normalize(s);
  if(s.stepSourceDay===day()&&['apple-shortcuts','android-health'].includes(s.stepSource))fail('Ce compte utilise déjà une synchronisation Santé aujourd’hui.',409);
  const elapsed=s.lastMotion?Math.max(0,(now-s.lastMotion)/1000):30;
  if(n>Math.min(100,Math.floor(elapsed*4+10)))fail('Capteur : envoi trop rapide. Réessaie dans quelques instants.',429);
  const gain=addSteps(s,n,settings);s.lastMotion=now;s.lastSync=now;
  s.stepSource='motion';s.stepSourceDay=day();return gain;
}
