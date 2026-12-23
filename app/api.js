"use strict";
/* ligação ao servidor ── B guarda o que ele respondeu; quem não respondeu fica com o valor vazio e o ecrã diz isso */
const B={fair:null,cfg:{},ent:[],proj:[],mkt:[],rank:[],mem:[],ag:[],sp:[],faq:[],stats:{},pau:false,me:null,jur:null,act:{votes:[],likes:[],comments:[]},mine:[],wal:null,mmem:[],pst:null,cert:[],perf:{},adm:null,xc:null,ped:{},ig:false,falhou:false};
const cookie=n=>document.cookie.split("; ").find(x=>x.startsWith(n+"="))?.slice(n.length+1)||"";
async function api(m,u,b,ms=30000){
  const c=new AbortController,t=setTimeout(()=>c.abort(),ms),h={Accept:"application/json"};
  if(b!==undefined)h["Content-Type"]="application/json";
  if(m!=="GET"){const k=cookie("uor_csrf");if(k)h["x-csrf-token"]=decodeURIComponent(k)}
  let r;try{r=await fetch("/api"+u,{method:m,headers:h,credentials:"include",signal:c.signal,cache:"no-store",body:b===undefined?undefined:JSON.stringify(b)})}
  catch{throw Object.assign(new Error("Não conseguimos falar com o servidor. Verifica a ligação e tenta outra vez."),{rede:1})}finally{clearTimeout(t)}
  const j=/json/.test(r.headers.get("content-type")||"")?await r.json().catch(()=>null):null;
  if(!r.ok)throw Object.assign(new Error(j?.message&&!/^(Unauthorized|Forbidden)$/.test(j.message)?j.message:j?.error&&r.status<500?j.error:r.status===401?"A tua sessão terminou. Entra outra vez.":r.status===403?"A tua conta não tem acesso a isto.":r.status===429?"Fizeste muitos pedidos seguidos. Espera um pouco.":r.status===413?"O ficheiro é demasiado grande.":"O servidor não conseguiu responder. Tenta daqui a pouco."),{st:r.status});
  return j
}
const le=(u,f)=>api("GET",u).catch(e=>{if(e.rede||e.st>=500)B.falhou=true;return f});
async function leProj(){const l=[];for(let p=1;p<9;p++){const r=await le(`/interactions/projects?page=${p}&limit=48&view=cards&likesLimit=0&commentsLimit=0&audience=all`,null);if(!r)break;l.push(...r.items);if(p>=r.totalPages)break}return l}
async function lePub(){
  const[fair,cfg,ent,proj,mkt,mem,ag,sp,faq,stats]=await Promise.all([le("/fair",null),le("/submissions/config",{}),le("/fair/entrants",[]),leProj(),le("/fair/market",[]),le("/fair/memories",[]),le("/agenda",[]),le("/speakers",[]),le("/faq",[]),le("/stats",{})]);
  Object.assign(B,{fair,cfg,ent,proj,mkt,mem,ag:Array.isArray(ag)?ag:ag?.items||[],sp:Array.isArray(sp)?sp:sp?.items||[],faq:Array.isArray(faq)?faq:faq?.items||[],stats:stats||{}})
}
async function leSess(){
  const i=await le("/interactions/me",null);B.jur=i?.jur||i?.jury||null;const st=i?.student;
  if(!st){Object.assign(B,{me:null,act:{votes:[],likes:[],comments:[]},mine:[],wal:null,mmem:[],pst:null,cert:[],perf:{},adm:null,xc:null,ped:{},ig:false});return}
  const[me,act,mine,wal,mmem,pst,cert,perf,adm,ig]=await Promise.all([le("/auth/me",st),le("/fair/activity",{votes:[],likes:[],comments:[]}),le("/submissions/mine",[]),le("/fair/wallet",null),le("/fair/memories/mine",[]),le("/passport/me",null),le("/certificates/mine",[]),le("/auth/me/profile-state",{}),le("/auth/admin/access",null),le("/fair/instagram",{done:false})]);
  Object.assign(B,{me:me?.student||me||st,act,mine:(Array.isArray(mine)?mine:mine?.items||[]),wal,mmem,pst,cert:Array.isArray(cert)?cert:[],perf:perf||{},adm:adm?.role||adm?.isSuperAdmin?adm:null,ig:!!ig?.done})
}
/* arranque: primeiro os dados, depois os ecrãs */
(async()=>{
  await Promise.all([lePub(),leSess()]);
  if(!B.fair)throw 0;
  for(const s of["gestao.js","app.js","inscrever.js","filtro.js","expositor.js","admin.js","mais.js","fim.js"])await new Promise((k,n)=>{const e=document.createElement("script");e.src=s+(window.VER?"?"+VER:"");e.onload=k;e.onerror=n;document.body.append(e)});
})().catch(()=>{document.getElementById("main").innerHTML='<div class="w hd"><h1>Não conseguimos abrir a app</h1><p class="m" style="margin:12px 0 20px">Verifica a ligação à internet e tenta outra vez.</p><button class="bt" onclick="location.reload()">Tentar outra vez</button></div>'});
