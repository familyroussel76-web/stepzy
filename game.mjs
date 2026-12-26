import { catalog, collectibles, defaultSettings, fresh, normalize, int, name, gender, fail, price, equip, purchase, playerView, adminChange, syncHealth, motionSteps } from "./stepzy-game.mjs";
const paris = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'});
export function raceView(r,now){
  const today=paris.format(now);
  if(r.mode==='daily' && r.date!==today)return {...r,progress:0,won:false,duplicate:false};
  return {...r,expired:!!r.end && now>r.end && !r.won};
}
export function scoreRaces(s,now=Date.now()){
  const today=paris.format(now);
  if(s.day!==today)return;
  for(const r of s.races||[]){
    if(r.mode==='daily'){
      if(r.date!==today)Object.assign(r,{date:today,won:false,duplicate:false});
      if(r.won)continue;
      r.progress=s.steps;
    }else{
      if(r.won||now>r.end)continue;
      if(!r.end){
        const end=now+r.minutes*60000;
        if(paris.format(end)!==today)continue;
        r.end=end;
        r.base=Math.max(s.steps,s.healthHighDay===today?s.healthHigh:0);
      }
      r.progress=Math.max(0,s.steps-r.base);
    }
    if(r.progress>=r.target){
      r.won=true;
      r.duplicate=s.inventory.includes(r.item);
      if(!r.duplicate)s.inventory.push(r.item);
      s.coins+=r.reward+(r.duplicate?r.value:0);
    }
  }
}
async function game(req, userId, execute) {
  const db = () => ({ batch: async (items) => {
    const results = [];
    for (const item of items) {
      const result = await item.run();
      if (result.meta.changes !== 1) fail("Action d\xE9j\xE0 effectu\xE9e ou conflit.", 409);
      results.push(result);
    }
    return results;
  } });
  function q(sql, ...args) {
    let n = 0;
    const query = sql.replace(/\?/g, () => "$" + ++n);
    return {
      first: async () => (await execute(query, args))[0] || null,
      all: async () => ({ results: await execute(query, args) }),
      run: async () => ({ meta: { changes: (await execute(query, args)).count } })
    };
  }
  const json = (value, status = 200) => Response.json(value, { status });
  const one = async (sql, ...args) => q(sql, ...args).first();
  const all = async (sql, ...args) => (await q(sql, ...args).all()).results;
  const row = (id) => one("SELECT * FROM players WHERE id=?", id);
  const config = async () => {
    const r = await one("SELECT data FROM settings WHERE id='economy'");
    return r ? { ...defaultSettings, ...JSON.parse(r.data) } : defaultSettings;
  };
  function data(r) {
    return normalize(JSON.parse(r.data));
  }
  function pair(a, b) {
    return JSON.stringify([a, b].sort());
  }
  function code() {
    return "SZ-" + crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();
  }
  async function mutate(id, fn, allowBlocked = false, sync = false) {
    for (let i = 0; i < 5; i++) {
      const r = await row(id);
      if (!r) fail("Compte introuvable.", 404);
      if (r.blocked && !allowBlocked) fail("Ce compte est suspendu.", 403);
      const s = data(r);
      let result = fn(s);
      if(sync)scoreRaces(s);
      let u = await q("UPDATE players SET data=?,rev=rev+1,updated=? WHERE id=? AND rev=?", JSON.stringify(s), Date.now(), id, r.rev).run();
      if (u.meta.changes === 1) return result;
    }
    fail("Modification simultan\xE9e. R\xE9essaie.", 409);
  }
  async function duelViews(id) {
    let rows = await all("SELECT * FROM duels WHERE challenger=? OR opponent=? ORDER BY created DESC LIMIT 50", id, id), out = [];
    for (const d of rows) {
      let a = await row(d.challenger), b = await row(d.opponent);
      if (!a || !b) continue;
      let x = data(a), y = data(b);
      out.push({ id: d.id, name: id === d.challenger ? y.name : x.name, opponentCode: id === d.challenger ? b.code : a.code, target: d.target, status: d.status, incoming: d.opponent === id, mine: Math.max(0, id === d.challenger ? x.lifetime - d.start_a : y.lifetime - d.start_b), other: Math.max(0, id === d.challenger ? y.lifetime - d.start_b : x.lifetime - d.start_a), won: d.winner === id, claimed: !!d.claimed });
    }
    return out;
  }
  async function myMissions(id, life) {
    return (await all("SELECT * FROM missions WHERE player=? AND cancelled=0 ORDER BY created DESC LIMIT 100", id)).map((m) => ({ id: m.id, title: m.title, target: m.target, reward: m.reward, progress: Math.max(0, life - m.start), claimed: !!m.claimed }));
  }
  async function ownerMissions() {
    return (await all("SELECT m.*,p.data FROM missions m JOIN players p ON p.id=m.player ORDER BY m.created DESC LIMIT 500")).map((m) => ({ id: m.id, title: m.title, target: m.target, reward: m.reward, player: data(m).name, progress: Math.max(0, data(m).lifetime - m.start), claimed: !!m.claimed, cancelled: !!m.cancelled }));
  }
  async function snapshot(id, isAdmin, includeAdmin = false) {
    const r = await row(id);
    if (!r) return { registered: false, admin: isAdmin };
    if (r.blocked && !isAdmin) return { registered: true, blocked: true, admin: false };
    const connections = await all("SELECT * FROM friendships WHERE requester=? OR recipient=? ORDER BY created DESC LIMIT 100", id, id), friends = [], requests = [];
    for (const f of connections) {
      let target = await row(f.requester === id ? f.recipient : f.requester);
      if (!target || target.blocked) continue;
      let p = playerView(target);
      let { id: _, blocked: __, lifetime: ___, ...safe } = p;
      if (f.status === "accepted") friends.push(safe);
      else if (f.status === "pending") requests.push({ ...safe, id: f.id, incoming: f.recipient === id });
    }
    const c = await config(), linked = await one("SELECT provider FROM step_sync_tokens WHERE player=?", id);
    let result = { registered: true, admin: isAdmin, profile: { ...data(r), code: r.code }, friends, requests, duels: await duelViews(id), missions: await myMissions(id, data(r).lifetime), syncConnected: !!linked, syncProvider: linked?.provider || null, economy: { rate: c.rate }, catalog: catalog.map((i) => ({ ...i, cost: price(i, c) })) };
    result.races=(result.profile.races||[]).map(r=>raceView(r,Date.now()));
    result.serverNow=Date.now();
    result.shortcutURL=(await one("SELECT data FROM settings WHERE id='shortcut13'"))?.data||"";
    if (isAdmin && includeAdmin) {
      let pp = await all("SELECT * FROM players ORDER BY created DESC LIMIT 500");
      result.players = pp.map((p) => ({ id: p.id, code: p.code, blocked: !!p.blocked, ...data(p) }));
      result.adminRaces=result.players.flatMap(p=>(p.races||[]).map(r=>({...raceView(r,Date.now()),player:p.id,who:p.name})));
      result.ownId = id;
      result.adminMissions = await ownerMissions();
    }
    return result;
  }
  async function finishDuels(id) {
    const r = await row(id);
    if (!r) return;
    const s = data(r);
    let duels = await all("SELECT * FROM duels WHERE status='active' AND (challenger=? OR opponent=?)", id, id);
    for (let d of duels) {
      let start = d.challenger === id ? d.start_a : d.start_b;
      if (s.lifetime - start >= d.target) await q("UPDATE duels SET status='done',winner=? WHERE id=? AND status='active'", id, d.id).run();
    }
  }
  async function context() {
    if (!userId) fail("Connecte-toi \xE0 Stepzy.", 401);
    return { id: userId, isAdmin: !!await one("select id from admins where id=?", userId) };
  }
  async function tokenHash(token) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
    return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("");
  }
  async function healthSync(req2, b) {
    const auth = req2.headers.get("authorization") || "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!/^stz_[a-f0-9]{64}$/.test(token)) fail("Cl\xE9 de synchronisation absente ou invalide.", 401);
    const linked = await one("SELECT player,provider FROM step_sync_tokens WHERE token_hash=?", await tokenHash(token));
    if (!linked || linked.provider !== (b.action === "android-sync" ? "android" : "apple")) fail("Cl\xE9 de synchronisation inconnue, r\xE9voqu\xE9e ou incompatible.", 401);
    const c = await config();
    const result = await mutate(linked.player, (s) => syncHealth(s, b.total, b.date, c, Date.now(), linked.provider === "android" ? "android-health" : "apple-shortcuts"),false,true);
    await finishDuels(linked.player);
    return json({ ok: true, steps: result.steps, newSteps: result.delta, coinsEarned: result.gain, message: "Pas synchronis\xE9s." });
  }
  async function singles(code){
    const row=await one('SELECT data FROM settings WHERE id=?','single17:'+code);
    return row?JSON.parse(row.data).filter(x=>x.until>Date.now()):[];
  }
  async function saveSingles(code,links){
    await q("INSERT INTO settings (id,data) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",'single17:'+code,JSON.stringify(links)).run();
  }
  async function invitation(token,id){
    if(typeof token!=='string'||!/^SZ-[A-F0-9]{12}\.[a-f0-9]{32}$/.test(token))return null;
    const code=token.split('.')[0];
    const record=await one('SELECT data FROM settings WHERE id=?','invite16:'+code);
    let link=record&&JSON.parse(record.data);
    if(link?.token!==token)link=(await singles(code)).find(x=>x.token===token);
    if(!link)return null;
    if(link.token!==token||!(link.until>Date.now()))return null;
    const other=await one('SELECT * FROM players WHERE code=? AND blocked=0',code);
    return other&&other.id!==id&&other.id===link.owner?other:null;
  }
  async function connect(token,id){
    const other=await invitation(token,id);
    if(!other)return "Invitation expirée, désactivée ou invalide.";
    const key=pair(id,other.id);
    const existing=await one("SELECT status FROM friendships WHERE id=?",key);
    if(!existing){
      for(const player of [id,other.id]){
        const count=await one("SELECT COUNT(*) AS n FROM friendships WHERE requester=? OR recipient=?",player,player);
        if(Number(count.n)>=100)return "Limite de 100 amis atteinte.";
      }
      await q("INSERT INTO friendships (id,requester,recipient,status,created) VALUES (?,?,?,?,?)",key,other.id,id,"accepted",Date.now()).run();
    }else if(existing.status==="pending"){
      await q("UPDATE friendships SET status='accepted' WHERE id=?",key).run();
    }
    const active=await singles(other.code);
    if(active.some(x=>x.token===token))await saveSingles(other.code,active.filter(x=>x.token!==token));
    return "Vous êtes amis sur Stepzy !";
  }
  async function GET(req2) {
    let { id, isAdmin } = await context();
    return json(await snapshot(id, isAdmin, new URL(req2.url).searchParams.get("admin") === "1"));
  }
  async function POST(req2) {
    if (!req2.headers.get("content-type")?.includes("application/json")) fail("Requ\xEAte refus\xE9e.", 403);
    const b = await req2.json();
    if (!b || typeof b.action !== "string") fail("Commande invalide.");
    if (["health-sync", "android-sync"].includes(b.action)) return await healthSync(req2, b);
    const { id, isAdmin } = await context();
    let message = "Enregistr\xE9.", syncToken;
    if(b.action==="invite-preview"){
      const other=await invitation(b.invite,id);
      return json({who:other?data(other).name:null});
    }
    if (b.action === "register") {
      if (await row(id)) fail("Compte d\xE9j\xE0 cr\xE9\xE9.", 409);
      let s = fresh(b.name, b.gender);
      if (isAdmin && b.migrate && typeof b.migrate === "object") {
        let m = b.migrate;
        const safe = {};
        for (const k of ["steps", "coins", "goal", "boost"]) if (Number.isSafeInteger(m[k]) && m[k] >= 0 && m[k] <= 1e8) safe[k] = m[k];
        if (safe.goal < 100 || safe.goal > 1e5) delete safe.goal;
        if (Number.isSafeInteger(m.ownedBoosts) && m.ownedBoosts >= 0) safe.boosts = Math.min(m.ownedBoosts, 1e5);
        adminChange(s, safe);
        if (Array.isArray(m.inventory)) s.inventory = [.../* @__PURE__ */ new Set([...s.inventory, ...m.inventory.filter((i) => collectibles.some((x) => x.id === i))])];
        for (const k of ["outfit", "accessory", "world"]) if (typeof m[k] === "string" && (m[k] === "none" || s.inventory.includes(m[k]))) equip(s, m[k]);
      }
      await q("INSERT INTO players (id,code,data,rev,blocked,created,updated) VALUES (?,?,?,0,0,?,?)", id, code(), JSON.stringify(s), Date.now(), Date.now()).run();
      message = b.invite?await connect(b.invite,id):"Bienvenue dans Stepzy !";
    } else {
      const me = await row(id);
      if (!me) fail("Cr\xE9e d\u2019abord ton compte.", 403);
      if (me.blocked && !isAdmin) fail("Compte suspendu.", 403);
      const c = await config();
      switch (b.action) {
        case "club-shortcut": {
          if(!isAdmin)fail("Accès réservé à l’administrateur.",403);
          const link=b.link;
          if(typeof link!=="string"||(link!==""&&!/^https:\/\/www\.icloud\.com\/shortcuts\/[a-f0-9]{32}$/i.test(link)))fail("Lien iCloud invalide.");
          await q("INSERT INTO settings (id,data) VALUES ('shortcut13',?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",link).run();
          message=link?"Lien publié pour le club.":"Lien retiré.";
          break;
        }
        case "apple-return": {
          if(b.consent!==true||b.player!==me.code)fail("Vérifie le compte connecté.",403);
          const result=await mutate(id,s=>{
            if(b.total<s.steps)fail("Ce total est inférieur au score déjà enregistré. Vérifie Santé.");
            return syncHealth(s,b.total,b.date,c,Date.now(),"apple-shortcuts")
          },false,true);
          await finishDuels(id);
          message=result.delta?"Pas synchronisés !":"Total déjà à jour.";
          break;
        }
        case "profile":
          await mutate(id, (s) => {
            s.name = name(b.name);
            s.gender = gender(b.gender);
          });
          break;
        case "goal":
          await mutate(id, (s) => {
            s.goal = int(b.goal, 100, 1e5);
          });
          break;
        case "steps":
          fail("La saisie manuelle des pas est d\xE9sactiv\xE9e. Connecte ton podom\xE8tre.", 403);
          break;
        case "motion": {
          let n = int(b.n, 1, 100);
          let gain = await mutate(id, (s) => motionSteps(s, n, c),false,true);
          await finishDuels(id);
          message = "+" + n + " pas \xB7 +" + gain + " pi\xE8ces";
          break;
        }
        case "sync-connect": {
          if (b.consent !== true) fail("Confirme le partage du total quotidien de pas.");
          const provider = b.provider === "android" ? "android" : "apple";
          syncToken = "stz_" + crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
          await q("INSERT INTO step_sync_tokens (player,token_hash,created,provider) VALUES (?,?,?,?) ON CONFLICT(player) DO UPDATE SET token_hash=excluded.token_hash,created=excluded.created,provider=excluded.provider", id, await tokenHash(syncToken), Date.now(), provider).run();
          message = "Cl\xE9 de synchronisation cr\xE9\xE9e.";
          break;
        }
        case "sync-disconnect":
          await q("DELETE FROM step_sync_tokens WHERE player=?", id).run();
          message = "Synchronisation d\xE9connect\xE9e.";
          break;
        case "buy":
          message = await mutate(id, (s) => purchase(s, b.item, c));
          break;
        case "equip":
          await mutate(id, (s) => equip(s, b.item));
          message = "Style mis \xE0 jour !";
          break;
        case "boost":
          await mutate(id, (s) => {
            if (s.boosts < 1 || s.boost > 0) fail("Booster indisponible.");
            s.boosts--;
            s.boost = 1e3;
          });
          message = "\u26A1 Boost x2 activ\xE9 !";
          break;
        case "gift":
          await mutate(id, (s) => {
            if (s.gift) fail("D\xE9j\xE0 r\xE9cup\xE9r\xE9.");
            s.gift = true;
            s.coins += 10;
          });
          message = "+10 pi\xE8ces !";
          break;
        case "daily":
          await mutate(id, (s) => {
            if (s.dailyClaim || s.steps < 5e3) fail("D\xE9fi non termin\xE9 ou d\xE9j\xE0 r\xE9clam\xE9.");
            s.dailyClaim = true;
            s.coins += 20;
          });
          message = "+20 pi\xE8ces !";
          break;
        case "invite-single": {
          const links=await singles(me.code);
          if(links.length>=50)fail("Trop de liens actifs. Désactive tes liens ou réessaie demain.");
          const link={owner:id,token:me.code+'.'+crypto.randomUUID().replaceAll('-',''),until:Date.now()+86400000};
          await saveSingles(me.code,[...links,link]);
          return json({token:link.token,until:link.until});
        }
        case "invite-create":
        case "invite-revoke": {
          const key='invite16:'+me.code;
          if(b.action==='invite-revoke'){
            await q('DELETE FROM settings WHERE id=?',key).run();
            await saveSingles(me.code,[]);message="Invitations désactivées.";
            break;
          }
          const existing=await one("SELECT data FROM settings WHERE id=?",key);
          let link=existing&&JSON.parse(existing.data);
          if(!link||link.until<=Date.now()||link.owner!==id){
            link={owner:id,token:me.code+'.'+crypto.randomUUID().replaceAll('-',''),until:Date.now()+604800000};
            await q("INSERT INTO settings (id,data) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",key,JSON.stringify(link)).run();
          }
          return json({token:link.token,until:link.until});
        }
        case "invite-join": {
          message=await connect(b.invite,id);
          break;
        }
        case "friend-request": {
          let input = typeof b.code === "string" ? b.code.trim().toUpperCase() : "";
          if (!/^SZ-[A-F0-9]{12}$/.test(input)) fail("Code Stepzy invalide.");
          let other = await one("SELECT * FROM players WHERE code=? AND blocked=0", input);
          if (!other || other.id === id) fail("Ami introuvable.");
          let p = pair(id, other.id);
          if (await one("SELECT id FROM friendships WHERE id=?", p)) fail("Invitation d\xE9j\xE0 existante.");
          let existing = await one("SELECT COUNT(*) AS n FROM friendships WHERE requester=? OR recipient=?", id, id);
          if (existing.n >= 100) fail("Limite d\u2019amis atteinte.");
          await q("INSERT INTO friendships (id,requester,recipient,status,created) VALUES (?,?,?,?,?)", p, id, other.id, "pending", Date.now()).run();
          message = "Invitation envoy\xE9e !";
          break;
        }
        case "friend-respond": {
          let f = await one("SELECT * FROM friendships WHERE id=? AND recipient=? AND status='pending'", b.friendship, id);
          if (!f) fail("Invitation introuvable.");
          if (b.accept === true) await q("UPDATE friendships SET status='accepted' WHERE id=? AND recipient=? AND status='pending'", f.id, id).run();
          else await q("DELETE FROM friendships WHERE id=? AND recipient=?", f.id, id).run();
          message = b.accept ? "Ami ajout\xE9 !" : "Invitation refus\xE9e.";
          break;
        }
        case "friend-remove": {
          let other = await one("SELECT id FROM players WHERE code=?", b.code);
          if (!other) fail("Ami introuvable.");
          await q("DELETE FROM friendships WHERE id=? AND (requester=? OR recipient=?)", pair(id, other.id), id, id).run();
          message = "Lien retir\xE9.";
          break;
        }
        case "duel-send": {
          let target = int(b.target, 500, 5e4);
          let other = await one("SELECT * FROM players WHERE code=? AND blocked=0", b.code);
          if (!other || other.id === id) fail("Ami introuvable.");
          if (!await one("SELECT id FROM friendships WHERE id=? AND status='accepted'", pair(id, other.id))) fail("Ajoute cette personne en ami.");
          let old = await one("SELECT id FROM duels WHERE status IN ('pending','active') AND ((challenger=? AND opponent=?) OR (challenger=? AND opponent=?))", id, other.id, other.id, id);
          if (old) fail("Un d\xE9fi est d\xE9j\xE0 en cours.");
          await q("INSERT INTO duels(id,challenger,opponent,target,start_a,start_b,status,created) VALUES(?,?,?,?,0,0,?,?)", crypto.randomUUID(), id, other.id, target, "pending", Date.now()).run();
          message = "D\xE9fi envoy\xE9 !";
          break;
        }
        case "duel-respond": {
          let d = await one("SELECT * FROM duels WHERE id=? AND opponent=? AND status='pending'", b.duel, id);
          if (!d) fail("D\xE9fi introuvable.");
          if (b.accept === true) {
            let other = await row(d.challenger);
            if (!other || other.blocked) fail("Adversaire indisponible.");
            await q("UPDATE duels SET status='active',start_a=?,start_b=? WHERE id=? AND status='pending' AND opponent=?", data(other).lifetime, data(me).lifetime, d.id, id).run();
            message = "\xC0 vos marques !";
          } else {
            await q("UPDATE duels SET status='declined' WHERE id=? AND opponent=? AND status='pending'", d.id, id).run();
            message = "D\xE9fi refus\xE9.";
          }
          break;
        }
        case "duel-claim": {
          let d = await one("SELECT * FROM duels WHERE id=? AND winner=? AND status='done' AND claimed=0", b.duel, id);
          if (!d) fail("R\xE9compense indisponible.");
          let s = data(me);
          s.coins += 50;
          let r = await db().batch([q("UPDATE players SET data=?,rev=rev+1,updated=? WHERE id=? AND rev=? AND EXISTS (SELECT 1 FROM duels WHERE id=? AND winner=? AND status='done' AND claimed=0)", JSON.stringify(s), Date.now(), id, me.rev, d.id, id), q("UPDATE duels SET claimed=1 WHERE id=? AND winner=? AND claimed=0", d.id, id)]);
          if (r[0].meta.changes !== 1) fail("R\xE9essaie la r\xE9compense.", 409);
          message = "\u{1F3C6} +50 pi\xE8ces !";
          break;
        }
        case "mission-claim": {
          let m = await one("SELECT * FROM missions WHERE id=? AND player=? AND cancelled=0 AND claimed=0", b.mission, id);
          if (!m || data(me).lifetime - m.start < m.target) fail("D\xE9fi non termin\xE9 ou r\xE9compense d\xE9j\xE0 r\xE9cup\xE9r\xE9e.");
          let s = data(me);
          s.coins += m.reward;
          let r = await db().batch([q("UPDATE players SET data=?,rev=rev+1,updated=? WHERE id=? AND rev=? AND EXISTS (SELECT 1 FROM missions WHERE id=? AND player=? AND cancelled=0 AND claimed=0)", JSON.stringify(s), Date.now(), id, me.rev, m.id, id), q("UPDATE missions SET claimed=1 WHERE id=? AND player=? AND claimed=0", m.id, id)]);
          if (r[0].meta.changes !== 1) fail("R\xE9essaie la r\xE9compense.", 409);
          message = "\u{1F381} +" + m.reward + " pi\xE8ces !";
          break;
        }
        case "admin-race-remove": {
          if(!isAdmin)fail("Accès refusé.",403);
          await mutate(b.player,s=>{s.races=(s.races||[]).filter(r=>r.id!==b.race)},true);
          message="Défi retiré.";
          break;
        }
        case "admin-mission-send": {
          if (!isAdmin) fail("R\xE9serv\xE9 au propri\xE9taire.", 403);
          if (typeof b.title !== "string" || b.title.trim().length < 2 || b.title.trim().length > 60) fail("Nom du d\xE9fi : 2 \xE0 60 caract\xE8res.");
          let target = int(b.target, b.mode && b.mode!=="classic"?1:100, 1e7), reward = int(b.reward, 0, 1e6);
          let recipients = b.player === "all" ? await all("SELECT * FROM players WHERE blocked=0 LIMIT 500") : await all("SELECT * FROM players WHERE id=? AND blocked=0", b.player);
          if (!recipients.length) fail("Aucun joueur actif.");
          let now = Date.now();
          if(b.mode && b.mode!=='classic'){
            if(!['daily','timer'].includes(b.mode))fail("Mode inconnu.");
            const item=collectibles.find(x=>x.id===b.item);
            if(!item||['black','forest','skate'].includes(item.id))fail("Choisis un article.");
            const minutes=b.mode==='timer'?int(b.minutes,1,720):0;
            int(target,1,100000);
            for(const p of recipients)await mutate(p.id,s=>{
              const rows=s.races||[];
              const live=rows.filter(r=>r.mode==='daily'||(!r.won&&!(now>r.end)));
              if(live.length>=20)fail("Limite de 20 défis actifs par joueur. Retire un défi.");
              const old=rows.filter(r=>!live.includes(r)).slice(-10);
              s.races=[...old,...live,{id:crypto.randomUUID(),title:b.title.trim(),target,reward,item:item.id,value:price(item,c),minutes,mode:b.mode,progress:0}];
            });
            message="Défi envoyé à "+recipients.length+" joueur(s).";
            break;
          }
          for (let i = 0; i < recipients.length; i += 75) await db().batch(recipients.slice(i, i + 75).map((p) => q("INSERT INTO missions (id,player,title,target,reward,start,created) VALUES(?,?,?,?,?,?,?)", crypto.randomUUID(), p.id, b.title.trim(), target, reward, data(p).lifetime, now)));
          message = "D\xE9fi envoy\xE9 \xE0 " + recipients.length + " joueur(s) !";
          break;
        }
        case "admin-mission-cancel": {
          if (!isAdmin) fail("R\xE9serv\xE9 au propri\xE9taire.", 403);
          let result = await q("UPDATE missions SET cancelled=1 WHERE id=? AND claimed=0 AND cancelled=0", b.mission).run();
          if (result.meta.changes !== 1) fail("D\xE9fi indisponible.");
          message = "D\xE9fi annul\xE9.";
          break;
        }
        case "admin-edit": {
          if (!isAdmin) fail("R\xE9serv\xE9 au propri\xE9taire.", 403);
          let target = typeof b.player === "string" ? b.player : id;
          if (!await row(target)) fail("Joueur introuvable.", 404);
          await mutate(target, (s) => adminChange(s, b), true);
          message = "Compte modifi\xE9.";
          break;
        }
        case "admin-block": {
          if (!isAdmin) fail("R\xE9serv\xE9 au propri\xE9taire.", 403);
          if (b.player === id) fail("Tu ne peux pas suspendre ton propre compte.");
          if (typeof b.blocked !== "boolean") fail("Valeur invalide.");
          await q("UPDATE players SET blocked=?,updated=? WHERE id=?", b.blocked ? 1 : 0, Date.now(), b.player).run();
          message = b.blocked ? "Compte suspendu." : "Compte r\xE9activ\xE9.";
          break;
        }
        case "admin-economy": {
          if (!isAdmin) fail("R\xE9serv\xE9 au propri\xE9taire.", 403);
          let rate = int(b.rate, 1, 1e5), prices = {};
          for (let i of catalog) if (b.prices?.[i.id] !== void 0) prices[i.id] = int(b.prices[i.id], 0, 1e6);
          await q("INSERT INTO settings (id,data) VALUES ('economy',?) ON CONFLICT(id) DO UPDATE SET data=excluded.data", JSON.stringify({ rate, prices })).run();
          message = "\xC9conomie mise \xE0 jour.";
          break;
        }
        default:
          fail("Commande inconnue.");
      }
    }
    return json({ ...await snapshot(id, isAdmin, b.includeAdmin === true), message, ...syncToken ? { syncToken } : {} });
  }
  return req.method === "GET" ? GET(req) : POST(req);
}
export {
  game
};
