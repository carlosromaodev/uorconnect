"use strict";
/* ── ações da inscrição ── o rascunho fica no aparelho; só segue para o servidor em "Enviar inscrição" ── */
const smEqR=()=>{keep();const c=$("[data-smeq]");if(c)c.innerHTML=smEq();smLv()};
const http=v=>{v=v.trim();return v?/^https?:\/\//i.test(v)?v:"https://"+v:undefined};
/* o que o servidor recebe; orientador, entidade e preço seguem nas observações, como no formulário do outro site */
function smDados(){const{k,d}=S.sm,ob=[d.ob.trim(),k==="projeto"?`Docente orientador: ${d.or.trim()}`:`Entidade: ${d.en.trim()}`,k==="produto"&&d.pr.trim()?`Média de preço estimado: ${d.pr.trim()}`:""].filter(Boolean).join("\n").slice(0,500),lk=d.md==="link"&&d.lk;
return{type:{projeto:"PROJECT",negocio:"BUSINESS",produto:"PRODUCT"}[k],name:d.n.trim(),...(d.g.trim()?{description:d.g.trim()}:{}),members:[d.no.trim(),...(lk?[]:d.eq)],...(lk?{numberedInviteDraftId:d.di}:{}),leaderName:d.no.trim(),leaderPhone:d.tel.trim(),needs:SMN.filter(x=>d.ne.includes(x[0])).map(x=>x[1]),...(smPaga()?{paymentProof:smB64,paymentConfirmed:true}:{}),...(http(d.rp)?{repoUrl:http(d.rp)}:{}),...(http(d.si)?{websiteUrl:http(d.si)}:{}),observations:ob,agreeRules:true,...(k==="projeto"?{area:d.a,course:d.cr}:k==="negocio"?{area:d.a,stage:d.es}:{category:d.a,productType:d.tp})}}
const AS={
smTp(v,b){if(!insc())return;const u=eu(),m=S.sm;S.sm=m?.d?{...m,k:v,d:{...m.d,a:SMK[v].a.includes(m.d.a)?m.d.a:""}}:{k:v,d:{no:S.me.n,tel:u.tel.replace(/^\+?244/,""),cr:B.me?S.me.c:"",n:"",g:"",a:"",or:"",en:"",es:"",tp:"",pr:"",rp:"",si:"",md:"nome",eq:[],vg:3,lk:0,di:"",ne:[],ob:"",cf:null,pk:false,rg:false}};ui.smv=0;keep();
if(!S.in)return login("in","inscrever-responsavel");if(calm)return ir("inscrever-responsavel");
/* a cor do cartão enche o ecrã a partir do sítio onde se tocou */
const q=b.getBoundingClientRect(),o=document.createElement("div");o.className="smw k-"+v;o.style.cssText=`--x:${q.left+q.width/2}px;--y:${Math.max(0,Math.min(innerHeight,q.top+q.height/2))}px`;o.innerHTML=`<div>${smDs(v)}<b>${SMK[v].v}</b></div>`;document.body.append(o);setTimeout(()=>{ir("inscrever-responsavel");setTimeout(()=>{o.classList.add("sai");setTimeout(()=>o.remove(),420)},380)},720)},
smRt(){ir("inscrever-"+(smFal()[0]||"rever"))},
async smN(){const b=route()[1];if(!S.sm?.k||!SMV[b]||ui.sme9)return;const e=smV(b),l=smP();if(b==="equipa"&&$("#sm-nm")?.value.trim()&&!AS.smAdd())return;if(Object.keys(e).length)return smEr(e);if(b!=="rever")return ir("inscrever-"+(ui.smv?"rever":l[l.indexOf(b)+1]));
const f=smFal();if(f.length){ui.sme=1;ui.smv=1;return ir("inscrever-"+f[0])}if(!insc())return toast("As inscrições fecharam entretanto");
if(smPaga()&&!smB64){S.sm.d.cf=null;keep();ui.sme=1;ui.smv=1;return ir("inscrever-pagamento")}
const bs=[$(".smb .bt"),$("#bar .go")].filter(Boolean);ui.sme9=1;bs.forEach(x=>{x.disabled=true;x.textContent="A enviar"});
try{await api("POST","/submissions",smDados(),120000);S.sm=null;smB64=null;keep();ui.smf=1;await relê("mine","ent");ir("inscrever-recibo")}
catch(x){bs.forEach(y=>{y.disabled=false;y.textContent="Enviar inscrição"});const r=$("#sme-rg");if(r&&x.st!==401){r.textContent=x.message;r.hidden=false;r.scrollIntoView({block:"center",behavior:calm?"auto":"smooth"})}else erro(x)}
finally{ui.sme9=0}},
smVl(){const b=route()[1],l=smP(),i=l.indexOf(b);if(ui.smv){ui.smv=0;return ir("inscrever-rever")}ir(i>0?"inscrever-"+l[i-1]:"inscrever")},
smGo(v){if(route()[1]==="rever")ui.smv=1;if(route()[1]==="rever"&&Object.keys(smV(v)).length)ui.sme=1;ir("inscrever-"+v)},
smMd(v){if(S.sm.d.md===v)return;S.sm.d.md=v;$$(".smfi button").forEach(x=>x.setAttribute("aria-pressed",x.dataset.v===v));smEqR();if(!calm)$("[data-smeq]").animate([{opacity:0,translate:"0 8px"},{opacity:1,translate:"0 0"}],{duration:280,easing:EZ})},
smAdd(){const i=$("#sm-nm"),r=$("#sme-nm"),d=S.sm.d,n=i.value.replace(/\s+/g," ").trim(),mal=t=>{r.textContent=t;r.hidden=false;i.setAttribute("aria-invalid","true");i.focus();return 0},q=x=>x.trim().toLowerCase();if(n.length<2)return mal("Escreve o nome da pessoa.");if(q(n)===q(d.no))return mal("Tu já contas como o primeiro membro.");if(d.eq.some(x=>q(x)===q(n)))return mal("Esta pessoa já está na lista.");if(d.eq.length>37)return mal("A equipa já tem o máximo de 39 pessoas.");d.eq.push(n);smEqR();$("#sm-nm").focus({preventScroll:true});return 1},
smRm(v){S.sm.d.eq.splice(+v,1);smEqR();$("#sm-nm").focus({preventScroll:true})},
smVg(v){const i=$("[data-smvg]"),n=Math.max(1,Math.min(38,(+i.value||0)+ +v));if(String(n)===i.value)return;i.value=n;S.sm.d.vg=n;smLv();keep();if(!calm)i.animate([{scale:1.18},{scale:1}],{duration:260,easing:EM})},
/* o link é do servidor e guarda as vagas durante 24 horas */
smLk(v,b){const d=S.sm.d;if(!+v){d.lk=0;return smEqR()}return ocupa(b,async()=>{d.vg=Math.max(1,Math.min(38,+d.vg||1));let r;if(d.di)r=await api("PATCH","/submissions/numbered-invite-drafts/"+d.di,{vacancyCount:d.vg}).catch(e=>{if(e.st===401||e.rede)throw e;return null});if(!r)r=await api("POST","/submissions/numbered-invite-drafts",{vacancyCount:d.vg});d.di=r.draftId;d.lk="https://uorconnect.space"+r.invitePath;smEqR()})},
async smCp(v){try{await navigator.clipboard.writeText(v);toast("Copiado")}catch{toast("Não consegui copiar. Mantém o dedo no texto para o copiar")}},
smCr(){S.sm.d.cf=null;smB64=null;smCx();$("[data-smf]")?.focus()},
smRg(){folha("Regras",`<h2>Regras da exposição</h2><ul class="smrg">${["A inscrição fica ligada à tua conta de estudante e tu és o responsável.","Cada membro confirma a presença com a conta dele. Podem ser até 39.",smPaga()?"O pagamento é por equipa e só conta depois de a organização o confirmar.":"A inscrição é gratuita.","O projeto só aparece na votação depois de aprovado."].map(x=>`<li>${ic("ok")}<span>${x}</span></li>`).join("")}</ul><button class="bt f" data-act="smRk">Aceitar</button>`)},
smRk(){S.sm.d.rg=true;keep();fecha();const c=$("#sm-rg");if(c){c.checked=true;smLp(c)}}};
