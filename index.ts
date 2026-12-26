import postgres from "npm:postgres@3.4.7";
import { game } from "./game.mjs";
const url=Deno.env.get("SUPABASE_URL")!;
const pool=postgres(Deno.env.get("SUPABASE_DB_URL")!,{prepare:false,max:2,idle_timeout:15,connect_timeout:10});
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type, apikey, x-client-info","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Cache-Control":"no-store"};
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers});
 const err=(error:string,status:number)=>Response.json({error},{headers,status});
 if(!["GET","POST"].includes(req.method))return err("Méthode refusée",405);
 // Only the shared club shortcut is visible before sign-in.
 if(req.method==="GET" && new URL(req.url).searchParams.get("install")==="1"){
   try{
     const [club]=await pool.unsafe("SELECT data FROM stepzy.settings WHERE id='shortcut13'");
     const value=club?.data;
     const shortcutURL=typeof value==="string" && /^https:\/\/www\.icloud\.com\/shortcuts\/[a-f0-9]{32}$/i.test(value)?value:"";
     return Response.json({shortcutURL},{headers});
   }catch{return err("Installation indisponible",503)}
 }
 const authorization=req.headers.get("authorization")||"";
 if(!authorization.startsWith("Bearer "))return err("Connexion requise",401);
 try{
 let id:string|null=null;
 if(/^Bearer stz_[a-f0-9]{64}$/.test(authorization)){
   if(req.method!=="POST"||!["android-sync","health-sync"].includes((await req.clone().json()).action))return err("Clé limitée aux pas",403);
 }else{
   const a=await fetch(url+"/auth/v1/user",{headers:{authorization,apikey:Deno.env.get("SUPABASE_ANON_KEY")!}});
   if(!a.ok)return err("Reconnecte-toi à Stepzy",401);
   id=(await a.json()).id;
   if(!id)return err("Connexion requise",401);
 }
 const result=await pool.begin(async sql=>{
   await sql.unsafe("set local search_path = pg_catalog, stepzy");
   if(req.method==="POST")await sql.unsafe("select pg_advisory_xact_lock(7819246)");
   return await game(req,id,(q:string,args:any[])=>sql.unsafe(q,args));
 });
 return new Response(result.body,{headers:{...headers,"content-type":"application/json"},status:result.status});
 }catch(e){
 const x=e as {status?:number,message:string};
 if(x.status && x.status>=400 && x.status<500)return err(x.message,x.status);
 if(e instanceof SyntaxError)return err("Requête incorrecte",400);
 console.error("Stepzy", (e as {code?:string}).code||"internal");
 return err("Service indisponible. Réessaie.",500);
 }
});
