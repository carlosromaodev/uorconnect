"use strict";
/* ── filtro cruzado de estudantes ── universidade, curso, ano e turma contam-se uns aos outros; as contas vêm do servidor ── */
const FD=[["i","institutions","institution"],["c","courses","course"],["a","years","year"],["t","classCodes","classCode"]];
const fN=()=>({i:[],c:[],a:[],t:[]}),FC={ex:null,ad:null,es:null},FE={},FS={},FMU={};
const fEst=k=>k==="ex"?(S.cp.f??=fN()):(ui.F??={})[k]??=fN();
const FURL={ex:()=>"/exhibitor-messages/audience?submissionId="+EU,ad:()=>"/exhibitor-messages/admin/audience",es:()=>"/auth/students/filter"};
async function leF(k){if(FS[k])return;FS[k]=1;try{FC[k]=(await api("GET",FURL[k]())).cells;FE[k]=0}catch{FC[k]=null;FE[k]=1}FS[k]=0;if(!dlg.open)render(1)}
const fPas=(x,f,menos)=>FD.every(d=>d[0]===menos||!f[d[0]].length||f[d[0]].includes(x[d[2]]));
const fSom=(k,q)=>{const f=fEst(k);return(FC[k]||[]).reduce((t,x)=>fPas(x,f)?t+x[q]:t,0)};
const fApi=f=>Object.fromEntries(FD.map(d=>[d[1],f[d[0]]])),fLoc=o=>Object.fromEntries(FD.map(d=>[d[0],o?.[d[1]]||[]]));
const FL={i:v=>v||"Sem universidade",c:v=>v||"Curso por indicar",a:v=>v?(/^\d+$/.test(v)?v+".º ano":v):"Ano por indicar",t:v=>v||"Sem turma"};
/* o filtro dito por extenso */
const fDiz=f=>{const j=(k,mx)=>{const l=f[k].map(FL[k]);return l.length>mx?`${l.slice(0,mx).join(", ")} e mais ${l.length-mx}`:l.join(", ")};
 const o=[f.c.length?j("c",2):f.i.length?j("i",2):"",j("a",3),f.t.length?(f.t.length===1&&f.t[0]?"turma ":"")+j("t",3):""].filter(Boolean);return o.length?o.join(", "):"Todos os estudantes"};
/* cada opção mostra quantos ficam com o resto do filtro; as que dão zero saem */
const fOps=(k,d,q)=>{const f=fEst(k),m={};(FC[k]||[]).forEach(x=>{if(fPas(x,f,d[0]))m[x[d[2]]]=(m[x[d[2]]]||0)+x[q]});
 return Object.entries(m).filter(x=>x[1]||f[d[0]].includes(x[0])).sort((a,b)=>!a[0]-!b[0]||(d[0]==="a"?a[0].localeCompare(b[0]):b[1]-a[1]))};
const fCh=(k,d,l)=>l.map(([v,n])=>`<button data-act="ftg" data-v="${k}:${d}:${E(v)}" aria-pressed="${fEst(k)[d].includes(v)}">${E(FL[d](v))}<span class="n">${mil(n)}</span></button>`).join("");
const fBloco=(k,d,t,l,mx)=>{const f=fEst(k)[d],v=ui["fm"+k+d]||l.length<=mx+2?l:l.filter((x,i)=>i<mx||f.includes(x[0]));
 return`<section class="ftb"><div class="fth"><h3>${t}</h3>${f.length?`<button class="lk s" data-act="ftl" data-v="${k}:${d}">Limpar</button>`:`<span class="s m">${/[it]/.test(d)?"Todas":"Todos"}</span>`}</div><div class="tu ${d==="c"?"ftc":""}">${fCh(k,d,v)||`<p class="s m">Nada com o resto do filtro.</p>`}</div>${v.length<l.length?`<button class="lk s" data-act="ftm" data-v="${k}:${d}">Ver ${/[it]/.test(d)?"as":"os"} ${l.length}</button>`:""}</section>`};
const fCorpo=(k,q)=>{const o=Object.fromEntries(FD.map(d=>[d[0],fOps(k,d,q)]));
 return`${o.i.length>1||fEst(k).i.length?fBloco(k,"i","Universidade",o.i,6):""}${fBloco(k,"c","Curso",o.c,6)}${fBloco(k,"a","Ano",o.a,9)}${fBloco(k,"t","Turma",o.t,14)}`};
/* q: "reachable" conta quem tem telemóvel, "registered" conta toda a gente */
const filtroX=(k,q)=>{if(!FC[k]){if(!FE[k])leF(k);return FE[k]?`<p class="m">Não conseguimos carregar os cursos e as turmas.</p><button class="bt g" style="margin-top:16px" data-act="ftx" data-v="${k}">Tentar outra vez</button>`:`<p class="m">A carregar cursos e turmas</p>`}
 return`<div class="ftr" data-ft="${k}" data-q="${q}">${fCorpo(k,q)}</div>`};
function fRef(k){const e=$(`[data-ft="${k}"]`);if(e){const at=document.activeElement?.dataset?.v;e.innerHTML=fCorpo(k,e.dataset.q);if(at)e.querySelector(`[data-v="${CSS.escape(at)}"]`)?.focus({preventScroll:true})}
 if(k==="ex"){keep();msgs()}else FMU[k]?.()}
const AF={
ftg(v){const[k,d]=v.split(":"),x=v.slice(k.length+d.length+2),f=fEst(k);f[d]=f[d].includes(x)?f[d].filter(y=>y!==x):[...f[d],x];
 /* uma escolha que ficou sem ninguém por causa desta deixa de contar */
 FD.forEach(g=>{if(g[0]!==d&&f[g[0]].length){const o=fOps(k,g,"registered").filter(y=>y[1]).map(y=>y[0]);f[g[0]]=f[g[0]].filter(y=>o.includes(y))}});fRef(k)},
ftl(v){const[k,d]=v.split(":");if(d)fEst(k)[d]=[];else Object.assign(fEst(k),fN());fRef(k)},
ftm(v){const[k,d]=v.split(":");ui["fm"+k+d]=1;fRef(k)},
ftx(k){FE[k]=0;render(1)}};
