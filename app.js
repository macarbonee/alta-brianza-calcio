
(function(){
const ROLES=["Portiere","Difensore","Centrocampista","Attaccante"];
const MESI=["gennaio","febbraio","marzo","aprile","maggio","giugno","luglio","agosto","settembre","ottobre","novembre","dicembre"];
const GG=["Dom","Lun","Mar","Mer","Gio","Ven","Sab"];
const APP_V="1798140528";
const TRAIN="img/train.webp", MATCHBG="img/match.webp", LOGO="img/logo.webp";
/* dati: arrivano dal database condiviso; sul telefono resta una copia per aprire subito l'app (anche offline) */
const LOGOS=window.AB_LOGOS||{};
const EMPTY={team:"Alta Brianza Tavernerio",short:"Alta Brianza Tavernerio",categoria:"Esordienti U12",stagione:"2026/27",players:[],events:[],standings:[],tactics:{},staff:[]};
function withLogos(d){return Object.assign({},EMPTY,d||{},{logos:LOGOS})}
function stripLogos(o){const {logos,...r}=o;return r}
let S=withLogos((()=>{try{return JSON.parse(localStorage.getItem("ab-cache")||"null")}catch(_){return null}})());
const ORDER_ALL=["squadra","allenamenti","partite","rosa","tattica"],ORDER_FAM=["squadra","partite","rosa","giocatore"];
/* account famiglia (cognome del ragazzo): solo lettura, vede solo i dati pubblici della squadra */
let FAM=(()=>{try{return localStorage.getItem("ab-fam")==="1"}catch(_){return false}})();
let ORDER=FAM?ORDER_FAM:ORDER_ALL;document.documentElement.classList.toggle("fam",FAM);
const FAM_DOM="@famiglia.altabrianza.app";
function setFam(on){FAM=!!on;document.documentElement.classList.toggle("fam",FAM);ORDER=FAM?ORDER_FAM:ORDER_ALL;try{FAM?localStorage.setItem("ab-fam","1"):localStorage.removeItem("ab-fam")}catch(_){}
  if(!ORDER.includes(tab))tab="squadra"}
let anim="", calAnim="", dayAnim=false, pillFromX=null, dayTouched=false, dragJustEnded=false;
let dirty=false, canEdit=false, editMode=false, art=null, saving=false;
/* accesso: solo al primo ingresso, poi resta collegato su questo telefono */
const CFG=window.AB_CONFIG||{};
const SB=(window.supabase&&CFG.url&&CFG.key&&!/INSERISCI/.test(CFG.url+CFG.key))?window.supabase.createClient(CFG.url,CFG.key,{auth:{persistSession:true,autoRefreshToken:true,storageKey:"ab-auth"}}):null;
let ABD_ME=null, MYID=null;
try{ABD_ME=JSON.parse(localStorage.getItem("abd-user")||"null")}catch(_){}
const IS_APP=!!(navigator.standalone||(window.matchMedia&&(matchMedia("(display-mode: standalone)").matches||matchMedia("(display-mode: fullscreen)").matches)));
function webOK(){if(/[?&]installa\b/.test(location.search))return false;try{return localStorage.getItem("ab-web")==="1"}catch(_){return true}}
const slug=t=>t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z]/g,"");
const capW=w=>w.charAt(0).toUpperCase()+w.slice(1);
/* tiene aggiornati i codici di accesso degli account salvati */
if(SB&&SB.auth&&SB.auth.onAuthStateChange)SB.auth.onAuthStateChange((ev,sess)=>{if((ev==="TOKEN_REFRESHED"||ev==="SIGNED_IN")&&sess&&sess.user&&sess.user.id===MYID)accRemember(sess)});
/* controlla la sessione salvata sul telefono */
const sessReady=(async()=>{
  if(!SB){return}
  const offlineMode=()=>{/* senza rete: si usa la copia sul telefono, le modifiche partono al ritorno della connessione */
    let id=null;try{id=localStorage.getItem("ab-myid")}catch(_){}
    if(ABD_ME&&id){MYID=id;art=true;canEdit=!FAM;render()}};
  try{const {data,error}=await SB.auth.getSession();const u=data&&data.session&&data.session.user;
    /* vecchi account famiglia singoli (es. demo@famiglia): non si usano più */
    if(u&&String(u.email||"").endsWith(FAM_DOM)&&!isTeamEmail(u.email)){try{await SB.auth.signOut({scope:"local"})}catch(_){}accForget(u.id);ABD_ME=null;try{localStorage.removeItem("abd-user")}catch(_){}return}
    if(u&&isTeamEmail(u.email)&&!CUR_F){ABD_ME=null;try{localStorage.removeItem("abd-user")}catch(_){}return}
    if(u){MYID=u.id;try{localStorage.setItem("ab-myid",u.id)}catch(_){}const m=u.user_metadata||{};setFam(String(u.email||"").endsWith(FAM_DOM));
      if(!ABD_ME)ABD_ME=FAM?famMe(u.email):m.first?{first:m.first,last:m.last}:null;onLogged()}
    else if(ABD_ME&&(!navigator.onLine||error))offlineMode();
    else if(ABD_ME){/* sessione scaduta: si rientra */ABD_ME=null;try{localStorage.removeItem("abd-user")}catch(_){}}
  }catch(_){offlineMode()}
})();
function famMe(email){const w=String(email||"").split("@")[0].split(".");return {first:"Famiglia",last:capW(w[w.length-1]),kid:w.length>1?capW(w[0]):""}}
async function abdSignIn(words,code){
  if(!SB)throw {msg:"App non ancora collegata al database."};
  const pw=code.trim().toLowerCase(),tries=[];
  if(words.length>=2){const first=words[0],last=words.slice(1).join(" ");
    tries.push({email:`${slug(first)}.${slug(last)}@altabrianza.app`,first,last},{email:`${slug(last)}.${slug(first)}@altabrianza.app`,first:last,last:first})}
  /* il modulo "Mister" accetta solo account mister: le famiglie entrano da "Genitore / giocatore" */
  if(!tries.length)throw {msg:"Scrivi nome e cognome."};
  let r=null,t=null;
  for(t of tries){r=await SB.auth.signInWithPassword({email:t.email,password:pw});
    if(!r.error||!/invalid/i.test(r.error.message||""))break}
  if(r.error){const net=!navigator.onLine||/fetch|network/i.test(r.error.message||"");const em=r.error.message||"";throw {msg:net?"Nessuna connessione: riprova quando sei online.":/confirm/i.test(em)?"Account non ancora confermato: va confermato su Supabase.":/rate|many/i.test(em)?"Troppi tentativi: aspetta un minuto e riprova.":"Nome o codice non corretti."}}
  const u=r.data.user, m=u.user_metadata||{};MYID=u.id;try{localStorage.setItem("ab-myid",u.id)}catch(_){}
  setFam(String(u.email||"").endsWith(FAM_DOM));
  const me=FAM?famMe(u.email):{first:m.first||capW(t.first.toLowerCase()),last:(m.last||t.last).toUpperCase()};
  ABD_ME=me;try{localStorage.setItem("abd-user",JSON.stringify(me))}catch(_){}
  onLogged();await loadData(true).catch(()=>{});return me}
function onLogged(){art=true;canEdit=!FAM;subscribe();accRemember();pushSub(false).catch(()=>{});if(FAM){setPending(false);dirty=false;loadData().catch(()=>{});if(!CUR_F)loadKid();render();return}
  if(isPending()){dirty=true;save().then(ok=>{if(ok)loadData().catch(()=>{})})}else loadData().catch(()=>{});render()}
/* ---------- PIÙ ACCOUNT SUL TELEFONO: si passa dall'uno all'altro senza rifare l'accesso ---------- */
function accList(){try{return JSON.parse(localStorage.getItem("ab-accounts")||"[]")}catch(_){return []}}
function accStore(l){try{localStorage.setItem("ab-accounts",JSON.stringify(l))}catch(_){}}
function accName(a){return a.me?`${a.me.first} ${a.me.last}`:a.email}
async function accRemember(sess){if(!SB)return;
  try{if(!sess){const {data}=await SB.auth.getSession();sess=data&&data.session}}catch(_){return}
  if(!sess||!sess.user)return;const u=sess.user;
  if(isTeamEmail(u.email)){const t=TEAMS.find(t=>t.email===u.email);famSessSet(t.k,sess);return}
  const l=accList(),i=l.findIndex(a=>a.id===u.id);
  const fam=String(u.email||"").endsWith(FAM_DOM),me=(MYID===u.id&&ABD_ME)||(i>=0?l[i].me:null)||(fam?famMe(u.email):null);
  const a={id:u.id,email:u.email,fam,me,at:sess.access_token,rt:sess.refresh_token,t:Date.now()};
  if(i>=0)l[i]=a;else l.push(a);accStore(l)}
function accForget(id){accStore(accList().filter(a=>a.id!==id))}
let accBusy=false;
/* schermata di passaggio: l'avatar del nuovo account al centro, sfondo sfocato, poi si dissolve sull'app già pronta */
function accVeil(a,leaving){
  const v=document.createElement("div");v.className="acc-veil";const m=a.me||{};
  const ph=!a.fam&&S&&S.staffPh?staffPhoto(`${m.first||""} ${m.last||""}`):null;
  v.innerHTML=`<div class="av-card"><span class="pp-av av-big"${ph?` data-photo="${esc(ph)}"`:""}>${esc((m.first||"?")[0])}${esc((m.last||"?")[0])}</span>
    <small>${leaving?"Esco e passo a":"Passo a"}</small><b>${esc(accName(a))}</b><em>${a.fam?"Famiglia":"Mister"}</em><span class="av-dots"><i></i><i></i><i></i></span></div>`;
  document.body.appendChild(v);bindPhotos(v);
  const R=reducedM();requestAnimationFrame(()=>v.classList.add("in"));
  const t0=performance.now();
  return {done:async ok=>{const wait=Math.max(0,(R?150:720)-(performance.now()-t0));await new Promise(r=>setTimeout(r,wait));
    v.classList.add(ok?"out":"out","fin");await new Promise(r=>setTimeout(r,R?0:420));v.remove()}}}
async function accSwitch(id,leaving,quiet){
  if(accBusy||!SB)return false;const a=accList().find(x=>x.id===id);if(!a)return false;
  if(a.id===MYID&&art&&!leaving)return true;
  if(!navigator.onLine){toast("Serve la connessione per cambiare account");return false}
  accBusy=true;const veil=quiet?null:accVeil(a,leaving);let ok=false;
  try{
    if(!leaving&&art&&canEdit&&(dirty||isPending())){clearTimeout(asT);const ok=await save();if(!ok){toast("Modifiche non ancora salvate: riprova tra poco");return false}}
    if(!leaving)await accRemember();
    const r=await SB.auth.setSession({access_token:a.at,refresh_token:a.rt});
    if(r.error||!r.data||!r.data.session){accForget(a.id);toast("Accesso scaduto per "+accName(a)+": rientra con il codice");return false}
    try{if(rtChan){SB.removeChannel(rtChan);rtChan=null}}catch(_){}
    MYID=r.data.session.user.id;setFam(a.fam);if(!a.fam)setCurF(null);ABD_ME=a.me||(a.fam?famMe(a.email):ABD_ME);
    try{localStorage.setItem("ab-myid",MYID);localStorage.setItem("abd-user",JSON.stringify(ABD_ME));["ab-cache","ab-pending","ab-kid"].forEach(k=>localStorage.removeItem(k))}catch(_){}MYKID=null;kidLoaded=false;
    S=withLogos(null);REMOTE_AT=null;pendingRemote=null;dirty=false;tMatch=null;tFirst=true;
    await accRemember(r.data.session);
    onLogged();await loadData(true).catch(()=>{});
    anim=veil?"":"a-soft";render();window.scrollTo(0,0);anim="";ok=true;return true}
  finally{accBusy=false;if(veil)veil.done(ok)}}
/* aggiungi account: si torna alla schermata di accesso, l'account attuale resta salvato */
let LOGIN_MODE=null;
async function accAdd(mode){LOGIN_MODE=mode||null;
  if(art&&canEdit&&(dirty||isPending())){clearTimeout(asT);await save()}
  await accRemember();
  try{if(rtChan){SB.removeChannel(rtChan);rtChan=null}}catch(_){}
  ABD_ME=null;art=null;canEdit=false;dirty=false;REMOTE_AT=null;
  try{["abd-user","ab-cache","ab-pending","ab-myid"].forEach(k=>localStorage.removeItem(k))}catch(_){}
  S=withLogos(null);RESUME=null;render();runSplash()}
function accHTML(){const l=accList();if(!l.length&&!MYID&&!follows().length)return "";
  const rows=l.filter(a=>!(a.id===MYID&&!FAM)&&!a.fam),fr=followRowsHTML("acc-r");
  const ini=a=>{const m=a.me||{};return esc((m.first||"?")[0])+esc((m.last||"?")[0])};
  return `<small class="acc-h">${rows.length||fr?"Cambia account":"Account"}</small><div class="acc-l">${fr}${rows.map(a=>`<button type="button" class="acc-r${a.id===MYID?" on":""}" data-acc="${esc(a.id)}"${a.id===MYID?' aria-current="true"':""}>
      <span class="pp-av">${ini(a)}</span><span class="acc-t"><b>${esc(accName(a))}</b><small>${a.fam?"Famiglia":"Mister"}${a.id===MYID?" · in uso":""}</small></span>
      ${a.id===MYID?'<svg class="acc-ok" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>':""}</button>`).join("")}
    <button type="button" class="acc-r acc-add" id="accAdd"><span class="pp-av">+</span><span class="acc-t"><b>Aggiungi account o ragazzo</b><small>Mister con codice, oppure segui un altro ragazzo</small></span></button>
    </div><div class="acc-sep"></div>`}
/* ---------- NOTIFICHE PUSH ---------- */
const VAPID_PUB="BFRg2lO8cS6fMA1UJeHzY6BEAtUIUdbKKSXl0gYz3vkWntiuWXeXixyGQyhZ8WZHrNIwgliZbU2hgA_w_auU3wk";
const pushOK=()=>"serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;
function b64u(s){const p="=".repeat((4-s.length%4)%4),b=atob((s+p).replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(b,c=>c.charCodeAt(0))}
async function pushSub(ask){
  if(!pushOK()||!SB||!MYID)return false;
  if(Notification.permission==="denied")return false;
  if(Notification.permission!=="granted"){if(!ask)return false;const r=await Notification.requestPermission();if(r!=="granted")return false}
  const reg=await navigator.serviceWorker.ready;let sub=await reg.pushManager.getSubscription();
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(VAPID_PUB)});
  const j=sub.toJSON();const {error}=await SB.from("ab_push").upsert({endpoint:j.endpoint,user_id:MYID,sub:j},{onConflict:"endpoint,user_id"});
  if(error)console.warn(error);return !error}
async function pushForget(){try{if(!pushOK()||!SB||!MYID)return;const reg=await navigator.serviceWorker.ready,sub=await reg.pushManager.getSubscription();
  if(sub)await SB.from("ab_push").delete().eq("endpoint",sub.endpoint).eq("user_id",MYID)}catch(_){}}
/* strumenti di prova: solo sull'account di Mattia */
/* backup completo, solo per l'account di Mattia: tutti i dati e i file delle cartelle private in uno zip */
let BK_RUN=false;
function loadJSZip(){return window.JSZip?Promise.resolve(window.JSZip):new Promise((ok,ko)=>{const sc=document.createElement("script");sc.src="https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js";sc.onload=()=>window.JSZip?ok(window.JSZip):ko(new Error("zip"));sc.onerror=()=>ko(new Error("zip"));document.head.appendChild(sc)})}
async function doBackup(btn){if(BK_RUN||!isOwnerAcc()||!SB)return;BK_RUN=true;const lab=btn&&btn.querySelector("span:last-child"),old=lab?lab.textContent:"",say=t=>{if(lab)lab.textContent=t};
  try{say("Preparo il backup…");const JSZip=await loadJSZip(),zip=new JSZip(),d=new Date(),stamp=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
    for(const t of ["app_state","app_public"]){const {data,error}=await SB.from(t).select("*");if(!error)zip.file(`dati/${t}.json`,JSON.stringify(data,null,1))}
    let n=0;const list=async(b,pre)=>{let out=[],off=0;for(;;){const {data,error}=await SB.storage.from(b).list(pre,{limit:1000,offset:off});if(error||!data)return out;for(const it of data){const p=(pre?pre+"/":"")+it.name;if(it.id==null)out=out.concat(await list(b,p));else out.push(p)}if(data.length<1000)return out;off+=1000}};
    for(const b of ["foto","convocazioni","schede"]){const fs=await list(b,"");for(const p of fs){const {data}=await SB.storage.from(b).download(p);if(data){zip.file(`file/${b}/${p}`,data);n++;say(`Scarico i file… ${n}`)}}}
    zip.file("LEGGIMI.txt","Backup di Alta Brianza Calcio del "+stamp+".\ndati/: tutti i dati dell'app (app_state) e la copia per le famiglie (app_public).\nfile/: foto, convocazioni e PDF delle schede.\n");
    say("Comprimo…");const blob=await zip.generateAsync({type:"blob",compression:"DEFLATE",compressionOptions:{level:6}}),name=`backup-alta-brianza-${stamp}.zip`;
    const f=new File([blob],name,{type:"application/zip"});
    if(navigator.canShare&&navigator.canShare({files:[f]})&&/iPhone|iPad|Android/i.test(navigator.userAgent)){try{await navigator.share({files:[f],title:name})}catch(_){}}
    else{const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
    toast(`Backup pronto: ${n} file e tutti i dati`)}
  catch(e){toast("Backup non riuscito: controlla la connessione e riprova")}
  finally{BK_RUN=false;say(old)}}
function isOwnerAcc(){if(FAM)return false;const a=accList().find(x=>x.id===MYID);return !!a&&a.email==="mattia.carbone@altabrianza.app"}
function pushState(){if(!pushOK())return "no";return Notification.permission}
/* manda la notifica tramite la funzione "notify" su Supabase; restituisce quanti dispositivi l'hanno ricevuta */
async function notifyTeam(title,body,tag,test,url){if(!SB)return {err:"no-db"};if(!navigator.onLine)return {err:"offline"};
  try{const {data,error}=await SB.functions.invoke("notify",{body:{title,body,tag,url:url||"./",test:!!test}});
    if(error){let st=error.context&&error.context.status,msg="";try{const j=await error.context.json();msg=j.error||j.message||""}catch(_){}
      console.warn("notify",st,msg,error);return {err:st?`${st}${msg?" · "+msg:""}`:(error.message||"errore")}}
    return data||{sent:0,of:0}}catch(x){console.warn(x);return {err:String(x&&x.message||x)}}}
function notifyMsg(r){if(!r||r.err){const e=r&&r.err||"";
    if(/^404/.test(e))return "notifica non inviata: la funzione notify non è stata trovata su Supabase";
    if(/^401/.test(e))return "notifica non inviata: spegni \"Verify JWT\" nella funzione notify";
    if(/VAPID|private/i.test(e))return "notifica non inviata: manca la chiave VAPID_PRIVATE_KEY";
    return "notifica non inviata ("+e+")"}
  if(!r.of)return "nessun altro dispositivo ha le notifiche attive";
  return `notifica inviata a ${r.sent} dispositiv${r.sent===1?"o":"i"}${r.sent<r.of?` su ${r.of}`:""}`}
/* ---------- GENITORI E GIOCATORI SENZA ACCOUNT: si "segue" un ragazzo ----------
   Ogni annata ha un solo accesso famiglie protetto dal codice squadra; poi ognuno sceglie il proprio ragazzo.
   Il ragazzo scelto resta solo su questo telefono, e dal menu se ne possono seguire altri. */
const TEAMS=[{k:"u12",cat:"Esordienti U12",season:"2026/27",born:"2015",email:"u12"+FAM_DOM}];
const teamOf=k=>TEAMS.find(t=>t.k===k);
const isTeamEmail=e=>TEAMS.some(t=>t.email===String(e||""));
const jget=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||"null")??d}catch(_){return d}};
const jset=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(_){}};
function famSess(k){return (jget("ab-famsess",{})||{})[k]||null}
function famSessSet(k,s){const m=jget("ab-famsess",{})||{};if(s)m[k]={access_token:s.access_token,refresh_token:s.refresh_token};else delete m[k];jset("ab-famsess",m)}
function follows(){return jget("ab-follows",[])||[]}
function followsSet(l){jset("ab-follows",l)}
/* il ragazzo demo non esiste più: si toglie da chi lo seguiva */
(()=>{const l=jget("ab-follows",[])||[];if(l.some(f=>f.pid==="_demo"))jset("ab-follows",l.filter(f=>f.pid!=="_demo"));
  const c=jget("ab-follow-cur",null);if(c&&c.pid==="_demo")jset("ab-follow-cur",null)})();
let CUR_F=jget("ab-follow-cur",null); /* {team,pid} del ragazzo seguito ora, oppure null */
function setCurF(f){CUR_F=f;jset("ab-follow-cur",f)}
/* gol del ragazzo seguito: solo i suoi, chiesti al database uno per volta */
let KID_GOALS={pid:null,list:null};
let kgBusy=null;
async function loadKidGoals(pid){if(!SB||!pid||pid==="_demo"||kgBusy===pid)return;kgBusy=pid;
  try{const {data,error}=await SB.rpc("ab_kid_goals",{pid});if(error)throw error;const same=KID_GOALS.pid===pid&&JSON.stringify(KID_GOALS.list)===JSON.stringify(data||[]);KID_GOALS={pid,list:data||[]};if(!same)kgPaint()}
  catch(x){console.warn("ab_kid_goals",x);if(KID_GOALS.pid!==pid||!KID_GOALS.list){KID_GOALS={pid,list:[],err:true};kgPaint()}}
  finally{kgBusy=null}}
/* aggiorna solo il riquadro dei gol (niente ridisegno della pagina, che rifarebbe l'animazione di entrata) */
let KG_P=null;function kgPaint(){if(tab!=="giocatore"&&tab!=="rosa")return;const box=document.querySelector("main .rep-goals.kg");if(box&&KG_P){const t=document.createElement("div");t.innerHTML=kidGoalsHTML(KG_P,false);const n=t.firstElementChild;if(n){n.classList.add("kg-in");box.replaceWith(n)}}else if(tab==="giocatore")render()}
function kidGoalsHTML(p,sample){if(!sample)KG_P=p;
  let list=sample?[{e:null,n:2,demo:"Arcellasco"},{e:null,n:1,demo:"Legnano"}]:null;
  if(!sample){if(KID_GOALS.pid!==p.id||!KID_GOALS.list){setTimeout(()=>loadKidGoals(p.id),0);return `<div class="card gk-box rep-goals kg"><div class="rg-h"><small>Gol stagione</small><span class="spin" aria-hidden="true"></span></div></div>`}
    list=KID_GOALS.list.map(g=>({e:S.events.find(x=>x.id===g.id),n:g.n})).filter(g=>g.e).sort((a,b)=>a.e.date.localeCompare(b.e.date))}
  const tot=list.reduce((a,g)=>a+(+g.n||0),0);
  return `<div class="card gk-box rep-goals kg"><div class="rg-h"><small>Gol stagione</small><b>${tot}</b></div>
    ${list.length?`<div class="rg-list">${list.map(g=>{if(g.demo)return `<div><span>vs ${esc(g.demo)}</span><span class="rg-d">esempio</span><b>${g.n}</b></div>`;const e=g.e,d=pd(e.date);
      return `<div><span>${crestImg(e.opponent,false,"sm")}vs ${esc(e.opponent)}</span><span class="rg-d">${d.getDate()} ${MESI[d.getMonth()].slice(0,3)}</span><b>${g.n}</b></div>`}).join("")}</div>`:'<div class="ev-sub">Ancora nessun gol in partita.</div>'}</div>`}
const DEMO_KID={id:"_demo",name:"Ragazzo Demo",num:10,role:"Centrocampista",role2:"Attaccante",pos1:["CC"],pos2:["TRQ"]};
function followKid(){if(!CUR_F)return null;if(CUR_F.pid==="_demo")return Object.assign({_sample:true,_demo:true},DEMO_KID);
  return S.players.find(p=>p.id===CUR_F.pid)||follows().find(f=>f.pid===CUR_F.pid&&f.team===CUR_F.team)?.kid||null}
function ownerOnDevice(){return accList().some(a=>a.email==="mattia.carbone@altabrianza.app")}
/* collega il telefono all'accesso famiglie dell'annata (con il codice squadra solo la prima volta) */
async function famEnsure(team,code){
  if(!SB)throw {msg:"App non ancora collegata al database."};
  const {data}=await SB.auth.getSession();if(data&&data.session&&data.session.user&&data.session.user.email===team.email)return data.session;
  if(!code){const fs=famSess(team.k);if(fs){const r=await SB.auth.setSession(fs);if(!r.error&&r.data&&r.data.session){famSessSet(team.k,r.data.session);return r.data.session}famSessSet(team.k,null)}return null}
  const r=await SB.auth.signInWithPassword({email:team.email,password:String(code).trim().toLowerCase()});
  if(r.error){const net=!navigator.onLine||/fetch|network/i.test(r.error.message||"");throw {msg:net?"Nessuna connessione: riprova quando sei online.":"Codice squadra non corretto."}}
  famSessSet(team.k,r.data.session);return r.data.session}
async function teamPlayers(){const {data,error}=await SB.from("app_public").select("data").eq("id","main").maybeSingle();if(error)throw error;
  return ((data&&data.data&&data.data.players)||[]).slice()}
/* entra seguendo un ragazzo: la sessione famiglie deve essere già attiva */
async function followEnter(team,kid,sess){
  const changed=MYID!==sess.user.id;
  try{if(rtChan){SB.removeChannel(rtChan);rtChan=null}}catch(_){}
  MYID=sess.user.id;setFam(true);setCurF({team:team.k,pid:kid.id});
  const l=follows().filter(f=>!(f.team===team.k&&f.pid===kid.id));l.unshift({team:team.k,pid:kid.id,kid:{id:kid.id,name:kid.name,num:kid.num,photo:kid.photo||null}});followsSet(l);
  const sp=String(kid.name||"").trim(),i=sp.indexOf(" ");ABD_ME={first:i<0?sp:sp.slice(0,i),last:i<0?"":sp.slice(i+1),follow:true};
  try{localStorage.setItem("ab-myid",MYID);localStorage.setItem("abd-user",JSON.stringify(ABD_ME))}catch(_){}
  if(changed){try{["ab-cache","ab-pending"].forEach(k=>localStorage.removeItem(k))}catch(_){}S=withLogos(null);REMOTE_AT=null;pendingRemote=null}
  dirty=false;MYKID=null;kidLoaded=true;KID_GOALS={pid:null,list:null};famSessSet(team.k,sess);
  onLogged();if(changed)await loadData(true).catch(()=>{});
  anim="";render();window.scrollTo(0,0)}
/* dal menu: passa a un altro ragazzo seguito */
async function followSwitch(f,leaving){
  if(accBusy)return false;const team=teamOf(f.team);if(!team)return false;
  if(CUR_F&&CUR_F.team===f.team&&CUR_F.pid===f.pid&&FAM&&!leaving)return true;
  accBusy=true;const veil=accVeil({fam:true,me:{first:(f.kid.name||"?").split(" ")[0],last:(f.kid.name||"").split(" ").slice(1).join(" ")||"?"},email:""},leaving,f.kid.name);let ok=false;
  try{
    if(!FAM&&art&&canEdit&&(dirty||isPending())){clearTimeout(asT);const s=await save();if(!s){toast("Modifiche non ancora salvate: riprova tra poco");return false}}
    if(!FAM)await accRemember();
    const sess=await famEnsure(team).catch(()=>null);
    if(!sess){toast("Serve di nuovo il codice squadra");setTimeout(()=>accAdd("fam"),400);return false}
    const kid=f.pid==="_demo"?DEMO_KID:(f.kid||{id:f.pid});
    await followEnter(team,kid,sess);ok=true;return true}
  finally{accBusy=false;if(veil)veil.done(ok)}}
function followRowsHTML(cls){const cur=CUR_F&&FAM?CUR_F:null;
  return follows().filter(f=>!(cur&&cur.team===f.team&&cur.pid===f.pid)).map(f=>{const t=teamOf(f.team)||{cat:""},k=f.kid||{};
    return `<button type="button" class="${cls}" data-fol="${esc(f.team)}|${esc(f.pid)}">${photoBox(k,"pp-av fol-av")}<span class="acc-t"><b>${esc(k.name||"Ragazzo")}</b><small>Segui · ${esc(t.cat)}</small></span></button>`}).join("")}
function bindFollowRows(root,after){(root||document).querySelectorAll("[data-fol]").forEach(b=>b.onclick=async e=>{e.preventDefault();e.stopPropagation();
  const [t,p]=b.dataset.fol.split("|");const f=follows().find(x=>x.team===t&&x.pid===p);if(!f)return;b.classList.add("busy");
  if(after)after();const ok=await followSwitch(f);b.classList.remove("busy");if(ok&&root&&root.dataset&&root.dataset.onok)root.dataset.onok=""})}
/* ---------- DATABASE ---------- */
let REMOTE_AT=null, pendingRemote=null, rtChan=null;
function cacheS(){try{localStorage.setItem("ab-cache",JSON.stringify(stripLogos(S)))}catch(_){}}
/* modifiche fatte senza connessione: restano sul telefono e partono appena torna la rete, anche dopo aver chiuso l'app */
function setPending(on){try{on?localStorage.setItem("ab-pending","1"):localStorage.removeItem("ab-pending")}catch(_){}}
function isPending(){try{return localStorage.getItem("ab-pending")==="1"}catch(_){return false}}
function idleUI(){const a=document.activeElement;return !dirty&&!saving&&!document.getElementById("sheetbg")&&!document.getElementById("mOpen")&&!document.getElementById("cvOpen")&&!document.getElementById("trOpen")&&!document.getElementById("rpOpen")&&!tEdit&&!(a&&a.matches&&a.matches("input,textarea,select"))}
async function loadData(force){
  if(!SB||!MYID)return;
  const {data,error}=await SB.from(FAM?"app_public":"app_state").select("data,updated_at").eq("id","main").maybeSingle();
  if(error)throw error;if(data)applyRemote(data,force);runFixes()}
/* correzioni una tantum sui dati condivisi */
function runFixes(){if(!canEdit||isPending()||dirty)return;
  if(!S.fix10nov){const t=S.events.find(e=>e.type!=="partita"&&e.date==="2026-11-10");if(t)delete t.att;S.fix10nov=1;dirty=true;
    if(!document.querySelector(".splash")){const y=window.scrollY;anim="";render();window.scrollTo(0,y)}save()}}
function applyRemote(row,force){
  if(!row||!row.data)return;
  if(isPending())return; /* prima si inviano le modifiche fatte offline */
  if(REMOTE_AT&&row.updated_at&&row.updated_at<=REMOTE_AT)return;
  if(!force&&!idleUI()){pendingRemote=row;return}
  pendingRemote=null;REMOTE_AT=row.updated_at||REMOTE_AT;
  if(JSON.stringify(stripLogos(withLogos(row.data)))===JSON.stringify(stripLogos(S)))return; /* niente di nuovo: nessun ridisegno */
  S=withLogos(row.data);cacheS();
  if(document.querySelector(".splash"))return; /* sotto l'intro: si vede già aggiornato all'apertura */
  anim="a-soft";const y=window.scrollY;render();window.scrollTo(0,y);anim=""}
setInterval(()=>{if(pendingRemote&&idleUI())applyRemote(pendingRemote)},1500);
function subscribe(){
  if(!SB||rtChan)return;
  try{rtChan=SB.channel("ab-state").on("postgres_changes",{event:"UPDATE",schema:"public",table:FAM?"app_public":"app_state",filter:"id=eq.main"},p=>{
    const n=p&&p.new;if(n&&(FAM||n.updated_by!==MYID))applyRemote(n)}).subscribe()}catch(_){}}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&MYID)loadData().catch(()=>{})});
addEventListener("online",async()=>{if(!MYID||!SB)return;
  try{const {data}=await SB.auth.getSession();if(!(data&&data.session)){/* sessione da rinnovare: riprova tra poco */return}}catch(_){return}
  subscribe();if((dirty||isPending())&&!saving){dirty=true;save().then(ok=>{if(ok)loadData().catch(()=>{})})}else loadData().catch(()=>{})});
let RESUME=null;try{const u=JSON.parse(sessionStorage.getItem("ab-upd")||"null");sessionStorage.removeItem("ab-upd");if(u&&Date.now()-u.t<60000)RESUME=u}catch(_){}
let tab=RESUME&&ORDER.includes(RESUME.tab)?RESUME.tab:ORDER.includes(location.hash.slice(1))?location.hash.slice(1):"squadra";
const now=new Date(); const todayISO=iso(now);
let calY=now.getFullYear(), calM=now.getMonth(), selDay=todayISO;
const $=s=>document.querySelector(s);
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function iso(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function pd(s){const [y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d)}
function uid(){return "x"+Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
/* classifica: la riga della nostra squadra si aggiorna da sola quando si inserisce, cambia o toglie un risultato.
   Si applica solo la differenza rispetto a prima (i risultati già presenti sono già contati nella classifica). */
function stUpdate(e,ogf,oga){if(!e||e.type!=="partita"||/amichevol|torneo/i.test(e.note||""))return;
  const row=(S.standings||[]).find(r=>r.team===S.team);if(!row)return;
  const c=(gf,ga)=>gf==null||ga==null||gf===""||ga===""?null:{v:+gf>+ga?1:0,n:+gf===+ga?1:0,p:+gf<+ga?1:0,gf:+gf,gs:+ga};
  const o=c(ogf,oga),nw=c(e.gf,e.ga);if(!o&&!nw)return;
  ["v","n","p","gf","gs"].forEach(k=>{row[k]=Math.max(0,(+row[k]||0)-(o?o[k]:0)+(nw?nw[k]:0))})}
function played(e){return e.type==="partita"&&e.gf!=null&&e.ga!=null&&e.gf!==""&&e.ga!==""}
/* il giorno della partita, dall'ora del ritrovo, si possono già inserire risultato e marcatori */
/* dall'orario del calcio d'inizio, toccando la partita si apre direttamente la schermata dei risultati */
function matchStarted(e){if(!e||e.type!=="partita"||e.date!==todayISO||!e.time)return false;const n=new Date(),t=String(n.getHours()).padStart(2,"0")+":"+String(n.getMinutes()).padStart(2,"0");return t>=String(e.time).slice(0,5)}
function matchLive(e){if(!e||e.type!=="partita"||e.date!==todayISO)return false;const n=new Date(),t=String(n.getHours()).padStart(2,"0")+":"+String(n.getMinutes()).padStart(2,"0");return t>=(ritrovo(e)||"00:00")}
function res(e){return e.gf>e.ga?"V":e.gf<e.ga?"P":"N"}
function sorted(){return [...S.events].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))}
function matchTitle(e){const me=S.short||S.team;return e.home?`${me} – ${e.opponent}`:`${e.opponent} – ${me}`}
function evTitle(e){return e.type==="partita"?matchTitle(e):"Allenamento"}
function dayLabel(s){const d=pd(s);return `${GG[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()]}`}
/* stemma di una squadra: nome esatto, altrimenti un nome che lo contiene (es. "AC Legnano" -> "Legnano") */
const lnorm=x=>String(x||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
function logoOf(name){const L=S.logos||{};if(L[name])return L[name];const n=lnorm(name);if(!n)return;
  let best=null;for(const k in L){const m=lnorm(k);if(m&&(n.includes(m)||m.includes(n))&&(!best||m.length>lnorm(best).length))best=k}return best?L[best]:undefined}
function crestImg(name,us,cls=""){const L=S.logos||{};const src=us?(L[S.team]||LOGO):logoOf(name);
  return `<span class="cchip ${cls}">${src?`<img src="${src}" alt="">`:`<b>${esc((name||"?").split(/\s+/).map(w=>w[0]).join("").slice(0,2).toUpperCase())}</b>`}</span>`}
function teamsRow(e){
  const me=S.short||S.team;
  const H=e.home?{n:me,us:1}:{n:e.opponent}, A=e.home?{n:e.opponent}:{n:me,us:1};
  const side=t=>`<div class="m-team ${t.us?"us":""}">${crestImg(t.n,t.us)}<span>${esc(t.n)}</span></div>`;
  const mid=played(e)?`<span class="m-score">${e.home?e.gf:e.ga}–${e.home?e.ga:e.gf}</span><span class="res ${res(e)}">${res(e)}</span>`:`<span class="vs">VS</span><span class="m-time">${esc(e.time)}</span>`;
  return `<div class="m-teams">${side(H)}<div class="m-mid">${mid}</div>${side(A)}</div>`;
}
function matchRow(e){
  const d=pd(e.date), nowT=new Date().toTimeString().slice(0,5);
  const isPast=!played(e)&&e.date<todayISO; /* una partita di oggi resta "da giocare" fino a fine giornata */
  const done=played(e)||isPast;
  const st=played(e)?res(e):isPast?"todo":"next";
  const days=Math.round((pd(e.date)-pd(todayISO))/864e5);
  const GGL=["Domenica","Lunedì","Martedì","Mercoledì","Giovedì","Venerdì","Sabato"];
  const stat=st==="V"?"Vittoria":st==="N"?"Pareggio":st==="P"?"Sconfitta":st==="todo"?"Da inserire":days===0?"Oggi":days===1?"Domani":`Tra ${days} giorni`;
  const giornata=e.note&&/^Giornata/.test(e.note)?e.note:"";
  const ag=Object.entries(e.scorers||{}).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]);
  const wm=logoOf(e.opponent);
  const BALL='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 7.5l3.8 2.8-1.4 4.5H9.6l-1.4-4.5z" fill="currentColor" fill-opacity=".25"/></svg>';
  const PIN='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
  const foot=FAM&&!FAM_STATS?(st==="todo"?`<div class="mc-foot todo">Risultato non ancora inserito</div>`:!played(e)&&e.date>=todayISO&&kidConv(e)?`<div class="mc-foot kf">${kidConvHTML(e,"in")}</div>`:""):ag.length?`<div class="mc-foot goals"><span class="mc-ic">${BALL}</span><ul class="glist inline">${ag.map(([id,n])=>`<li>${scorerHTML(id)}${n>1?` <em>(x${n})</em>`:""}</li>`).join("")}</ul></div>`
    :st==="todo"?`<div class="mc-foot todo">${canEdit?"Tocca per inserire risultato e marcatori":"Risultato non ancora inserito"}</div>`
    :e.place?`<div class="mc-foot"><span class="mc-ic">${PIN}</span><span>${esc(e.place)}</span></div>`:"";
  return `<button class="mrow mcard st-${st}" ${done?`data-match="${e.id}"`:`data-open="${e.id}"`}>
    ${wm?`<span class="mc-wm" style="background-image:url('${wm}')" aria-hidden="true"></span>`:""}
    <div class="mc-head">
      <div class="mc-date"><b>${d.getDate()}</b><span>${MESI[d.getMonth()].slice(0,3)}</span></div>
      <div class="mc-meta">${giornata?`<span class="mc-g">${esc(giornata)}</span>`:""}<span class="mc-when">${GGL[d.getDay()]} · ${e.home?"In casa":"Trasferta"}</span></div>
      <span class="mstat s-${st}">${stat}</span>
    </div>
    ${teamsRow(e)}
    ${foot}
  </button>`;
}
function monthList(arr,emptyHTML){
  if(!arr.length)return emptyHTML;let last="",out="";
  arr.forEach(e=>{const d=pd(e.date),k=MESI[d.getMonth()]+" "+d.getFullYear();
    if(k!==last){out+=`<div class="mmonth"><span>${k}</span></div>`;last=k}out+=evRow(e)});
  return out;
}
/* ---------- ALLENAMENTI: presenze e RPE ---------- */
const RPEC=v=>v==null?"var(--muted)":`hsl(${Math.round(130-(v-1)*13.3)} 70% ${v>=8?46:42}%)`;
const RPEL=["","Riposo","Molto facile","Facile","Moderato","Un po' duro","Duro","Molto duro","Durissimo","Quasi al massimo","Massimo"];
/* ordine alfabetico per cognome (Salah Eddin resta sopra Marconcini) */
const surKey=n=>{n=String(n||"");if(/salah eddin/i.test(n))return "machal";const i=n.indexOf(" ");return (i<0?n:n.slice(i+1)+" "+n.slice(0,i)).toLowerCase()};
const bySur=(a,b)=>surKey(a.name).localeCompare(surKey(b.name),"it");
function attOf(e){return e.att||{}}
/* di default tutti presenti: si toglie la spunta solo a chi manca */
function attRec(e,pid){const a=e.att;if(!a||!Object.keys(a).length)return {in:true,rpe:null};return a[pid]||{in:true,rpe:null}}
function attStats(e){const ids=S.players.map(p=>p.id),recs=ids.map(id=>attRec(e,id)),pres=recs.filter(r=>r.in),rp=pres.map(r=>r.rpe).filter(v=>v!=null);
  return {done:trDone(e),pres:pres.length,tot:ids.length,rpe:rp.length?rp.reduce((x,y)=>x+y,0)/rp.length:null,nrpe:rp.length}}
/* i 20 allenamenti fatti prima dell'app contano come presenze */
function playerAtt(pid){let tot=+(S.allenBase??20)||0,pres=tot,sum=0,n=0;S.events.filter(e=>e.type!=="partita"&&(trDone(e)||(e.att&&Object.keys(e.att).length))).forEach(e=>{tot++;const r=attRec(e,pid);if(r.in){pres++;if(r.rpe!=null){sum+=r.rpe;n++}}});
  return {tot,pres,rpe:n?sum/n:null}}
function trDone(e){const nowT=new Date().toTimeString().slice(0,5);return e.date<todayISO||(e.date===todayISO&&(e.end||e.time)<=nowT)}
const CLK='<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
function allRow(e){const d=pd(e.date),st=attStats(e),fut=!trDone(e),pct=st.tot?st.pres/st.tot:0,R=15,C=2*Math.PI*R;
  return `<button class="arow ${fut?"fut":""} ${st.done&&st.nrpe?"ok":st.done?"todo":""}" data-att="${e.id}">
    <span class="ar-d"><small>${GG[d.getDay()]}</small><b>${d.getDate()}</b><em>${MESI[d.getMonth()].slice(0,3)}</em>${st.done&&st.nrpe?'<i class="ar-ok" aria-hidden="true"><svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></i>':""}</span>
    <span class="ar-m"><b>Allenamento</b><small>${CLK}${esc(e.time)}${e.end?"–"+esc(e.end):""}${e.place?" · "+esc(e.place):""}</small>
      ${st.done?(st.rpe==null?`<span class="ar-tag todo">RPE da inserire</span>`:""):`<span class="ar-tag">In programma</span>`}</span>
    ${st.done?`<span class="ar-stats"><span class="ar-st" style="--c:${PCTC(pct)}"><b>${st.pres}<i>/${st.tot}</i></b><small>Presenti</small></span><span class="ar-st" style="--c:${RPEC(st.rpe==null?null:Math.round(st.rpe))}"><b>${st.rpe==null?"–":st.rpe.toFixed(1)}</b><small>RPE</small></span></span>`
      :`<span class="ar-go" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></span>`}
  </button>`}
function vAllen(){
  const tr=sorted().filter(e=>e.type!=="partita");
  const past=tr.filter(trDone).reverse(), next=tr.filter(e=>!trDone(e)).slice(0,3);
  const base=+(S.allenBase??20)||0, fatti=base+past.length;
  let sum=0,n=0;tr.forEach(e=>Object.values(e.att||{}).forEach(r=>{if(r&&r.in&&r.rpe!=null){sum+=r.rpe;n++}}));const avgR=n?sum/n:null;
  const months=arr=>{let last="",out="";arr.forEach(e=>{const d=pd(e.date),k=MESI[d.getMonth()]+" "+d.getFullYear();if(k!==last){out+=`<div class="mmonth"><span>${k}</span></div>`;last=k}out+=allRow(e)});return out};
  return `<section><h2>Allenamenti</h2>
    <div class="a-hero">
      <div class="a-big"><b>${fatti}</b><span>Allenamenti fatti</span></div>
      <div class="a-big" style="--c:${RPEC(avgR==null?null:Math.round(avgR))}"><b class="rpe">${avgR==null?"–":avgR.toFixed(1)}</b><span>RPE medio stagione</span>${avgR!=null?`<i class="a-bar"><i style="width:${avgR*10}%"></i></i>`:""}</div>
    </div>${canEdit&&!FAM?`<button type="button" class="dr-archbtn" id="drArch"><span class="dab-ic">${drFolderSVG("#5b8cff",(S.drills||[]).length)}</span><span><em>Il metodo della squadra</em><b>Archivio esercizi</b><small>${(S.drills||[]).length?`${S.drills.length} ${S.drills.length>1?"esercizi":"esercizio"} · condiviso tra i mister`:"Crea e condividi gli esercizi con i mister"}</small></span><i>›</i></button><button type="button" class="dr-archbtn te-btn" id="testArch"><span class="dab-ic">${drFolderSVG("#f0a81c",(S.testArch||[]).length)}</span><span><em>Misura i progressi</em><b>Archivio test</b><small>${(S.testArch||[]).length?`${S.testArch.length} test · condiviso tra i mister`:"Disegna i test e scrivi i risultati dei ragazzi"}</small></span><i>›</i></button>`:""}</section>
  <div class="pres-wrap">${presSection()}</div>
  ${next.length?`<section><h2>Prossimi</h2><div class="mlist">${next.map(allRow).join("")}</div></section>`:""}
  <section><h2>Svolti</h2><div class="mlist">${past.length?months(past):'<div class="card empty">Gli allenamenti svolti compariranno qui: toccali per segnare presenze e RPE.</div>'}</div></section>`;
}
/* schermo largo: colonna di destra con l'andamento dell'RPE e le presenze di tutti, nell'ordine della Rosa */
function allSide(){if(FAM)return "";
  const done=sorted().filter(e=>e.type!=="partita"&&trDone(e)).slice(-8);
  const bars=done.map(e=>{const st=attStats(e),d=pd(e.date);return {r:st.rpe,l:`${d.getDate()}/${d.getMonth()+1}`,id:e.id}});
  const ord=ROLES.flatMap(r=>S.players.filter(p=>p.role===r).sort((a,b)=>a.num-b.num));
  const rows=ord.map(p=>{const a=playerAtt(p.id);return {p,a,pct:a.tot?a.pres/a.tot:null}});
  let h="";
  if(bars.length)h+=`<div class="card"><h4>RPE · ultimi ${bars.length} allenamenti</h4><div class="as-bars">${bars.map(x=>`<button type="button" data-open="${esc(x.id)}" aria-label="Allenamento del ${x.l}, RPE ${x.r==null?"non inserito":x.r.toFixed(1)}"><b style="color:${RPEC(x.r==null?null:Math.round(x.r))}">${x.r==null?"–":x.r.toFixed(1)}</b><u style="height:${x.r==null?6:Math.max(10,x.r*10)}%;background:${x.r==null?"var(--glass-line)":RPEC(Math.round(x.r))}"></u><small>${x.l}</small></button>`).join("")}</div></div>`;
  if(rows.length)h+=`<div class="card"><h4>Presenze giocatori <span>${rows.length}</span></h4><div class="as-list">${rows.map(r=>`<div class="as-row" style="--rc:${RCOL[r.p.role]}"><i></i><span>${nameHTML(r.p.name)}</span><em>${r.a.pres}/${r.a.tot}</em><b style="color:${PCTC(r.pct)}">${r.pct==null?"–":Math.round(r.pct*100)+"%"}</b></div>`).join("")}</div></div>`;
  return h?`<aside class="hside" style="grid-row:1 / span 14" aria-label="Riepilogo allenamenti">${h}</aside>`:""}
let presOpen=false;
const PCTC=v=>v==null?"var(--muted)":`hsl(${Math.round(Math.max(0,Math.min(1,(v-.7)/.3))*125)} 68% 44%)`; /* 100% verde, 85% giallo, 70% o meno rosso */
function presSection(){
  const rows=S.players.map(p=>{const a=playerAtt(p.id);return {p,tot:a.tot,pres:a.pres,ass:a.tot-a.pres,pct:a.tot?a.pres/a.tot:null}})
    .sort((x,y)=>(y.pct??-1)-(x.pct??-1)||x.ass-y.ass||bySur(x.p,y.p));
  if(!rows.length)return "";
  const ini=n=>{const w=n.trim().split(/\s+/);return (w[0][0]+(w[1]?w[1][0]:"")).toUpperCase()};
  const row=(r,i)=>`<div class="pr-row" style="--c:${PCTC(r.pct)};--rc:${RCOL[r.p.role]}">
      <span class="pr-mid"><span class="pr-nm">${nameHTML(r.p.name)}</span></span>
      <span class="pr-r"><b class="pr-pct">${r.pct==null?"–":Math.round(r.pct*100)+"%"}</b><span class="pr-ass ${r.ass?"":"zero"}">${r.ass?`${r.ass} ${r.ass===1?"assenza":"assenze"}`:"mai assente"}</span></span></div>`;
  const top=rows.slice(0,3),rest=rows.slice(3);
  return `<section><h2>Presenze giocatori</h2>
    <div class="card prs ${presOpen?"open":""}">
      <div class="pr-list">${top.map((r,i)=>row(r,i)).join("")}</div>
      ${rest.length?`<div class="pr-more"><div class="pr-in"><div class="pr-list">${rest.map((r,i)=>row(r,i+3)).join("")}</div></div></div>
      <button class="pr-tog" id="prTog" aria-expanded="${presOpen}"><span>${presOpen?"Mostra meno":`Mostra tutti (${rows.length})`}</span><i class="pr-chev"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></i></button>`:""}
    </div></section>`;
}
function bindPres(){const t=$("#prTog");if(!t)return;
  t.onclick=()=>{const card=t.closest(".prs"),more=card.querySelector(".pr-more");
    const label=()=>{t.setAttribute("aria-expanded",presOpen);t.querySelector("span").textContent=presOpen?"Mostra meno":`Mostra tutti (${S.players.length})`};
    if(!presOpen){presOpen=true;card.classList.add("open");label();return}
    /* chiusura leggera per il telefono: le righe sfumano, poi la tendina si chiude in un colpo
       e quello che c'è sotto risale scivolando (solo movimento, niente ricalcoli a ogni fotogramma) */
    presOpen=false;label();
    const red=reducedM();if(red){card.classList.remove("open");return}
    /* se l'inizio della tendina è fuori schermo, prima si risale dolcemente fin lì */
    const top=card.getBoundingClientRect().top,off=top-90,wait=off<0?Math.min(520,220+Math.abs(off)*.4):0;
    if(off<0)window.scrollBy({top:off,behavior:"smooth"});
    setTimeout(()=>card.classList.add("closing"),Math.max(0,wait-170));
    setTimeout(()=>{const h=more.offsetHeight;card.classList.add("snap");card.classList.remove("open");
      const sec=card.closest("section"),movers=[t,...(()=>{const a=[];let n=sec.nextElementSibling;while(n){a.push(n);n=n.nextElementSibling}return a})()];
      movers.forEach(el=>el.animate([{transform:`translateY(${h}px)`},{transform:"none"}],{duration:420,easing:"cubic-bezier(.22,1,.36,1)"}));
      requestAnimationFrame(()=>card.classList.remove("snap","closing"))},Math.max(170,wait))}}
function openAtt(id,onClose){
  const e=S.events.find(x=>x.id===id);if(!e)return;
  const fresh=!e.att||!Object.keys(e.att).length;
  const work=Object.fromEntries(S.players.map(p=>[p.id,{...attRec(e,p.id)}]));
  let changed=false, openP=null;
  const srt=bySur;
  const d=pd(e.date);
  const head=()=>{const ids=S.players.map(p=>p.id),pres=ids.filter(i=>work[i]&&work[i].in),rp=pres.map(i=>work[i].rpe).filter(v=>v!=null),m=rp.length?rp.reduce((x,y)=>x+y,0)/rp.length:null;
    return `<div class="at-sum"><div><b>${pres.length}<i>/${ids.length}</i></b><small>Presenti</small></div><div><b style="color:${RPEC(m==null?null:Math.round(m))}">${m==null?"–":m.toFixed(1)}</b><small>RPE medio</small></div><div><b>${rp.length}<i>/${pres.length}</i></b><small>RPE inseriti</small></div></div>`};
  const badge=r=>r&&r.in?(r.rpe!=null?`<span class="at-rb" style="--c:${RPEC(r.rpe)}"><small>RPE</small>${r.rpe}</span>`:'<span class="at-rb empty"><small>RPE</small>+</span>'):'<span class="at-rb off">Assente</span>';
  const row=p=>{const r=work[p.id]||{in:false};
    return `<div class="at-row ${r.in?"on":""}" data-pr="${p.id}" style="--rc:${RCOL[p.role]};--sc:${r.in?(r.rpe!=null?RPEC(r.rpe):"var(--win)"):"var(--loss)"}">
      <div class="at-line"><button class="at-ck" data-tg="${p.id}" ${canEdit?"":"disabled"} aria-pressed="${!!r.in}" aria-label="Presente"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>
        <button class="at-who" data-op="${p.id}" ${canEdit?"":"disabled"}><span class="at-nm">${nameHTML(p.name)}</span>${badge(r)}</button></div>
      <div class="at-pick" aria-hidden="true"><div class="at-rpe">${[1,2,3,4,5,6,7,8,9,10].map(v=>`<button data-rp="${p.id}:${v}" class="${r.rpe===v?"on":""}" style="--c:${RPEC(v)};--i:${v-1}" tabindex="-1" aria-label="RPE ${v}">${v}</button>`).join("")}</div><button class="at-pk-x" data-pkx="${p.id}" tabindex="-1" aria-label="Chiudi">×</button></div>
    </div>`};
  sheet(`<button class="sheet-x" id="atX" aria-label="Chiudi">×</button>
    <h3>Allenamento · ${GG[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()]}</h3>
    <p class="ev-sub" style="margin:-4px 0 6px">Tutti presenti di default: togli la spunta a chi mancava. Tocca un nome per il suo RPE.</p>
    <div id="atHead">${head()}</div>
    <div class="at-list">${S.players.slice().sort(srt).map(row).join("")}</div>
    <p class="at-leg"><b>RPE</b> 1 riposo · 3 facile · 5 un po' duro · 7 molto duro · 10 massimo</p>
    <div class="sheet-actions">${canEdit&&!fresh?'<button class="btn" id="atReset">Ripristina</button>':"<span></span>"}<button class="btn primary" id="atOk">Fatto</button></div>`,bg=>{
    const q=x=>bg.querySelector(x);
    if($("#trOpen"))bg.style.zIndex=50; /* sopra la schermata dell'allenamento */
    const back=()=>{const y=window.scrollY;anim="";render();window.scrollTo(0,y);onClose&&onClose()};
    const upd=()=>{q("#atHead").innerHTML=head()};
    const red=reducedM();
    const setBadge=(id,pop=true)=>{const rw=work[id]||{};const el0=bg.querySelector(`[data-pr="${id}"]`);if(el0)el0.style.setProperty("--sc",rw.in?(rw.rpe!=null?RPEC(rw.rpe):"var(--win)"):"var(--loss)");const b=bg.querySelector(`[data-op="${id}"] .at-rb`);const t=document.createElement("span");t.innerHTML=badge(work[id]);const nb=t.firstChild;b.replaceWith(nb);
      if(pop&&!red&&nb.animate)nb.animate([{transform:"scale(.6)",opacity:0},{transform:"scale(1.08)",opacity:1,offset:.6},{transform:"scale(1)"}],{duration:420,easing:"cubic-bezier(.22,1,.36,1)"});return nb};
    /* la tendina dei numeri si apre e chiude con una transizione CSS (fluida anche su iPhone) */
    /* i numeri compaiono sopra la targhetta stessa: niente cambi di altezza, quindi fluido anche con tanti giocatori */
    /* i numeri escono sotto il nome: la riga si allunga in un colpo e le righe sotto scivolano
       con il solo spostamento (niente ricalcoli a ogni fotogramma, quindi fluido su iPhone) */
    const setP=(id,open)=>{const el=bg.querySelector(`[data-pr="${id}"]`);if(!el||el.classList.contains("open")===open)return;
      el.classList.toggle("open",open);clearTimeout(el._ct);
      if(open)el.classList.remove("closing");else if(!red){el.classList.add("closing");el._ct=setTimeout(()=>el.classList.remove("closing"),440)}
      const pk=el.querySelector(".at-pick");pk.setAttribute("aria-hidden",!open);pk.querySelectorAll("button").forEach(b=>b.tabIndex=open?0:-1)};
    const flip=(mut,opening)=>{if(red){mut();return}
      const els=[...bg.querySelectorAll(".at-row")];let n=bg.querySelector(".at-list").nextElementSibling;while(n){els.push(n);n=n.nextElementSibling}
      const tops=els.map(x=>x.getBoundingClientRect().top);
      els.forEach(x=>{if(x._fa){x._fa.cancel();x._fa=null}});
      mut();
      els.forEach((x,i)=>{const d=tops[i]-x.getBoundingClientRect().top;if(Math.abs(d)<.5||!x.animate)return;
        x._fa=x.animate([{transform:`translateY(${d}px)`},{transform:"none"}],{duration:opening?480:430,easing:opening?"cubic-bezier(.25,1.3,.4,1)":"cubic-bezier(.22,1,.36,1)"});x._fa.onfinish=()=>{x._fa=null}})};
    const fold=(id,open)=>{flip(()=>setP(id,open),open);
      if(open){const el=bg.querySelector(`[data-pr="${id}"]`);setTimeout(()=>{const sc=el.closest(".sheet")||bg,r=el.getBoundingClientRect(),v=sc.getBoundingClientRect();if(r.bottom>v.bottom-90&&el.scrollIntoView)el.scrollIntoView({block:"center",behavior:"smooth"})},60)}};
    /* il numero scelto "vola" nel riquadro RPE accanto al nome */
    const fly=(btn,id)=>{const el=bg.querySelector(`[data-pr="${id}"]`);const old=el.querySelector(".at-rb");
      if(red||!btn.animate){setBadge(id,false);return}
      const a=btn.getBoundingClientRect();const nb=setBadge(id,false);const z=nb.getBoundingClientRect();nb.style.opacity="0";
      const g=document.createElement("span");g.className="at-fly";g.textContent=btn.textContent;g.style.cssText=`left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px;--c:${getComputedStyle(btn).getPropertyValue("--c")}`;
      document.body.appendChild(g);
      const dx=z.left+z.width/2-(a.left+a.width/2),dy=z.top+z.height/2-(a.top+a.height/2);
      g.animate([{transform:"translate(0,0) scale(1.12)"},{transform:`translate(${dx*0.55}px,${dy*0.55-18}px) scale(1.25)`,offset:.5},{transform:`translate(${dx}px,${dy}px) scale(${z.height/a.height})`,borderRadius:"12px"}],{duration:480,easing:"cubic-bezier(.45,0,.2,1)",fill:"forwards"}).onfinish=()=>{g.remove();nb.style.opacity="";
        nb.animate([{transform:"scale(1.12)"},{transform:"scale(1)"}],{duration:260,easing:"cubic-bezier(.22,1,.36,1)"})}};
    const commit=()=>{if(!changed)return;e.att=JSON.parse(JSON.stringify(work));dirty=true;changed=false};
    bg.addEventListener("click",ev=>{if(!canEdit)return;
      const t=ev.target.closest("[data-tg]"),o=ev.target.closest("[data-op]"),r=ev.target.closest("[data-rp]"),x=ev.target.closest("[data-pkx]");
      if(x){fold(x.dataset.pkx,false);if(openP===x.dataset.pkx)openP=null;return}
      if(t){const id=t.dataset.tg,cur=work[id]||{};const on=!cur.in;work[id]={in:on,rpe:on?(cur.rpe??null):null};changed=true;
        const el=bg.querySelector(`[data-pr="${id}"]`);el.classList.toggle("on",on);t.setAttribute("aria-pressed",on);
        if(!on){if(openP===id){fold(id,false);openP=null}el.querySelectorAll(".at-rpe button").forEach(b=>b.classList.remove("on"))}
        setBadge(id);if(navigator.vibrate)navigator.vibrate(8);upd();commit();autosave();return}
      if(o){const id=o.dataset.op;if(!(work[id]&&work[id].in))return;
        if(openP===id){fold(id,false);openP=null;return}
        if(openP){const o=openP;openP=id;flip(()=>{setP(o,false);setP(id,true)},true);return}
        openP=id;fold(id,true);return}
      if(r){const [id,v]=r.dataset.rp.split(":");const n=+v;const cur=work[id]||{in:true};cur.in=true;cur.rpe=n;work[id]=cur;changed=true;
        r.parentElement.querySelectorAll("button").forEach(b=>b.classList.toggle("on",b===r));
        fly(r,id);fold(id,false);if(openP===id)openP=null;upd();commit();autosave();return}
    });
    const close=()=>{commit();closeSheet();back()};
    q("#atOk").onclick=close;q("#atX").onclick=close;
    const rs=q("#atReset");if(rs)rs.onclick=()=>{if(!rs.classList.contains("confirm")){rs.classList.add("confirm");rs.textContent="Tocca di nuovo per ripristinare";setTimeout(()=>{rs.classList.remove("confirm");rs.textContent="Ripristina"},3000);return}
      delete e.att;dirty=true;changed=false;closeSheet();back()};
    bg.addEventListener("click",ev=>{if(ev.target===bg){commit();setTimeout(back,260)}},true);
  });
}
const OG="og"; /* autogol degli avversari: conta come nostro gol ma non va a nessun giocatore */
function pname(id){if(id===OG)return "Autogol";const p=S.players.find(p=>p.id===id);return p?p.name:"Giocatore rimosso"}
function scorerHTML(id){return id===OG?'<span class="ogtag">Autogol</span>':nameHTML(pname(id))}

const ICON={
giocatore:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.2 4-6.5 8-6.5s7.2 2.3 8 6.5"/></svg>',
squadra:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 10.5L12 3.5l8.5 7"/><path d="M5.5 9v11h13V9"/><path d="M10 20v-5.5h4V20"/></svg>',
partite:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M12 5v14"/><circle cx="12" cy="12" r="2.6"/><path d="M2.5 9.5h2.5v5H2.5M21.5 9.5H19v5h2.5"/></svg>',
allenamenti:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5l7.5 15.5h-15z"/><path d="M8 12.2h8M6.3 15.8h11.4"/></svg>',
rosa:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M8 3h8l5 3-2 4-2-1v12H7V9l-2 1-2-4z"/></svg>',
tattica:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3.5" y="3" width="17" height="18" rx="2.5"/><path d="M7.5 7.5l3 3M10.5 7.5l-3 3"/><circle cx="15.5" cy="15.5" r="2"/><path d="M9 16c1.5-2 3-3 4.5-3.2" stroke-dasharray="1.5 2"/></svg>'};

/* tocco sulla notifica: si apre la partita con le convocazioni */
let pendingOpen=(()=>{try{return new URL(location.href).searchParams.get("cv")}catch(_){return null}})();
function openFromLink(u){try{const id=new URL(u,location.href).searchParams.get("cv");if(id){pendingOpen=id;setTimeout(tryPendingOpen,50)}}catch(_){}}
function tryPendingOpen(){if(!pendingOpen||!art)return;const e=S.events.find(x=>x.id===pendingOpen);if(!e)return;pendingOpen=null;
  try{history.replaceState(null,"",location.pathname+"#partite")}catch(_){}
  ["#cvOpen","#trOpen","#rpOpen","#prvOpen"].forEach(sel=>{const o=$(sel);if(o)o.remove()});closeSheet&&$("#sheetbg")&&closeSheet();
  if(e.type==="partita"&&!played(e)&&e.date<todayISO)mFilt="all";else if(e.type==="partita"&&played(e))mFilt="done";else mFilt="todo";
  const go=()=>{const el=document.querySelector(`#app [data-open="${e.id}"]`);openEvent(e.id,el||undefined)};
  const tt=e.type==="partita"?"partite":"squadra";
  if(tab!==tt){goTab(tt);setTimeout(go,380)}else{render();setTimeout(go,120)}}
if("serviceWorker" in navigator)navigator.serviceWorker.addEventListener("message",ev=>{const d=ev.data||{};if(d.type==="open"&&d.url)openFromLink(d.url)});
function render(){
  if(pendingOpen)setTimeout(tryPendingOpen,0);
  const app=$("#app");
  const sub=`${esc(S.categoria)} · Stagione ${esc(S.stagione)}`;
  let body = tab==="squadra"?vSquadra():tab==="partite"?vPartite():tab==="allenamenti"?vAllen():tab==="rosa"?vRosa():tab==="giocatore"?vGiocatore():vTattica();
  const hdr=`<header class="top"><div class="wrap">
    <button class="burger" id="menuBtn" aria-label="Apri menu" aria-controls="drawer" aria-expanded="false"><span></span></button>
    <img class="crest" src="${LOGO}" alt="">
    <div class="brand"><h1>Alta Brianza Calcio</h1><p>${sub}</p></div>
  </div></header>`;
  const rest=`
  <main class="wrap ${anim}${tab==="squadra"||tab==="allenamenti"?" home3":tab==="rosa"?" ros3"+(canEdit&&!FAM&&S.players.length?" rsk3":""):tab==="tattica"?" tac3":""}">
    ${body}
  </main>
  ${tab==="rosa"?rosaSide():tab==="squadra"?homeSide():tab==="allenamenti"?allSide():""}
  ${dirty&&saveFailed?`<div class="savebar"><div class="in">Modifiche non salvate <button class="btn bib small" id="save" ${saving?"disabled":""}>${saving?'<span class="spin" aria-hidden="true"></span>':""}Salva</button></div></div>`:""}
  <nav class="tabbar" aria-label="Sezioni"><div class="in"><span class="glass" id="glass" aria-hidden="true"></span>
    ${ORDER.map(t=>`<button data-tab="${t}" ${t===tab?'aria-current="page"':""}>${ICON[t]}${{squadra:"Home",partite:"Partite",allenamenti:`<span class="tb-s">Allenam.</span><span class="tb-l">Allenamenti</span>`,rosa:"Rosa",tattica:"Tattica",giocatore:"Giocatore"}[t]}</button>`).join("")}
  </div></nav>`;
  /* l'intestazione resta ferma: si ridisegna solo se cambia (niente sfarfallio di logo e scritta) */
  const H=app.querySelector("header.top");
  if(H&&app._hdr===hdr){while(H.nextSibling)H.nextSibling.remove();H.insertAdjacentHTML("afterend",rest)}
  else{app.innerHTML=hdr+rest;app._hdr=hdr}
  bind();
  placeGlass(pillFromX);pillFromX=null;bindGlass();
  anim="";calAnim="";dayAnim=false;
}

/* ---------- SQUADRA ---------- */
function vSquadra(){
  const ev=sorted();
  /* gli impegni di oggi restano in lista per tutta la giornata, con la scritta "Oggi" */
  const upcoming=ev.filter(e=>e.date===todayISO||(e.date>todayISO&&!played(e)));
  const results=ev.filter(played).reverse();
  const nx=upcoming[0];
  let hero="";
  if(nx){
    hero=`<section><h2>Prossimo impegno ${canEdit?'<button class="btn small primary addbtn" data-add="event">+ Impegno</button>':""}</h2>${heroCard(nx,true)}${kidConvHTML(nx)}
${queue(upcoming.slice(1,4))}</section>`;
  }

  const askPush=pushState()==="default"&&(()=>{try{return !localStorage.getItem("ab-push-ask")}catch(_){return false}})();
  hero=(askPush?`<div class="card push-ask"><span class="pa-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/></svg></span><div><b>Attiva le notifiche</b><small>Ti avvisiamo quando escono le convocazioni.</small></div><div class="pa-b"><button class="btn small" id="paNo">Non ora</button><button class="btn small primary" id="paYes">Attiva</button></div></div>`:"")+hero;
  return hero+vCal()+`
  <section><h2>Campionato · Risultati
    <span class="form">${results.slice(0,5).reverse().map(e=>`<span class="res ${res(e)}" title="${esc(matchTitle(e))}">${res(e)}</span>`).join("")}</span></h2>
    <div class="mlist">${results.slice(0,3).map(evRow).join("")||'<div class="card empty">Nessuna partita giocata.</div>'}</div>
    ${results.length?'<div class="more-wrap"><button class="btn more" data-go="partite">Altro<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></button></div>':""}
  </section>
  ${(()=>{const td=todoHTML();return td?`<section class="td-inl"><h2>Da fare</h2>${td}</section>`:""})()}
  ${FAM?"":vMarcatori()}`;
}
function evRow(e){
  if(e.type==="partita")return matchRow(e);
  const d=pd(e.date);
  let right;
  if(played(e)) right=`<span class="score">${e.home?e.gf:e.ga}–${e.home?e.ga:e.gf}<span class="res ${res(e)}">${res(e)}</span></span>`;
  else if(e.type==="partita"&&e.date<=todayISO&&(e.date<todayISO||e.time<=new Date().toTimeString().slice(0,5))) right=`<span class="tag">Risultato?</span>`;
  else right=`<span class="tag ${e.type==="partita"?"p":""}">${e.type==="partita"?(e.home?"Casa":"Trasf."):"Allen."}</span>`;
  let sub=[GG[d.getDay()],'ore '+esc(e.time)+(e.end?'–'+esc(e.end):''),e.place?esc(e.place):''].filter(Boolean).join(' · ');
  if(played(e)){const sc=Object.entries(e.scorers||{}).filter(([,n])=>n>0).map(([id,n])=>esc(pname(id))+(n>1?" ×"+n:""));if(sc.length)sub=`⚽ ${sc.join(", ")}`}
  else if(e.note) sub=/^Giornata/.test(e.note)?`${esc(e.note)} · ${sub}`:`${sub} · ${esc(e.note)}`;
  const tag="button";
  return `<${tag} class="ev row-btn" data-open="${e.id}">
    <div class="date-block"><b>${d.getDate()}</b><small>${MESI[d.getMonth()].slice(0,3)}</small></div>
    <div class="ev-main"><div class="ev-title">${esc(evTitle(e))}</div><div class="ev-sub">${sub}</div></div>
    ${right}</${tag}>`;
}
/* festivi nazionali italiani (+ Pasqua e Pasquetta calcolate) */
const FEST_CACHE={};
function festivi(y){if(FEST_CACHE[y])return FEST_CACHE[y];
  const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mo=Math.floor((h+l-7*m+114)/31),da=((h+l-7*m+114)%31)+1;
  const p2=n=>String(n).padStart(2,"0"),r={};
  [["01-01","Capodanno"],["01-06","Epifania"],["04-25","Festa della Liberazione"],["05-01","Festa del Lavoro"],["06-02","Festa della Repubblica"],["08-15","Ferragosto"],["10-04","San Francesco"],["11-01","Ognissanti"],["12-08","Immacolata"],["12-25","Natale"],["12-26","Santo Stefano"]].forEach(([md,n])=>r[y+"-"+md]=n);
  const ps=new Date(y,mo-1,da),pm=new Date(y,mo-1,da+1);r[iso(ps)]="Pasqua";r[iso(pm)]="Lunedì dell'Angelo";
  return FEST_CACHE[y]=r}
function festName(k){return festivi(+k.slice(0,4))[k]||""}
function vCal(){
  const first=new Date(calY,calM,1); const off=(first.getDay()+6)%7;
  const start=new Date(calY,calM,1-off);
  const byDay={}; S.events.forEach(e=>(byDay[e.date]=byDay[e.date]||[]).push(e));
  let cells="";
  for(let i=0;i<42;i++){
    const d=new Date(start.getFullYear(),start.getMonth(),start.getDate()+i); const k=iso(d);
    if(i>=35&&d.getMonth()!==calM) break;
    const evs=byDay[k]||[];
    cells+=`<button class="day ${d.getMonth()!==calM?"out":""} ${festName(k)||d.getDay()===0?"fest":""} ${k===todayISO?"today":""} ${k===selDay?"sel"+(dayAnim?" pop":""):""}" data-day="${k}" aria-label="${dayLabel(k)}${festName(k)?" ("+festName(k)+")":""}${evs.length?", "+evs.length+" impegni":""}">
      ${d.getDate()}<span class="marks">${evs.map(e=>`<i class="mk ${e.type==="partita"?"p":"a"}"></i>`).join("")}</span></button>`;
  }
  const sel=(byDay[selDay]||[]).sort((a,b)=>a.time.localeCompare(b.time));
  return `<section><h2>Calendario</h2><div class="card cal">
    <div class="cal-head"><button class="btn small" id="prevM" aria-label="Mese precedente">‹</button><strong>${MESI[calM]} ${calY}</strong><button class="btn small" id="nextM" aria-label="Mese successivo">›</button></div>
    <div class="cal-grid ${calAnim}">${["L","M","M","G","V","S","D"].map(x=>`<div class="dow">${x}</div>`).join("")}${cells}</div>
    <div class="legend"><span><i class="mk p"></i>Partita</span><span><i class="mk a"></i>Allenamento</span></div>
  </div>
  ${selDay!==todayISO?`${dayTouched?`<div class="card list ${dayAnim?"day-anim":""}" style="margin-top:8px">${sel.length?sel.map(evRow).join(""):`<div class="empty">${esc(dayLabel(selDay))}: nessun impegno.</div>`}</div>`:""}${dayTouched&&festName(selDay)?`<div class="fest-note">${esc(festName(selDay))}</div>`:""}`:""}
  </section>`;
}
function standingRows(){
  return S.standings.map(r=>({...r,pg:(+r.v||0)+(+r.n||0)+(+r.p||0),pt:3*(+r.v||0)+(+r.n||0),dr:(+r.gf||0)-(+r.gs||0)}))
    .sort((a,b)=>b.pt-a.pt||b.dr-a.dr||b.gf-a.gf);
}
function vClassifica(){
  const rows=standingRows();
  return `<section><h2>Classifica${S.girone?" · "+esc(S.girone):""} ${editMode?'<button class="btn small primary addbtn" id="editSt">Aggiorna</button>':""}</h2>
  <div class="card tbl-wrap"><table>
   <thead><tr><th>#</th><th>Squadra</th><th>Pt</th><th>G</th><th>V</th><th>N</th><th>P</th><th>DR</th></tr></thead>
   <tbody>${rows.map((r,i)=>`<tr class="${r.team===S.team?"us":""}"><td class="pos">${i+1}</td><td><span class="team-cell">${crestImg(r.team,r.team===S.team,"sm")}<span>${esc(r.team)}</span></span></td><td class="pts">${r.pt}</td><td>${r.pg}</td><td>${r.v}</td><td>${r.n}</td><td>${r.p}</td><td>${r.dr>0?"+":""}${r.dr}</td></tr>`).join("")}</tbody>
  </table></div></section>`;
}

function heroCard(e,tappable,full){
  const days=Math.round((pd(e.date)-pd(todayISO))/864e5);
  const isM=e.type==="partita";
  return `<div class="next ${isM?"match-bg":"train"} ${tappable?"tap":""}" ${tappable?`data-open="${e.id}" role="button" tabindex="0" aria-label="Apri ${esc(evTitle(e))}"`:""}>${!isM&&TRAIN?`<div class="next-photo" style="background-image:url('${TRAIN}')"></div>`:""}${isM&&MATCHBG?`<div class="match-photo" style="background-image:url('${MATCHBG}')"></div>`:""}
      <div class="kicker">${esc(S.categoria)} · ${isM?(e.home?"Partita in casa":"Partita in trasferta"):"Allenamento"}</div>
      ${isM?teamsRow(e):`<div class="match">Allenamento</div>`}
      <div class="meta"><span>${esc(dayLabel(e.date))}, ore ${esc(e.time)}${e.end?"–"+esc(e.end):""}</span>${(tappable||full)&&e.place?`<span>${esc(e.place)}</span>`:""}${(tappable||full)&&e.note?`<span>${esc(e.note)}</span>`:""}</div>
      <div class="countdown">${days===0?(played(e)?"Oggi · finale":"Oggi"):played(e)?"Finale":days<0?"Conclusa":days===1?"Domani":"Tra "+days+" giorni"}</div>
    </div>`;
}
/* ---------- DA FARE (mister) e colonna di destra su schermo largo ---------- */
const GG3=["Dom","Lun","Mar","Mer","Gio","Ven","Sab"];
const shortDay=k=>{const d=pd(k);return `${GG3[d.getDay()]} ${d.getDate()}`};
function todoList(){if(!canEdit||FAM)return [];const out=[],T=pd(todayISO),dd=k=>Math.round((pd(k)-T)/864e5);
  /* risultati mancanti */
  S.events.filter(e=>e.type==="partita"&&!played(e)&&e.date<todayISO&&dd(e.date)>=-21).forEach(e=>out.push({k:"res",id:e.id,t:`Risultato vs ${e.opponent}`,a:"Inserisci",o:e.date}));
  /* presenze e RPE degli allenamenti appena fatti */
  S.events.filter(e=>e.type!=="partita"&&trDone(e)&&dd(e.date)>=-10&&!(e.att&&Object.keys(e.att).length)).forEach(e=>out.push({k:"att",id:e.id,t:`Presenze e RPE di ${shortDay(e.date)}`,a:"Inserisci",o:e.date}));
  /* prossima partita entro una settimana: convocazioni e formazione */
  const nm=S.events.filter(e=>e.type==="partita"&&!played(e)&&e.date>=todayISO&&dd(e.date)<=7).sort((a,b)=>a.date.localeCompare(b.date))[0];
  if(nm){if(!(nm.cv&&nm.cv.p))out.push({k:"cv",id:nm.id,t:`Convocazioni vs ${nm.opponent}`,a:"Pubblica",o:nm.date});
    if(!(S.tactics&&S.tactics[nm.id]))out.push({k:"tac",id:nm.id,t:`Formazione vs ${nm.opponent}`,a:"Prepara",o:nm.date})}
  /* schede degli allenamenti dei prossimi giorni */
  S.events.filter(e=>e.type!=="partita"&&!trDone(e)&&dd(e.date)<=7&&!(e.plan||[]).length).forEach(e=>out.push({k:"plan",id:e.id,t:`Scheda allenamento di ${shortDay(e.date)}`,a:"Prepara",o:e.date}));
  return out.sort((a,b)=>a.o.localeCompare(b.o)).slice(-6)}
function todoHTML(){const L=todoList();if(!L.length)return "";
  return `<div class="card td-card">${L.map(x=>`<button type="button" class="td-row" data-todo="${x.k}:${esc(x.id)}"><i class="td-dot ${x.k}" aria-hidden="true"></i><span>${esc(x.t)}</span><em>${x.a}</em></button>`).join("")}</div>`}
function bindTodo(){document.querySelectorAll("[data-todo]").forEach(b=>b.onclick=()=>{const [k,id]=b.dataset.todo.split(/:(.*)/s);
  if(k==="tac"){goTab("tattica");return}
  if(k==="att"||k==="plan"){openTrain(id,b);return}
  openEvent(id,b)})}
function homeSide(row){const T=pd(todayISO);
  const nm=S.events.filter(e=>e.type==="partita"&&!played(e)&&e.date>=todayISO).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))[0];
  const results=sorted().filter(played).reverse().slice(0,5).reverse();
  let h="";
  if(nm){const d=pd(nm.date),days=Math.round((d-T)/864e5),yes=convSplit(nm).yes.length;
    h+=`<button type="button" class="card hs-match" data-open="${esc(nm.id)}"><div class="hs-k"><span>Prossima partita</span><span>${nm.home?"In casa":"Trasferta"}</span></div>
      <div class="hs-vs">${crestImg(nm.opponent,false)}<b>vs ${esc(nm.opponent)}</b></div>
      <div class="hs-when">${esc(dayLabel(nm.date))} · ore ${esc(nm.time)}</div>
      <div class="hs-tiles"><div><b>${days===0?"Oggi":days}</b><span>${days===0?"&nbsp;":days===1?"giorno":"giorni"}</span></div><div><b>${esc(ritrovo(nm))}</b><span>ritrovo</span></div>${!FAM?`<div><b>${yes}</b><span>convocati</span></div>`:""}</div>
      ${kidConvHTML(nm,"hs-kc")}</button>`;
    if(!FAM&&canEdit){const pub=!!(nm.cv&&nm.cv.p),pct=S.players.length?Math.round(yes/S.players.length*100):0;
      h+=`<div class="card hs-cv"><h4>Convocazioni <span class="${pub?"ok":"no"}">${pub?"Pubblicate":"Da pubblicare"}</span></h4><div class="hs-bar"><i style="width:${pct}%"></i></div><div class="hs-row"><span>Convocati</span><em>${yes} di ${S.players.length}</em></div></div>`}}
  if(results.length)h+=`<div class="card"><h4>Forma · ultime ${results.length}</h4><div class="hs-form">${results.map(e=>`<span class="res ${res(e)}" title="${esc(matchTitle(e))}">${res(e)}</span>`).join("")}</div></div>`;
  const td=todoHTML();if(td)h+=`<div class="hs-td"><h4>Da fare · mister</h4>${td}</div>`;
  return h?`<aside class="hside" style="grid-row:${row||1} / span 14" aria-label="Riepilogo">${h}</aside>`:""}
/* ritrovo: un'ora prima del calcio d'inizio (come nel PDF delle convocazioni) */
function ritDefault(e){const [h,m]=String(e.time||"").split(":").map(Number);if(isNaN(h))return "";const t=(h*60+(m||0)-60+1440)%1440;
  return `${String(Math.floor(t/60)).padStart(2,"0")}:${String(t%60).padStart(2,"0")}`}
/* il mister può scegliere un'ora di ritrovo diversa (e.rit), altrimenti un'ora prima */
function ritrovo(e){return /^\d{2}:\d{2}$/.test(String(e.rit||""))?e.rit:ritDefault(e)}
/* per chi segue un ragazzo: è convocato? (solo se le convocazioni sono pubblicate) */
function kidConv(e){if(!FAM||!CUR_F||e.type!=="partita")return null;if(!(e.cv&&e.cv.p))return "wait";return (e.cv.yes||[]).includes(CUR_F.pid)?"yes":"no"}
function kidConvHTML(e,cls){const k=kidConv(e);if(!k)return "";const n=esc(((followKid()||{}).name||"").split(" ")[0]);
  return k==="yes"?`<div class="kconv yes ${cls||""}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>${n} è convocato</div>`
    :k==="no"?`<div class="kconv no ${cls||""}">${n} non è tra i convocati</div>`:`<div class="kconv wait ${cls||""}">Convocazioni non ancora pubblicate</div>`}
/* aggiungi al calendario del telefono (file .ics) */
function icsFor(e){const p=s=>String(s||"").replace(/[\\;,]/g,m=>"\\"+m).replace(/\n/g,"\\n");
  const dt=(d,t)=>d.replace(/-/g,"")+"T"+String(t||"00:00").replace(":","")+"00";
  const isM=e.type==="partita",start=isM&&ritrovo(e)?e.time:e.time;
  let end=e.end;if(!end){const [h,m]=String(e.time||"00:00").split(":").map(Number);const t=h*60+(m||0)+(isM?90:90);end=`${String(Math.floor(t/60)%24).padStart(2,"0")}:${String(t%60).padStart(2,"0")}`}
  const title=isM?`${S.categoria||""}: ${matchTitle(e)}`:`${S.categoria||""}: allenamento`;
  const desc=isM?`Ritrovo ore ${ritrovo(e)}${e.note?" · "+e.note:""}`:(e.note||"");
  return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Alta Brianza Calcio//IT","BEGIN:VEVENT",`UID:${e.id}@altabrianza.app`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g,"").slice(0,15)}Z`,`DTSTART;TZID=Europe/Rome:${dt(e.date,start)}`,`DTEND;TZID=Europe/Rome:${dt(e.date,end)}`,
    `SUMMARY:${p(title)}`,e.place?`LOCATION:${p(e.place)}`:"",desc?`DESCRIPTION:${p(desc)}`:"",
    isM?"BEGIN:VALARM\r\nTRIGGER:-PT2H\r\nACTION:DISPLAY\r\nDESCRIPTION:Partita\r\nEND:VALARM":"","END:VEVENT","END:VCALENDAR"].filter(Boolean).join("\r\n")}
function addToCal(e){const blob=new Blob([icsFor(e)],{type:"text/calendar"}),name=(e.type==="partita"?"partita-"+String(e.opponent||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/\W+/g,"-"):"allenamento")+"-"+e.date+".ics";
  const file=new File([blob],name,{type:"text/calendar"});
  if(navigator.canShare&&navigator.canShare({files:[file]})){navigator.share({files:[file],title:evTitle(e)}).catch(()=>{});return}
  const a=document.createElement("a"),u=URL.createObjectURL(blob);a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
function openEvent(id,fromEl){
  const e=S.events.find(x=>x.id===id);if(!e)return;
  const isM=e.type==="partita";
  const row=(ic,t,v)=>v?`<div class="drow"><span class="dic">${ic}</span><div><small>${t}</small><div>${v}</div></div></div>`:"";
  const tactic=isM&&(S.tactics||{})[e.id];
  const old=$("#evOpen");if(old)old.remove();
  const ov=document.createElement("div");ov.className="evo";ov.id="evOpen";
  ov.innerHTML=`<button class="evo-back" aria-label="Indietro"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><div class="evo-in" role="dialog" aria-modal="true">
    ${heroCard(e,false)}
    ${kidConvHTML(e,"big")}
    <div class="card dcard">
      ${isM&&e.date>=todayISO&&ritrovo(e)?`<div class="drow rit"><span class="dic"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span><div><small>Ritrovo</small><div><b>Ore ${ritrovo(e)}</b> · ${e.rit&&ritrovo(e)!==ritDefault(e)?`calcio d'inizio ore ${esc(e.time)}`:"un'ora prima del calcio d'inizio"}</div></div></div>`:""}
      ${row("<svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M3 10h18M8 3v4M16 3v4\"/></svg>","Quando",esc(dayLabel(e.date))+", ore "+esc(e.time)+(e.end?" – "+esc(e.end):""))}
      ${row("<svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z\"/><circle cx=\"12\" cy=\"9.5\" r=\"2.5\"/></svg>","Dove",e.place?`<a class="maplink" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(e.place)}" target="_blank" rel="noopener">${esc(e.place)}<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg></a><small class="maphint">Tocca per aprire in Google Maps</small>`:"")}
      ${isM?row("<svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7l4 3-1.5 5h-5L8 10z\"/></svg>","Partita",esc((e.note&&/^Giornata/.test(e.note)?e.note+" · ":"")+(e.home?"in casa":"in trasferta")+" contro "+e.opponent)):""}
      ${isM?convRow(e):""}
      ${!(isM&&/^Giornata/.test(e.note||""))?row("<svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 20h4L19 9l-4-4L4 16z\"/><path d=\"M14 6l4 4\"/></svg>","Note",esc(e.note||"")):""}
    </div>
    <div class="evo-act">${e.date>=todayISO&&!played(e)&&!(isM&&canEdit&&!FAM&&matchLive(e))?`<button class="btn" id="evCal" aria-label="Aggiungi al calendario del telefono"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/></svg><span>Calendario</span></button>`:""}${canEdit?`<button class="btn" id="evEdit">Modifica</button>`:""}${isM&&!FAM?`<button class="btn ${canEdit&&matchLive(e)?"":"primary"}" id="evConv">Convocazioni</button>`:""}${isM&&canEdit&&!FAM&&matchLive(e)?`<button class="btn primary" id="evRes">Risultato</button>`:""}</div>
  </div>`;
  document.body.appendChild(ov);lockScroll(true);
  const box=ov.querySelector(".evo-in");
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(fromEl&&!reduced&&box.animate){
    const r=fromEl.getBoundingClientRect(),c=box.querySelector(".next").getBoundingClientRect();
    const sx=r.width/c.width,dx=r.left-c.left,dy=r.top-c.top;
    box.querySelector(".next").animate([{transform:`translate(${dx}px,${dy}px) scale(${sx},${r.height/c.height})`,borderRadius:"18px"},{transform:"none"}],{duration:520,easing:"cubic-bezier(.22,1,.36,1)"});
    [...box.children].slice(1).forEach((el,i)=>el.animate([{opacity:0,transform:"translateY(18px)"},{opacity:1,transform:"none"}],{duration:420,delay:140+i*60,easing:"cubic-bezier(.22,1,.36,1)",fill:"backwards"}));
  }
  /* chiusura: il riquadro torna nella card da cui era partito, il resto scende e sfuma;
     lo sfondo sfocato sparisce per ultimo e lo scorrimento si sblocca solo a fine animazione */
  const close=()=>{if(ov.dataset.closing)return;ov.dataset.closing=1;ov.id="";
    if(reduced||!ov.animate){ov.remove();if(!document.querySelector(".evo[id],#sheetbg,#drawer"))lockScroll(false);return}
    ov.style.pointerEvents="none";
    const card=box.querySelector(".next"),src=document.querySelector(`#app [data-open="${id}"]`);
    const r=src&&src.getBoundingClientRect(),c=card.getBoundingClientRect();
    card.style.transformOrigin="0 0";
    if(r&&r.bottom>60&&r.top<innerHeight-60)
      card.animate([{transform:"none",opacity:1},{transform:`translate(${r.left-c.left}px,${r.top-c.top}px) scale(${r.width/c.width},${r.height/c.height})`,opacity:.35,borderRadius:"18px"}],{duration:460,easing:"cubic-bezier(.4,0,.2,1)",fill:"forwards"});
    else card.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY(-10px) scale(.95)"}],{duration:320,easing:"cubic-bezier(.4,0,1,1)",fill:"forwards"});
    [...box.children].slice(1).reverse().forEach((el,i)=>el.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY(26px)"}],{duration:240,delay:i*25,easing:"cubic-bezier(.4,0,1,1)",fill:"forwards"}));
    ov.querySelectorAll(".evo-back,.evo-edit").forEach(el=>el.animate([{opacity:1},{opacity:0}],{duration:180,fill:"forwards"}));
    let done=false;const end=()=>{if(done)return;done=true;ov.remove();if(!document.querySelector(".evo[id],#sheetbg,#drawer"))lockScroll(false)};
    ov.animate([{opacity:1},{opacity:1,offset:.62},{opacity:0}],{duration:520,easing:"ease-out",fill:"forwards"}).onfinish=end;setTimeout(end,640)};
  ov.addEventListener("click",ev=>{if(ev.target===ov)close()});
  ov.querySelector(".evo-back").onclick=close;
  const eb=ov.querySelector("#evEdit");if(eb)eb.onclick=()=>{ov.remove();lockScroll(false);editEvent(e.id)};
  const cb=ov.querySelector("#evConv");if(cb)cb.onclick=()=>openConv(e.id,cb);const rb=ov.querySelector("#evRes");if(rb)rb.onclick=()=>{close();setTimeout(()=>openMatch(e.id,null,true),340)};const ca=ov.querySelector("#evCal");if(ca)ca.onclick=()=>addToCal(e);bindCvPub(ov);
  ov.querySelector(".evo-back").focus({preventScroll:true});
}
/* ---------- SCHERMATA ALLENAMENTO ---------- */
function trainTiles(e){const st=attStats(e),has=e.att&&Object.keys(e.att).length;
  const sub=has||st.done?`${st.pres}/${st.tot} presenti${st.rpe!=null?" · RPE "+st.rpe.toFixed(1):""}`:"Da inserire";
  return `<button class="tr-tile" id="trRep"><span class="tr-ic"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg></span><b>Scheda allenamento</b><small>${repSub(e)}</small></button>
    <button class="tr-tile pri" id="trAtt"><span class="tr-ic"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7l2 2 3.5-4M4 16l2 2 3.5-4M13 7h7M13 17h7"/></svg></span><b>Presenze e RPE</b><small>${sub}</small></button>
`}
function openTrain(id,fromEl){
  const e=S.events.find(x=>x.id===id);if(!e)return;
  const red=reducedM()||!document.body.animate,E="cubic-bezier(.22,1,.36,1)";
  const old=$("#trOpen");if(old)old.remove();
  const ov=document.createElement("div");ov.className="evo tro";ov.id="trOpen";
  ov.innerHTML=`${canEdit?'<button class="evo-edit" id="trEdit">Modifica</button>':""}<button class="evo-back" aria-label="Indietro"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><div class="evo-in" role="dialog" aria-modal="true" aria-label="Allenamento">
    ${heroCard(e,false,true)}<div class="tr-tiles">${trainTiles(e)}</div></div>`;
  document.body.appendChild(ov);lockScroll(true);
  const q=x=>ov.querySelector(x),card=q(".next");card.style.transformOrigin="0 0";
  if(!red)try{
    if(fromEl&&fromEl.isConnected){const r=fromEl.getBoundingClientRect(),c=card.getBoundingClientRect();
      card.animate([{transform:`translate(${r.left-c.left}px,${r.top-c.top}px) scale(${r.width/c.width},${r.height/c.height})`},{transform:"none"}],{duration:540,easing:E})}
    else card.animate([{opacity:0,transform:"translateY(-16px) scale(.96)"},{opacity:1,transform:"none"}],{duration:440,easing:E});
    ov.querySelectorAll(".tr-tile").forEach((el,i)=>el.animate([{opacity:0,transform:"translateY(34px) scale(.9)"},{opacity:1,transform:"none"}],{duration:500,delay:170+i*80,easing:"cubic-bezier(.25,1.3,.4,1)",fill:"backwards"}));
    const ed=q(".evo-edit");if(ed)ed.animate([{opacity:0,transform:"translateX(12px) scale(.9)"},{opacity:1,transform:"none"}],{duration:420,delay:160,easing:E,fill:"backwards"})}catch(_){}
  /* chiusura: i tasti scendono e il riquadro torna nella riga da cui era partito */
  const close=()=>{if(!ov.id)return;ov.id="";lockScroll(false);if(red){ov.remove();return}
    ov.style.pointerEvents="none";
    ov.querySelectorAll(".tr-tiles,.evo-back,.evo-edit").forEach(el=>el.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY(30px) scale(.95)"}],{duration:260,easing:"cubic-bezier(.4,0,.8,.4)",fill:"forwards"}));
    const row=document.querySelector(`#app [data-att="${id}"],#app [data-open="${id}"]`),r=row&&row.getBoundingClientRect(),c=card.getBoundingClientRect();
    if(r&&r.bottom>0&&r.top<innerHeight)card.animate([{transform:"none",opacity:1},{transform:`translate(${r.left-c.left}px,${r.top-c.top}px) scale(${r.width/c.width},${r.height/c.height})`,opacity:.25}],{duration:480,delay:40,easing:"cubic-bezier(.5,0,.15,1)",fill:"forwards"});
    else card.animate([{opacity:1,transform:"none"},{opacity:0,transform:"scale(.92)"}],{duration:320,easing:"ease-in",fill:"forwards"});
    let ended=false;const end=()=>{if(ended)return;ended=true;ov.remove()};
    ov.animate([{opacity:1},{opacity:1,offset:.65},{opacity:0}],{duration:560,easing:"ease",fill:"forwards"}).onfinish=end;setTimeout(end,700)};
  const bindTiles=()=>{
    q("#trAtt").onclick=()=>openAtt(id,()=>{if(!ov.id)return;lockScroll(true);const cur=S.events.find(x=>x.id===id);if(!cur){close();return}
      q(".tr-tiles").innerHTML=trainTiles(cur);bindTiles()});
    q("#trRep").onclick=()=>openRep(id,q("#trRep"),()=>{if(!ov.id)return;const cur=S.events.find(x=>x.id===id);if(!cur){close();return}
      q(".tr-tiles").innerHTML=trainTiles(cur);bindTiles()});
  };
  ov.addEventListener("tiles",()=>bindTiles());
  bindTiles();
  q(".evo-back").onclick=close;ov.addEventListener("click",ev=>{if(ev.target===ov)close()});
  const eb=q("#trEdit");if(eb)eb.onclick=()=>{ov.id="";ov.remove();lockScroll(false);editEvent(id)};
}
/* ---------- RESOCONTO ALLENAMENTO ---------- */
/* partitelle 9 contro 8 preparate per ogni allenamento della stagione:
   la squadra da 9 gioca 3-3-2, quella da 8 con una sola punta */
const PT={"ids":["xmw6vun11wv3s","p2","p9","xmw6vtr2ukbay","xmw6w0g3bssjb","p3","xmw6vvgxm2gkx","xmw6vzz5nxa0q","p1","p11","p12","p8","p5","xmw6vyzpsbchz","p4","p6","p10"],"by":{"2026-11-10":"ibgdempcjkaoflnhq","2026-11-13":"kodfenhjqibgalmpc","2026-11-17":"ibdfempcjkogalnhq","2026-11-20":"kdogenhjqibaflmpc","2026-11-24":"igdfempcjkboalnhq","2026-11-27":"kbodenhjqiagflmpc","2026-12-01":"iodfempcjkbgalnhq","2026-12-04":"kbgdenhjqiaoflmpc","2026-12-08":"idgbempcjkaoflnhq","2026-12-11":"kfdoenhjqibgalmpc","2026-12-15":"ibdfempcjkagolnhq","2026-12-18":"kgdoenhjqibaflmpc","2026-12-22":"ibodempcjkagflnhq","2027-01-05":"kgdfenhjqiboalmpc","2027-01-08":"ifdoempcjkbgalnhq","2027-01-12":"kdgbenhjqiaoflmpc","2027-01-15":"ifdgempcjkboalnhq","2027-01-19":"kdobenhjqiagflmpc","2027-01-22":"ibdfempcjkgoalnhq","2027-01-26":"kdgoenhjqibfalmpc","2027-01-29":"ibdgempcjkfoalnhq","2027-02-02":"kdofenhjqibgalmpc","2027-02-05":"idofempcjkbgalnhq","2027-02-09":"kbdgenhjqifoalmpc","2027-02-12":"idgfempcjkboalnhq","2027-02-16":"kbdoenhjqifgalmpc","2027-02-19":"idogempcjkbaflnhq","2027-02-23":"kbdfenhjqiogalmpc","2027-02-26":"ibdfempcjkogalnhq","2027-03-02":"kdogenhjqibfalmpc","2027-03-05":"ibgdempcjkfoalnhq","2027-03-09":"kodfenhjqibgalmpc","2027-03-12":"idobempcjkagflnhq","2027-03-16":"kfdgenhjqiboalmpc","2027-03-19":"iodfempcjkbgalnhq","2027-03-23":"kbgdenhjqifoalmpc","2027-03-26":"ibdfempcjkagolnhq","2027-03-30":"kgdoenhjqibfalmpc","2027-04-02":"igdoempcjkbaflnhq","2027-04-06":"kbdfenhjqiagolmpc","2027-04-09":"igdfempcjkboalnhq","2027-04-13":"kbodenhjqifgalmpc","2027-04-16":"idgbempcjkfoalnhq","2027-04-20":"kfdoenhjqibgalmpc","2027-04-23":"ibdoempcjkfgalnhq","2027-04-27":"kdgfenhjqiboalmpc","2027-04-30":"idgoempcjkbfalnhq","2027-05-04":"kbdfenhjqigoalmpc","2027-05-07":"ifdgempcjkboalnhq","2027-05-11":"kdobenhjqifgalmpc","2027-05-14":"ifdoempcjkbgalnhq","2027-05-18":"kdgbenhjqifoalmpc","2027-05-21":"ibdfempcjkgoalnhq","2027-05-25":"kdgoenhjqiabflmpc","2027-05-28":"ibodempcjkfgalnhq"}};
const EXN=i=>"Blocco "+(i+1);
const nBlk=e=>Math.max(3,(e.rep||[]).length);
/* partitelle: numero di giocatori (portiere compreso) e modulo scelti dal mister per ogni squadra */
const PT_MODS={5:["2-2","1-2-1","2-1-1"],6:["2-2-1","3-1-1","2-1-2"],7:["3-2-1","2-3-1","3-1-2","2-2-2"],8:["3-3-1","3-2-2","2-3-2","2-4-1"],
  9:["3-3-2","3-2-3","2-3-3","3-4-1","2-4-2"],10:["4-3-2","3-4-2","4-4-1","3-3-3"],11:["4-4-2","4-3-3","3-5-2","4-5-1"]};
const PT_DEF=[{n:9,m:"3-3-2"},{n:8,m:"3-3-1"}];
function genLayout(mod){
  if(MODULI[mod])return {xy:MODULI[mod],k:SLOTPOS[mod]};
  const L=mod.split("-").map(Number),xy=[[50,7]],k=["POR"],nL=L.length;
  L.forEach((c,li)=>{const y=nL===1?50:Math.round(25+li*(50/(nL-1))),mg=c<=1?50:c===2?30:c===3?20:12;
    for(let j=0;j<c;j++){const x=c===1?50:Math.round(mg+j*((100-2*mg)/(c-1)));xy.push([x,y]);
      k.push(li===0&&nL>1?(x<35?"TS":x>65?"TD":"DC"):li===nL-1?(Math.abs(x-50)<8?"ATT":x<50?"PS":"PD"):(x<30?"AS":x>70?"AD":"CC"))}});
  return {xy,k}}
const ptCfg=e=>(e.ptc&&e.ptc.length===2)?e.ptc:PT_DEF;
const ptLay=(e,t)=>genLayout(ptCfg(e)[t].m);
const ptIsDef=e=>{const c=ptCfg(e);return c[0].n===9&&c[0].m==="3-3-2"&&c[1].n===8&&c[1].m==="3-3-1"};
/* Le partitelle preparate qui sopra (PT) valgono SOLO per la rosa Esordienti U12 di Mattia: tengono conto di
   coppie da separare e comportamento. Per qualsiasi altra rosa/annata le squadre si formano a caso,
   rispettando ruoli e posizioni assegnati, e poi le sistemano i mister. */
const ptIsOwnTeam=()=>PT.ids.filter(id=>S.players.some(p=>p.id===id)).length>=12;
function ptRandom(e){
  let h=2166136261;for(const ch of String(e.date||e.id))h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0;
  const rnd=()=>{h=(h+0x6D2B79F5)>>>0;let t=h;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296};
  const pool=S.players.slice().sort(()=>0).map(p=>({p,r:rnd()})).sort((a,b)=>a.r-b.r).map(x=>x.p);
  const LY=[ptLay(e,0),ptLay(e,1)],T=[Array(LY[0].k.length).fill(null),Array(LY[1].k.length).fill(null)],used=new Set();
  const dep=k=>Object.keys(ROLEPOS).find(r=>ROLEPOS[r].includes(k==="ATT"?"PS":k));
  const score=(p,k)=>{const f=fit(p,k);return f===2?0:f===1?1:(p.role===dep(k)||p.role2===dep(k))?2:(k==="POR")!==(p.role==="Portiere")?9:3};
  /* si riempie un posto alla volta, alternando le due squadre, scegliendo chi ci sta meglio */
  const order=[];for(let i=0;i<Math.max(T[0].length,T[1].length);i++){if(i<T[0].length)order.push([0,i]);if(i<T[1].length)order.push([1,i])}
  [0,1,2,3].forEach(lv=>order.forEach(([t,i])=>{if(T[t][i])return;const k=LY[t].k[i];
    const c=pool.find(p=>!used.has(p.id)&&score(p,k)<=lv);if(c){T[t][i]=c.id;used.add(c.id)}}));
  return T}
function ptBase(e){if(!ptIsOwnTeam()||!ptIsDef(e))return ptRandom(e);const ks=Object.keys(PT.by).sort();let c=PT.by[e.date];
  if(!c){let h=0;for(const ch of String(e.date||e.id))h=(h*31+ch.charCodeAt(0))>>>0;c=PT.by[ks[h%ks.length]]}
  const ids=[...c].map(ch=>PT.ids[ch.charCodeAt(0)-97]);return [ids.slice(0,9),ids.slice(9)]}
/* chi non è presente lascia il suo posto libero */
function ptView(e){const raw=e.pt||ptBase(e);
  return raw.map(t=>t.map(pid=>pid&&S.players.some(p=>p.id===pid)&&attRec(e,pid).in?pid:null))}
/* numero dell'allenamento nella stagione: quelli fatti prima dell'app più quelli in calendario fino a questo */
function trNum(e){const k=x=>x.date+" "+(x.time||"");return (+(S.allenBase??20)||0)+S.events.filter(x=>x.type!=="partita"&&k(x)<=k(e)).length}
function drParseTime(str){const t=String(str||"").trim().toLowerCase().replace(/’/g,"'").replace(",",".");if(!t)return 0;let m;
  if((m=t.match(/^(\d+)\s*(?:[:']|m(?:in)?|\.(?=\d\d))\s*(\d{1,2})?\s*(?:"|''|s|sec)?$/)))return +m[1]*60+(+m[2]||0);
  if((m=t.match(/^(\d+)\s*(?:"|''|s|sec|secondi)$/)))return +m[1];
  if((m=t.match(/^(\d+(?:\.\d+)?)\s*(?:min|minuti)?$/)))return Math.round(+m[1]*60);return null}
function durTxt(m){m=Math.round(+m||0);const h=Math.floor(m/60),r=m%60;return h?`${h} or${h===1?"a":"e"}${r?` e ${r} minut${r===1?"o":"i"}`:""}`:`${r} minut${r===1?"o":"i"}`}
function grpSizes(g){if(!g)return [];if(g.sizes)return g.sizes;return g.n?Array(g.n).fill(g.k||1):[]}
function drTime(t){t=+t||0;const m=Math.floor(t/60),s2=t%60;return m?`${m}'${s2?String(s2).padStart(2,"0")+'"':""}`:`${s2}"`}
function serTxt(L){if(!L||!L.length)return "";const tot=L.reduce((a,x,i)=>a+x.t+(i<L.length-1?(x.r||0):0),0),same=L.every(x=>x.t===L[0].t),rs=L.slice(0,-1).map(x=>x.r||0),sameR=rs.every(r=>r===rs[0]);
  const base=same?`${L.length} serie da ${drTime(L[0].t)}`:`${L.length} serie: ${L.map(x=>drTime(x.t)).join(" + ")}`;
  const rec=L.length>1?(sameR?(rs[0]?`, recupero ${drTime(rs[0])}`:", senza recupero"):`, recuperi ${rs.map(r=>r?drTime(r):"0").join(" / ")}`):"";return base+rec+` · totale ${drTime(tot)}`}
function grpTxt(g){const sz=grpSizes(g);if(!sz.length)return "";const n=sz.length;if(sz.every(k=>k===sz[0]))return `${n} grupp${n===1?"o":"i"} da ${sz[0]} giocator${sz[0]===1?"e":"i"}`;return `${n} gruppi: ${sz.join(", ")} giocatori`}
function grpTxtOld(g){return g&&g.n?`${g.n} grupp${g.n===1?"o":"i"}${g.k?` da ${g.k} giocator${g.k===1?"e":"i"}`:""}`:""}
function repSub(e){const n=(e.plan||[]).length+(e.rep||[]).filter(x=>x&&(x.t||x.d)).length;return n?`${n} eserciz${n===1?"io":"i"}${drMins(e.plan||[])?" · "+drMins(e.plan)+" min":""} · partitella`:"Esercizi e partitella"}
/* scheda allenamento in PDF: le voci non compilate non compaiono */
function trainPdfOpts(e){const d2=pd(e.date),info=[["Allenamento","n. "+trNum(e)],["Data",`${DR_GG[d2.getDay()]} ${d2.getDate()} ${MESI[d2.getMonth()]} ${d2.getFullYear()}`]];
  if(e.time)info.push(["Orario",e.time+(e.end?"–"+e.end:"")]);/* tempo totale: dagli orari dell'impegno (inizio e fine); se manca la fine, dalla somma degli esercizi */
  const hm=t=>{const [h,m]=String(t||"").split(":").map(Number);return h*60+(m||0)},evM=e.time&&e.end?hm(e.end)-hm(e.time):0,mins=evM>0?evM:drMins(e.plan||[]);
  if(e.tth)info.push(["Tema",e.tth]);
  let att=null;if((e.att&&Object.keys(e.att).length)||trDone(e)){const pres=S.players.filter(p=>attRec(e,p.id).in).sort(bySur),abs=S.players.filter(p=>!attRec(e,p.id).in).sort(bySur);att={pres:pres.map(p=>p.name),abs:abs.map(p=>p.name),tot:S.players.length}}
  /* partitella: sempre in fondo, con le formazioni e il tema se c'è */
  const V=ptView(e),pt=[0,1].map(t=>{const LY=ptLay(e,t),c=ptCfg(e)[t];return {name:"Squadra "+(t?"B":"A"),mod:c.m,xy:LY.xy,pl:V[t].map(pid=>{const p=pid&&S.players.find(x=>x.id===pid);return p?{num:p.num,name:p.name.includes(" ")?p.name.slice(p.name.indexOf(" ")+1):p.name,gk:false}:null})}});
  return {pt,ptTema:e.tema||"",tema:e.tth||"",mins:mins||0,head:"Allenamento n. "+trNum(e),title:"Scheda allenamento",sub:`${DR_GG[d2.getDay()]} ${d2.getDate()} ${MESI[d2.getMonth()]} ${d2.getFullYear()}${e.time?" · ore "+e.time+(e.end?"–"+e.end:""):""}${e.place?" · "+e.place:""}`,list:e.plan||[],plan:true,info,att,file:`Allenamento-${trNum(e)}-${e.date}`}}
let rpEdit=false, rpSel=null, rpTap=0;
function openRep(id,fromEl,onClose){
  const e=S.events.find(x=>x.id===id);if(!e)return;
  /* i vecchi blocchi scritti diventano esercizi della scheda (senza disegno) */
  if(canEdit&&!FAM&&(e.rep||[]).some(x=>x&&(x.t||x.d))){e.plan=e.plan||[];(e.rep||[]).forEach(x=>{if(x&&(x.t||x.d)){const n=drNew(true);n.title=x.t||"";n.desc=x.d||"";e.plan.push(n)}});delete e.rep;dirty=true;autosave()}
  rpEdit=false;rpSel=null;
  const red=reducedM()||!document.body.animate,E="cubic-bezier(.22,1,.36,1)";
  const old=$("#rpOpen");if(old)old.remove();
  const ov=document.createElement("div");ov.className="evo rpo";ov.id="rpOpen";document.body.appendChild(ov);lockScroll(true);
  const q=x=>ov.querySelector(x);
  const view=()=>ptView(e);
  const mut=fn=>{if(!e.pt)e.pt=view();fn(e.pt);dirty=true;autosave()};
  const surn=p=>p.name.includes(" ")?p.name.slice(p.name.indexOf(" ")+1):p.name;
  const pitchHTML=(t,V)=>{const LY=ptLay(e,t),K=LY.k,XY=LY.xy;
    return `<div class="pitch pt-pitch ${rpEdit?"editing":""}" data-ptp="${t}">
      <svg class="pitch-lines" viewBox="0 0 60 90" preserveAspectRatio="none" aria-hidden="true">
        <rect x="3" y="3" width="54" height="84" rx="1"/><line x1="3" y1="45" x2="57" y2="45"/><circle cx="30" cy="45" r="7.5"/>
        <rect x="16" y="3" width="28" height="13"/><rect x="24" y="3" width="12" height="5"/><path d="M24 16 Q30 20.5 36 16"/>
        <rect x="16" y="74" width="28" height="13"/><rect x="24" y="82" width="12" height="5"/><path d="M24 74 Q30 69.5 36 74"/>
        <rect x="26" y="1.2" width="8" height="1.8" class="goal"/><rect x="26" y="87" width="8" height="1.8" class="goal"/></svg>
      ${V[t].map((pid,i)=>{const p=pid&&S.players.find(x=>x.id===pid),k=K[i],f=p?fit(p,k):null,sel=rpSel&&rpSel.t===t&&rpSel.i===i;
        return `<button class="tok ${i===0?"gk":""} ${p?"":"empty"} ${sel?"sel":""}" data-pts="${t}:${i}" style="left:${XY[i][0]}%;top:${100-XY[i][1]}%;--rc:${p?RCOL[p.role]:"#fff"}" ${rpEdit?"":'tabindex="-1"'} aria-label="${p?esc(p.name):"Posto libero"}">
          <span class="tok-sh" aria-hidden="true"></span><span class="tok-pos f${f==null?"x":f}" title="${esc(POS[k])}">${k==="ATT"?"P":k}</span>
          <span class="tok-n">${p?jersey(i===0?{...p,role:"Portiere"}:{...p,role:p.role==="Portiere"?"Difensore":p.role}):"+"}</span>
          <span class="tok-l">${p?esc(surn(p)):"Libero"}</span></button>`}).join("")}</div>`};
  const teamHead=t=>{const c=ptCfg(e)[t];
    return `<div class="rp-team"><span class="rp-dot ${t?"b":"a"}"></span><b>Squadra ${t?"B":"A"}</b>${canEdit?`<span class="rp-cfg">
      <span class="rp-n"><button type="button" data-ptn="${t}:-1" aria-label="Un giocatore in meno" ${c.n<=5?"disabled":""}>−</button><b>${c.n}</b><button type="button" data-ptn="${t}:1" aria-label="Un giocatore in più" ${c.n>=11?"disabled":""}>+</button></span>
      <select data-ptm="${t}" aria-label="Modulo squadra ${t?"B":"A"}">${(PT_MODS[c.n]||[]).map(m=>`<option ${m===c.m?"selected":""}>${m}</option>`).join("")}</select></span>`
      :`<small>${c.n} giocatori · ${c.m}</small>`}</div>`};
  /* cambia numero o modulo: chi era in squadra resta, si risistema per ruolo; se servono altri posti si prendono i presenti fuori dal campo */
  const reCfg=(t,nc)=>{const V=view(),cfg=ptCfg(e).map(x=>({...x}));cfg[t]=nc;
    const LY=genLayout(nc.m),old=V[t].filter(Boolean),onOther=new Set(V[1-t].filter(Boolean));
    const outP=S.players.filter(p=>attRec(e,p.id).in&&!old.includes(p.id)&&!onOther.has(p.id)).map(p=>p.id);
    const dep=k=>Object.keys(ROLEPOS).find(r=>ROLEPOS[r].includes(k==="ATT"?"PS":k));
    const sc=(id,k)=>{const p=S.players.find(x=>x.id===id);if(!p)return 9;const f=fit(p,k);return f===2?0:f===1?1:(p.role===dep(k)||p.role2===dep(k))?2:(k==="POR")!==(p.role==="Portiere")?8:3};
    const T=Array(LY.k.length).fill(null),used=new Set();
    [old,outP].forEach((src,si)=>[0,1,2,3,8].forEach(lv=>LY.k.forEach((k,i)=>{if(T[i])return;const c=src.find(id=>!used.has(id)&&sc(id,k)<=lv);if(c){T[i]=c;used.add(c)}})));
    const P=[V[0].slice(),V[1].slice()];P[t]=T;e.pt=P;e.ptc=cfg;rpSel=null;dirty=true;autosave();draw()};
  const exHTML=()=>{const R=e.rep||[];return [...Array(nBlk(e)).keys()].map(i=>{const x=R[i]||{},has=x.t||x.d;
    return `<button class="rp-ex ${has?"":"empty"}" data-ex="${i}" ${canEdit?"":"disabled"}><span class="rp-num">${i+1}</span><span class="rp-tx"><small class="rp-lab">${EXN(i)}</small><b>${has?esc(x.t||EXN(i)):EXN(i)}</b><small>${has?esc(x.d||""):canEdit?"Tocca per scrivere titolo e descrizione":"Non ancora scritto"}</small></span>${canEdit?'<svg class="rp-pen" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>':""}</button>`}).join("")+(canEdit?`<button class="rp-add" id="rpAdd"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Aggiungi blocco</button>`:"")};
  const draw=()=>{const V=view(),d=pd(e.date);
    const on=new Set(V.flat().filter(Boolean));
    const pres=S.players.filter(p=>attRec(e,p.id).in),abs=S.players.filter(p=>!attRec(e,p.id).in).sort(bySur);
    const out=pres.filter(p=>!on.has(p.id)).sort(bySur);
    const selP=rpSel&&V[rpSel.t][rpSel.i];
    const st=ov.scrollTop;
    ov.innerHTML=`<button class="evo-back" aria-label="Indietro"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><div class="evo-in" role="dialog" aria-modal="true" aria-label="Scheda allenamento">
      <div class="cv-top rp-top"><span class="tr-ic"><svg viewBox="0 0 32 32" width="30" height="30" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <rect x="4.5" y="5.5" width="17" height="22" rx="2.6" fill="#c9a46a" stroke="#f1d39c" stroke-width="1.4"/>
  <rect x="7.5" y="9" width="11" height="15.5" rx="1" fill="#fff"/>
  <rect x="9.5" y="3.5" width="7" height="4" rx="1.3" fill="#e9eefc" stroke="#0d1a58" stroke-width="1.2"/>
  <path d="M9.6 13h6.8M9.6 16.2h6.8M9.6 19.4h4.2" stroke="#8aa0e6" stroke-width="1.3"/>
  <g transform="rotate(40 23.5 18)"><rect x="21.6" y="8.5" width="3.8" height="14" rx=".6" fill="#f0a21e" stroke="#fff" stroke-width="1"/><path d="M21.6 22.5l1.9 3.6 1.9-3.6z" fill="#f6d7b0" stroke="#fff" stroke-width="1"/><path d="M23.1 25.3l.4.8.4-.8z" fill="#0d1a58"/><rect x="21.6" y="7.2" width="3.8" height="2.4" rx=".6" fill="#ff7a8a" stroke="#fff" stroke-width="1"/></g>
</svg></span><div><small>Scheda allenamento</small><b>Allenamento n. ${trNum(e)}</b><span>${esc(dayLabel(e.date))}, ore ${esc(e.time)}${e.end?"–"+esc(e.end):""}</span></div></div>
      ${canEdit&&!FAM?`<div class="rp-info">
        <label class="rp-if"><span>Tema dell'allenamento</span><input id="rpTh" value="${esc(e.tth||"")}" placeholder="Es. costruzione dal basso" maxlength="90" enterkeyhint="done"></label>
      </div>`:e.tth?`<div class="rp-info"><div class="rp-if"><span>Tema dell'allenamento</span><b>${esc(e.tth)}</b></div></div>`:""}
      <div class="rp-sec rp-plan"><h4>Esercizi${(e.plan||[]).length&&drMins(e.plan)?`<small class="rp-min">${drMins(e.plan)} min</small>`:""}</h4>
        <div class="dr-list">${(e.plan||[]).map((x,i)=>canEdit&&!FAM?`<div class="dsw" data-dsw="${i}"><div class="dsw-acts"><button class="pl-act" data-dmod="${i}" tabindex="-1">${DR_PEN}<span>Modifica</span></button><button class="pl-act del" data-ddel="${i}" tabindex="-1">${DR_BIN}<span>Elimina</span></button></div>${drCardHTML(x,i,(e.plan.length>1?`<div class="dr-ord">${i?`<button type="button" data-up="${i}" aria-label="Sposta su">▲</button>`:""}${i<e.plan.length-1?`<button type="button" data-dn="${i}" aria-label="Sposta giù">▼</button>`:""}</div>`:""))}</div>`:drCardHTML(x,i)).join("")||`<div class="card sk-empty">${canEdit?"Nessun esercizio: creane uno o prendilo dall'archivio.":"Nessun esercizio inserito."}</div>`}</div>
        ${canEdit&&!FAM?`<div class="dr-add"><button class="btn" id="rpNew">+ Nuovo esercizio</button><button class="btn" id="rpArch">Dall'archivio</button></div>${true?`<button class="btn primary cv-pdf rp-pdf" id="rpPdf"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg><span>Crea PDF</span></button>`:""}`:""}</div>
      <div class="rp-sec"><h4>Partitella${e.pt&&canEdit?'<button class="rp-reset" id="rpReset">Ripristina</button>':""}</h4>
        ${pd(e.date).getDay()===2?`<button class="rp-tema ${e.tema?"":"empty"}" id="rpTema" ${canEdit?"":"disabled"}><span>Tema:</span><b>${e.tema?esc(e.tema):canEdit?"tocca per scriverlo":"non ancora scritto"}</b>${canEdit?'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>':""}</button>`:""}
        ${teamHead(0)}
        ${pitchHTML(0,V)}
        ${teamHead(1)}
        ${pitchHTML(1,V)}
        ${canEdit?`<div class="p-bar rp-bar ${rpEdit?"on":""}">${rpEdit?`<span>${rpSel?"Tocca un altro giocatore, anche dell'altra squadra, per scambiarli":"Tocca un giocatore per spostarlo o toglierlo"}</span>${rpSel&&selP?'<button class="btn small danger" id="rpDel">Togli</button>':""}<button class="btn small primary" id="rpDone">Fine</button>`:`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11V6a1.5 1.5 0 0 1 3 0v4"/><path d="M12 10V4.5a1.5 1.5 0 0 1 3 0V10"/><path d="M15 10V6.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-.5a6 6 0 0 1-5-2.7L4 14.5a1.6 1.6 0 0 1 2.6-1.8L9 15V11"/></svg><span>Tocca due volte un campo per modificare</span>`}</div>`:""}
        ${out.length?`<div class="rp-out"><h5>Fuori dal campo · ${out.length}</h5><div class="bench">${out.map(p=>`<button class="bch ${rpEdit&&rpSel?"pick":""}" data-ptb="${p.id}" style="--rc:${RCOL[p.role]}" ${rpEdit?"":"disabled"}><span class="tok-n">${jersey(p)}</span><span class="bch-t"><b>${nameHTML(p.name)}</b><small>${esc(POSS[(p.pos1||[])[0]]||p.role)}</small></span></button>`).join("")}</div></div>`:""}
        ${abs.length?`<p class="rp-abs"><em>Assenti</em>${abs.map(p=>nameHTML(p.name)).join(", ")}</p>`:""}
      </div>
      <div class="evo-act"><button class="btn" id="rpClose">Chiudi</button></div></div>`;
    ov.classList.add("static");ov.scrollTop=st;bind()};
  const pop=sel=>{if(red)return;const el=q(sel);el&&el.querySelectorAll(".tok-n,.tok-l").forEach(n=>n.animate([{transform:"scale(.6)",opacity:.3},{transform:"none",opacity:1}],{duration:460,easing:"cubic-bezier(.3,1.5,.5,1)"}))};
  const bind=()=>{
    q(".evo-back").onclick=close;q("#rpClose").onclick=close;
    /* esercizi della scheda: tocco = apri, trascina = Modifica/Elimina, frecce = ordine */
    const redraw=()=>{if(!ov.isConnected)return;lockScroll(true);const y=ov.scrollTop;draw();ov.scrollTop=y};
    const openEx=i=>{const idd=((e.plan||[])[i]||{}).id;if(!idd)return;openDrill({kind:"plan",ev:e,get:()=>(e.plan||[]).find(x=>x.id===idd),remove:()=>{e.plan=(e.plan||[]).filter(x=>x.id!==idd);if(!e.plan.length)delete e.plan},back:redraw})};
    if(canEdit&&!FAM){bindDrSwipe(ov.querySelector(".rp-plan"),openEx,openEx,i=>{e.plan.splice(i,1);if(!e.plan.length)delete e.plan;dirty=true;autosave();redraw()});
      ov.querySelectorAll(".rp-plan [data-up],.rp-plan [data-dn]").forEach(b=>b.onclick=ev=>{ev.stopPropagation();const i=+(b.dataset.up??b.dataset.dn),j=b.dataset.up!=null?i-1:i+1;[e.plan[i],e.plan[j]]=[e.plan[j],e.plan[i]];dirty=true;autosave();redraw()});
      const nb=q("#rpNew");if(nb)nb.onclick=()=>drChoose(nd=>{e.plan=e.plan||[];e.plan.push(drNew(nd));dirty=true;autosave();redraw();openEx(e.plan.length-1)});
      const ab=q("#rpArch");if(ab)ab.onclick=()=>openDrills(id,redraw);
      const pb=q("#rpPdf");if(pb)pb.onclick=()=>openDrillPdf(trainPdfOpts(e),pb);
      const th=q("#rpTh");if(th){th.oninput=()=>{const v=th.value.trim();if(v)e.tth=v;else delete e.tth;dirty=true;autosave()};th.onkeydown=ev=>{if(ev.key==="Enter"){ev.preventDefault();th.blur()}}}
}
    const tm=q("#rpTema");if(tm&&canEdit)tm.onclick=()=>sheet(`<h3>Tema della partitella</h3>
      <label class="field">Tema<input id="tm_v" value="${esc(e.tema||"")}" placeholder="Es. superiorità numerica sulle fasce" maxlength="120"></label>
      <div class="sheet-actions">${e.tema?'<button class="btn danger" id="tm_clr">Svuota</button>':"<span></span>"}<div><button class="btn" id="tm_no">Annulla</button><button class="btn primary" id="tm_ok">Fatto</button></div></div>`,
      bg=>{bg.style.zIndex=60;const g=x=>bg.querySelector(x);g("#tm_no").onclick=closeSheet;
        const set=v=>{if(v)e.tema=v;else delete e.tema;dirty=true;closeSheet();autosave();draw()};
        const cl=g("#tm_clr");if(cl)cl.onclick=()=>{if(!cl.dataset.c){cl.dataset.c=1;cl.textContent="Conferma";return}set("")};
        g("#tm_ok").onclick=()=>set(g("#tm_v").value.trim());
        g("#tm_v").addEventListener("keydown",k=>{if(k.key==="Enter"){k.preventDefault();set(g("#tm_v").value.trim())}})});
    const rs=q("#rpReset");if(rs)rs.onclick=()=>{if(!rs.dataset.c){rs.dataset.c=1;rs.textContent="Conferma ripristino";return}delete e.pt;delete e.ptc;rpSel=null;dirty=true;autosave();draw()};
    const dn=q("#rpDone");if(dn)dn.onclick=()=>{rpEdit=false;rpSel=null;draw()};
    ov.querySelectorAll("[data-ptn]").forEach(b=>b.onclick=()=>{const [t,d]=b.dataset.ptn.split(":").map(Number),c=ptCfg(e)[t],n=Math.min(11,Math.max(5,c.n+d));if(n===c.n)return;
      const mods=PT_MODS[n]||[];reCfg(t,{n,m:mods[0]})});
    ov.querySelectorAll("[data-ptm]").forEach(sl=>sl.onchange=()=>{const t=+sl.dataset.ptm;reCfg(t,{n:ptCfg(e)[t].n,m:sl.value})});
    const dl=q("#rpDel");if(dl)dl.onclick=()=>{const s=rpSel;mut(P=>{P[s.t][s.i]=null});rpSel=null;draw()};
    if(!canEdit)return;
    ov.querySelectorAll("[data-ptp]").forEach(pt=>pt.addEventListener("pointerup",ev=>{if(rpEdit&&ev.target.closest(".tok"))return;const now=Date.now();
      if(now-rpTap<330){rpTap=0;rpEdit=!rpEdit;rpSel=null;draw();
        if(!red)ov.querySelectorAll(".pt-pitch").forEach(p=>p.animate([{transform:"scale(1)"},{transform:rpEdit?"scale(1.025)":"scale(.985)"},{transform:"scale(1)"}],{duration:420,easing:"cubic-bezier(.3,1.3,.5,1)"}))}
      else rpTap=now}));
    if(!rpEdit)return;
    ov.querySelectorAll("[data-pts]").forEach(b=>b.onclick=()=>{const [t,i]=b.dataset.pts.split(":").map(Number);
      if(!rpSel){rpSel={t,i};draw();return}
      if(rpSel.t===t&&rpSel.i===i){rpSel=null;draw();return}
      const a=rpSel;mut(P=>{const x=P[a.t][a.i];P[a.t][a.i]=P[t][i];P[t][i]=x});rpSel=null;draw();
      pop(`[data-pts="${t}:${i}"]`);pop(`[data-pts="${a.t}:${a.i}"]`)});
    ov.querySelectorAll("[data-ptb]").forEach(b=>b.onclick=()=>{if(!rpSel){toast("Prima tocca il posto in campo dove metterlo");return}
      const s=rpSel;mut(P=>{P[s.t][s.i]=b.dataset.ptb});rpSel=null;draw();pop(`[data-pts="${s.t}:${s.i}"]`)})};
  const editEx=(i,isNew)=>{const R=e.rep||[],x=R[i]||{};
    sheet(`<h3>${EXN(i)}</h3>
      <label class="field">Titolo<input id="ex_t" value="${esc(x.t||"")}" placeholder="Es. Rondo 4 contro 2" maxlength="80"></label>
      <label class="field">Descrizione<textarea id="ex_d" rows="6" placeholder="Come si svolge, durata, obiettivo…">${esc(x.d||"")}</textarea></label>
      <div class="sheet-actions">${!isNew&&(x.t||x.d||i>=3)?`<button class="btn danger" id="ex_clr">${i>=3?"Elimina blocco":"Svuota"}</button>`:"<span></span>"}<div><button class="btn" id="ex_no">Annulla</button><button class="btn primary" id="ex_ok">${isNew?"Aggiungi":"Fatto"}</button></div></div>`,
    bg=>{bg.style.zIndex=60;const g=s=>bg.querySelector(s);
      g("#ex_no").onclick=closeSheet;
      const set=(v,del)=>{const r=(e.rep||[]).slice();while(r.length<Math.max(3,i+1))r.push(null);if(del&&i>=3)r.splice(i,1);else r[i]=v;
        if(isNew&&!v){closeSheet();return}
        e.rep=r.some(Boolean)||r.length>3?r:undefined;if(!e.rep)delete e.rep;dirty=true;closeSheet();autosave();draw();if(del&&i>=3)return;
        if(!red){const c=q(`[data-ex="${i}"]`);c&&c.animate([{transform:"scale(.96)",opacity:.6},{transform:"none",opacity:1}],{duration:420,easing:"cubic-bezier(.3,1.4,.5,1)"})}};
      const cl=g("#ex_clr");if(cl)cl.onclick=()=>{if(!cl.dataset.c){cl.dataset.c=1;cl.textContent="Conferma";return}set(null,true)};
      g("#ex_ok").onclick=()=>{const t=g("#ex_t").value.trim(),d=g("#ex_d").value.trim();set(t||d?{t,d}:(isNew?null:(i>=3?{t:"",d:""}:null)))}})};
  const close=()=>{if(!ov.id)return;ov.id="";autosave();
    const back=()=>{onClose&&onClose();if(!$("#trOpen"))lockScroll(false)};
    if(red){ov.remove();back();return}
    ov.style.pointerEvents="none";
    const top=q(".rp-top"),btn=document.querySelector("#trOpen #trRep");
    ov.querySelectorAll(".rp-sec,.evo-act,.evo-back").forEach(el=>el.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY(44px) scale(.95)"}],{duration:300,easing:"cubic-bezier(.4,0,.8,.4)",fill:"forwards"}));
    if(btn&&top){const r=btn.getBoundingClientRect(),c=top.getBoundingClientRect();
      [...top.children].forEach(el=>el.animate([{opacity:1},{opacity:0}],{duration:200,fill:"forwards"}));
      top.animate([{transform:"none",opacity:1},{transform:`translate(${r.left-c.left}px,${r.top-c.top}px) scale(${r.width/c.width},${r.height/c.height})`,opacity:.5}],{duration:500,delay:50,easing:"cubic-bezier(.5,0,.15,1)",fill:"forwards"})}
    let ended=false;const end=()=>{if(ended)return;ended=true;ov.remove();back()};
    ov.animate([{opacity:1},{opacity:1,offset:.65},{opacity:0}],{duration:600,easing:"ease",fill:"forwards"}).onfinish=end;setTimeout(end,720)};
  draw();ov.classList.remove("static");
  /* apertura: l'intestazione nasce dal tasto Resoconto, le sezioni salgono una dopo l'altra */
  if(!red)try{const top=q(".rp-top");
    if(fromEl&&fromEl.isConnected){top.style.transformOrigin="0 0";const r=fromEl.getBoundingClientRect(),c=top.getBoundingClientRect();
      top.animate([{transform:`translate(${r.left-c.left}px,${r.top-c.top}px) scale(${r.width/c.width},${r.height/c.height})`},{transform:"none"}],{duration:540,easing:E});
      [...top.children].forEach(el=>el.animate([{opacity:0},{opacity:0,offset:.4},{opacity:1}],{duration:500}))}
    ov.querySelectorAll(".rp-ex").forEach((el,i)=>el.animate([{opacity:0,transform:"translateY(26px) scale(.96)"},{opacity:1,transform:"none"}],{duration:480,delay:160+i*70,easing:"cubic-bezier(.25,1.3,.4,1)",fill:"backwards"}));
    [...ov.querySelectorAll(".rp-sec")].slice(1).concat([q(".evo-act")]).forEach((el,i)=>el.animate([{opacity:0,transform:"translateY(40px)"},{opacity:1,transform:"none"}],{duration:520,delay:360+i*90,easing:E,fill:"backwards"}));
    ov.querySelector(".rp-sec h4").animate([{opacity:0},{opacity:1}],{duration:400,delay:120,fill:"backwards"})}catch(_){}
  ov.addEventListener("click",ev=>{if(ev.target===ov)close()});
}
/* ---------- LINK VEO ---------- */
const VEO_IC='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5.5" width="13" height="13" rx="2.5"/><path d="M15.5 10l6-3.5v11l-6-3.5z"/></svg>';
function veoCard(e){const u=e.veo,ed=canEdit;
  if(!u&&!ed)return `<div class="card veo off"><span class="veo-ic">${VEO_IC}</span><span class="veo-tx"><b>Link Veo</b><small>Video non ancora disponibile</small></span></div>`;
  const pen=ed?`<button class="veo-ed" id="veoEdit" aria-label="${u?"Modifica link":"Aggiungi link"}">${u?'<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>':"Aggiungi"}</button>`:"";
  return u?`<div class="card veo"><a class="veo-go" href="${esc(u)}" target="_blank" rel="noopener"><span class="veo-ic">${VEO_IC}</span><span class="veo-tx"><b>Link Veo</b><small>Guarda il video della partita</small></span><svg class="veo-ar" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg></a>${pen}</div>`
    :`<div class="card veo off"><span class="veo-ic">${VEO_IC}</span><span class="veo-tx"><b>Link Veo</b><small>Nessun video ancora</small></span>${pen}</div>`}
function editVeo(e,after){
  sheet(`<h3>Link Veo</h3>
    <label class="field">Link del video<input id="veo_u" type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" value="${esc(e.veo||"")}" placeholder="https://app.veo.co/matches/…"></label>
    <p class="ev-sub" id="veo_err" hidden style="color:var(--loss)">Il link non sembra valido.</p>
    <div class="sheet-actions">${e.veo?'<button class="btn danger" id="veo_clr">Svuota</button>':"<span></span>"}<div><button class="btn" id="veo_no">Annulla</button><button class="btn primary" id="veo_ok">Fatto</button></div></div>`,
  bg=>{bg.style.zIndex=60;const g=x=>bg.querySelector(x);g("#veo_no").onclick=closeSheet;
    const set=v=>{if(v)e.veo=v;else delete e.veo;dirty=true;closeSheet();autosave();after&&after()};
    const ok=()=>{let v=g("#veo_u").value.trim();if(!v){set("");return}
      if(!/^https?:\/\//i.test(v))v="https://"+v;
      try{const x=new URL(v);if(!x.hostname.includes("."))throw 0;set(x.href)}catch(_){g("#veo_err").hidden=false}};
    g("#veo_ok").onclick=ok;g("#veo_u").addEventListener("keydown",k=>{if(k.key==="Enter"){k.preventDefault();ok()}});
    const cl=g("#veo_clr");if(cl)cl.onclick=()=>{if(!cl.dataset.c){cl.dataset.c=1;cl.textContent="Conferma";return}set("")}})}
/* ---------- CONVOCAZIONI ---------- */
/* di default tutti convocati: in e.nc restano solo gli esclusi */
let cvT=null;
const TICK='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
function convSplit(e){const all=S.players.slice().sort(bySur);
  /* famiglie: valgono le convocazioni pubblicate (chi era convocato al momento della pubblicazione); gli altri sono i non convocati */
  if(FAM){if(!(e.cv&&e.cv.p))return {all,yes:[],no:[],wait:true};const y=new Set(e.cv.yes||[]);return {all,yes:all.filter(p=>y.has(p.id)),no:all.filter(p=>!y.has(p.id))}}
  const nc=new Set(e.nc||[]);return {all,yes:all.filter(p=>!nc.has(p.id)),no:all.filter(p=>nc.has(p.id))}}
function convToggle(e,pid){const s=new Set(e.nc||[]);s.has(pid)?s.delete(pid):s.add(pid);const l=[...s].filter(id=>S.players.some(p=>p.id===id));if(l.length)e.nc=l;else delete e.nc;dirty=true;ncPurge(e);return !s.has(pid)}
/* chi non è convocato esce da tutti i tempi della formazione di quella partita (il suo posto resta libero) */
function ncPurge(e){const t=e&&(S.tactics||{})[e.id];if(!t||!e.nc||!e.nc.length)return false;const nc=new Set(e.nc);let ch=false;
  const PS=t.periods||[t];
  /* quante volte ciascuno è già in campo nella partita: a parità si sceglie chi gioca meno */
  const used=id=>PS.reduce((n,P)=>n+((P.slots||[]).some(x=>x.pid===id)?1:0),0);
  PS.forEach(P=>(P.slots||[]).forEach((sl,i)=>{if(!sl.pid||!nc.has(sl.pid))return;sl.pid=null;ch=true;
    /* il posto si riempie: 1) chi ha quel ruolo, 2) chi ce l'ha come seconda scelta, 3) uno dello stesso reparto */
    const k=(SLOTPOS[P.module]||[])[i];if(!k)return;
    const on=new Set(P.slots.map(x=>x.pid).filter(Boolean));
    const rep=Object.keys(ROLEPOS).find(r=>ROLEPOS[r].includes(k));
    const pool=S.players.filter(p=>!nc.has(p.id)&&!on.has(p.id)&&((k==="POR")===(p.role==="Portiere")));
    const rank=p=>{const f=fitSlot(p,P.module,i);return f===2?0:f===1?1:(p.role===rep||p.role2===rep)?2:9};
    const best=pool.map(p=>({p,r:rank(p),u:used(p.id)})).filter(x=>x.r<9).sort((a,b)=>a.r-b.r||a.u-b.u||bySur(a.p,b.p))[0];
    if(best)sl.pid=best.p.id}));
  if(t.cap&&nc.has(t.cap)){delete t.cap;ch=true}if(t.vice&&nc.has(t.vice)){delete t.vice;ch=true}
  if(ch)dirty=true;return ch}
function convCount(c){return `${c.yes.length}<i>/${c.all.length}</i>`}
function cvRitHTML(e){const r=ritrovo(e),cus=!!(e.rit&&r!==ritDefault(e));
  return `<div class="card cv-rit"><div class="cv-rit-t"><small>Ritrovo</small><b>Ore ${esc(r||"—")}</b><span>${cus?`Scelto da te · calcio d'inizio ${esc(e.time||"")}`:"Un'ora prima del calcio d'inizio"}</span>${e.cv&&e.cv.p?'<em class="cv-rit-w" hidden>Il PDF già pubblicato ha ancora il vecchio orario: ricrealo con il tasto qui sotto.</em>':""}</div>
    <div class="cv-rit-c"><label class="cv-rit-in"><span>Cambia</span><input type="time" id="cv_rit" value="${esc(r)}" step="300" aria-label="Ora di ritrovo"></label>${cus?'<button type="button" class="cv-rit-reset" id="cv_rit0">Un\'ora prima</button>':""}</div></div>`}
function bindCvRit(root,e){const inp=root.querySelector("#cv_rit");if(!inp)return;
  const apply=v=>{const old=ritrovo(e);
    if(!v||v===ritDefault(e))delete e.rit;else e.rit=v;
    if(ritrovo(e)===old)return;
    dirty=true;autosave();
    const card=root.querySelector(".cv-rit"),warn=!!(e.cv&&e.cv.p);
    card.outerHTML=cvRitHTML(e);bindCvRit(root,e);
    const w=root.querySelector(".cv-rit-w");if(w&&warn)w.hidden=false;
    toast("Ritrovo alle "+ritrovo(e))};
  inp.addEventListener("change",()=>apply(inp.value));
  inp.addEventListener("keydown",ev=>{if(ev.key==="Enter"){ev.preventDefault();inp.blur()}});
  const r0=root.querySelector("#cv_rit0");if(r0)r0.onclick=()=>apply("")}
function convView(e){const c=convSplit(e);if(!c.all.length)return "";
  if(c.wait)return `<div class="card cv-card"><div class="cv-h"><span>Convocati</span></div><p class="ev-sub">Convocazioni non ancora pubblicate.</p></div>`;
  return `<div class="card cv-card"><div class="cv-h"><span>Convocati</span><b>${convCount(c)}</b></div>
    ${c.yes.length?`<ul class="cv-ul">${c.yes.map(p=>`<li><span>${nameHTML(p.name)}</span></li>`).join("")}</ul>`:'<p class="ev-sub">Nessun convocato.</p>'}
    ${c.no.length?`<div class="cv-no"><div class="cv-h"><span>Non convocati</span><b>${c.no.length}</b></div><ul class="cv-ul">${c.no.map(p=>`<li><span>${nameHTML(p.name)}</span></li>`).join("")}</ul></div>`:""}</div>`}
function convEditHTML(e){const c=convSplit(e),nc=new Set(e.nc||[]);if(!c.all.length)return "";
  return `<div class="card cv-card edit"><div class="cv-h"><span>Convocati</span><b id="cvN">${convCount(c)}</b></div>
    <p class="ev-sub cv-help">Togli la spunta a chi non è convocato.</p>
    <div class="at-list">${c.all.map(p=>{const on=!nc.has(p.id);return `<button class="at-row cv-row ${on?"on":""}" data-cv="${p.id}" aria-pressed="${on}" style="--sc:${on?"var(--win)":"var(--loss)"}"><span class="at-ck" aria-hidden="true">${TICK}</span><span class="at-nm">${nameHTML(p.name)}</span></button>`}).join("")}</div></div>`}
function bindConv(root,e0,after){root.querySelectorAll("[data-cv]").forEach(b=>b.onclick=()=>{if(!canEdit)return;
  const e=S.events.find(x=>x.id===e0.id)||e0;const on=convToggle(e,b.dataset.cv);b.classList.toggle("on",on);b.setAttribute("aria-pressed",on);b.style.setProperty("--sc",on?"var(--win)":"var(--loss)");
  const n=root.querySelector("#cvN");if(n)n.innerHTML=convCount(convSplit(e));if(navigator.vibrate)navigator.vibrate(8);after&&after()})}
function convRow(e){if(FAM)return e.cv&&e.cv.p?cvPubHTML(e,true)+convView(e):`<div class="drow cv-drow"><span class="dic"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l2 2 4-4"/><rect x="4" y="4" width="16" height="17" rx="2.5"/><path d="M9 2.5h6v3H9z"/></svg></span><div><small>Convocazioni</small><div>Non ancora pubblicate</div></div></div>`;
  const c=convSplit(e);if(!c.all.length)return "";
  return `<div class="drow cv-drow"><span class="dic"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l2 2 4-4"/><rect x="4" y="4" width="16" height="17" rx="2.5"/><path d="M9 2.5h6v3H9z"/></svg></span><div><small>Convocati</small><div>${c.no.length?`${c.yes.length} su ${c.all.length}`:`Tutti (${c.all.length})`}</div>${c.no.length?`<p class="cv-out"><em>Non convocati</em>${c.no.map(p=>nameHTML(p.name)).join(", ")}</p>`:""}${e.cv&&e.cv.p?cvPubHTML(e,true):""}</div></div>`}
function openConv(id,fromEl){
  let e=S.events.find(x=>x.id===id);if(!e)return;
  /* si lavora sempre sulla partita "viva": se nel frattempo sono arrivati dati nuovi, l'oggetto vecchio non va più usato */
  const fresh=()=>(e=S.events.find(x=>x.id===id)||e);
  const ncKey=()=>JSON.stringify((e.nc||[]).slice().sort());let ncAt=ncKey();
  /* convocati cambiati dopo la pubblicazione: il PDF per le famiglie si rifà da solo */
  const republish=()=>{fresh();const k=ncKey();if(k===ncAt)return;ncAt=k;if(!(e.cv&&e.cv.p)||!canEdit||FAM)return;
    const ev=e;toast("Aggiorno il PDF delle convocazioni…");
    convPdf(ev).then(({cv})=>cvPublish(ev,cv,true)).then(ok=>{toast(ok?"PDF delle convocazioni aggiornato":"Non riesco ad aggiornare il PDF: rifallo con il tasto");
      if(ov.isConnected&&!edit){const y=ov.scrollTop;draw();ov.scrollTop=y}
      const under=$("#evOpen"),rowEl=under&&under.querySelector(".cv-drow");if(rowEl&&!ov.isConnected){rowEl.outerHTML=convRow(ev);bindCvPub(under)}})
      .catch(()=>toast("Non riesco ad aggiornare il PDF: rifallo con il tasto"))};
  let edit=false;const red=reducedM()||!document.body.animate,E="cubic-bezier(.22,1,.36,1)";
  const old=$("#cvOpen");if(old)old.remove();
  const ov=document.createElement("div");ov.className="evo cvo";ov.id="cvOpen";document.body.appendChild(ov);lockScroll(true);
  const q=x=>ov.querySelector(x);
  /* le righe entrano una dopo l'altra, solo con spostamento e trasparenza */
  const stagger=d0=>ov.querySelectorAll(".cv-card > .cv-ul > li,.cv-row,.cv-no").forEach((el,i)=>el.animate([{opacity:0,transform:"translateX(-16px)"},{opacity:1,transform:"none"}],{duration:380,delay:d0+Math.min(i,13)*26,easing:E,fill:"backwards"}));
  /* apertura: l'intestazione nasce dal tasto "Convocazioni" e si allarga, l'elenco sale da sotto */
  const enter=()=>{if(red)return;const top=q(".cv-top"),card=q(".cv-card"),act=q(".evo-act");
    if(fromEl){const r=fromEl.getBoundingClientRect(),c=top.getBoundingClientRect();
      top.animate([{transform:`translate(${r.left-c.left}px,${r.top-c.top}px) scale(${r.width/c.width},${r.height/c.height})`,borderRadius:"14px"},{transform:"none"}],{duration:560,easing:E});
      [...top.children].forEach(el=>el.animate([{opacity:0},{opacity:0,offset:.4},{opacity:1}],{duration:520}))}
    else top.animate([{opacity:0,transform:"translateY(-18px) scale(.95)"},{opacity:1,transform:"none"}],{duration:440,easing:E});
    if(card)card.animate([{opacity:0,transform:"translateY(56px) scale(.94)"},{opacity:1,transform:"none"}],{duration:540,delay:80,easing:E,fill:"backwards"});
    act.animate([{opacity:0,transform:"translateY(26px)"},{opacity:1,transform:"none"}],{duration:420,delay:300,easing:E,fill:"backwards"});
    const ed=q(".evo-edit");if(ed)ed.animate([{opacity:0,transform:"translateX(12px) scale(.9)"},{opacity:1,transform:"none"}],{duration:420,delay:160,easing:E,fill:"backwards"});
    stagger(210)};
  /* chiusura: l'elenco scende, l'intestazione si rimpicciolisce dentro il tasto da cui era uscita */
  const close=()=>{if(!ov.id)return;ov.id="";fresh();autosave();if(edit)republish();
    /* niente lavoro pesante prima di animare: sotto si aggiorna solo la riga "Convocati", il resto a fine animazione */
    const under=$("#evOpen"),rowEl=under&&under.querySelector(".cv-drow");if(rowEl){rowEl.outerHTML=convRow(e);bindCvPub(under)}
    const overM=!!$("#mOpen");if(!under&&!overM)lockScroll(false);
    const done=()=>{ov.remove();const y=window.scrollY;anim="";render();window.scrollTo(0,y);if(overM&&$("#mOpen"))drawMatch()};
    if(red){done();return}
    ov.style.pointerEvents="none";
    const top=q(".cv-top"),btn=under&&under.querySelector("#evConv");
    ov.querySelectorAll(".cv-card,.evo-act,.evo-back,.evo-edit").forEach(el=>el.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY(44px) scale(.95)"}],{duration:300,easing:"cubic-bezier(.4,0,.8,.4)",fill:"forwards"}));
    if(btn){const r=btn.getBoundingClientRect(),c=top.getBoundingClientRect();
      [...top.children].forEach(el=>el.animate([{opacity:1},{opacity:0}],{duration:200,fill:"forwards"}));
      top.animate([{transform:"none",opacity:1},{transform:`translate(${r.left-c.left}px,${r.top-c.top}px) scale(${r.width/c.width},${r.height/c.height})`,opacity:.6}],{duration:520,delay:60,easing:"cubic-bezier(.5,0,.15,1)",fill:"forwards"});
      btn.animate([{transform:"scale(1)"},{transform:"scale(1.08)"},{transform:"scale(1)"}],{duration:360,delay:520,easing:"cubic-bezier(.3,.7,.4,1.4)"})}
    else top.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY(-18px) scale(.95)"}],{duration:300,easing:"ease-in",fill:"forwards"});
    const fin=ov.animate([{opacity:1},{opacity:1,offset:.7},{opacity:0}],{duration:640,easing:"ease",fill:"forwards"});
    let ended=false;const end=()=>{if(ended)return;ended=true;done()};fin.onfinish=end;setTimeout(end,760)};
  const draw=first=>{fresh();
    ov.innerHTML=`${canEdit?`<button class="evo-edit ${edit?"on":""}" id="cv_mode">${edit?"Fine":"Modifica"}</button>`:""}<button class="evo-back" aria-label="Indietro"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><div class="evo-in" role="dialog" aria-modal="true" aria-label="Convocazioni">
      <div class="cv-top">${crestImg(e.opponent,false)}<div><small>Convocazioni</small><b>vs ${esc(e.opponent)}</b><span>${esc(dayLabel(e.date))}, ore ${esc(e.time)} · ${e.home?"in casa":"in trasferta"}</span></div></div>
      ${edit?convEditHTML(e):(canEdit&&!FAM&&e.type==="partita"?cvRitHTML(e):"")+convView(e)+cvPubHTML(e)}
      <div class="evo-act">${edit?'<button class="btn primary" id="cv_done">Fatto</button>':'<button class="btn" id="cv_close">Chiudi</button>'+(convSplit(e).yes.length?'<button class="btn primary cv-pdf" id="cv_pdf"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/></svg><span>'+(e.cv?"Crea e carica (nuovo)":"Carica e condividi")+'</span></button>':'')}</div></div>`;
    if(!first)ov.classList.add("static");
    q(".evo-back").onclick=close;const c=q("#cv_close");if(c)c.onclick=close;const pb=q("#cv_pdf");if(pb)pb.onclick=()=>{fresh();autosave();ncAt=ncKey();openConvPdf(e,pb,()=>{if(ov.isConnected){const y=ov.scrollTop;draw();ov.scrollTop=y}})};bindCvPub(ov,()=>{if(ov.isConnected){const y=ov.scrollTop;draw();ov.scrollTop=y}});bindCvRit(ov,e);
    /* cambio tra elenco e spunte: la scheda fa un piccolo rimbalzo e le righe rientrano a cascata */
    const tog=()=>{const wasEdit=edit;edit=!edit;ov.scrollTop=0;draw();if(wasEdit)republish();if(red)return;
      const card=q(".cv-card");if(card)card.animate([{transform:"scale(.96)",opacity:.5},{transform:"none",opacity:1}],{duration:420,easing:E});
      q(".evo-act").animate([{opacity:0,transform:"translateY(14px)"},{opacity:1,transform:"none"}],{duration:360,delay:120,easing:E,fill:"backwards"});stagger(40)};
    const m=q("#cv_mode");if(m)m.onclick=tog;const dn=q("#cv_done");if(dn)dn.onclick=tog;
    if(edit)bindConv(ov,e,autosave)};
  draw(true);enter();
  ov.addEventListener("click",ev=>{if(ev.target===ov)close()});
}
/* ---------- PDF CONVOCAZIONI (disegnato su canvas, nessuna libreria esterna) ---------- */
const GGF=["Domenica","Lunedì","Martedì","Mercoledì","Giovedì","Venerdì","Sabato"];
function pdfFromJpeg(jpg,w,h){ /* PDF A4 di una pagina con dentro l'immagine JPEG */
  const enc=new TextEncoder(),parts=[],offs=[];let len=0;
  const put=x=>{const b=typeof x==="string"?enc.encode(x):x;parts.push(b);len+=b.length};
  const W=595.28,H=841.89,cs=`q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
  put("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const obj=(n,s)=>{offs[n]=len;put(`${n} 0 obj\n${s}\nendobj\n`)};
  obj(1,"<< /Type /Catalog /Pages 2 0 R >>");
  obj(2,"<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>`);
  obj(4,`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
  offs[5]=len;put(`5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`);put(jpg);put("\nendstream\nendobj\n");
  const x=len;put("xref\n0 6\n0000000000 65535 f \n"+[1,2,3,4,5].map(n=>String(offs[n]).padStart(10,"0")+" 00000 n \n").join(""));
  put(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts,{type:"application/pdf"})}
function loadImg(src){return new Promise(r=>{if(!src)return r(null);const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=src})}
async function convCanvas(e){
  try{await Promise.all(["400","600","700","800"].map(w=>document.fonts.load(`${w} 20px Sora`)))}catch(_){}
  const s=7.88,W=Math.round(210*s),H=Math.round(297*s); /* circa 200 dpi */
  const cv=document.createElement("canvas");cv.width=W;cv.height=H;const g=cv.getContext("2d");
  const F=(w,pt)=>`${w} ${pt*0.3528*s}px Sora, system-ui, sans-serif`, M=v=>v*s;
  const txt=(t,x,y,font,col,o={})=>{g.font=font;g.fillStyle=col;g.textAlign=o.al||"left";g.textBaseline=o.bl||"alphabetic";
    if("letterSpacing" in g)g.letterSpacing=o.ls?(o.ls+"px"):"0px";g.fillText(t,x,y);if("letterSpacing" in g)g.letterSpacing="0px"};
  const wrap=(t,font,maxW,n)=>{g.font=font;const w=String(t).split(/\s+/),L=[];let cur="";
    w.forEach(x=>{const tr=cur?cur+" "+x:x;if(g.measureText(tr).width>maxW&&cur){L.push(cur);cur=x}else cur=tr});if(cur)L.push(cur);
    if(L.length>n){L.length=n;let l=L[n-1];while(l&&g.measureText(l+"…").width>maxW)l=l.slice(0,-1);L[n-1]=l+"…"}return L};
  const rr=(x,y,w,h,r)=>{g.beginPath();g.roundRect?g.roundRect(x,y,w,h,r):g.rect(x,y,w,h)};
  const ink="#0e1838",mute="#59637f",line="#e2e6ee";
  const [bg,opp,us]=await Promise.all([loadImg(MATCHBG),loadImg(logoOf(e.opponent)),loadImg((S.logos||{})[S.team]||LOGO)]);
  g.fillStyle="#fff";g.fillRect(0,0,W,H);
  /* intestazione blu con foto in trasparenza e taglio diagonale */
  const hh=M(96),gr=g.createLinearGradient(0,0,W*.55,hh*1.6);gr.addColorStop(0,"#2747bd");gr.addColorStop(.55,"#13286e");gr.addColorStop(1,"#0b1854");
  g.fillStyle=gr;g.fillRect(0,0,W,hh);
  if(bg){g.save();g.beginPath();g.rect(0,0,W,hh);g.clip();g.globalAlpha=.22;g.globalCompositeOperation="luminosity";const k=Math.max(W/bg.width,hh/bg.height);
    g.drawImage(bg,(W-bg.width*k)/2,(hh-bg.height*k)/2,bg.width*k,bg.height*k);g.restore()}
  g.fillStyle="#fff";g.beginPath();g.moveTo(0,hh+1);g.lineTo(W,M(87));g.lineTo(W,hh+1);g.closePath();g.fill();
  const giornata=e.note&&/^Giornata/i.test(e.note)?e.note:"";
  txt([S.categoria,giornata].filter(Boolean).join(" · ").toUpperCase(),M(14),M(17),F(700,10),"#f1d39c",{ls:M(.85)});
  txt("Convocazioni",M(13.6),M(31),F(800,34),"#fff",{ls:-M(.24)});
  g.globalAlpha=.88;txt(matchTitle(e),M(14),M(38.5),F(600,11),"#fff");g.globalAlpha=1;
  const crest=(img,cx,name)=>{const h=M(33),cy=M(64);g.save();g.shadowColor="rgba(0,0,0,.35)";g.shadowBlur=M(4);g.shadowOffsetY=M(2);
    if(img){const w=h*img.width/img.height;g.drawImage(img,cx-w/2,cy-h/2,w,h)}
    else{g.fillStyle="rgba(255,255,255,.14)";g.beginPath();g.arc(cx,cy,h/2.2,0,7);g.fill();g.shadowColor="transparent";
      txt(String(name||"?").split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase(),cx,cy,F(800,20),"#fff",{al:"center",bl:"middle"})}
    g.restore()};
  const L=e.home?us:opp,R=e.home?opp:us;crest(L,M(52),e.home?S.team:e.opponent);crest(R,M(158),e.home?e.opponent:S.team);
  g.globalAlpha=.75;txt("VS",M(105),M(56),F(800,13),"#fff",{al:"center",ls:M(.45)});g.globalAlpha=1;
  txt(e.time||"",M(105),M(68),F(800,24),"#fff",{al:"center"});
  /* data in alto a destra */
  const d=pd(e.date);
  txt(GGF[d.getDay()].toUpperCase(),M(196),M(17),F(700,10),"#f1d39c",{al:"right",ls:M(.85)});
  txt(`${d.getDate()} ${MESI[d.getMonth()]}`,M(196),M(28),F(800,20),"#fff",{al:"right"});
  /* due riquadri: ritrovo (scelto dal mister o un'ora prima) e dove, con più spazio all'indirizzo */
  const cy0=M(101),ch=M(34),rw=56,dw=182-rw-4;
  const box=(x,w,hl)=>{g.save();rr(M(x),cy0,M(w),ch,M(5));
    if(hl){const gg=g.createLinearGradient(M(x),cy0,M(x+w),cy0+ch);gg.addColorStop(0,"#c9a46a");gg.addColorStop(1,"#a8833f");g.fillStyle=gg;g.fill()}
    else{g.fillStyle="#f1f3f7";g.fill();g.strokeStyle=line;g.lineWidth=M(.3);g.stroke()}g.restore()};
  const lab=(t,x,c)=>txt(t.toUpperCase(),M(x),M(101+6.6),F(700,7.5),c,{ls:M(.37)});
  box(14,rw,true);lab("Ritrovo",18.5,"rgba(255,255,255,.85)");
  const rit=ritrovo(e);
  txt(rit?"Ore "+rit:"—",M(18.5),M(101+19),F(800,26),"#fff",{bl:"middle",ls:-M(.1)});
  g.globalAlpha=.85;txt(`Calcio d'inizio ${e.time||""}`,M(18.5),M(101+29),F(600,9),"#fff");g.globalAlpha=1;
  const dx=14+rw+4;box(dx,dw);lab(e.home?"Dove · in casa":"Dove · trasferta",dx+4.5,mute);
  const pl=String(e.place||"").trim(),ci=pl.indexOf(","),pn=ci>0?pl.slice(0,ci):pl,pa=ci>0?pl.slice(ci+1).trim():"";
  const tx=dx+4.5,tw=dw-9;
  const nl=wrap(pn||"Da definire",F(800,16),M(tw),pa?1:2),al=pa?wrap(pa,F(700,13.5),M(tw-7.5),2):[];
  const bh=nl.length*6.6+al.length*5.8,y1=101+9+(25-bh)/2+5; /* blocco centrato nel riquadro */
  nl.forEach((l,i)=>txt(l,M(tx),M(y1+i*6.6),F(800,16),ink));
  if(al.length){ /* indirizzo con il segnaposto, grande e ben leggibile */
    const py=y1+nl.length*6.6+0.6;
    g.save();g.translate(M(tx),M(py-4.6));g.scale(M(5.4)/24,M(5.4)/24);g.strokeStyle="#2747bd";g.lineWidth=2.4;g.lineCap=g.lineJoin="round";
    g.stroke(new Path2D("M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"));g.beginPath();g.arc(12,9.5,2.5,0,7);g.stroke();g.restore();
    al.forEach((l,i)=>txt(l,M(tx+7.5),M(py+i*5.8),F(700,13.5),"#2747bd"))}
  /* elenco convocati in due colonne */
  const nk=p=>{const n=parseInt(p.num,10);return isNaN(n)?999:n};
  const yes=convSplit(e).yes.slice().sort((a,b)=>nk(a)-nk(b)||bySur(a,b)); /* in ordine di numero di maglia */
  txt("Convocati",M(14),M(146),F(800,17),ink);
  txt(`${yes.length} giocatori`,M(196),M(146),F(600,10),mute,{al:"right"});
  g.fillStyle=ink;g.fillRect(M(14),M(148.5),M(182),M(.6));
  const rows=Math.ceil(yes.length/2)||1,rh=Math.min(14.6,(268-152)/rows),colW=(182-10)/2;
  yes.forEach((p,i)=>{const c=i<rows?0:1,r=i%rows,x0=M(14+c*(colW+10)),y0=M(152+r*rh);
    const by=y0+M(rh/2)-M(4);rr(x0,by,M(8),M(8),M(2.2));g.fillStyle="#2747bd";g.fill();
    txt(String(p.num!=null&&p.num!==""?p.num:i+1),x0+M(4),by+M(4.15),F(800,9.5),"#fff",{al:"center",bl:"middle"});
    const n=String(p.name||"").trim(),k=n.indexOf(" "),fn=k<0?"":n.slice(0,k)+" ",sn=(k<0?n:n.slice(k+1)).toUpperCase();
    g.font=F(400,11.5);const fw=g.measureText(fn).width;txt(fn,x0+M(11.5),y0+M(rh/2),F(400,11.5),ink,{bl:"middle"});
    txt(sn,x0+M(11.5)+fw,y0+M(rh/2),F(800,11.5),ink,{bl:"middle"});
    g.fillStyle=line;g.fillRect(x0,y0+M(rh)-M(.3),M(colW),M(.3))});
  /* piè di pagina con i mister */
  g.fillStyle=line;g.fillRect(M(14),M(272),M(182),M(.3));
  txt("I mister",M(14),M(280),F(400,9),mute);
  txt((S.staff||[]).join(" · "),M(14),M(284.5),F(700,9),ink);
  if(us){const h=M(11),w=h*us.width/us.height;g.drawImage(us,M(196)-w,M(277.5),w,h)}
  return cv}
async function convPdf(e){
  const cv=await convCanvas(e);
  const jb=await new Promise(r=>cv.toBlob(r,"image/jpeg",.9)),jpg=new Uint8Array(await jb.arrayBuffer());
  return {cv,pdf:pdfFromJpeg(jpg,cv.width,cv.height),name:"Convocazioni-"+String(e.opponent||"partita").replace(/[^\wÀ-ÿ]+/g,"-").replace(/^-|-$/g,"")+".pdf"}}
function openConvPdf(e,btn,after){
  if(btn){btn.disabled=true;btn.dataset.l=btn.innerHTML;btn.textContent="Creo e carico…"}
  convPdf(e).then(async({cv,pdf,name})=>{
    let pub=false;try{pub=await cvPublish(e,cv)}catch(x){console.error(x)}
    if(btn){btn.disabled=false;btn.innerHTML=btn.dataset.l}
    if(after)after();

    const file=new File([pdf],name,{type:"application/pdf"}),url=cv.toDataURL("image/jpeg",.7);
    const canShare=!!(navigator.canShare&&navigator.canShare({files:[file]}));
    sheet(`<h3>PDF convocazioni</h3><p class="ev-sub">${pub?"Pubblicato per le famiglie. Ora puoi mandarlo anche nel gruppo dei genitori.":"Non sono riuscito a pubblicarlo per le famiglie (serve la connessione). Puoi comunque mandarlo nel gruppo dei genitori."}</p>
      ${pub?`<p class="cvp-note${cvPublish.last&&cvPublish.last.err?" err":""}"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/></svg><span>${esc(notifyMsg(cvPublish.last).replace(/^./,c=>c.toUpperCase()))}</span></p>`:""}
      <img class="cvp-img" src="${url}" alt="Anteprima del PDF delle convocazioni">
      <div class="sheet-actions"><span></span><div><button class="btn" id="cvp_x">Chiudi</button><button class="btn primary" id="cvp_go">${canShare?"Condividi":"Scarica"}</button></div></div>`,bg=>{bg.style.zIndex=60;
      bg.querySelector("#cvp_x").onclick=closeSheet;
      bg.querySelector("#cvp_go").onclick=()=>{
        if(canShare){navigator.share({files:[file],title:name.replace(/\.pdf$/,"")}).catch(()=>{});return}
        const a=document.createElement("a"),u=URL.createObjectURL(pdf);a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}})
  }).catch(err=>{console.error(err);if(btn){btn.disabled=false;btn.innerHTML=btn.dataset.l}toast("Non sono riuscito a creare il PDF")})}
/* ---------- CONVOCAZIONI PUBBLICATE: immagine del PDF caricata per le famiglie ---------- */
const CV_BUCKET="convocazioni",cvImgCache=new Map();
async function cvImgURL(e){const p=e&&e.cv&&e.cv.p;if(!p||!SB)return null;
  if(cvImgCache.has(p))return cvImgCache.get(p);
  const pr=(async()=>{const {data,error}=await SB.storage.from(CV_BUCKET).download(p);if(error||!data)throw error||new Error("vuoto");return URL.createObjectURL(data)})();
  cvImgCache.set(p,pr);pr.catch(()=>cvImgCache.delete(p));return pr}
function cvWhen(e){const d=new Date(e.cv.at);return `${d.getDate()} ${MESI[d.getMonth()].toLowerCase()} alle ${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`}
/* riquadro con la miniatura: si tocca e si apre a tutto schermo, ingrandibile */
function cvPubHTML(e,inl){if(!(e&&e.cv&&e.cv.p))return "";
  return `<button type="button" class="${inl?"cv-pub inl":"card cv-pub"}" data-cvimg="${esc(e.id)}" aria-label="Apri le convocazioni pubblicate">
    <span class="cv-pub-t"><small>${FAM?"Convocazioni":"PDF pubblicato per le famiglie"}</small><b>Pubblicate il ${esc(cvWhen(e))}</b><span>Tocca per aprire e ingrandire</span></span>
    <span class="cv-thumb"><span class="spin" aria-hidden="true"></span></span></button>`}
function bindCvPub(root,onChange){(root||document).querySelectorAll("[data-cvimg]").forEach(b=>{const e=S.events.find(x=>x.id===b.dataset.cvimg);if(!e)return;
  let lp=null,long=false;
  if(canEdit&&!FAM){
    const cancel=()=>{clearTimeout(lp);lp=null;b.classList.remove("press")};
    b.addEventListener("contextmenu",ev=>ev.preventDefault());
    b.addEventListener("pointerdown",()=>{long=false;b.classList.add("press");lp=setTimeout(()=>{long=true;cancel();if(navigator.vibrate)navigator.vibrate(12);
      sheet(`<h3>Eliminare le convocazioni pubblicate?</h3><p class="ev-sub">La foto viene tolta e le famiglie tornano a leggere "Non ancora pubblicate". Puoi ripubblicarle quando vuoi.</p>
        <div class="sheet-actions"><span></span><div><button class="btn" id="cvd_x">Annulla</button><button class="btn danger" id="cvd_ok">Elimina</button></div></div>`,bg=>{bg.style.zIndex=60;
        bg.querySelector("#cvd_x").onclick=closeSheet;
        const ok=bg.querySelector("#cvd_ok");ok.onclick=async()=>{if(!ok.dataset.c){ok.dataset.c=1;ok.textContent="Tocca di nuovo per eliminare";return}
          ok.disabled=true;const r=await cvUnpublish(e);closeSheet();toast(r?"Convocazioni pubblicate eliminate":"Non riesco a eliminarle ora: riprova");if(onChange)onChange()}})},550)});
    ["pointerup","pointerleave","pointercancel"].forEach(t=>b.addEventListener(t,cancel));
    b.addEventListener("pointermove",ev=>{if(lp&&(Math.abs(ev.movementX)>6||Math.abs(ev.movementY)>6))cancel()})}
  if(FAM)b.addEventListener("contextmenu",ev=>ev.preventDefault());
  const th=b.querySelector(".cv-thumb");
  cvImgURL(e).then(u=>{if(th&&u)th.innerHTML=`<img src="${u}" alt="">`}).catch(()=>{if(th)th.innerHTML='<span class="cv-err">!</span>'});
  b.onclick=()=>{if(long){long=false;return}cvImgURL(e).then(u=>u&&openZoom(u,"Convocazioni vs "+e.opponent)).catch(()=>toast("Non riesco ad aprire le convocazioni: controlla la connessione"))}})}
/* visore a tutto schermo: pizzica per ingrandire, doppio tocco per zoom, trascina per spostarti */
function openZoom(src,label,share){
  const ov=document.createElement("div");ov.className="pz";ov.setAttribute("role","dialog");ov.setAttribute("aria-label",label||"Immagine");
  ov.innerHTML=`<button type="button" class="pz-x" aria-label="Chiudi">×</button>${share?`<button type="button" class="btn primary pz-share">${esc(share.label||"Condividi")}</button>`:""}<div class="pz-stage"><img src="${src}" alt="${esc(label||"")}" draggable="false"></div><small class="pz-hint">Pizzica dove vuoi per ingrandire · doppio tocco per tornare intero</small>`;
  document.body.appendChild(ov);const img=ov.querySelector("img"),st=ov.querySelector(".pz-stage");
  img.addEventListener("contextmenu",ev=>ev.preventDefault());
  const fit=()=>{if(!img.naturalWidth)return;const cs=getComputedStyle(st),aw=st.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight),ah=st.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom);
    const k=Math.min(aw/img.naturalWidth,ah/img.naturalHeight);img.style.width=Math.floor(img.naturalWidth*k)+"px";img.style.height=Math.floor(img.naturalHeight*k)+"px";s=1;x=0;y=0;apply(false)};
  if(img.complete)requestAnimationFrame(fit);else img.onload=fit;addEventListener("resize",fit);
  let s=1,x=0,y=0;const pts=new Map();let base=null,lastTap=0;
  /* zoom libero: nessun ricentraggio automatico; l'unico limite è che un punto del foglio resti al centro dello schermo */
  const clamp=()=>{const mx=img.offsetWidth*s/2,my=img.offsetHeight*s/2;x=Math.min(mx,Math.max(-mx,x));y=Math.min(my,Math.max(-my,y))};
  const center=()=>{const r=st.getBoundingClientRect();return {x:r.left+img.offsetLeft+img.offsetWidth/2,y:r.top+img.offsetTop+img.offsetHeight/2}};
  const apply=an=>{img.style.transition=an?"transform .28s cubic-bezier(.22,1,.36,1)":"none";img.style.transform=`translate(${x}px,${y}px) scale(${s})`};
  const zoomAt=(ns,cx,cy)=>{const c=center(),ox=cx-c.x,oy=cy-c.y;
    x=ox-(ox-x)*ns/s;y=oy-(oy-y)*ns/s;s=ns;clamp()};
  st.addEventListener("pointerdown",ev=>{st.setPointerCapture(ev.pointerId);pts.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
    const now=Date.now();if(pts.size===1&&now-lastTap<300){if(s>1.2){s=1;x=0;y=0}else zoomAt(2.6,ev.clientX,ev.clientY);apply(true);lastTap=0;return}lastTap=now;
    base={s,x,y,pts:[...pts.values()].map(p=>({...p}))}});
  st.addEventListener("pointermove",ev=>{if(!pts.has(ev.pointerId)||!base)return;pts.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});const P=[...pts.values()];
    if(P.length>=2&&base.pts.length>=2){const d0=Math.hypot(base.pts[0].x-base.pts[1].x,base.pts[0].y-base.pts[1].y)||1,d1=Math.hypot(P[0].x-P[1].x,P[0].y-P[1].y);
      const cx=(P[0].x+P[1].x)/2,cy=(P[0].y+P[1].y)/2;s=base.s;x=base.x;y=base.y;const m0x=(base.pts[0].x+base.pts[1].x)/2,m0y=(base.pts[0].y+base.pts[1].y)/2;zoomAt(Math.min(6,Math.max(1,base.s*d1/d0)),m0x,m0y);x+=cx-m0x;y+=cy-m0y;clamp()}
    else if(P.length===1&&(s>1||x||y)){x=base.x+P[0].x-base.pts[0].x;y=base.y+P[0].y-base.pts[0].y;clamp()}
    apply(false)});
  const up=ev=>{pts.delete(ev.pointerId);base=pts.size?{s,x,y,pts:[...pts.values()].map(p=>({...p}))}:null};
  st.addEventListener("pointerup",up);st.addEventListener("pointercancel",up);
  st.addEventListener("wheel",ev=>{ev.preventDefault();zoomAt(Math.min(6,Math.max(1,s*(ev.deltaY<0?1.15:1/1.15))),ev.clientX,ev.clientY);apply(false)},{passive:false});
  const close=()=>{document.removeEventListener("keydown",key);removeEventListener("resize",fit);ov.classList.add("out");setTimeout(()=>ov.remove(),reducedM()?0:220)};
  if(share){const sb=ov.querySelector(".pz-share");if(sb)sb.onclick=ev=>{ev.stopPropagation();share.run()}}
  const key=ev=>{if(ev.key==="Escape")close()};document.addEventListener("keydown",key);
  ov.querySelector(".pz-x").onclick=close;requestAnimationFrame(()=>ov.classList.add("in"))}
/* carica l'immagine per le famiglie e segna le convocazioni come pubblicate */
async function cvPublish(e,cv,upd){
  if(!SB||!navigator.onLine)throw new Error("offline");
  const k=Math.min(1,1400/cv.width),c2=document.createElement("canvas");c2.width=Math.round(cv.width*k);c2.height=Math.round(cv.height*k);
  c2.getContext("2d").drawImage(cv,0,0,c2.width,c2.height);
  const blob=await new Promise(r=>c2.toBlob(r,"image/jpeg",.86)),path=`${e.id}/${Date.now()}.jpg`,old=e.cv&&e.cv.p;
  const {error}=await SB.storage.from(CV_BUCKET).upload(path,blob,{contentType:"image/jpeg",upsert:true});if(error)throw error;
  e.cv={p:path,at:new Date().toISOString(),yes:convSplit(e).yes.map(p=>p.id)};
  cvImgCache.set(path,Promise.resolve(URL.createObjectURL(blob)));
  dirty=true;const ok=await save();
  if(old&&ok)SB.storage.from(CV_BUCKET).remove([old]).catch(()=>{});
  if(ok){const us=S.short||S.team;cvPublish.last=await notifyTeam(upd?"Convocazioni aggiornate":"Convocazioni pubblicate!",e.home?`${us} - ${e.opponent}`:`${e.opponent} - ${us}`,"cv-"+e.id,false,"./?cv="+encodeURIComponent(e.id))}
  return ok}
/* il mister toglie la pubblicazione: le famiglie tornano a leggere "Non ancora pubblicate" */
async function cvUnpublish(e){const old=e.cv&&e.cv.p;delete e.cv;dirty=true;const ok=await save();
  if(old&&ok)SB.storage.from(CV_BUCKET).remove([old]).catch(()=>{});return ok}
/* ---------- SCHEDA PARTITA GIOCATA ---------- */
let mMenuNew=false, mEdit=false, mOpen=null, mMenu=false, mScoreEdit=false, mPick=null, mNew=null, mPickNew=false, mSeNew=false;
const NT=4;
function ensurePeriods(e){if(!Array.isArray(e.periods)||e.periods.length!==NT){const old=e.periods||[];e.periods=Array.from({length:NT},(_,i)=>old[i]||{gf:null,ga:null,scorers:[]})}return e.periods}
function aggS(list){const m=new Map();(list||[]).forEach(id=>m.set(id,(m.get(id)||0)+1));return [...m].map(([id,n])=>({id,n}))}
function syncScorers(e){const m={};e.periods.forEach(p=>(p.scorers||[]).forEach(id=>{m[id]=(m[id]||0)+1}));e.scorers=m}
function hv(e,gf,ga){return e.home?[gf,ga]:[ga,gf]}  /* da noi/loro a casa/ospiti */
function matchSheetHTML(e){
  const can=canEdit&&mEdit, P=ensurePeriods(e);
  const num=v=>v==null||v===""?"":v;
  const sumF=P.reduce((a,p)=>a+(+p.gf||0),0), sumA=P.reduce((a,p)=>a+(+p.ga||0),0), anyP=P.some(p=>p.gf!=null&&p.gf!==""||p.ga!=null&&p.ga!=="");
  const [sh,sa]=hv(e,sumF,sumA);
  const me=S.short||S.team, Hn=e.home?me:e.opponent, An=e.home?e.opponent:me;
  const scoreEditor=mScoreEdit?`<div class="card sedit ${mSeNew?"opening":""}">
      <div class="se-row"><span class="se-n">${esc(Hn)}</span><input id="se_h" type="number" min="0" inputmode="numeric" value="${num(hv(e,e.gf,e.ga)[0])}" aria-label="Gol ${esc(Hn)}"><span class="se-dash">–</span><input id="se_a" type="number" min="0" inputmode="numeric" value="${num(hv(e,e.gf,e.ga)[1])}" aria-label="Gol ${esc(An)}"><span class="se-n r">${esc(An)}</span></div>
      ${anyP?`<button class="btn small" id="se_sum">Usa la somma dei tempi (${sh}–${sa})</button>`:""}
      <div class="se-act">${played(e)?'<button class="btn small danger" id="se_clear">Cancella risultato</button>':"<span></span>"}<div><button class="btn small" id="se_cancel">Annulla</button><button class="btn small primary" id="se_ok">Conferma</button></div></div>
    </div>`:"";
  const per=(p,i)=>{const [h,a]=hv(e,p.gf,p.ga);
    const ag=aggS(p.scorers);
    const chips=can?ag.map(({id,n})=>{const pl=S.players.find(x=>x.id===id);return `<span class="schip ${id===OG?"og":""} ${mNew&&mNew[0]===i&&mNew[1]===id?"new":""}">${pl?`<b>${esc(pl.num)}</b>`:id===OG?"<b>AG</b>":""}${esc(pname(id))}${n>1?`<em>(x${n})</em>`:""}<button class="sx" data-rm="${i}:${id}" aria-label="Togli un gol">×</button></span>`}).join("")
      :(ag.length?`<ul class="glist">${ag.map(({id,n})=>`<li>${scorerHTML(id)}${n>1?` <em>(x${n})</em>`:""}</li>`).join("")}</ul>`:"");
    const picker=mPick===i?`<div class="picker ${mPickNew?"opening":""}">${[...S.players].sort((a,b)=>a.num-b.num).map(pl=>`<button class="pk" data-pk="${i}:${pl.id}"><b>${esc(pl.num)}</b>${esc(pl.name)}</button>`).join("")||'<span class="ev-sub">Aggiungi prima i giocatori nella Rosa.</span>'}<button class="pk og" data-pk="${i}:${OG}"><b>AG</b>Autogol</button></div>`:"";
    return `<div class="per">
      <div class="per-h"><span class="per-t">${i+1}° tempo</span>
        <div class="per-sc">${(p.gf!=null&&p.gf!==""&&p.ga!=null&&p.ga!=="")?`<span class="res ${+p.gf>+p.ga?"V":+p.gf<+p.ga?"P":"N"}">${+p.gf>+p.ga?"V":+p.gf<+p.ga?"P":"N"}</span>`:(can?'<span class="res nil"></span>':"")}${can?`<input type="number" min="0" inputmode="numeric" data-ps="${i}:h" value="${num(h)}" aria-label="${i+1}° tempo gol ${esc(Hn)}"><span>–</span><input type="number" min="0" inputmode="numeric" data-ps="${i}:a" value="${num(a)}" aria-label="${i+1}° tempo gol ${esc(An)}">`:((h==null||h==="")&&(a==null||a==="")?`<span class="ev-sub">non inserito</span>`:`<b>${h==null||h===""?"–":h}</b><span>–</span><b>${a==null||a===""?"–":a}</b>`)}</div></div>
      ${FAM&&!FAM_STATS?"":`<div class="per-g">${chips||(!can?'<span class="ev-sub">Nessun gol</span>':"")}${can?`<button class="addg ${mPick===i?"on":""}" data-add-g="${i}">${mPick===i?"Chiudi":"+ Marcatore"}</button>`:""}</div>`}
      ${picker}</div>`};
  const editBtn=canEdit?`<button class="evo-edit ${mEdit?"on":""}" id="m_mode">${mEdit?"Fine":"Modifica"}</button>`:"";
  return `${editBtn}<button class="evo-back" aria-label="Indietro"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><div class="evo-in mso" role="dialog" aria-modal="true">
    <div class="mpres-wrap">${heroCard(e,false,true).replace('class="next ','class="next mpres ')}
      ${can&&mMenu&&!mScoreEdit?`<div class="mmenu ${mMenuNew?"opening":""}"><button class="btn primary" id="m_edit">Modifica risultato</button></div>`:""}
      ${can&&!mMenu&&!mScoreEdit?`<div class="mhint">Tocca la partita per modificare il risultato</div>`:""}
    </div>
    ${e.place?`<a class="btn m-info m-map" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(e.place)}" target="_blank" rel="noopener" aria-label="Apri ${esc(e.place)} in Google Maps"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg><span>${esc(e.place)}</span><svg class="m-map-go" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg></a>`:""}
    ${scoreEditor}
    <div class="card pers"><div class="pers-h"><span>Tempi</span><small>${esc(Hn)} – ${esc(An)}</small></div>${P.map(per).join("")}</div>
    ${can?convEditHTML(e):cvPubHTML(e)+convView(e)}
    ${canEdit&&!FAM?`<button class="btn m-info" id="m_conv"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 11l2 2 4-4"/><rect x="4" y="4" width="16" height="17" rx="2.5"/><path d="M9 2.5h6v3H9z"/></svg><span>Convocazioni e PDF</span></button>`:""}
    ${veoCard(e)}
    ${can?`<button class="btn m-info" id="m_info"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg><span>Modifica data, orario e luogo</span></button>`:""}
    ${can?`<button class="btn danger m-del" id="m_del"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/></svg><span>Elimina partita</span></button>`:""}
    <div class="evo-act">${dirty&&canEdit?`<button class="btn bib" id="m_save">${saving?"Salvo…":"Salva"}</button>`:""}<button class="btn" id="m_close">Chiudi</button></div>
  </div>`;
}
function openMatch(id,fromEl,edit){
  const e=S.events.find(x=>x.id===id);if(!e)return;
  mOpen=id;mMenu=false;mEdit=!!(edit&&canEdit);mScoreEdit=mEdit&&!played(e);mSeNew=mScoreEdit;mPick=null;
  const old=$("#mOpen");if(old)old.remove();
  const ov=document.createElement("div");ov.className="evo";ov.id="mOpen";
  document.body.appendChild(ov);lockScroll(true);drawMatch();
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const box=ov.querySelector(".evo-in");
  if(fromEl&&!reduced&&box.animate){
    const nx=box.querySelector(".next"),r=fromEl.getBoundingClientRect(),c=nx.getBoundingClientRect();
    nx.animate([{transform:`translate(${r.left-c.left}px,${r.top-c.top}px) scale(${r.width/c.width},${r.height/c.height})`,borderRadius:"18px"},{transform:"none"}],{duration:520,easing:"cubic-bezier(.22,1,.36,1)"});
    [...box.children].slice(1).forEach((el,i)=>el.animate([{opacity:0,transform:"translateY(18px)"},{opacity:1,transform:"none"}],{duration:420,delay:140+i*60,easing:"cubic-bezier(.22,1,.36,1)",fill:"backwards"}));
  }
  ov.addEventListener("click",ev=>{if(ev.target===ov)closeMatch()});
}
function exitToRow(ov,id){
  lockScroll(false);
  const red=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const row=document.querySelector(`#app [data-match="${id}"]`);
  if(red||!ov.animate){ov.remove();if(row)row.classList.add("returned");return}
  const card=ov.querySelector(".evo-in .next"),rest=[...ov.querySelectorAll(".evo-in > :not(.mpres-wrap), .evo-back, .evo-edit, .mhint, .mmenu")];
  rest.forEach(el=>el.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY(16px)"}],{duration:260,easing:"ease-in",fill:"forwards"}));
  if(row&&card){const r=row.getBoundingClientRect(),c=card.getBoundingClientRect();
    if(r.bottom>0&&r.top<innerHeight)card.animate([{transform:"none",opacity:1},{transform:`translate(${r.left-c.left}px,${r.top-c.top}px) scale(${r.width/c.width},${r.height/c.height})`,opacity:.15,borderRadius:"18px"}],{duration:520,easing:"cubic-bezier(.5,0,.15,1)",fill:"forwards"});
    else card.animate([{opacity:1,transform:"none"},{opacity:0,transform:"scale(.92)"}],{duration:380,easing:"ease-in",fill:"forwards"})}
  ov.animate([{opacity:1},{opacity:1,offset:.6},{opacity:0}],{duration:540,easing:"ease",fill:"forwards"}).onfinish=()=>{ov.remove();if(row){row.classList.remove("returned");void row.offsetWidth;row.classList.add("returned")}};
}
function lockScroll(on){document.documentElement.classList.toggle("lock",on)}
function closeMatch(){const ov=$("#mOpen");if(!ov)return;ov.id="";mOpen=null;lockScroll(false);autosave();
  if(matchMedia("(prefers-reduced-motion: reduce)").matches||!ov.animate){ov.remove();return}
  ov.animate([{opacity:1},{opacity:0}],{duration:220,fill:"forwards"}).onfinish=()=>ov.remove();
  const b=ov.querySelector(".evo-in");b&&b.animate([{transform:"none"},{transform:"translateY(14px) scale(.97)"}],{duration:220,easing:"ease-in",fill:"forwards"})}
function mChanged(){dirty=true;render();drawMatch()}
function drawMatch(){
  const ov=$("#mOpen");if(!ov)return;const e=S.events.find(x=>x.id===mOpen);if(!e){closeMatch();return}
  const st=ov.scrollTop;ov.innerHTML=matchSheetHTML(e);ov.scrollTop=st;
  if(ov.dataset.drawn)ov.classList.add("static");ov.dataset.drawn=1;mNew=null;mPickNew=false;mSeNew=false;mMenuNew=false;
  const q=sel=>ov.querySelector(sel);
  q("#m_close").onclick=closeMatch;q(".evo-back").onclick=closeMatch;
  const ve=q("#veoEdit");if(ve)ve.onclick=ev=>{ev.preventDefault();editVeo(e,()=>{if(mOpen===e.id){ov.dataset.drawn="";drawMatch()}})};
  /* data, orario e luogo si cambiano anche dopo la partita: si apre il pannello dell'impegno sopra la scheda */
  const mi=q("#m_info");if(mi)mi.onclick=()=>{editEvent(e.id);const bg=$("#sheetbg");if(!bg)return;bg.style.zIndex=60;
    const mo=new MutationObserver(()=>{if(bg.isConnected&&bg.id)return;mo.disconnect();
      setTimeout(()=>{if(mOpen!==e.id)return;if(!S.events.some(x=>x.id===e.id)){closeMatch();return}ov.dataset.drawn="";drawMatch()},300)});
    mo.observe(document.body,{childList:true});mo.observe(bg,{attributes:true,attributeFilter:["id"]})};
  /* elimina: primo tocco chiede conferma, secondo elimina; dopo 4 secondi la richiesta si annulla */
  const mc=q("#m_conv");if(mc)mc.onclick=()=>openConv(e.id,mc);
  bindCvPub(ov,()=>{if(mOpen===e.id){ov.dataset.drawn="";drawMatch()}});
  const md=q("#m_del");if(md)md.onclick=()=>{
    if(!md.dataset.c){md.dataset.c=1;md.classList.add("arm");md.querySelector("span").textContent="Tocca di nuovo per eliminare";clearTimeout(md._t);
      md._t=setTimeout(()=>{if(!md.isConnected)return;delete md.dataset.c;md.classList.remove("arm");md.querySelector("span").textContent="Elimina partita"},4000);return}
    clearTimeout(md._t);S.events=S.events.filter(x=>x.id!==e.id);dirty=true;mEdit=false;closeMatch();render();autosave();toast("Partita eliminata")};
  const sv=q("#m_save");if(sv)sv.onclick=async()=>{if(sv.disabled)return;
    sv.disabled=true;sv.classList.add("busy");sv.innerHTML='<span class="spin" aria-hidden="true"></span>Salva';
    clearTimeout(asT);mOpen=null;resumeBack=e.id;
    const ok=await save();resumeBack=null;
    if(ok){const o=document.querySelector(".evo");if(o)exitToRow(o,e.id)}
    else{sv.disabled=false;sv.classList.remove("busy");sv.textContent="Salva";mOpen=e.id}};
  const mm=q("#m_mode");if(mm)mm.onclick=()=>{mEdit=!mEdit;mMenu=false;mPick=null;mScoreEdit=mEdit&&!played(e);mSeNew=mScoreEdit;ov.classList.remove("static");ov.dataset.drawn="";drawMatch();
    const b=ov.querySelector(".evo-in");if(b&&b.animate&&!matchMedia("(prefers-reduced-motion: reduce)").matches)[...b.children].slice(1).forEach((el,i)=>el.animate([{opacity:0,transform:"translateY(10px)"},{opacity:1,transform:"none"}],{duration:380,delay:i*50,easing:"cubic-bezier(.22,1,.36,1)",fill:"backwards"}))};
  if(!canEdit||!mEdit)return;
  bindConv(ov,e,()=>{clearTimeout(cvT);cvT=setTimeout(()=>{if(mOpen!==e.id)return;render();if(!ov.querySelector("#m_save"))drawMatch()},340)});
  const pres=q(".mpres");pres.classList.add("tap");pres.onclick=()=>{if(mScoreEdit)return;
    const red=matchMedia("(prefers-reduced-motion: reduce)").matches;
    if(mMenu){const mn=q(".mmenu");if(mn&&mn.animate&&!red){mn.animate([{maxHeight:mn.offsetHeight+"px",opacity:1,transform:"none"},{maxHeight:"0px",opacity:0,transform:"translateY(-8px) scale(.96)"}],{duration:260,easing:"cubic-bezier(.4,0,.2,1)",fill:"forwards"}).onfinish=()=>{mMenu=false;drawMatch()};return}mMenu=false;drawMatch();return}
    mMenu=true;mMenuNew=true;
    if(pres.animate&&!red)pres.animate([{transform:"scale(1)"},{transform:"scale(.97)"},{transform:"scale(1)"}],{duration:320,easing:"cubic-bezier(.3,.7,.4,1.4)"});
    drawMatch()};
  const me=q("#m_edit");if(me)me.onclick=()=>{const mn=q(".mmenu");if(mn&&mn.animate&&!matchMedia("(prefers-reduced-motion: reduce)").matches){mn.animate([{opacity:1,transform:"none"},{opacity:0,transform:"scale(.9)"}],{duration:180,easing:"ease-in",fill:"forwards"}).onfinish=()=>{mScoreEdit=true;mSeNew=true;mMenu=false;drawMatch()};return}mScoreEdit=true;mSeNew=true;mMenu=false;drawMatch();};
  if(mScoreEdit){
    const back=()=>{const se=q(".sedit");if(se&&se.animate&&!matchMedia("(prefers-reduced-motion: reduce)").matches){se.animate([{maxHeight:se.offsetHeight+"px",opacity:1},{maxHeight:"0px",opacity:0,paddingTop:"0px",paddingBottom:"0px"}],{duration:300,easing:"cubic-bezier(.4,0,.2,1)",fill:"forwards"}).onfinish=()=>{mScoreEdit=false;drawMatch()};return}mScoreEdit=false;drawMatch()};
    q("#se_cancel").onclick=back;
    q("#se_ok").onclick=()=>{const h=q("#se_h").value,a=q("#se_a").value;
      if(h===""||a===""){(h===""?q("#se_h"):q("#se_a")).focus();return}
      const [gf,ga]=e.home?[+h,+a]:[+a,+h];const og=e.gf,oa=e.ga;e.gf=gf;e.ga=ga;stUpdate(e,og,oa);mScoreEdit=false;mChanged()};
    const su=q("#se_sum");if(su)su.onclick=()=>{const P=e.periods;const f=P.reduce((x,p)=>x+(+p.gf||0),0),a=P.reduce((x,p)=>x+(+p.ga||0),0);const [h,aw]=hv(e,f,a);q("#se_h").value=h;q("#se_a").value=aw};
    const cl=q("#se_clear");if(cl)cl.onclick=()=>{if(!cl.dataset.c){cl.dataset.c=1;cl.textContent="Conferma";return}const og=e.gf,oa=e.ga;e.gf=null;e.ga=null;stUpdate(e,og,oa);mScoreEdit=false;mChanged()};
  }
  ov.querySelectorAll("[data-ps]").forEach(inp=>inp.onchange=()=>{const [i,side]=inp.dataset.ps.split(":");const p=e.periods[+i];
    const v=inp.value===""?null:+inp.value;const ours=(side==="h")===!!e.home;if(ours)p.gf=v;else p.ga=v;mChanged()});
  ov.querySelectorAll("[data-add-g]").forEach(b=>b.onclick=()=>{const i=+b.dataset.addG;
    if(mPick===i){const pk=ov.querySelector(".picker");if(pk&&pk.animate&&!matchMedia("(prefers-reduced-motion: reduce)").matches){pk.animate([{maxHeight:pk.offsetHeight+"px",opacity:1},{maxHeight:"0px",opacity:0}],{duration:260,easing:"cubic-bezier(.4,0,.2,1)",fill:"forwards"}).onfinish=()=>{mPick=null;drawMatch()};return}mPick=null;drawMatch();return}
    mPick=i;mPickNew=true;drawMatch()});
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  ov.querySelectorAll("[data-pk]").forEach(b=>b.onclick=()=>{const [i,id]=b.dataset.pk.split(":");const p=e.periods[+i];(p.scorers=p.scorers||[]).push(id);syncScorers(e);
    b.classList.add("chosen");
    const fin=()=>{mPick=null;mNew=[+i,id];mChanged()};
    const pk=ov.querySelector(".picker");if(pk&&pk.animate&&!reduced){pk.animate([{maxHeight:pk.offsetHeight+"px",opacity:1},{maxHeight:"0px",opacity:0}],{duration:280,delay:120,easing:"cubic-bezier(.4,0,.2,1)",fill:"forwards"}).onfinish=fin}else fin()});
  ov.querySelectorAll("[data-rm]").forEach(b=>b.onclick=()=>{const [ii,id]=b.dataset.rm.split(":");const i=+ii;const arr=e.periods[i].scorers;const k=arr.lastIndexOf(id);const last=arr.filter(x=>x===id).length===1;
    const fin=()=>{if(k>=0)arr.splice(k,1);syncScorers(e);mChanged()};
    if(!last){fin();return}
    const c=b.closest(".schip");if(c&&c.animate&&!reduced){c.animate([{opacity:1,transform:"scale(1)"},{opacity:0,transform:"scale(.6)"}],{duration:220,easing:"ease-in",fill:"forwards"}).onfinish=fin}else fin()});
}

function queue(list){
  if(!list.length)return "";
  return `<div class="queue">${list.map((e,k)=>{const d=pd(e.date);const isM=e.type==="partita";
    const tag="button";
    return `<${tag} class="qitem row-btn" style="--k:${k}" data-open="${e.id}">
      <div class="q-date ${e.date===todayISO?"today":""}"><b>${d.getDate()}</b><small>${e.date===todayISO?"Oggi":GG[d.getDay()]}</small></div>
      <div class="q-main">${isM?`<div class="q-title">${crestImg(e.opponent,false,"sm")}<span>vs ${esc(e.opponent)}</span></div>`:`<div class="q-title"><span>Allenamento</span></div>`}
        <div class="q-sub">ore ${esc(e.time)}${e.end?"–"+esc(e.end):""}${isM?` · ${e.home?"in casa":"trasferta"}`:""}</div></div>
      <span class="tag ${isM?"p":""}">${isM?"Partita":"Allen."}</span></${tag}>`}).join("")}</div>`;
}

const ROLEKEY={"Portiere":"por","Difensore":"dif","Centrocampista":"cen","Attaccante":"att"};
function jersey(p){
  const gk=p.role==="Portiere", id=gk?"kg":"kb";
  const c1=gk?"#f0473a":"#2a4fd0", c2=gk?"#9e1a14":"#0e1d68", num="#ffffff", ns=gk?"#5c0d09":"#0b1650";
  return `<svg class="jersey" viewBox="0 0 100 100" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
    <linearGradient id="sh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".22"/><stop offset=".22" stop-color="#fff" stop-opacity=".14"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset=".8" stop-color="#000" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient><radialGradient id="hl"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
    <path d="M37 9 L28 12 L8 25 L15 44 L26 39 L26 91 Q50 96 74 91 L74 39 L85 44 L92 25 L72 12 L63 9 Q50 20 37 9Z" fill="url(#${id})"/>
    <path d="M37 9 L28 12 L8 25 L15 44 L26 39 L26 91 Q50 96 74 91 L74 39 L85 44 L92 25 L72 12 L63 9 Q50 20 37 9Z" fill="url(#sh)"/>
    <path d="M37 9 Q50 20 63 9 Q50 25 37 9Z" fill="#000" fill-opacity=".28"/>
    <ellipse cx="42" cy="40" rx="17" ry="22" fill="url(#hl)"/>
    <path d="M26 39 Q28 62 26 91 L31 91 Q33 62 31 41Z" fill="#000" fill-opacity=".14"/>
    <path d="M74 39 Q72 62 74 91 L69 91 Q67 62 69 41Z" fill="#000" fill-opacity=".18"/>
    <path d="M28 12 L26 39 L15 44 L8 25Z" fill="#fff" fill-opacity=".07"/>
    <path d="M72 12 L74 39 L85 44 L92 25Z" fill="#000" fill-opacity=".16"/>
    <path d="M30 80 Q50 86 70 80 L74 91 Q50 96 26 91Z" fill="#000" fill-opacity=".12"/>
    <text x="50" y="56" text-anchor="middle" dominant-baseline="middle" font-family="Outfit,system-ui,sans-serif" font-weight="800" font-size="${String(p.num).length>1?36:42}" fill="${num}" stroke="${ns}" stroke-width="1.6" paint-order="stroke" letter-spacing="-1">${esc(p.num)}</text>
  </svg>`;
}

/* ---------- PARTITE ---------- */
/* filtro della sezione Partite: tutte, solo da giocare, solo giocate */
let mFilt="todo"; /* all'apertura dell'app si vedono le partite da giocare */
const MFO=["todo","done","all"];
const MFL={all:"Tutte",todo:"Da giocare",done:"Giocate"};
function mfBtn(lbl,n){return `<button class="mf-btn" id="mfBtn" aria-haspopup="menu" aria-expanded="false">${lbl} · ${n}<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>`}
function closeMf(){const m=$("#mfPop");if(!m)return;m.id="";$("#mfBtn")?.setAttribute("aria-expanded","false");
  if(reducedM()||!m.animate){m.remove();return}m.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY(-6px) scale(.96)"}],{duration:160,easing:"ease-in",fill:"forwards"}).onfinish=()=>m.remove()}
document.addEventListener("click",ev=>{
  const b=ev.target.closest("#mfBtn");
  if(b){ev.stopPropagation();if($("#mfPop")){closeMf();return}
    const r=b.getBoundingClientRect(),m=document.createElement("div");m.className="mf-pop";m.id="mfPop";m.setAttribute("role","menu");
    m.innerHTML=MFO.map(k=>`<button role="menuitemradio" aria-checked="${mFilt===k}" data-mf="${k}"><span>${k==="all"?"Tutte le partite":MFL[k]}</span>${mFilt===k?'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>':""}</button>`).join("");
    m.style.left=Math.max(12,r.left)+"px";m.style.top=(r.bottom+8)+"px";document.body.appendChild(m);b.setAttribute("aria-expanded","true");
    if(!reducedM()&&m.animate){m.animate([{opacity:0,transform:"translateY(-8px) scale(.94)"},{opacity:1,transform:"none"}],{duration:300,easing:"cubic-bezier(.22,1,.36,1)"});
      m.querySelectorAll("button").forEach((x,i)=>x.animate([{opacity:0,transform:"translateY(-4px)"},{opacity:1,transform:"none"}],{duration:260,delay:40+i*35,easing:"ease-out",fill:"backwards"}))}
    return}
  const o=ev.target.closest("[data-mf]");
  if(o){ev.stopPropagation();const v=o.dataset.mf;closeMf();if(v===mFilt)return;
    /* cambio categoria: le partite attuali scivolano via, le nuove entrano dal lato opposto una dopo l'altra */
    const dir=MFO.indexOf(v)>MFO.indexOf(mFilt)?1:-1;mFilt=v;
    const secs=[...document.querySelectorAll("#app main section")].filter(x=>x.querySelector(".mlist"));
    const swap=()=>{const head=document.querySelector("#app main section h2 #mfBtn")?.closest("section");
      const top=head?head.getBoundingClientRect().top+window.scrollY-90:0;
      anim="";render();if(window.scrollY>top)window.scrollTo(0,Math.max(0,top));
      if(reducedM())return;const E="cubic-bezier(.22,1,.36,1)";
      document.querySelectorAll("#app main section").forEach(sx=>{if(!sx.querySelector(".mlist"))return;
        const h=sx.querySelector("h2");h&&h.animate([{opacity:0,transform:`translateX(${dir*18}px)`},{opacity:1,transform:"none"}],{duration:360,easing:E,fill:"backwards"});
        [...sx.querySelectorAll(".mlist > *")].slice(0,10).forEach((c,i)=>c.animate([{opacity:0,transform:`translateX(${dir*38}px) scale(.97)`},{opacity:1,transform:"none"}],{duration:480,delay:60+i*45,easing:E,fill:"backwards"}))})};
    if(reducedM()||!secs.length||!secs[0].animate){swap();return}
    let n=0;secs.forEach(sx=>{const a=sx.animate([{opacity:1,transform:"none"},{opacity:0,transform:`translateX(${-dir*30}px)`}],{duration:170,easing:"cubic-bezier(.4,0,1,1)",fill:"forwards"});a.onfinish=()=>{if(++n===secs.length)swap()}});
    return}
  if($("#mfPop")&&!ev.target.closest("#mfPop"))closeMf();
},true);
addEventListener("scroll",()=>{if($("#mfPop"))closeMf()},{passive:true});
function vPartite(){
  const ms=sorted().filter(e=>e.type==="partita");
  const nowT=new Date().toTimeString().slice(0,5);
  const past=e=>e.date<todayISO;
  const todo=ms.filter(e=>!past(e)&&!played(e)), done=ms.filter(e=>!todo.includes(e)).reverse(); /* appena c'è il risultato la partita conta subito, anche se è di oggi */
  const add=canEdit?'<button class="btn small primary addbtn" data-add="match">+ Partita</button>':"";
  const tally=k=>done.filter(e=>played(e)&&res(e)===k).length;
  return `${done.some(played)?`<section><h2>Bilancio</h2><div class="totals">
    <div class="card tot"><b style="color:var(--win)">${tally("V")}</b><span>Vinte</span></div>
    <div class="card tot"><b style="color:var(--draw)">${tally("N")}</b><span>Pareggiate</span></div>
    <div class="card tot"><b style="color:var(--loss)">${tally("P")}</b><span>Perse</span></div></div></section>`:""}
  ${mFilt!=="done"?`<section><h2>${mfBtn("Da giocare",todo.length)} ${add}</h2>
    <div class="mlist">${monthList(todo,`<div class="card empty">Nessuna partita in programma${canEdit?". Tocca + Partita per aggiungerne una.":"."}</div>`).replace('class="mrow mcard st-next"','class="mrow mcard st-next is-next"')}</div>
    ${mFilt==="todo"&&done.length?`<button type="button" class="see-played" data-mf="done"><span>Vedi partite già giocate</span><small>${done.length}</small><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></button>`:""}</section>`:""}
  ${mFilt!=="todo"?`<section><h2>${mFilt==="done"?mfBtn("Giocate",done.length)+" "+add:`Giocate · ${done.length}`}</h2>
    <div class="mlist">${monthList(done,'<div class="card empty">Ancora nessuna partita giocata.</div>')}</div></section>`:""}`;
}

/* ---------- ROSA ---------- */
function goalsMap(){const m={};S.events.filter(e=>e.type==="partita").forEach(e=>Object.entries(e.scorers||{}).forEach(([id,n])=>{n=+n||0;if(n>0&&id!==OG)m[id]=(m[id]||0)+n}));return m}
let plOpen=null;
/* posizioni specifiche in campo */
const POS={ATT:"Punta",POR:"Portiere",TS:"Terzino sinistro",DC:"Difensore centrale",TD:"Terzino destro",AS:"Ala sinistra",CC:"Centrocampista centrale",AD:"Ala destra",PS:"Punta sinistra",PD:"Punta destra"};
const POSS={ATT:"Punta",POR:"Portiere",TS:"Terzino sx",DC:"Dif. centrale",TD:"Terzino dx",AS:"Ala sx",CC:"Centrocampista",AD:"Ala dx",PS:"Punta sx",PD:"Punta dx"};
const POSCOL=k=>k==="POR"?"#f0a21e":/^(TS|DC|TD)$/.test(k)?"#22a35a":/^(AS|CC|AD)$/.test(k)?"#2f6fe0":"#e0453a";
const POSROWS=[["PS","PD"],["AS","CC","AD"],["TS","DC","TD"],["POR"]];
const ROLEPOS={Portiere:["POR"],Difensore:["TS","DC","TD"],Centrocampista:["AS","CC","AD"],Attaccante:["PS","PD"]};
const SLOTPOS={"3-3-2":["POR","TS","DC","TD","AS","CC","AD","PS","PD"],"3-2-3":["POR","TS","DC","TD","CC","CC","AS","PD","AD"],
  "2-3-3":["POR","DC","DC","AS","CC","AD","PS","PD","PD"],"3-4-1":["POR","TS","DC","TD","AS","CC","CC","AD","PD"],"2-4-2":["POR","DC","DC","AS","CC","CC","AD","PS","PD"]};
/* 2 = posizione principale, 1 = alternativa, 0 = fuori ruolo */
function fit(p,k){if(!p||!k)return null;if(k==="ATT")return Math.max(fit(p,"PS"),fit(p,"PD"));const a=p.pos1||[],b=p.pos2||[];
  if(a.length||b.length)return a.includes(k)?2:b.includes(k)?1:0;
  return (ROLEPOS[p.role]||[]).includes(k)?2:(ROLEPOS[p.role2]||[]).includes(k)?1:0}
/* campo con le posizioni: le sue in evidenza con la maglia, le altre trasparenti */
const PITCHXY={PS:[30,22],PD:[70,22],AS:[16,40],CC:[50,38],AD:[84,40],TS:[17,64],DC:[50,66],TD:[83,64],POR:[50,93.5]};
const PITCH_SVG=`<svg class="pitch-lines" viewBox="0 0 68 100" aria-hidden="true">
      <rect x="2.5" y="2.5" width="63" height="95" rx=".6"/>
      <line x1="2.5" y1="50" x2="65.5" y2="50"/><circle cx="34" cy="50" r="8.2"/><circle class="dot" cx="34" cy="50" r=".7"/>
      <rect x="14.8" y="2.5" width="38.4" height="15.2"/><rect x="25.3" y="2.5" width="17.4" height="5"/><circle class="dot" cx="34" cy="12.5" r=".6"/>
      <path d="M27.4 17.7a8.2 8.2 0 0 0 13.2 0"/>
      <rect x="14.8" y="82.3" width="38.4" height="15.2"/><rect x="25.3" y="92.5" width="17.4" height="5"/><circle class="dot" cx="34" cy="87.5" r=".6"/>
      <path d="M27.4 82.3a8.2 8.2 0 0 1 13.2 0"/>
      <path d="M2.5 4a1.5 1.5 0 0 0 1.5-1.5M64 2.5a1.5 1.5 0 0 0 1.5 1.5M2.5 96a1.5 1.5 0 0 1 1.5 1.5M64 97.5a1.5 1.5 0 0 1 1.5-1.5"/>
      <rect class="goal" x="30.3" y=".6" width="7.4" height="1.9"/><rect class="goal" x="30.3" y="97.5" width="7.4" height="1.9"/></svg>`;
/* contenuto di un punto del campo: 2 = principale (maglia), 1 = alternativa, 0 = posizione libera */
function spotInner(k,f,pl,lab){return `${f?`<span class="pp-halo"></span><span class="pp-j">${jersey(pl)}</span>`:`<i>${k}</i>`}<small>${lab||POSS[k]}${f===1?" · alt.":""}</small>`}
/* nome del posto nel modulo, in base a dove si trova davvero in campo */
function slotLabel(mod,i){const K=SLOTPOS[mod]||[],XY=MODULI[mod]||[],k=K[i],x=(XY[i]||[50])[0];
  if((k==="PS"||k==="PD")&&Math.abs(x-50)<8)return "Punta";
  if(K.filter(z=>z===k).length>1)return ({CC:"Centrocampista",DC:"Difensore",PS:"Punta",PD:"Punta"}[k]||POSS[k])+(Math.abs(x-50)<8?"":x<50?" sx":" dx");
  return POSS[k]}
function posPitchHTML(p){
  /* posizioni alternative: quelle indicate nella Rosa e anche quelle del secondo ruolo */
  const dots=Object.entries(PITCHXY).map(([k,[x,y]])=>{let f=fit(p,k);if(!f&&p.role2&&p.role2!==p.role&&(ROLEPOS[p.role2]||[]).includes(k))f=1;
    return `<div class="pp-spot f${f}" style="left:${x}%;top:${y}%;--c:${POSCOL(k)}">${spotInner(k,f,p)}</div>`}).join("");
  return `<div class="card gk-box gk-pitchbox"><small class="gk-h">Posizioni in campo</small>
    <div class="gk-pitch">${PITCH_SVG}${dots}</div>
    <span class="pleg gk-leg"><i class="j"></i>posizione principale <i class="j alt"></i>alternativa</span></div>`}
/* modifica giocatore (mister): si sceglie il modulo e si toccano le posizioni sul campo */
function posPickHTML(p,mod,st){
  const XY=MODULI[mod]||[],K=SLOTPOS[mod]||[];
  const dots=XY.map(([x,y],i)=>{const k=K[i],f=st[i]||0;
    return `<button type="button" class="pp-spot pp-btn f${f}" data-slot="${i}" aria-label="${slotLabel(mod,i)}" style="left:${x}%;top:${(100-y)*.92+4}%;--c:${POSCOL(k)}">${spotInner(k,f,p,slotLabel(mod,i))}</button>`}).join("");
  return `<div class="gk-pitch pick">${PITCH_SVG}${dots}</div>`}
function fitSlot(p,mod,i){if(!p)return null;const m=p.mpos&&p.mpos[mod];
  if(m&&Object.keys(m).length)return +m[i]||0;return fit(p,(SLOTPOS[mod]||[])[i])}
function posChips(p){const a=p.pos1||[],b=(p.pos2||[]).filter(k=>!a.includes(k));
  if(!a.length&&!b.length)return '<span class="ev-sub">Non ancora indicate</span>';
  return a.map(k=>`<span class="pchip" style="--c:${POSCOL(k)}">${POSS[k]}</span>`).join("")+b.map(k=>`<span class="pchip alt" style="--c:${POSCOL(k)}">${POSS[k]}</span>`).join("")}
const PLUR={Portiere:"Portieri",Difensore:"Difensori",Centrocampista:"Centrocampisti",Attaccante:"Attaccanti"};
const RCOL={Portiere:"#f0a21e",Difensore:"#22a35a",Centrocampista:"#2f6fe0",Attaccante:"#e0453a"};
function nameHTML(n){n=String(n||"").trim();const i=n.indexOf(" ");return i<0?esc(n):`${esc(n.slice(0,i))} <b class="sur">${esc(n.slice(i+1))}</b>`}
function rolesHTML(p){const r1=p.role||"Centrocampista",r2=p.role2&&p.role2!==r1?p.role2:"";
  return `<div class="pl-roles"><span class="rpill" style="--c:${RCOL[r1]}">${esc(r1)}</span>${r2?`<span class="rpill alt" style="--c:${RCOL[r2]}">${esc(r2)}</span>`:""}</div>`}
function roleTxt(p){return p.role2&&p.role2!==p.role?`${p.role} · ${p.role2}`:p.role}
/* animazioni comuni delle finestre (scheda giocatore, esercizi, scheda allenamento, archivio) */
const OV_E="cubic-bezier(.22,1,.36,1)";
function ovIn(ov){if(reducedM()||!document.body.animate)return;
  const kids=[...ov.querySelectorAll(".evo-in > *")];
  kids.forEach((el,i)=>el.animate([{opacity:0,transform:"translateY(34px) scale(.97)"},{opacity:1,transform:"none"}],{duration:520,delay:40+Math.min(i,8)*55,easing:OV_E,fill:"backwards"}));
  ov.querySelectorAll(".dr-item,.sk-eval").forEach((el,i)=>el.animate([{opacity:0,transform:"translateX(-18px)"},{opacity:1,transform:"none"}],{duration:420,delay:200+Math.min(i,10)*45,easing:OV_E,fill:"backwards"}))}
function popEl(el,from){if(!el||reducedM()||!el.animate)return;el.animate([{opacity:0,transform:`scale(${from==null?.2:from})`},{opacity:1,transform:"scale(1.12)",offset:.6},{opacity:1,transform:"none"}],{duration:380,easing:"cubic-bezier(.3,.7,.4,1)"})}
function ovOut(ov,done){if(reducedM()||!document.body.animate){done();return}ov.style.pointerEvents="none";
  const kids=[...ov.querySelectorAll(".evo-in > *, .evo-back, .evo-edit")];
  kids.forEach((el,i)=>el.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY(40px) scale(.96)"}],{duration:280,delay:Math.min(i,6)*18,easing:"cubic-bezier(.4,0,.8,.4)",fill:"forwards"}));
  const a=ov.animate([{opacity:1},{opacity:0}],{duration:300,delay:120,easing:"ease",fill:"forwards"});a.onfinish=done;setTimeout(()=>{if(ov.isConnected)done()},700)}
/* ---------- ESERCIZI E SCHEDA ALLENAMENTO (solo mister): disegni sul campo, archivio, PDF ---------- */
const DR_GG=["Domenica","Lunedì","Martedì","Mercoledì","Giovedì","Venerdì","Sabato"];
const DR_FIELDS=[["full","Campo intero"],["half","Metà campo"],["free","Spazio libero"]];
const DR_DEF_TEAMS=[{id:"a",name:"Squadra A",c:"#2a4fd0"},{id:"b",name:"Squadra B",c:"#e0453a"},{id:"gk",name:"Portieri",c:"#f5c518"},{id:"j",name:"Jolly",c:"#1f9d6b"}];
/* tattiche: la prima squadra è la nostra (giocatori veri della rosa), la seconda gli avversari */
const DR_TAC_TEAMS=[{id:"a",name:"Alta Brianza",c:"#2a4fd0",home:1},{id:"b",name:"Avversari",c:"#e0453a"}];
const DR_TAC_OBJ=[["goal","Porta"],["a:pass","Passaggio"],["a:run","Corsa"],["a:drib","Conduzione"],["a:long","Lancio lungo"],["a:shot","Tiro"]];
const DR_TEAM_COL=["#2a4fd0","#e0453a","#f5c518","#1f9d6b","#111827","#f3f4f6","#8e44d6","#ff8c1a","#14a3b8","#e84393","#5d6d7e","#795548"];
/* cognome dal nome "Luca FERRARI" (parte in maiuscolo), altrimenti l'ultima parola */
function tacSur(n){const w=String(n||"").trim().split(/\s+/),up=w.filter(x=>x.length>1&&x===x.toUpperCase());return (up.length?up.join(" "):w[w.length-1]||"")}
/* da una formazione (slots della Tattica, x da sinistra e y dalla nostra porta) alle pedine sul campo orizzontale, la nostra porta a sinistra */
function tacXY(x,y){return {x:+(13+y*.4).toFixed(2),y:+(32+(x-50)*.46).toFixed(2)}}
function tacTok(sl,k){const pl=sl.pid&&S.players.find(p=>p.id===sl.pid),q=tacXY(sl.x,sl.y),it={t:"p",team:"a",x:q.x,y:q.y,sl:k};
  if(pl){it.pid=pl.id;it.n=pl.num;it.label=tacSur(pl.name);if(pl.role)it.role=pl.role}else if(k===0)it.role="Portiere";return it}
function tacNew(T){ensureTactic();const src=T&&T.slots?T:S.tactic;return {id:drId(),title:"",note:"",draw:{tac:1,field:"full",module:src.module,items:src.slots.map(tacTok)}}}
const DR_MORE_COL=["#8e44d6","#ff8c1a","#14a3b8","#e84393","#5d6d7e","#8bc34a","#795548"];
const DR_ACOL={pass:"#46c8ff",run:"#ff8a3d",drib:"#ffe14d",long:"#c58bff",shot:"#ff4d5e"};
/* colori delle frecce: nere di default, il colore si sceglie */
const DR_ARC=["#14171c","#ffffff","#46c8ff","#ffe14d","#ff8a3d","#ff4d5e","#c58bff","#3ddc84"];let drArc=DR_ARC[0];
/* spessore delle frecce: 50% se non scelto */
const DR_AW=.5,drAW=it=>it.w!=null?it.w:DR_AW;
/* coni: arancioni di default, colore a scelta come i cinesini */
const DR_CONE=["#ff7a12","#ffcf1a","#e2382c","#2f6fe0","#1f9d6b","#f4f4f6"];let drCone=DR_CONE[0];
const DR_CIN=["#ffcf1a","#ff7a12","#e2382c","#2f6fe0","#1f9d6b","#f4f4f6"];let drCin=DR_CIN[0];
const DR_FILLS=["#ffffff","#ffe14d","#46c8ff","#ff8a3d","#ff4d5e","#3ddc84","#c58bff"];
const DR_VP=[50,-124];/* punto di fuga dello spazio libero */
const DR_OBJ=[["ball","Palla"],["cone","Cono"],["cin","Cinesino"],["pal","Paletto"],["pia","Piattino"],["goal","Porta"],["dummy","Sagoma"],["line","Linea di confine"],["rect","Riquadro di confine"],["a:pass","Passaggio"],["a:run","Corsa"],["a:drib","Conduzione"],["a:long","Lancio lungo"],["a:shot","Tiro"],["txt","Testo"]];
const DR_NAMES={ball:"Palla",cone:"Cono",cin:"Cinesino",pal:"Paletto",pia:"Piattino",goal:"Porta",dummy:"Sagoma",l:"Linea di confine",r:"Riquadro di confine",pass:"Passaggio",run:"Corsa",drib:"Conduzione",long:"Lancio lungo",shot:"Tiro"};
const DR_ROT=new Set(["p","goal","dummy"]);
let drUid=0;const drId=()=>"d"+Date.now().toString(36)+(drUid++).toString(36);
/* nuovo esercizio: con il disegno del campo oppure solo con i testi */
function drChoose(cb){sheet(`<h3>Nuovo esercizio</h3><div class="dr-choose"><button type="button" class="dr-ch" data-ch="1"><svg viewBox="0 0 48 32" width="64" height="43"><rect x="1" y="1" width="46" height="30" rx="4" fill="#2f8139"/><path d="M24 1v30M1 10h7v12H1M47 10h-7v12h7" fill="none" stroke="#fff" stroke-width="1.2"/><circle cx="24" cy="16" r="5" fill="none" stroke="#fff" stroke-width="1.2"/><path d="M12 22l9-7" stroke="#46c8ff" stroke-width="1.8"/><circle cx="12" cy="22" r="2" fill="#2a4fd0"/><circle cx="33" cy="12" r="2" fill="#e0453a"/></svg><b>Con disegno</b><small>Campo, giocatori, materiale e frecce, più i testi</small></button>
  <button type="button" class="dr-ch" data-ch="0"><svg viewBox="0 0 48 32" width="64" height="43"><rect x="6" y="1" width="36" height="30" rx="4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M13 9h22M13 15h22M13 21h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><b>Senza disegno</b><small>Solo descrizione, obiettivi, varianti, gruppi e serie</small></button></div>
  <div class="sheet-actions"><span></span><button class="btn" id="dr_chx">Annulla</button></div>`,bg=>{bg.style.zIndex=70;bg.querySelector("#dr_chx").onclick=closeSheet;
  bg.querySelectorAll("[data-ch]").forEach(b=>b.onclick=()=>{closeSheet();setTimeout(()=>cb(b.dataset.ch==="0"),220)})})}
function drNew(nodraw){const d={id:drId(),title:"",dur:"",desc:"",obj:"",vars:"",draw:{field:"full",items:[]}};if(nodraw)d.nodraw=1;return d}
function drMins(list){return list.reduce((a,d)=>a+(+d.dur||0),0)}
function drTeams(dw){return (dw&&dw.teams)||(dw&&dw.tac?DR_TAC_TEAMS:DR_DEF_TEAMS)}
function drTeam(dw,id){return drTeams(dw).find(t=>t.id===id)||(dw&&dw.tac?DR_TAC_TEAMS:DR_DEF_TEAMS).find(t=>t.id===id)||{id,name:"Squadra",c:"#2a4fd0"}}
/* pedina della tattica: cerchio del colore della squadra con il numero al centro, il nome sotto */
function drToken(it,dw,S2){const T=drTeam(dw,it.team),sc=it.s||1,r=2.3*sc,cx=it.x,cy=it.y-r,fg=drLight(T.c)?"#131a33":"#fff",n=it.n!=null&&it.n!==""?String(it.n):"",f=v=>(+v).toFixed(2);
  return `<ellipse cx="${f(cx)}" cy="${f(it.y+.15)}" rx="${f(r*.9)}" ry="${f(r*.32)}" fill="#000" opacity=".28"/>${S2?`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r+.7)}" fill="none" stroke="#ffe066" stroke-width=".4" stroke-dasharray=".9 .6"/>`:""}<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${T.c}" stroke="${drLight(T.c)?"#131a33":"#fff"}" stroke-width="${f(.32*sc)}"/>`
    +(n?`<text x="${f(cx)}" y="${f(cy+.05)}" text-anchor="middle" dominant-baseline="central" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="${f((n.length>1?2.1:2.4)*sc)}" fill="${fg}">${esc(n)}</text>`:"")
    +(it.role&&RCOL[it.role]?`<circle cx="${f(cx+r*.74)}" cy="${f(cy-r*.74)}" r="${f(.62*sc)}" fill="${RCOL[it.role]}" stroke="#fff" stroke-width=".18"/>`:"")
    +(it.label?`<text x="${f(cx)}" y="${f(it.y+1.55*sc)}" text-anchor="middle" dominant-baseline="central" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="${f(1.45*sc)}" fill="#fff" stroke="#0b1430" stroke-width=".42" paint-order="stroke" stroke-linejoin="round">${esc(it.label)}</text>`:"")}
function drShade(hex,k){const n=parseInt(hex.slice(1),16),f=v=>Math.max(0,Math.min(255,Math.round(v*k)));return "#"+[f(n>>16),f((n>>8)&255),f(n&255)].map(v=>v.toString(16).padStart(2,"0")).join("")}
function drLight(hex){const n=parseInt(hex.slice(1),16);return ((n>>16)*299+((n>>8)&255)*587+(n&255)*114)/1000>165}
function drName(it,dw){if(it.t==="txt")return "Testo";if(it.label)return it.label;if(it.t==="p")return it.team==="gk"?"Portiere":it.team==="j"?"Jolly":"Giocatore "+drTeam(dw,it.team).name.replace(/^Squadra /,"squadra ");return it.t==="a"?DR_NAMES[it.kind]:DR_NAMES[it.t]||""}
function drWave(x1,y1,x2,y2,w){w=w||DR_AW;const k=.55+w*.45,L=Math.hypot(x2-x1,y2-y1);if(L<3)return `M${x1} ${y1}L${x2} ${y2}`;const ux=(x2-x1)/L,uy=(y2-y1)/L,nx=-uy,ny=ux,end=Math.max(0,L-3.3*w-.6);
  let d=`M${x1.toFixed(2)} ${y1.toFixed(2)}`;/* passo fine: onda morbida, non a zig-zag */for(let s=0.2*k;s<=end;s+=0.2*k){const a=Math.sin(s/(2.4*k)*Math.PI*2)*0.9*k;d+=`L${(x1+ux*s+nx*a).toFixed(2)} ${(y1+uy*s+ny*a).toFixed(2)}`}return d+`L${x2.toFixed(2)} ${y2.toFixed(2)}`}
/* campo realistico (si ridisegna solo quando cambi tipo di campo) */
/* dentro il rettangolo verde in prospettiva dello spazio libero */
function drOnPitch(x,y){if(y<7||y>61)return false;const t=(y-7)/54,l=16-14*t,r=84+14*t;return x>=l&&x<=r}
function drFieldSVG(f,uid){const L='fill="none" stroke="rgba(255,255,255,.9)" stroke-width=".42"';
  let s=`<defs><linearGradient id="gr${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f9b48"/><stop offset="1" stop-color="#2f8139"/></linearGradient>
    <radialGradient id="vg${uid}" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></radialGradient>
    <filter id="nz${uid}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0.1  0 0 0 0 0  0 0 0 .55 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
    <linearGradient id="st${uid}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".07"/><stop offset=".5" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity=".05"/></linearGradient></defs>`;
  if(f==="free"){/* rettangolo di campo in prospettiva su sfondo scuro */
    const T=[[16,7],[84,7]],B=[[2,61],[98,61]],lerp=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
    s+=`<rect width="100" height="64" fill="#1b3d22"/><path d="M${T[0]}L${T[1]}L${B[1]}L${B[0]}Z" fill="url(#gr${uid})"/>`;
    for(let i=0;i<10;i+=2){const a=lerp(T[0],T[1],i/10),b=lerp(T[0],T[1],(i+1)/10),c=lerp(B[0],B[1],(i+1)/10),d=lerp(B[0],B[1],i/10);s+=`<path d="M${a}L${b}L${c}L${d}Z" fill="url(#st${uid})"/>`}
    s+=`<path d="M${T[0]}L${T[1]}L${B[1]}L${B[0]}Z" fill="#1d5a24" filter="url(#nz${uid})" opacity=".5"/><path d="M${T[0]}L${T[1]}L${B[1]}L${B[0]}Z" fill="none" stroke="rgba(255,255,255,.75)" stroke-width=".35"/>
      <path d="M0 0H100V64H0Z" fill="url(#vg${uid})" pointer-events="none"/>`;return s}
  s+=`<rect width="100" height="64" fill="url(#gr${uid})"/>`;
  for(let i=0;i<12;i++)if(i%2)s+=`<rect x="${i*100/12}" width="${100/12}" height="64" fill="url(#st${uid})"/>`;
  s+=`<rect width="100" height="64" fill="#1d5a24" filter="url(#nz${uid})" opacity=".55"/>`;
  const net=(x,dir)=>`<g opacity=".95"><rect x="${dir<0?x-2.2:x}" y="28.3" width="2.2" height="7.4" fill="rgba(255,255,255,.18)" stroke="#fff" stroke-width=".3"/>${[29.8,31.3,32.8,34.3].map(yy=>`<line x1="${dir<0?x-2.2:x}" y1="${yy}" x2="${dir<0?x:x+2.2}" y2="${yy}" stroke="rgba(255,255,255,.5)" stroke-width=".12"/>`).join("")}<line x1="${x}" y1="28.3" x2="${x}" y2="35.7" stroke="#fff" stroke-width=".55"/></g>`;
  if(f==="full")s+=`<rect x="3" y="3" width="94" height="58" ${L}/><line x1="50" y1="3" x2="50" y2="61" ${L}/><circle cx="50" cy="32" r="7.5" ${L}/><circle cx="50" cy="32" r=".5" fill="#fff"/>
    <rect x="3" y="15.5" width="13.5" height="33" ${L}/><rect x="3" y="25" width="4.5" height="14" ${L}/><rect x="83.5" y="15.5" width="13.5" height="33" ${L}/><rect x="92.5" y="25" width="4.5" height="14" ${L}/>
    <circle cx="12" cy="32" r=".45" fill="#fff"/><circle cx="88" cy="32" r=".45" fill="#fff"/><path d="M16.5 26.6A7.5 7.5 0 0 1 16.5 37.4M83.5 26.6A7.5 7.5 0 0 0 83.5 37.4" ${L}/>
    <path d="M3 4.2A1.2 1.2 0 0 0 4.2 3M95.8 3A1.2 1.2 0 0 0 97 4.2M3 59.8A1.2 1.2 0 0 1 4.2 61M95.8 61A1.2 1.2 0 0 1 97 59.8" ${L}/>${net(3,-1)}${net(97,1)}`;
  else s+=`<rect x="3" y="3" width="94" height="58" ${L}/><path d="M3 22.5A13 9.5 0 0 1 3 41.5" ${L}/><rect x="72.7" y="10" width="24.3" height="44" ${L}/><rect x="88.9" y="22.7" width="8.1" height="18.6" ${L}/>
    <circle cx="77.4" cy="32" r=".5" fill="#fff"/><path d="M72.7 25A13 9.5 0 0 0 72.7 39" ${L}/>${net(97,1)}`;
  return s+`<rect width="100" height="64" fill="url(#vg${uid})" pointer-events="none"/>`}
/* giocatore realistico: uno scheletro 3D (anche, ginocchia, spalle, gomiti) proiettato nella direzione scelta,
   così ogni posa (fermo, corsa, conduzione, tuffo) è giusta da tutte le 8 inquadrature */
const DR_POSES={
  stand:{L:[[2,4,4],[2,4,4]],A:[[4,12,9],[4,12,9]],lean:0,lift:0},
  run:{L:[[52,88,3],[-30,42,3]],A:[[-38,68,8],[44,86,8]],lean:13,lift:.28},
  drib:{L:[[30,32,2],[-10,24,5]],A:[[-16,38,24],[18,42,22]],lean:8,lift:.04},
  dive:{L:[[12,16,9],[-4,12,7]],A:[[172,8,14],[168,10,10]],lean:0,lift:-2.35}};
/* capelli: la parte comune tra la testa e un cerchio spostato indietro (niente clip-path, che su iPhone a volte sbaglia) */
function drHair(H,C,r1,r2,col){const dx=C[0]-H[0],dy=C[1]-H[1],d=Math.hypot(dx,dy),f=v=>v.toFixed(3);
  if(d+r1<=r2)return `<circle cx="${H[0]}" cy="${H[1]}" r="${r1}" fill="${col}"/>`;if(d>=r1+r2||d<1e-4)return "";
  const ux=dx/d,uy=dy/d,a=(d*d+r1*r1-r2*r2)/(2*d),h=Math.sqrt(Math.max(0,r1*r1-a*a)),px=H[0]+ux*a,py=H[1]+uy*a,
    P1=[px-uy*h,py+ux*h],P2=[px+uy*h,py-ux*h],l1=a<0?1:0,l2=(d-a)<0?1:0;
  return `<path d="M${f(P1[0])} ${f(P1[1])}A${r1} ${r1} 0 ${l1} 0 ${f(P2[0])} ${f(P2[1])}A${r2} ${r2} 0 ${l2} 0 ${f(P1[0])} ${f(P1[1])}Z" fill="${col}"/>`}
/* carnagione e capelli: ogni giocatore ne riceve una quando lo metti, così la squadra non sembra fatta di cloni */
const DR_LOOKS=[["#eab48f","#3b2717"],["#f3cba8","#b8874d"],["#d9a07a","#1e140d"],["#c08660","#2b1d14"],["#8d5a3b","#141012"],["#f1c7a3","#6b4423"],["#e2ad86","#141012"]];
function drPerson(it,dw){const T=drTeam(dw,it.team),gk=it.team==="gk",shirt=T.c,dark=drShade(shirt,.72),shorts=gk?"#23262f":drShade(shirt,.36),sock=gk?"#23262f":drShade(shirt,.92),
    LK=DR_LOOKS[(it.v||0)%DR_LOOKS.length],skin=LK[0],skinD=drShade(skin,.84),hair=LK[1],boot="#16171c",glove="#eef1f6",fg=drLight(shirt)?"#2a2100":"#fff";
  let pose=it.pose||"stand";if(pose==="dive"&&!gk)pose="stand";const P=DR_POSES[pose]||DR_POSES.stand,R=Math.PI/180;
  let a=(it.rot??90)*R;/* in tuffo di profilo si vedrebbe di scorcio: lo giro di 3/4 */if(pose==="dive"&&Math.abs(Math.cos(a))>.85)a+=Math.cos(a)>0?Math.PI/4:-Math.PI/4;
  const fx=Math.cos(a),fz=Math.sin(a),rx=-fz,rz=fx;
  /* tuffo: il corpo ruota sul fianco verso il lato scelto sullo schermo */
  const dv=it.dv||1,sd=Math.abs(rx)>.25?dv*Math.sign(rx):dv,roll=pose==="dive"?78*R:0;
  const lean=Math.tan(P.lean*R);
  const tf=p=>{let [x,y,z]=p;if(y>3.5)z+=(y-3.5)*lean;if(roll){const c=Math.cos(roll),s=Math.sin(roll),yy=y-3.5;x=x*c+sd*yy*s;y=3.5+yy*c-sd*p[0]*s}return [x,y+P.lift,z]};
  const dir=(side,abd,ang)=>{const ca=Math.cos(abd*R);return [side*Math.sin(abd*R),-Math.cos(ang*R)*ca,Math.sin(ang*R)*ca]};
  const add=(p,v,l)=>[p[0]+v[0]*l,p[1]+v[1]*l,p[2]+v[2]*l],mix=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t];
  let pts=[];/* tutti i punti passano per tf (inclinazione, tuffo) e poi per la proiezione */
  const leg=(side,[h,k,ab])=>{const hip=[side*.36,3.5,0],kn=add(hip,dir(side,ab,h),1.62),an=add(kn,dir(side,ab*.5,h-k),1.52),toe=add(an,dir(side,0,h-k+90),.62),heel=add(an,dir(side,0,h-k-90),.14);return {hip,kn,an,toe,heel}};
  const arm=(side,[sh,el,ab])=>{const s0=[side*.74,5.5,0],e=add(s0,dir(side,ab,sh),1.22),w=add(e,dir(side,ab*.6,sh+el),1.12),h=add(w,dir(side,ab*.6,sh+el),.2);return {s0,e,w,h}};
  /* la gamba destra (lato +x) va avanti in corsa e tocca la palla in conduzione; il braccio opposto va avanti */
  const LR=leg(1,P.L[0]),LL=leg(-1,P.L[1]),AR=arm(1,P.A[0]),AL=arm(-1,P.A[1]);
  const W=p=>{const q=tf(p);return {x:q[0]*rx+q[2]*fx,y:q[1],z:q[0]*rz+q[2]*fz}},S2=w=>[+(w.x).toFixed(3),+(-w.y+w.z*.22).toFixed(3)];
  const parts=[],push=(z,s)=>parts.push([z,s]);
  /* luce da in alto a sinistra: ogni pezzo ha il suo lato in ombra e un contorno sottile */
  const OUT='stroke="rgba(18,16,24,.3)" stroke-width=".04" stroke-linejoin="round"',f3=v=>v.toFixed(3),PT=p=>f3(p[0])+" "+f3(p[1]);
  const limb=(A,B,r0,rm,r1,col,bias=0,sh=.17)=>{const a2=W(A),b2=W(B),pa=S2(a2),pb=S2(b2),z=(a2.z+b2.z)/2+bias,dx=pb[0]-pa[0],dy=pb[1]-pa[1],L=Math.hypot(dx,dy);
    if(L<.03){const r=Math.max(r0,r1);return {z,s:`<circle cx="${f3(pa[0])}" cy="${f3(pa[1])}" r="${r}" fill="${col}" ${OUT}/>`}}
    const ux=dx/L,uy=dy/L,nx=-uy,ny=ux,rq=2*rm-(r0+r1)/2,rad=t=>(1-t)*(1-t)*r0+2*t*(1-t)*rq+t*t*r1,N=8,Lp=[],Rp=[],Sh=[];
    const sg=(nx*.55+ny*.83)>=0?1:-1;
    for(let i=0;i<=N;i++){const t=i/N,r=rad(t),cx=pa[0]+dx*t,cy=pa[1]+dy*t;Lp.push([cx+nx*r,cy+ny*r]);Rp.push([cx-nx*r,cy-ny*r]);Sh.push([cx+sg*nx*r*.15,cy+sg*ny*r*.15])}
    const cap=(c,r,s1)=>{const o=[];for(let k=1;k<6;k++){const th=k*Math.PI/6;o.push([c[0]+s1*r*(nx*Math.cos(th)+ux*Math.sin(th)),c[1]+s1*r*(ny*Math.cos(th)+uy*Math.sin(th))])}return o};
    const poly=[...Lp,...cap(pb,r1,1),...Rp.slice().reverse(),...cap(pa,r0,-1)],side=sg>0?Lp:Rp;
    return {z,s:`<path d="M${poly.map(PT).join("L")}Z" fill="${col}" ${OUT}/><path d="M${side.map(PT).join("L")}L${Sh.slice().reverse().map(PT).join("L")}Z" fill="#000" opacity="${sh}"/>`}};
  const trunkZ=W([0,4.5,0]).z;
  /* gambe: coscia, calzettone fino al ginocchio, scarpa con suola, pantaloncino sopra */
  [LR,LL].forEach(L=>{const zc=W(mix(L.hip,L.an,.5)).z;
    const th=limb(L.hip,L.kn,.31,.29,.2,skin,-.01),so=limb(mix(L.kn,L.an,.1),L.an,.2,.225,.13,sock,-.01),
      bt=limb(L.heel,L.toe,.15,.15,.11,boot,0,.1),sl=limb(mix(L.heel,L.toe,.25),mix(L.heel,L.toe,.62),.035,.035,.035,"#e9ecf2",0,0),
      shs=limb(L.hip,mix(L.hip,L.kn,.46),.37,.36,.34,shorts,-.01,.2),band=limb(mix(L.kn,L.an,.1),mix(L.kn,L.an,.16),.205,.205,.205,drShade(sock,.75),0,0);
    push(zc-.01,th.s+so.s+bt.s+shs.s)});
  /* busto e pantaloncini: involucro dei punti di spalle, petto, vita e bacino, con il lato in ombra */
  const hullP=ps=>{ps=ps.map(p=>S2(W(p))).sort((u,v)=>u[0]-v[0]||u[1]-v[1]);const cr=(o,a2,b2)=>(a2[0]-o[0])*(b2[1]-o[1])-(a2[1]-o[1])*(b2[0]-o[0]);const lo=[],up=[];
    for(const p of ps){while(lo.length>1&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p)}for(const p of ps.slice().reverse()){while(up.length>1&&cr(up[up.length-2],up[up.length-1],p)<=0)up.pop();up.push(p)}
    return lo.slice(0,-1).concat(up.slice(0,-1))};
  const clipX=(poly,x0)=>{const o=[];for(let i=0;i<poly.length;i++){const a2=poly[i],b2=poly[(i+1)%poly.length],ia=a2[0]>=x0,ib=b2[0]>=x0;if(ia)o.push(a2);if(ia!==ib){const t=(x0-a2[0])/(b2[0]-a2[0]);o.push([x0,a2[1]+(b2[1]-a2[1])*t])}}return o};
  const shaded=(poly,col,k=.16)=>{const xs=poly.map(p=>p[0]),mn=Math.min(...xs),mx=Math.max(...xs),sh=clipX(poly,mn+(mx-mn)*.62);
    return `<path d="M${poly.map(PT).join("L")}Z" fill="${col}" ${OUT}/>${sh.length>2?`<path d="M${sh.map(PT).join("L")}Z" fill="#000" opacity="${k}"/>`:""}`};
  const ring=(y,hw,hd)=>{const o=[];for(let k=0;k<12;k++){const t=k/12*Math.PI*2;o.push([Math.cos(t)*hw,y,Math.sin(t)*hd])}return o};
  const pelvis=hullP([...ring(3.98,.57,.3),...ring(3.3,.62,.33)]),torso=hullP([...ring(5.62,.5,.24),...ring(5.42,.8,.3),...ring(5.0,.76,.36),...ring(4.4,.64,.33),...ring(3.86,.6,.31)]);
  const nkF=S2(W([0,5.66,.16])),nkL=S2(W([-.2,5.68,.1])),nkR=S2(W([.2,5.68,.1])),nkB=S2(W([0,5.45,.24]));
  push(trunkZ,shaded(pelvis,shorts,.2)+shaded(torso,shirt)+(fz>-.15?`<path d="M${PT(nkL)}L${PT(nkB)}L${PT(nkR)}" fill="none" stroke="${dark}" stroke-width=".09" stroke-linejoin="round"/><path d="M${PT(nkL)}L${PT(nkB)}L${PT(nkR)}Q${PT(nkF)} ${PT(nkL)}Z" fill="${skinD}"/>`:""));
  /* braccia: spalla e manica, braccio, avambraccio, mano (guanto e maniche lunghe per il portiere) */
  [AR,AL].forEach(A=>{const zc=W(A.e).z;
    const up=limb(A.s0,A.e,.19,.18,.14,gk?shirt:skin,.03),sl=limb(A.s0,mix(A.s0,A.e,gk?1:.52),.25,.23,.2,shirt,.03,.2),fa=limb(A.e,A.w,gk?.17:.14,gk?.17:.15,gk?.15:.1,gk?shirt:skin,.03),
      hd=limb(A.w,A.h,gk?.2:.11,gk?.22:.12,gk?.2:.1,gk?glove:skin,.03,.1);
    push(zc+.03,up.s+sl.s+fa.s+hd.s)});
  /* collo e testa: ombra sul lato destro, viso solo dove si vede, capelli come calotta */
  const hc=W([0,6.42,.04]),hp=S2(hc),neck=limb([0,5.5,0],[0,6.05,0],.17,.16,.16,skinD,0,.12);
  const loc=(x,y,z)=>{const q=W([x,6.42+y,.04+z]);return {p:S2(q),z:q.z-hc.z}};
  /* capelli: calotta sulla sfera della testa (sopra e dietro), proiettata come il resto del corpo; la parte che finisce dietro va sul bordo */
  const hairPath=(()=>{const HC=[0,6.42,.04],R2=.53,h=[0,.848,-.53],u1=[1,0,0],u2=[0,-.53,-.848],ca=Math.cos(76*Math.PI/180),sa=Math.sin(76*Math.PI/180),
      w0=W(HC),c0=S2(w0),wv=p=>{const q=W(p);return [q.x-w0.x,q.y-w0.y,q.z-w0.z]},vis=n=>n[1]*.215+n[2]*.977,hw=wv(h.map((v,j)=>HC[j]+v)),B=[];
    for(let k=0;k<48;k++){const th=k/48*Math.PI*2,dv=[0,1,2].map(j=>ca*h[j]+sa*(Math.cos(th)*u1[j]+Math.sin(th)*u2[j]));B.push({p:S2(W(dv.map((v,j)=>HC[j]+v*R2))),v:vis(wv(dv.map((v,j)=>HC[j]+v)))>=0})}
    const nv=B.filter(b=>b.v).length;
    if(!nv)return vis(hw)>=0?`<circle cx="${c0[0]}" cy="${c0[1]}" r="${R2}" fill="${hair}"/>`:"";
    const P=p=>p[0].toFixed(3)+" "+p[1].toFixed(3);
    if(nv===48)return `<path d="M${B.map(b=>P(b.p)).join("L")}Z" fill="${hair}"/>`;
    /* tratto visibile del bordo dei capelli, poi il bordo della testa dalla parte dei capelli */
    let s0=B.findIndex((b,i)=>b.v&&!B[(i+47)%48].v);const run=[];for(let i=0;i<48;i++){const b=B[(s0+i)%48];if(!b.v)break;run.push(b.p)}
    const ang=p=>Math.atan2(p[1]-c0[1],p[0]-c0[0]),aE=ang(run[run.length-1]),aS=ang(run[0]),inCap=psi=>(Math.cos(psi)*hw[0]-Math.sin(psi)*hw[1])>=ca-.02;
    let d=aS-aE;while(d<=0)d+=Math.PI*2;const dir=inCap(aE+d/2)?1:-1,span=dir>0?d:Math.PI*2-d,arc=[];
    for(let k=1;k<16;k++){const ps=aE+dir*span*k/16;arc.push([c0[0]+Math.cos(ps)*R2,c0[1]+Math.sin(ps)*R2])}
    return `<path d="M${run.concat(arc).map(P).join("L")}Z" fill="${hair}"/>`})();
  let face="";
  [[.17],[-.17]].forEach(([ex])=>{const e=loc(ex,.04,.44),b=loc(ex*1.05,.17,.43);if(e.z>.06){face+=`<ellipse cx="${f3(e.p[0])}" cy="${f3(e.p[1])}" rx=".06" ry=".055" fill="#fff"/><circle cx="${f3(e.p[0])}" cy="${f3(e.p[1])}" r=".04" fill="#2a1b12"/>`;
    face+=`<path d="M${f3(b.p[0]-.08)} ${f3(b.p[1]+.01)}q.08 -.04 .16 0" fill="none" stroke="${hair}" stroke-width=".045" stroke-linecap="round"/>`}});
  [[.5],[-.5]].forEach(([ex])=>{const e=loc(ex,-.02,-.02);if(e.z>.12)face+=`<ellipse cx="${f3(e.p[0])}" cy="${f3(e.p[1])}" rx=".085" ry=".13" fill="${skinD}" ${OUT}/>`});
  const no=loc(0,-.08,.5),nb=loc(0,-.12,.47);if(no.z>.1)face+=`<path d="M${f3(no.p[0])} ${f3(no.p[1]-.08)}L${f3(nb.p[0]+(no.p[0]-hp[0])*.4)} ${f3(nb.p[1])}" stroke="${skinD}" stroke-width=".05" stroke-linecap="round"/>`;
  const mo=loc(0,-.25,.43);if(mo.z>.25)face+=`<path d="M${f3(mo.p[0]-.09)} ${f3(mo.p[1])}q.09 .05 .18 0" fill="none" stroke="#9c5a45" stroke-width=".045" stroke-linecap="round"/>`;
  const shadeHead=`<g opacity=".14">${drHair(hp,[hp[0]+.3,hp[1]+.22],.5,.5,"#000")}</g>`;
  push(Math.max(trunkZ,hc.z)+.2,neck.s+`<circle cx="${f3(hp[0])}" cy="${f3(hp[1])}" r=".5" fill="${skin}" ${OUT}/>${shadeHead}${face}${hairPath.replace('/>',' stroke="rgba(0,0,0,.35)" stroke-width=".04"/>')}`);
  /* palla del giocatore in conduzione: fa parte della figura */
  if(pose==="drib"){const bw=W([.22,.5,2.15]),bp=S2({...bw,y:.5}),gp=S2({...bw,y:0}),f=v=>v.toFixed(2);
    push(bw.z,`<ellipse cx="${gp[0]}" cy="${gp[1]}" rx=".6" ry=".2" fill="#000" opacity=".25"/><circle cx="${bp[0]}" cy="${bp[1]}" r=".5" fill="#fff" stroke="#8d93a3" stroke-width=".06"/><path d="M${f(bp[0]-.14)} ${f(bp[1]-.17)}l.28 0l.09 .24-.23 .17-.23-.17z" fill="#1c1c22"/><path d="M${f(bp[0]-.46)} ${f(bp[1]-.12)}l.2 .06M${f(bp[0]+.46)} ${f(bp[1]-.12)}l-.2 .06M${f(bp[0]-.2)} ${f(bp[1]+.44)}l.08-.18M${f(bp[0]+.2)} ${f(bp[1]+.44)}l-.08-.18" stroke="#1c1c22" stroke-width=".09"/>`)}
  parts.sort((p,q)=>p[0]-q[0]);
  const pc=W([0,3.5,0]),gs=S2({x:pc.x,y:0,z:pc.z});
  return `<g transform="translate(${it.x} ${it.y}) scale(${1.08*(it.s||1)})"><ellipse cx="${gs[0]}" cy="${gs[1]}" rx="${pose==="dive"?2.9:pose==="run"?1.7:1.45}" ry=".5" fill="#000" opacity=".25"/>${parts.map(p=>p[1]).join("")}</g>`}
function drFacing(it){const a=(it.rot??90)*Math.PI/180,sc=it.s||1,cx=it.x,cy=it.y,tx=cx+Math.cos(a)*2.5*sc,ty=cy+Math.sin(a)*1.05*sc,bx=Math.cos(a+Math.PI/2)*.55*sc,by=Math.sin(a+Math.PI/2)*.25*sc,mx=cx+Math.cos(a)*1.6*sc,my=cy+Math.sin(a)*.68*sc;
  return `<path d="M${tx.toFixed(2)} ${ty.toFixed(2)}L${(mx+bx).toFixed(2)} ${(my+by).toFixed(2)}L${(mx-bx).toFixed(2)} ${(my-by).toFixed(2)}Z" fill="#fff" opacity=".85"/>`}
function drGoal(it){const sc=it.s||1,a=((it.rot??90)%360)*Math.PI/180,fx=Math.cos(a),fy=Math.sin(a),tx=-fy,ty=fx,W=3*sc,Dp=1.8*sc,Hh=2.4*sc;
  const P1=[it.x+tx*W,it.y+ty*W],P2=[it.x-tx*W,it.y-ty*W],B1=[P1[0]-fx*Dp,P1[1]-fy*Dp],B2=[P2[0]-fx*Dp,P2[1]-fy*Dp],T1=[P1[0],P1[1]-Hh],T2=[P2[0],P2[1]-Hh],U1=[B1[0],B1[1]-Hh*.55],U2=[B2[0],B2[1]-Hh*.55],p=q=>q.map(v=>v.toFixed(2)).join(" ");
  return `<path d="M${p(P1)}L${p(P2)}L${p(B2)}L${p(B1)}Z" fill="#000" opacity=".18"/><path d="M${p(T1)}L${p(T2)}L${p(U2)}L${p(U1)}Z" fill="rgba(255,255,255,.25)" stroke="rgba(255,255,255,.7)" stroke-width=".15"/>
    <path d="M${p(U1)}L${p(B1)}M${p(U2)}L${p(B2)}M${p(B1)}L${p(B2)}M${p(T1)}L${p(U1)}M${p(T2)}L${p(U2)}" stroke="rgba(255,255,255,.75)" stroke-width=".15" fill="none"/>
    <path d="M${p(P1)}L${p(T1)}L${p(T2)}L${p(P2)}" stroke="#fff" stroke-width=".45" fill="none" stroke-linejoin="round"/>`}
function drShape(it){const sc=it.s||1,x=it.x,y=it.y,sh=(rx,ry)=>`<ellipse cx="${x}" cy="${y}" rx="${rx*sc}" ry="${ry*sc}" fill="#000" opacity=".25"/>`,g=inner=>`<g transform="translate(${x} ${y}) scale(${sc})">${inner}</g>`;
  if(it.t==="ball")return sh(1.1,.4)+g(`<circle cx="0" cy="-1" r="1" fill="#fff" stroke="#9aa0ad" stroke-width=".12"/><path d="M-.25 -1.35l.5 0l.17 .45l-.42 .3l-.42 -.3z" fill="#1c1c22"/><path d="M-.85 -1.25l.3 .15M.85 -1.25l-.3 .15M-.5 -.25l.2 -.3M.5 -.25l-.2 -.3" stroke="#1c1c22" stroke-width=".2"/><circle cx="-.35" cy="-1.4" r=".35" fill="#fff" opacity=".6"/>`);
  if(it.t==="cone"){const cc=it.c||DR_CONE[0],st=cc==="#f4f4f6"?"#e2382c":"#fff";return sh(1.5,.5)+g(`<path d="M0 -3.4L1.25 -.05Q0 .45 -1.25 -.05Z" fill="${cc}"/><path d="M-.62 -1.7Q0 -1.45 .62 -1.7L.8 -1.2Q0 -.9 -.8 -1.2Z" fill="${st}"/><path d="M0 -3.4L1.25 -.05Q.6 .25 .3 .25Z" fill="#000" opacity=".15"/>`)}
  if(it.t==="cin"){/* cinesino: conetto basso e largo, con il buco in cima, del colore scelto */const C=it.c||DR_CIN[0];return sh(1.45,.5)+g(`<path d="M-1.35 -.05L-.42 -1.75Q0 -1.88 .42 -1.75L1.35 -.05Q0 .48 -1.35 -.05Z" fill="${C}"/><path d="M.15 -1.8L.42 -1.75L1.35 -.05Q.95 .2 .55 .28Z" fill="#000" opacity=".14"/><ellipse cx="0" cy="-1.76" rx=".42" ry=".13" fill="${drShade(C,.5)}"/><path d="M-1.35 -.05Q0 .48 1.35 -.05" fill="none" stroke="${drShade(C,.85)}" stroke-width=".15"/>`)}
  if(it.t==="pal")return sh(1,.38)+g(`<ellipse cx="0" cy="0" rx=".85" ry=".3" fill="#2a2a30"/>${[0,1,2,3,4,5].map(k=>`<rect x="-.2" y="${-6.2+k*1.02}" width=".4" height="1.04" fill="${k%2?"#ffd21a":"#e0362b"}"/>`).join("")}<ellipse cx="0" cy="-6.2" rx=".2" ry=".08" fill="#fff" opacity=".6"/>`);
  if(it.t==="pia")return `<ellipse cx="${x}" cy="${y+.08}" rx="${1.4*sc}" ry="${.55*sc}" fill="#000" opacity=".2"/>`+g(`<ellipse cx="0" cy="0" rx="1.35" ry=".52" fill="#e2382c"/><ellipse cx="0" cy="-.05" rx=".9" ry=".33" fill="#f26a5f"/>`);
  if(it.t==="goal")return drGoal(it);
  if(it.t==="dummy"){/* sagoma da barriera: pannello forato, testa ad anello, gambe e base; di lato si stringe */
    const a=(it.rot??90)*Math.PI/180,w=Math.max(.22,Math.abs(Math.sin(a))),Y="#f5c518",D="#c99a00",holes=[];
    for(let c=0;c<3;c++)for(let r=0;r<6;r++)for(let k=0;k<2;k++)holes.push(`<circle cx="${(-.74+c*.74+(k-.5)*.3+(r%2?.07:-.07)).toFixed(2)}" cy="${(-6.1+r*.42).toFixed(2)}" r=".1"/>`);
    return `<ellipse cx="${x}" cy="${y}" rx="${1.5*sc*w+.3*sc}" ry="${.42*sc}" fill="#000" opacity=".25"/><g transform="translate(${x} ${y}) scale(${(sc*w).toFixed(3)} ${sc})">
      <rect x="-.85" y="-.38" width="1.7" height=".38" rx=".08" fill="${D}"/>
      <path d="M-1.12 -3.55Q-.95 -1.8 -.72 -.3M1.12 -3.55Q.95 -1.8 .72 -.3M-.3 -3.6V-.32M.3 -3.6V-.32" fill="none" stroke="${Y}" stroke-width=".2" stroke-linecap="round"/>
      <rect x="-1.18" y="-6.45" width="2.36" height="2.95" rx=".22" fill="${Y}"/><g fill="#000" opacity=".28">${holes.join("")}</g>
      <path d="M-.37 -6.45V-3.5M.37 -6.45V-3.5" stroke="${D}" stroke-width=".07"/><rect x="-1.18" y="-6.45" width="2.36" height="2.95" rx=".22" fill="none" stroke="${D}" stroke-width=".08"/>
      <path d="M-.2 -6.45V-6.75M.2 -6.45V-6.75" stroke="${Y}" stroke-width=".16"/><circle cx="0" cy="-7.3" r=".6" fill="none" stroke="${Y}" stroke-width=".2"/></g>`}
  return ""}
const drHeight=it=>it.t==="dummy"?7.9*(it.s||1):it.t==="txt"?2*(it.s||1)*Math.min(5,String(it.text||"").split("\n").length):(it.s||1)*(it.t==="p"?(it.pose==="dive"&&it.team==="gk"?3.6:7.6):it.t==="pal"?6.6:it.t==="cone"?3.6:it.t==="goal"?3:it.t==="ball"?2.2:it.t==="cin"?2:1);
function drLabelSVG(it){if(!it.label||it.t==="a"||it.t==="l"||it.t==="r"||it.t==="txt")return "";const w=it.label.length*.9+1.6;return `<g pointer-events="none"><rect x="${it.x-w/2}" y="${it.y+.9}" width="${w}" height="2.2" rx="1.1" fill="rgba(10,16,40,.7)"/><text x="${it.x}" y="${it.y+2.02}" text-anchor="middle" dominant-baseline="central" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="1.4" fill="#fff">${esc(it.label)}</text></g>`}
/* frecce: dritta, ondulata (conduzione), ad arco (lancio lungo) */
function drArrowPath(it){if(it.kind==="drib")return drWave(it.x1,it.y1,it.x2,it.y2,drAW(it));
  if(it.kind==="long"){const mx=(it.x1+it.x2)/2,my=(it.y1+it.y2)/2,L=Math.hypot(it.x2-it.x1,it.y2-it.y1),nx=-(it.y2-it.y1)/(L||1),ny=(it.x2-it.x1)/(L||1),k=-.3*L*(it.lf?-1:1);return `M${it.x1} ${it.y1}Q${(mx+nx*k).toFixed(2)} ${(my+ny*k).toFixed(2)} ${it.x2} ${it.y2}`}
  return `M${it.x1} ${it.y1}L${it.x2} ${it.y2}`}
/* nello spazio libero il riquadro segue la prospettiva: lati orizzontali e lati che vanno verso il punto di fuga */
function drVPx(x,y,ty){return DR_VP[0]+(x-DR_VP[0])*(ty-DR_VP[1])/(y-DR_VP[1])}
function drRectPts(it,dw){const f=(dw&&dw.field)||"full";
  if(f!=="free")return [[it.x1,it.y1],[it.x2,it.y1],[it.x2,it.y2],[it.x1,it.y2]];
  return [[it.x1,it.y1],[drVPx(it.x2,it.y2,it.y1),it.y1],[it.x2,it.y2],[drVPx(it.x1,it.y1,it.y2),it.y2]]}
/* linea di confine assistita: vicino all'orizzontale o alla direzione della prospettiva (verticale nei campi visti dall'alto) si aggancia */
function drSnapLine(x1,y1,x2,y2,field){const ang=v=>Math.atan2(v[1],v[0]),dd=(p,q)=>{let d=Math.abs(p-q)%Math.PI;return Math.min(d,Math.PI-d)},a=ang([x2-x1,y2-y1]),T=9*Math.PI/180;
  if(Math.hypot(x2-x1,y2-y1)<2)return null;
  if(dd(a,0)<T)return {x:x2,y:y1,g:[0,y1,100,y1]};
  if(field==="free"){if(Math.abs(y1-DR_VP[1])>1){const av=ang([DR_VP[0]-x1,DR_VP[1]-y1]);if(dd(a,av)<T){const nx=drVPx(x1,y1,y2);return {x:+nx.toFixed(1),y:y2,g:[drVPx(x1,y1,0),0,drVPx(x1,y1,64),64]}}}}
  else if(dd(a,Math.PI/2)<T)return {x:x1,y:y2,g:[x1,0,x1,64]};
  return null}
function drItemSVG(it,i,sel,uid,dw){const S2=sel===i;
  const hnd=(r)=>S2?`<circle data-h="${i}:1" cx="${it.x1}" cy="${it.y1}" r="${r}" fill="#ffe066" stroke="#2a2100" stroke-width=".25"/><circle data-h="${i}:2" cx="${it.x2}" cy="${it.y2}" r="${r}" fill="#ffe066" stroke="#2a2100" stroke-width=".25"/>`:"";
  if(it.t==="a"){const col=it.c||DR_ARC[0],d=drArrowPath(it),aw=drAW(it),w=(S2?.8:.6)*aw;
    if(it.kind==="shot"){/* tiro: doppia linea con punta piena */const L=Math.hypot(it.x2-it.x1,it.y2-it.y1)||1,ux=(it.x2-it.x1)/L,uy=(it.y2-it.y1)/L,nx=-uy*.42*aw,ny=ux*.42*aw,hs=aw*1.25,ex=it.x2-ux*2.2*hs,ey=it.y2-uy*2.2*hs,hx=-uy*.42*2.6*hs,hy=ux*.42*2.6*hs,f=v=>v.toFixed(2);
      return `<g data-i="${i}"><path d="M${f(it.x1+nx)} ${f(it.y1+ny)}L${f(ex+nx)} ${f(ey+ny)}M${f(it.x1-nx)} ${f(it.y1-ny)}L${f(ex-nx)} ${f(ey-ny)}" stroke="${col}" stroke-width="${w*.75}" stroke-linecap="round" fill="none"/><path d="M${f(it.x2)} ${f(it.y2)}L${f(ex+hx)} ${f(ey+hy)}L${f(ex-hx)} ${f(ey-hy)}Z" fill="${col}"/><path d="${d}" stroke="transparent" stroke-width="3.2" fill="none"/>${hnd(1.5)}</g>`}
    /* punta proporzionata allo spessore: la marker si misura in spessori di linea */const mk=`ahw${i}${uid}`,ms="5.6",md=`<defs><marker id="${mk}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="${ms}" markerHeight="${ms}" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${col}"/></marker></defs>`;
    return `<g data-i="${i}">${md}<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" ${it.kind==="run"?`stroke-dasharray="${(1.3*aw).toFixed(2)} ${(.9*aw).toFixed(2)}"`:""} stroke-linecap="round" stroke-linejoin="round" marker-end="url(#${mk})"/><path d="${it.kind==="long"?d:`M${it.x1} ${it.y1}L${it.x2} ${it.y2}`}" stroke="transparent" stroke-width="3.2" fill="none"/>${hnd(1.5)}</g>`}
  if(it.t==="l")return `<g data-i="${i}"><path d="M${it.x1} ${it.y1}L${it.x2} ${it.y2}" stroke="#fff" stroke-width="${S2?.35:.25}" stroke-dasharray=".9 .7" stroke-linecap="round"/><path d="M${it.x1} ${it.y1}L${it.x2} ${it.y2}" stroke="transparent" stroke-width="2.6"/>${hnd(1.3)}</g>`;
  if(it.t==="r"){const q=drRectPts(it,dw),d="M"+q.map(p=>p.map(v=>v.toFixed(2)).join(" ")).join("L")+"Z";
    return `<g data-i="${i}"><path d="${d}" fill="${it.fill||"rgba(255,255,255,.04)"}" ${it.fill?'fill-opacity=".3"':""} stroke="#fff" stroke-width="${S2?.35:.25}" stroke-dasharray=".9 .7" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="transparent" stroke-width="2.6"/>${hnd(1.3)}</g>`}
  if(it.t==="txt"){const sc=it.s||1,fs=1.7*sc,L=String(it.text||"Testo").split("\n").slice(0,5),w=Math.max(...L.map(l=>l.length))*fs*.56+fs*1.4,h=L.length*fs*1.25+fs*.8,x0=it.x-w/2,y0=it.y-h/2;
    return `<g data-i="${i}"><rect x="${x0+.25}" y="${y0+.35}" width="${w}" height="${h}" rx="${fs*.45}" fill="#000" opacity=".22"/><rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="${fs*.45}" fill="#fff" fill-opacity=".94" stroke="${S2?"#ffe066":"rgba(15,29,92,.25)"}" stroke-width="${S2?.4:.15}" ${S2?'stroke-dasharray=".9 .6"':""}/>
      ${L.map((l,k)=>`<text x="${it.x}" y="${(y0+fs*.4+fs*1.25*(k+.5)).toFixed(2)}" text-anchor="middle" dominant-baseline="central" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="${fs}" fill="#131a33">${esc(l)}</text>`).join("")}</g>`}
  if(it.t==="p"&&dw&&dw.tac){const sc=it.s||1,r=2.3*sc;return `<g data-i="${i}">${drToken(it,dw,S2)}<circle cx="${it.x}" cy="${it.y-r}" r="${r+1}" fill="transparent"/></g>`}
  const h=drHeight(it),sc=it.s||1,ring=S2?`<ellipse cx="${it.x}" cy="${it.y}" rx="${3.2*sc}" ry="${1.3*sc}" fill="none" stroke="#ffe066" stroke-width=".35" stroke-dasharray=".9 .6"/>`:"";
  return `<g data-i="${i}">${ring}${it.t==="p"?drFacing(it)+drPerson(it,dw):drShape(it)}${drLabelSVG(it)}<rect x="${it.x-(it.t==="p"&&it.pose==="dive"?4.2:2)*sc}" y="${it.y-h-.8}" width="${(it.t==="p"&&it.pose==="dive"?8.4:4)*sc}" height="${h+1.8}" fill="transparent"/></g>`}
/* nome (toccalo per rinominare) e maniglia gialla per ruotare */
function drSelUI(it,i,dw){if(!it)return "";const nm=esc(drName(it,dw)),w=Math.max(8,drName(it,dw).length*1.05+5.6);
  const lab=(cx,cy)=>`<g data-lab="${i}"><rect x="${cx-w/2}" y="${cy-2.1}" width="${w}" height="2.9" rx="1.45" fill="#101736" opacity=".9"/><text x="${cx-1.2}" y="${cy-.62}" text-anchor="middle" dominant-baseline="central" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="1.7" fill="#fff">${nm}</text><path d="M${cx+w/2-2.6} ${cy-.1}l.9 -.15 1.1-1.1-.75-.75-1.1 1.1z" fill="#ffe066"/></g>`;
  if(it.x1!=null){const mx=(it.x1+it.x2)/2,my=Math.max(2.8,Math.min(it.y1,it.y2)-2);return lab(mx,my)}
  const tk=it.t==="p"&&dw&&dw.tac,h=tk?4.6*(it.s||1)+.6:drHeight(it)*(it.t==="p"?.8:1),ly=Math.max(2.8,it.y-h-2.2);let s=lab(it.x,ly);
  if(DR_ROT.has(it.t)&&!tk){const sc=it.s||1,a=(it.rot??90)*Math.PI/180,hx=it.x+Math.cos(a)*4.6*sc,hy=it.y+Math.sin(a)*1.9*sc;
    s+=`<ellipse cx="${it.x}" cy="${it.y}" rx="${4.6*sc}" ry="${1.9*sc}" fill="none" stroke="rgba(255,224,102,.55)" stroke-width=".2" pointer-events="none"/><g data-rot="${i}"><circle cx="${hx}" cy="${hy}" r="1.35" fill="#ffe066" stroke="#2a2100" stroke-width=".22"/><path d="M${hx-.55} ${hy+.1}a.6 .6 0 1 1 .3 .5" fill="none" stroke="#2a2100" stroke-width=".22"/><circle cx="${hx}" cy="${hy}" r="2.6" fill="transparent"/></g>`}
  return s}
function drDefs(uid){return `<defs>${Object.entries(DR_ACOL).map(([k,c])=>`<marker id="ah${k}${uid}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${c}"/></marker>`).join("")}</defs>`}
function drItemsInner(dw,o){const uid=o.uid,items=(dw&&dw.items)||[],flat=it=>it.t==="a"||it.t==="l"||it.t==="r";
  const order=items.map((it,i)=>i).filter(i=>!flat(items[i])).sort((p,q)=>(items[p].t==="txt")-(items[q].t==="txt")||items[p].y-items[q].y);
  return drDefs(uid)+items.map((it,i)=>it.t==="r"||it.t==="l"?drItemSVG(it,i,o.sel,uid,dw):"").join("")+items.map((it,i)=>it.t==="a"?drItemSVG(it,i,o.sel,uid,dw):"").join("")
    +order.map(i=>drItemSVG(items[i],i,o.sel,uid,dw)).join("")+(o.guide?`<line x1="${o.guide[0]}" y1="${o.guide[1]}" x2="${o.guide[2]}" y2="${o.guide[3]}" stroke="#ffe066" stroke-width=".2" stroke-dasharray=".5 .6" opacity=".9" pointer-events="none"/>`:"")+(o.preview?drItemSVG(o.preview,-1,null,uid,dw):"")+(o.sel!=null&&items[o.sel]?drSelUI(items[o.sel],o.sel,dw):"")}
function drillSVG(dw,o={}){const uid=o.uid||drId(),f=(dw&&dw.field)||"full";
  return `<svg ${o.xmlns?'xmlns="http://www.w3.org/2000/svg" ':""}${o.w?`width="${o.w}" height="${o.w*.64}" `:""}class="${o.cls||"drsvg"}" viewBox="0 0 100 64" preserveAspectRatio="xMidYMid meet">${drFieldSVG(f,uid)}${drItemsInner(dw,{...o,uid})}</svg>`}
function drToolIcon(t,col){const [k,v]=t.split(":");
  if(k==="p"){const c=col||"#2a4fd0";return `<svg viewBox="0 0 24 24" width="22" height="22"><ellipse cx="12" cy="21.5" rx="5" ry="1.4" fill="#000" opacity=".2"/><rect x="9.6" y="14" width="1.9" height="7" rx=".9" fill="#efc29a"/><rect x="12.5" y="14" width="1.9" height="7" rx=".9" fill="#efc29a"/><rect x="8.8" y="12.6" width="6.4" height="3.2" rx="1" fill="${drShade(c,.42)}"/><path d="M8.2 6.6Q12 5.4 15.8 6.6L15.4 13.2H8.6Z" fill="${c}"/><rect x="6.6" y="6.6" width="1.6" height="5.6" rx=".8" fill="${c}"/><rect x="15.8" y="6.6" width="1.6" height="5.6" rx=".8" fill="${c}"/><circle cx="12" cy="3.6" r="2.4" fill="#efc29a"/><path d="M9.6 3.4A2.4 2.4 0 0 1 14.4 3.4Q12 2.3 9.6 3.4Z" fill="#3a2618"/></svg>`}
  if(k==="move")return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12m0-6.5v-1a1.5 1.5 0 0 1 3 0V12m0-5.5a1.5 1.5 0 0 1 3 0V12m0-3.5a1.5 1.5 0 0 1 3 0V16a6 6 0 0 1-6 6h-1.5a6 6 0 0 1-5-2.7L4.6 15.6a1.6 1.6 0 0 1 2.6-1.8L8 15"/></svg>`;
  if(k==="ball")return `<svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="12" r="7.5" fill="#fff" stroke="#111" stroke-width="1.4"/><path d="M10.2 9.2h3.6l1.1 3.1-2.9 2.1-2.9-2.1z" fill="#111"/></svg>`;
  if(k==="cone"){const C=col||DR_CONE[0];return `<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 3l6 17H6z" fill="${C}" ${C==="#f4f4f6"?'stroke="#9aa0ad" stroke-width=".8"':""}/><path d="M9.2 11h5.6l1 3H8.2z" fill="${C==="#f4f4f6"?"#e2382c":"#fff"}"/></svg>`}
  if(k==="cin"){const C=col||DR_CIN[0];return `<svg viewBox="0 0 24 24" width="22" height="22"><path d="M3.5 18L9.5 9.5Q12 8.8 14.5 9.5L20.5 18Q12 20.6 3.5 18Z" fill="${C}" ${C==="#f4f4f6"?'stroke="#9aa0ad" stroke-width=".8"':""}/><ellipse cx="12" cy="9.6" rx="2.4" ry=".8" fill="${drShade(C,.5)}"/></svg>`}
  if(k==="pal")return `<svg viewBox="0 0 24 24" width="22" height="22"><rect x="11" y="2" width="2.2" height="4.4" fill="#e0362b"/><rect x="11" y="6.4" width="2.2" height="4.4" fill="#ffd21a"/><rect x="11" y="10.8" width="2.2" height="4.4" fill="#e0362b"/><rect x="11" y="15.2" width="2.2" height="4.4" fill="#ffd21a"/><ellipse cx="12.1" cy="20.4" rx="4" ry="1.4" fill="#2a2a30"/></svg>`;
  if(k==="pia")return `<svg viewBox="0 0 24 24" width="22" height="22"><ellipse cx="12" cy="13" rx="8.5" ry="3.6" fill="#e2382c"/><ellipse cx="12" cy="12.6" rx="5.4" ry="2.2" fill="#f26a5f"/></svg>`;
  if(k==="goal")return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 18V7h18v11"/><path d="M3 7l3 4h12l3-4M6 11v7M18 11v7M9 11v7M12 11v7M15 11v7" stroke-width=".9"/></svg>`;
  if(k==="txt")return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M8 9.5h8M12 9.5v6" stroke-linecap="round"/></svg>`;
  if(k==="dummy")return `<svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="3.6" r="2" fill="none" stroke="#f5c518" stroke-width="1.3"/><rect x="7.6" y="5.8" width="8.8" height="8.4" rx="1" fill="#f5c518"/><g fill="#000" opacity=".3"><circle cx="9.6" cy="8" r=".5"/><circle cx="12" cy="8" r=".5"/><circle cx="14.4" cy="8" r=".5"/><circle cx="9.6" cy="10.5" r=".5"/><circle cx="12" cy="10.5" r=".5"/><circle cx="14.4" cy="10.5" r=".5"/></g><path d="M8 14.2Q8.4 18 9 21M16 14.2Q15.6 18 15 21M11 14.2V21M13 14.2V21" stroke="#f5c518" stroke-width="1.2" fill="none"/><rect x="8.4" y="20.6" width="7.2" height="1.6" rx=".4" fill="#c99a00"/></svg>`;
  if(k==="line")return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="2.2 2" stroke-linecap="round"><path d="M3 19L21 5"/></svg>`;
  if(k==="rect")return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="2.2 2"><rect x="3.5" y="5.5" width="17" height="13" rx="1"/></svg>`;
  const c=col&&col!==DR_ARC[0]?col:"currentColor",dsh=v==="run"?'stroke-dasharray="2.6 2.2"':"";
  /* ogni icona ha la sua punta, orientata come la fine della linea */
  if(v==="drib")return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="${c}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12.5q1.6-3.6 3.2 0t3.2 0 3.2 0 3.2 0"/><path d="M16.4 8.6L21.8 12.5 16.4 16.4Z" fill="${c}" stroke-width="1.2"/></svg>`;
  if(v==="long")return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="${c}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 19.5Q5.5 5.5 16.6 6.4"/><path d="M15.9 2.9L21.6 7 16.2 10.3Z" fill="${c}" stroke-width="1.2"/></svg>`;
  const pth="M4 19L15.6 8.3";
  if(v==="shot")return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round"><path d="M3 15.5L14 7.6M4.6 18L15.6 10"/><path d="M19.5 5.5l-6.6 .9 4.7 4.7z" fill="${c}" stroke-linejoin="round"/></svg>`;
  return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="${c}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="${pth}" ${dsh}/><path d="M13.3 5.9L20.3 3.9 18.4 10.9Z" fill="${c}" stroke-width="1.2"/></svg>`}
/* editor di un esercizio: il campo è disegnato una volta sola, gli oggetti si aggiornano a parte (meno scatti) */
function openDrill(ref){
  const D=()=>ref.get();if(!D()||!canEdit||FAM)return;
  const isT=ref.kind==="tac",isX=ref.kind==="test",FL=()=>(isT?S.tacFolders:isX?S.testFolders:S.drillFolders)||[];
  const old=$("#drOpen");if(old)old.remove();
  const ov=document.createElement("div");ov.className="evo dro";ov.id="drOpen";document.body.appendChild(ov);lockScroll(true);
  let tool="move",sel=null,undo=[],redo=[],redoBak=null,sT=null,drag=null,preview=null,raf=0,guide=null;
  const commit=now=>{clearTimeout(sT);const run=()=>{dirty=true;autosave();ref.changed&&ref.changed()};if(now)run();else sT=setTimeout(run,450)};
  const snap=()=>{undo.push(JSON.stringify(D().draw));if(undo.length>40)undo.shift();redoBak=redo.length?redo:null;redo=[]};
  /* annulla uno snap che non ha cambiato nulla, senza perdere le azioni da ripetere */const unsnap=()=>{undo.pop();if(redoBak){redo=redoBak;redoBak=null}};
  const onDocDown=ev=>{if(!ov.isConnected){document.removeEventListener("pointerdown",onDocDown,true);return}
    if(ev.target.closest(".dr-board,.dr-tools,.dr-selbar,.dr-teams,#sheetbg"))return;if(tool!=="move"||sel!=null){tool="move";sel=null;toolsUI();items()}};
  document.addEventListener("pointerdown",onDocDown,true);
  const close=()=>{if(!ov.id)return;commit(true);ov.id="";document.removeEventListener("pointerdown",onDocDown,true);let once=false;ovOut(ov,()=>{if(once)return;once=true;ov.remove();if(!document.querySelector(".evo"))lockScroll(false);ref.back&&ref.back()})};
  const isDraw=()=>tool&&(tool.startsWith("a:")||tool==="line"||tool==="rect");
  const items=()=>{const g2=ov.querySelector(".dr-items");if(g2)g2.innerHTML=drItemsInner(D().draw,{sel,preview,guide,uid:"ed"});const sb=ov.querySelector(".dr-selbar");if(sb)sb.innerHTML=selBar();const bd=ov.querySelector(".dr-board");if(bd)bd.classList.toggle("drawing",!!(isDraw()||(tool&&tool!=="move")))};
  const field=()=>{const f=ov.querySelector(".dr-field");if(f)f.innerHTML=drFieldSVG(D().draw.field,"edf")};
  const schedule=()=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;items()})};
  const teamsUI=()=>{const dw=D().draw;return `<div class="dr-teams"><span class="dr-tl">Squadre</span>${drTeams(dw).map(t=>`<span class="dr-tchip" style="--tc:${t.c}"><span class="dr-tren" data-tren="${t.id}" role="button" tabindex="0" title="Rinomina e colore"><i></i>${esc(t.name)}</span>${drTeams(dw).length>1&&!t.home?`<button type="button" data-tdel="${t.id}" aria-label="Elimina ${esc(t.name)}">×</button>`:""}</span>`).join("")}<button type="button" class="dr-tadd" id="dr_tadd">+ Squadra</button></div>`};
  const toolList=()=>[["move","Sposta"],...drTeams(D().draw).map(t=>["p:"+t.id,t.name,t.c]),...(isT?DR_TAC_OBJ:DR_OBJ)];
  const toolsUI=()=>{const w=ov.querySelector(".dr-tools");if(!w)return;w.innerHTML=toolList().map(([k,l,c])=>`<button type="button" class="dr-tool ${tool===k?"on":""}" data-drt="${k}" title="${esc(l)}">${drToolIcon(k,k==="cin"?drCin:k==="cone"?drCone:k.startsWith("a:")?drArc:c)}<span>${esc(l)}</span></button>`).join("");
    w.querySelectorAll("[data-drt]").forEach(b=>b.onclick=()=>{const k=b.dataset.drt;tool=tool===k&&k!=="move"?"move":k;if(tool!=="move")sel=null;toolsUI();items()})};
  const selBar=()=>{const it=sel!=null&&D().draw.items[sel];
    const ps=it&&it.t==="p"&&!isT?(it.pose==="dive"&&it.team!=="gk"?"stand":it.pose||"stand"):"",pb=(k,l,on)=>`<button type="button" class="${on?"on":""}" data-dra="${k}">${l}</button>`;
    const home=isT&&it&&it.t==="p"&&(drTeam(D().draw,it.team).home),pls=S.players.slice().sort((a,b)=>(+a.num||99)-(+b.num||99));
    return `${home?`<label class="dr-seg dr-pick"><span>Giocatore</span><select data-drp aria-label="Giocatore"><option value="">—</option>${pls.map(p=>`<option value="${p.id}" ${it.pid===p.id?"selected":""}>${esc(p.num)} · ${esc(p.name)}</option>`).join("")}</select></label>`:""}
      ${isT&&it&&it.t==="p"?`<label class="dr-seg dr-pick"><span>Ruolo</span><select data-drr aria-label="Ruolo"><option value="">—</option>${ROLES.map(r=>`<option ${it.role===r?"selected":""}>${r}</option>`).join("")}</select></label>`:""}
      ${isT&&it&&it.t==="p"&&!home?`<label class="dr-seg dr-pick"><span>Numero</span><input data-drnum type="number" min="0" max="99" inputmode="numeric" enterkeyhint="done" value="${esc(it.n??"")}" aria-label="Numero"></label>`:""}
      ${ps?`<span class="dr-seg">${pb("stand","Fermo",ps==="stand")}${pb("run","In corsa",ps==="run")}${pb("drib","Conduzione",ps==="drib")}${it.team==="gk"?pb("diveL","Tuffo ←",ps==="dive"&&(it.dv||1)<0)+pb("diveR","Tuffo →",ps==="dive"&&(it.dv||1)>0):""}</span>`:""}
      ${(it&&it.t==="cone")||(!it&&tool==="cone")?`<span class="dr-fills dr-cins" aria-label="Colore dei coni">${!it?'<em>Colore</em>':""}${DR_CONE.map(c=>`<button type="button" class="${(it?(it.c||DR_CONE[0]):drCone)===c?"on":""}" data-dra="${it?"cone":"coneT"}:${c}" aria-label="Colore"><i style="background:${c}"></i></button>`).join("")}</span>`:""}
      ${(it&&it.t==="cin")||(!it&&tool==="cin")?`<span class="dr-fills dr-cins" aria-label="Colore dei cinesini">${!it?'<em>Colore</em>':""}${DR_CIN.map(c=>`<button type="button" class="${(it?(it.c||DR_CIN[0]):drCin)===c?"on":""}" data-dra="${it?"cin":"cinT"}:${c}" aria-label="Colore"><i style="background:${c}"></i></button>`).join("")}</span>`:""}
      ${it&&it.t==="r"?`<span class="dr-fills" aria-label="Colore del riquadro"><button type="button" class="${it.fill?"":"on"}" data-dra="fill:" title="Vuoto" aria-label="Vuoto"><i class="none"></i></button>${DR_FILLS.map(c=>`<button type="button" class="${it.fill===c?"on":""}" data-dra="fill:${c}" aria-label="Colore"><i style="background:${c}"></i></button>`).join("")}</span>`:""}
      ${(it&&it.t==="a")||(!it&&tool&&tool.startsWith("a:"))?`<span class="dr-fills dr-cins dr-arcs" aria-label="Colore della freccia">${!it?'<em>Colore</em>':""}${DR_ARC.map((c,k)=>`<button type="button" class="${(it?(it.c||DR_ARC[0]):drArc)===c?"on":""}" data-dra="${it?"arc":"arcT"}:${c}" aria-label="${["Nero","Bianco","Azzurro","Giallo","Arancione","Rosso","Viola","Verde"][k]}"><i style="background:${c}"></i></button>`).join("")}</span>`:""}
      ${it&&it.t==="a"&&it.kind==="long"?`<span class="dr-seg"><button type="button" data-dra="flip" aria-label="Curva dall'altra parte"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17Q12 3 20 17"/><path d="M4 7Q12 21 20 7" opacity=".45"/></svg><span>Inverti curva</span></button></span>`:""}
      ${it&&it.t==="a"?(()=>{const v=Math.round(drAW(it)*100),c=it.c&&it.c!==DR_ARC[0]?it.c:"var(--ink)";return `<label class="dr-seg dr-thk" style="--ac:${c};--p:${((v-25)/2.25).toFixed(1)}%"><span>Spessore</span><input type="range" data-drw min="25" max="250" step="5" value="${v}" aria-label="Spessore della freccia"><b>${v}%</b></label>`})():""}
      ${it&&it.x!=null?`<span class="dr-seg dr-size"><button type="button" data-dra="smaller" aria-label="Rimpicciolisci">−</button><b>${Math.round((it.s||1)*100)}%</b><button type="button" data-dra="bigger" aria-label="Ingrandisci">+</button></span>`:""}
      ${it&&DR_ROT.has(it.t)&&!(isT&&it.t==="p")?'<button type="button" class="btn dr-act" data-dra="rot">Ruota</button>':""}${it?`<button type="button" class="btn dr-act" data-dra="ren">${it.t==="txt"?"Modifica testo":"Rinomina"}</button>`+'<button type="button" class="btn dr-act dr-del" data-dra="del">Elimina</button>':""}
      <span class="hist dr-hist"><button type="button" data-dra="undo" aria-label="Annulla" title="Annulla" ${undo.length?"":"disabled"}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg></button><button type="button" data-dra="redo" aria-label="Ripeti" title="Ripeti" ${redo.length?"":"disabled"}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg></button></span>${D().draw.items.length?'<button type="button" class="btn dr-act" data-dra="clear">Svuota</button>':""}`};
  /* casella di testo: si scrive in un foglio con Salva/Annulla; vuota alla prima scrittura = si toglie */
  const editText=(i,isNew)=>{const it=D().draw.items[i];if(!it)return;sheet(`<h3>Casella di testo</h3><div class="field"><label>Testo sul campo</label><textarea id="dr_txt" rows="3" maxlength="140" placeholder="Es. Zona di pressing">${esc(it.text||"")}</textarea></div>
      <div class="sheet-actions"><span></span><div><button class="btn" id="dr_txx">Annulla</button><button class="btn primary" id="dr_txok">Salva</button></div></div>`,bg=>{bg.style.zIndex=70;const inp=bg.querySelector("#dr_txt");setTimeout(()=>inp.focus(),60);
      const drop=()=>{if(isNew&&!String(it.text||"").trim()){const k=D().draw.items.indexOf(it);if(k>=0)D().draw.items.splice(k,1);unsnap();sel=null}};
      bg.querySelector("#dr_txok").onclick=()=>{const t=inp.value.replace(/\s+$/,"");if(!isNew)snap();if(t.trim())it.text=t;else if(!isNew){const k=D().draw.items.indexOf(it);D().draw.items.splice(k,1);sel=null}closeSheet();drop();items();commit()};
      bg.querySelector("#dr_txx").onclick=()=>{closeSheet();drop();items()}})};
  const rename=i=>{const it=D().draw.items[i];if(!it)return;if(it.t==="txt"){editText(i);return}sheet(`<h3>Rinomina</h3><div class="field"><label>Nome sul campo</label><input id="dr_lab" value="${esc(it.label||"")}" placeholder="${esc(drName({...it,label:""},D().draw))}" maxlength="24" enterkeyhint="done"></div>
      <div class="sheet-actions"><button class="btn" id="dr_lab0">Nome predefinito</button><div><button class="btn" id="dr_labx">Annulla</button><button class="btn primary" id="dr_labok">Salva</button></div></div>`,bg=>{bg.style.zIndex=70;const inp=bg.querySelector("#dr_lab");setTimeout(()=>inp.focus(),60);
      const save=v=>{snap();const t=String(v||"").trim();if(t)it.label=t;else delete it.label;closeSheet();items();commit()};
      bg.querySelector("#dr_labok").onclick=()=>save(inp.value);bg.querySelector("#dr_lab0").onclick=()=>save("");bg.querySelector("#dr_labx").onclick=closeSheet;
      inp.onkeydown=ev=>{if(ev.key==="Enter"){ev.preventDefault();save(inp.value)}}})};
  const draw=()=>{const d=D();if(!d){close();return}if(!d.draw)d.draw={field:"full",items:[]};if(isT&&!d.draw.tac)d.draw.tac=1;
    ov.innerHTML=`<button class="evo-back" aria-label="Indietro"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>
    <div class="evo-in drx-in" role="dialog" aria-modal="true" aria-label="${isT?"Tattica":isX?"Test":"Esercizio"}">
      <div class="dr-top"><small>${isT?"Archivio tattiche":isX?"Archivio test":ref.kind==="arch"?"Archivio esercizi":"Esercizio dell'allenamento"}</small>${(ref.kind==="arch"||isT||isX)&&FL().length?`<label class="dr-fold">${DR_FOLD_IC}<select id="dr_fold" aria-label="Cartella"><option value="">Senza cartella</option>${FL().map(f=>`<option value="${f.id}" ${d.folder===f.id?"selected":""}>${esc(f.name)}</option>`).join("")}</select></label>`:""}
        <input class="dr-title" id="dr_title" value="${esc(d.title||"")}" placeholder="${isT?"Nome della tattica":isX?"Nome del test":"Nome dell'esercizio"}" enterkeyhint="done"></div>
      ${d.nodraw&&!isT&&!isX?`<div class="card sk-sec dr-nodraw"><p>Esercizio senza disegno.</p><button type="button" class="btn" id="dr_adddraw">+ Aggiungi un disegno</button></div>`:`<div class="card dr-card">
        ${isT?`<div class="dr-fields dr-mods"><span class="dr-tl">Modulo</span>${Object.keys(MODULI).map(m=>`<button type="button" class="dr-fld ${d.draw.module===m?"on":""}" data-drm="${m}">${m}</button>`).join("")}</div>`:""}
        <div class="dr-fields">${DR_FIELDS.map(([k,l])=>`<button type="button" class="dr-fld ${d.draw.field===k?"on":""}" data-drf="${k}">${l}</button>`).join("")}</div>
        <div class="dr-board"><svg class="dr-field" viewBox="0 0 100 64" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${drFieldSVG(d.draw.field,"edf")}</svg><svg class="dr-items" viewBox="0 0 100 64" preserveAspectRatio="xMidYMid meet">${drItemsInner(d.draw,{sel,uid:"ed"})}</svg></div>
        <div class="dr-selbar">${selBar()}</div>
        <div class="dr-tools"></div>
        ${teamsUI()}
        <p class="sk-hint">Con <b>Sposta</b> tocchi un oggetto per selezionarlo e trascinarlo, e scorri la pagina col dito sul campo. Scegli un elemento e tocca il campo per metterlo; per frecce, linee e riquadri trascina. Tocca il nome sopra l'oggetto per rinominarlo; con la maniglia gialla lo giri.</p>
      </div>`}
      ${isX?`<div class="card sk-sec"><h3 class="sk-h">Descrizione</h3><textarea data-drn="desc" rows="4" placeholder="Come si svolge il test, cosa si misura, come si registra il risultato">${esc(d.desc||"")}</textarea></div>
        <div class="card sk-sec te-res"><h3 class="sk-h">Risultati</h3>${S.players.slice().sort(bySur).map(p=>`<label class="te-row"><span class="te-n"><b>${esc(p.num)}</b>${esc(p.name)}</span><input data-res="${p.id}" value="${esc((d.res||{})[p.id]||"")}" placeholder="—" enterkeyhint="next" aria-label="Risultato di ${esc(p.name)}"></label>`).join("")||'<p class="sk-hint">Aggiungi prima i giocatori nella Rosa.</p>'}</div>`:isT?`<div class="card sk-sec"><h3 class="sk-h">Note</h3><textarea data-drn="note" rows="4" placeholder="Movimenti, compiti dei giocatori, cosa dire alla squadra">${esc(d.note||"")}</textarea></div>`:`<div class="card sk-sec dr-grp"><h3 class="sk-h">Gruppi</h3><div id="dr_grp"></div></div>
      <div class="card sk-sec dr-grp"><h3 class="sk-h">Serie</h3><div id="dr_ser"></div></div>
      <div class="card sk-sec"><label class="sk-r"><span>Durata (minuti)</span><input type="number" min="0" inputmode="numeric" id="dr_dur" value="${esc(d.dur||"")}" placeholder="—"></label>
        <div class="sk-r dr-diff"><span>Difficoltà</span><div class="dr-stars" id="dr_stars" role="radiogroup" aria-label="Difficoltà da 1 a 5"></div></div></div>
      ${[["desc","Descrizione","Come si svolge l'esercizio: spazi, regole, numero di giocatori"],["obj","Obiettivi primari","Cosa si allena soprattutto"],["obj2","Obiettivi secondari","Cosa si allena in più"],["vars","Varianti","Come renderlo più facile o più difficile"]].map(([k,t,ph])=>`<div class="card sk-sec"><h3 class="sk-h">${t}</h3><textarea data-drn="${k}" rows="3" placeholder="${ph}">${esc(d[k]||"")}</textarea></div>`).join("")}`}
      ${ref.kind==="plan"?`<div class="evo-act dr-bottom"><button class="btn" id="dr_arch">${d.src&&(S.drills||[]).some(x=>x.id===d.src)?"Aggiorna nell'archivio":"Salva nell'archivio"}</button></div>`:""}
      ${ref.kind==="arch"||isT||isX?`<div class="evo-act dr-bottom"><button class="btn bib dr-save" id="dr_save">Salva</button></div>`:""}
      <button type="button" class="sk-delev dr-delete" id="dr_del">${ref.kind==="arch"||isT||isX?"Elimina dall'archivio":"Togli dall'allenamento"}</button>
    </div>`;
    toolsUI();bind()};
  const pt=ev=>{const svg=ov.querySelector(".dr-items");const m=svg.getScreenCTM();if(!m)return {x:0,y:0};const p=svg.createSVGPoint();p.x=ev.clientX;p.y=ev.clientY;const q=p.matrixTransform(m.inverse());
    return {x:Math.round(Math.min(99,Math.max(1,q.x))*10)/10,y:Math.round(Math.min(63,Math.max(1,q.y))*10)/10}};
  const tacPlace=(team,P)=>{const it={t:"p",team,x:P.x,y:P.y};if(drTeam(D().draw,team).home){const used=new Set(D().draw.items.filter(x=>x.t==="p"&&x.pid).map(x=>x.pid)),pl=S.players.slice().sort((a,b)=>(+a.num||99)-(+b.num||99)).find(p=>!used.has(p.id));
      if(pl){it.pid=pl.id;it.n=pl.num;it.label=tacSur(pl.name);if(pl.role)it.role=pl.role}}else it.n=nextNum(team);return it};
  const nextNum=team=>{const used=D().draw.items.filter(x=>x.t==="p"&&x.team===team).map(x=>+x.n||0);let n=1;while(used.includes(n))n++;return n};
  const teamSheet=id=>{const dw=D().draw,t=drTeam(dw,id);let col=t.c;
    sheet(`<h3>Squadra</h3><div class="field"><label>Nome</label><input id="dr_tn" value="${esc(t.name)}" maxlength="24" enterkeyhint="done"></div><div class="field"><label>Colore</label><div class="df-cols">${DR_TEAM_COL.map((c,k)=>`<button type="button" class="${c===t.c?"on":""}" data-tcc="${c}" style="--c:${c}" aria-label="Colore ${k+1}"></button>`).join("")}</div></div>
      <div class="sheet-actions"><span></span><div><button class="btn" id="dr_tnx">Annulla</button><button class="btn primary" id="dr_tnok">Salva</button></div></div>`,bg=>{bg.style.zIndex=70;const inp=bg.querySelector("#dr_tn");
      bg.querySelectorAll("[data-tcc]").forEach(b=>b.onclick=()=>{col=b.dataset.tcc;bg.querySelectorAll("[data-tcc]").forEach(x=>x.classList.toggle("on",x===b))});
      const save=()=>{const v=inp.value.trim()||t.name;snap();dw.teams=drTeams(dw).map(x=>x.id===id?{...x,name:v,c:col}:{...x});closeSheet();ov.querySelector(".dr-teams").outerHTML=teamsUI();bindTeams();toolsUI();items();commit()};
      bg.querySelector("#dr_tnok").onclick=save;bg.querySelector("#dr_tnx").onclick=closeSheet;inp.onkeydown=ev=>{if(ev.key==="Enter"){ev.preventDefault();save()}}})};
  const bindTeams=()=>{const wrap=ov.querySelector(".dr-teams");if(!wrap)return;
    wrap.querySelectorAll("[data-tren]").forEach(b=>{b.onclick=()=>teamSheet(b.dataset.tren);b.onkeydown=ev=>{if(ev.key==="Enter")teamSheet(b.dataset.tren)}});
    wrap.querySelectorAll("[data-tdel]").forEach(b=>b.onclick=()=>{if(!b.dataset.c){b.dataset.c=1;b.textContent="Elimina?";b.classList.add("c");return}
      const dw=D().draw,id=b.dataset.tdel;snap();dw.teams=drTeams(dw).filter(t=>t.id!==id).map(t=>({...t}));dw.items=dw.items.filter(it=>!(it.t==="p"&&it.team===id));
      Object.values(dw.saved||{}).forEach(arr=>{for(let k=arr.length-1;k>=0;k--)if(arr[k].t==="p"&&arr[k].team===id)arr.splice(k,1)});
      if(tool==="p:"+id)tool="move";sel=null;wrap.outerHTML=teamsUI();bindTeams();toolsUI();items();commit()});
    ov.querySelector("#dr_tadd").onclick=()=>{const dw=D().draw,T=drTeams(dw).map(t=>({...t}));const used=new Set(T.map(t=>t.c));const c=DR_MORE_COL.find(x=>!used.has(x))||DR_MORE_COL[T.length%DR_MORE_COL.length];
      const letters="ABCDEFGHIJKLMNOP";const names=new Set(T.map(t=>t.name));let n=0;while(names.has("Squadra "+letters[n]))n++;const nt={id:drId(),name:"Squadra "+letters[n],c};
      dw.teams=[...T,nt];tool="p:"+nt.id;sel=null;const wrap2=ov.querySelector(".dr-teams");wrap2.outerHTML=teamsUI();bindTeams();toolsUI();items();commit()}};
  const bind=()=>{const d=D();
    ov.querySelector(".evo-back").onclick=close;
    const ti=ov.querySelector("#dr_title");ti.oninput=()=>{d.title=ti.value;commit()};ti.onkeydown=ev=>{if(ev.key==="Enter"){ev.preventDefault();ti.blur()}};
    /* difficoltà da 1 a 5 stelle; toccare di nuovo la stella scelta la toglie */
    const starsUI=()=>{const w=ov.querySelector("#dr_stars"),v=+D().diff||0;if(!w)return;w.innerHTML=[1,2,3,4,5].map(n=>`<button type="button" class="${n<=v?"on":""}" data-star="${n}" role="radio" aria-checked="${n===v}" aria-label="${n} stell${n===1?"a":"e"}"><svg viewBox="0 0 24 24" width="26" height="26"><path d="${DR_STAR}"/></svg></button>`).join("")+`<small>${v?["","Facile","Semplice","Media","Impegnativa","Difficile"][v]:"non indicata"}</small>`;
      w.querySelectorAll("[data-star]").forEach(b=>b.onclick=()=>{const n=+b.dataset.star;if((+D().diff||0)===n)delete D().diff;else D().diff=n;starsUI();commit();const sb=w.querySelector(`[data-star="${n}"]`);if(sb&&sb.animate&&!reducedM())sb.animate([{transform:"scale(1.35)"},{transform:"scale(1)"}],{duration:260,easing:"ease-out"})})};starsUI();
    const fs=ov.querySelector("#dr_fold");if(fs)fs.onchange=()=>{if(fs.value)D().folder=fs.value;else delete D().folder;commit(true);toast(fs.value?"Spostato in «"+fs.options[fs.selectedIndex].text+"»":"Tolto dalla cartella")};
    const du=ov.querySelector("#dr_dur");if(du)du.oninput=()=>{const v=du.value.trim();if(v)d.dur=Math.max(0,Math.round(+v)||0);else delete d.dur;commit()};if(du)du.onkeydown=ev=>{if(ev.key==="Enter"){ev.preventDefault();du.blur()}};
    ov.querySelectorAll("[data-drn]").forEach(t=>{t.oninput=()=>{d[t.dataset.drn]=t.value;commit()};const fit=()=>{t.style.height="auto";t.style.height=Math.max(t.scrollHeight,72)+"px"};fit();t.addEventListener("input",fit)});
    /* ogni tipo di campo tiene il suo disegno: cambiando campo si parte vuoti, tornando indietro ritrovi il lavoro */
    ov.querySelectorAll("[data-drf]").forEach(b=>b.onclick=()=>{const dw=D().draw,nf=b.dataset.drf;if(nf===dw.field)return;dw.saved=dw.saved||{};
      if(dw.items.length)dw.saved[dw.field]=dw.items;else delete dw.saved[dw.field];dw.field=nf;dw.items=dw.saved[nf]||[];delete dw.saved[nf];if(!Object.keys(dw.saved).length)delete dw.saved;
      undo=[];redo=[];redoBak=null;sel=null;ov.querySelectorAll("[data-drf]").forEach(x=>x.classList.toggle("on",x===b));field();items();commit()});
    bindTeams();
    /* test: un risultato libero per ogni giocatore; Invio passa al successivo */
    const rIn=[...ov.querySelectorAll("[data-res]")];rIn.forEach((t,k)=>{t.oninput=()=>{const r=D().res||{};const v=t.value;if(v.trim())r[t.dataset.res]=v;else delete r[t.dataset.res];if(Object.keys(r).length)D().res=r;else delete D().res;commit()};
      t.onkeydown=ev=>{if(ev.key==="Enter"){ev.preventDefault();if(rIn[k+1])rIn[k+1].focus();else t.blur()}}});
    /* tattica: un modulo sposta le pedine della nostra squadra nelle posizioni del modulo, con gli stessi giocatori */
    ov.querySelectorAll("[data-drm]").forEach(b=>b.onclick=()=>{const m=b.dataset.drm,P=MODULI[m],dw=D().draw;if(!P)return;snap();dw.module=m;
      const home=dw.items.filter(x=>x.t==="p"&&drTeam(dw,x.team).home);const bySl=new Map(home.filter(x=>x.sl!=null).map(x=>[x.sl,x]));
      P.forEach((q,k)=>{let it=bySl.get(k);const xy=tacXY(q[0],q[1]);if(!it){it=tacTok({x:q[0],y:q[1],pid:null},k);const free=S.players.slice().sort((a,b)=>(+a.num||99)-(+b.num||99)).find(p=>!dw.items.some(x=>x.pid===p.id));if(free){it.pid=free.id;it.n=free.num;it.label=tacSur(free.name);if(free.role)it.role=free.role}dw.items.push(it)}else{it.x=xy.x;it.y=xy.y}});
      sel=null;ov.querySelectorAll("[data-drm]").forEach(x=>x.classList.toggle("on",x===b));items();commit()});
    /* gruppi dell'esercizio: cambiando il numero la grandezza si ricalcola sui presenti, finché non la scegli tu */
    /* gruppi: quanti sono e quanti giocatori in ciascuno (all'inizio divide i presenti in parti quasi uguali) */
    const stp=(attr,val,lab,dis)=>`<span class="rp-n"><button type="button" ${attr}=":-1" aria-label="${lab} in meno" ${dis?"disabled":""}>−</button><b>${val}</b><button type="button" ${attr}=":1" aria-label="${lab} in più">+</button></span>`;
    const grpUI=()=>{const w=ov.querySelector("#dr_grp"),sz=grpSizes(D().grp);if(!w)return;
      w.innerHTML=`<div class="dr-row"><span>Numero di gruppi</span>${stp('data-gn',sz.length||"—","Un gruppo",!sz.length)}</div>`+sz.map((k,i)=>`<div class="dr-row"><span>Gruppo ${i+1}</span>${stp(`data-gk="${i}" data-x`,k+" giocator"+(k===1?"e":"i"),"Un giocatore",k<=1)}</div>`).join("");
      const save=v=>{if(v.length)D().grp={sizes:v};else delete D().grp;grpUI();commit()};
      w.querySelectorAll("[data-gn]").forEach(b=>b.onclick=()=>{const dl=+b.getAttribute("data-gn").slice(1),n=Math.max(0,Math.min(12,sz.length+dl));if(!n){save([]);return}
        const ev=ref.ev,pr=ev?S.players.filter(p=>attRec(ev,p.id).in).length:S.players.length;save(Array.from({length:n},(_,i)=>Math.floor(pr/n)+(i<pr%n?1:0)||1))});
      w.querySelectorAll("[data-gk]").forEach(b=>b.onclick=()=>{const i=+b.dataset.gk,dl=+b.getAttribute("data-x").slice(1),v=sz.slice();v[i]=Math.max(1,Math.min(30,v[i]+dl));save(v)})};grpUI();
    /* serie: durata di ciascuna e recupero prima della successiva */
    const serUI=()=>{const w=ov.querySelector("#dr_ser"),L=D().ser||[];if(!w)return;
      const tin=(i,k,v)=>`<input class="dr-tin" data-ti="${i}" data-tk="${k}" value="${esc(v)}" inputmode="text" enterkeyhint="done" aria-label="${k==="t"?"Durata":"Recupero"} della serie ${i+1}" placeholder="${k==="t"?"3'":"0"}">`;
      w.innerHTML=(L.length?L.map((x,i)=>`<div class="dr-ser"><b class="dr-sn">${i+1}</b><div class="dr-row"><span>Durata</span>${stp(`data-st="${i}" data-x`,tin(i,"t",drTime(x.t)),"Tempo",x.t<=15)}</div>
        ${i<L.length-1?`<div class="dr-row dr-rec"><span>Recupero</span>${stp(`data-sr="${i}" data-x`,tin(i,"r",x.r?drTime(x.r):""),"Recupero",!x.r)}</div>`:""}<button type="button" class="dr-sdel" data-sd="${i}" aria-label="Togli la serie ${i+1}">×</button></div>`).join(""):'<p class="sk-hint">Nessuna serie.</p>')
        +(L.length?`<p class="sk-hint">Tocca un tempo per scriverlo a mano: 3 = 3 minuti, 2:30 = 2 minuti e 30, 45" = 45 secondi.</p>`:"")
        +`<div class="dr-sfoot"><button type="button" class="btn" id="dr_sadd">+ Aggiungi serie</button>${L.length?`<small>${serTxt(L)}</small>`:""}</div>`;
      const save=v=>{if(v.length)D().ser=v;else delete D().ser;serUI();commit()};
      const step=(t,dl)=>{const st=t<120?15:t<300?30:60,dn=t<=120?15:t<=300?30:60;return Math.max(dl<0?(t<=15?15:0):0,Math.min(3600,dl>0?t+st:t-dn))};
      w.querySelector("#dr_sadd").onclick=()=>{const v=L.map(x=>({...x})),last=v[v.length-1];if(last&&!last.r)last.r=60;v.push({t:last?last.t:180});save(v)};
      w.querySelectorAll("[data-st]").forEach(b=>b.onclick=()=>{const v=L.map(x=>({...x})),i=+b.dataset.st;v[i].t=Math.max(15,step(v[i].t,+b.getAttribute("data-x").slice(1)));save(v)});
      w.querySelectorAll("[data-sr]").forEach(b=>b.onclick=()=>{const v=L.map(x=>({...x})),i=+b.dataset.sr;v[i].r=step(v[i].r||0,+b.getAttribute("data-x").slice(1));if(!v[i].r)delete v[i].r;save(v)});
      /* durata scritta a mano: 3 = 3 minuti, 3:30 o 3'30 = 3 minuti e 30, 45" o 45s = 45 secondi */
      w.querySelectorAll(".dr-tin").forEach(inp=>{const apply=()=>{const v=L.map(x=>({...x})),i=+inp.dataset.ti,k=inp.dataset.tk,sec=drParseTime(inp.value);
          if(sec==null||(k==="t"&&!sec)){inp.value=k==="t"?drTime(v[i].t):(v[i].r?drTime(v[i].r):"");return}if(k==="t")v[i].t=Math.max(5,Math.min(3600,sec));else{if(sec>0)v[i].r=Math.min(3600,sec);else delete v[i].r}save(v)};
        inp.onchange=apply;inp.onkeydown=ev=>{if(ev.key==="Enter"){ev.preventDefault();inp.blur()}};inp.onfocus=()=>inp.select()});
      w.querySelectorAll("[data-sd]").forEach(b=>b.onclick=()=>{const v=L.map(x=>({...x}));v.splice(+b.dataset.sd,1);if(v.length)delete v[v.length-1].r;save(v)})};serUI();
    const adb=ov.querySelector("#dr_adddraw");if(adb)adb.onclick=()=>{delete D().nodraw;commit();const st=ov.scrollTop;draw();ov.scrollTop=st};
    const sbC=ov.querySelector(".dr-selbar");if(sbC)sbC.onchange=ev=>{const t=ev.target,it=sel!=null&&D().draw.items[sel];if(!it)return;
      if(t.matches("[data-drp]")){snap();const pl=S.players.find(p=>p.id===t.value);if(pl){const o=D().draw.items.find(x=>x!==it&&x.pid===pl.id);if(o){/* già in campo: si scambiano */if(it.pid){const p2=S.players.find(p=>p.id===it.pid);o.pid=p2.id;o.n=p2.num;o.label=tacSur(p2.name)}else{delete o.pid;delete o.n;delete o.label}}
          it.pid=pl.id;it.n=pl.num;it.label=tacSur(pl.name);if(pl.role&&!it.role)it.role=pl.role}else{delete it.pid;delete it.n;delete it.label}items();commit()}
      else if(t.matches("[data-drr]")){snap();if(t.value)it.role=t.value;else delete it.role;items();commit()}
      else if(t.matches("[data-drnum]")){snap();const v=t.value.trim();if(v!=="")it.n=Math.max(0,Math.min(99,Math.round(+v)||0));else delete it.n;items();commit()}};
    if(sbC)sbC.onkeydown=ev=>{if(ev.target.matches("[data-drnum]")&&ev.key==="Enter"){ev.preventDefault();ev.target.blur()}};
    const sbEl=ov.querySelector(".dr-selbar");if(sbEl)sbEl.onclick=ev=>{const b=ev.target.closest("[data-dra]");if(!b)return;const a=b.dataset.dra,its=D().draw.items;
      if(a.startsWith("cinT:")){drCin=a.slice(5);toolsUI();items();return}
      if(a.startsWith("coneT:")){drCone=a.slice(6);toolsUI();items();return}
      if(a.startsWith("arcT:")){drArc=a.slice(5);toolsUI();items();return}
      if(a==="undo"||a==="redo"){const from=a==="undo"?undo:redo,to=a==="undo"?redo:undo;if(!from.length)return;to.push(JSON.stringify(D().draw));if(to.length>40)to.shift();redoBak=null;D().draw=JSON.parse(from.pop());sel=null;field();ov.querySelector(".dr-teams").outerHTML=teamsUI();bindTeams();toolsUI()}
      else if(a==="clear"){if(!b.dataset.c){b.dataset.c=1;b.textContent="Tocca di nuovo per svuotare";return}snap();D().draw.items=[];sel=null}
      else if(sel!=null&&its[sel]){const it=its[sel];
        if(a==="ren"){rename(sel);return}
        snap();
        if(a==="del"){its.splice(sel,1);sel=null}
        else if(a==="rot")it.rot=(((it.rot??90)+45)%360);
        else if(a==="stand"){delete it.pose;delete it.dv}else if(a==="run"||a==="drib"){it.pose=a;delete it.dv}else if(a==="diveL"||a==="diveR"){it.pose="dive";it.dv=a==="diveL"?-1:1}
        else if(a.startsWith("arc:")){const c=a.slice(4);if(c===DR_ARC[0])delete it.c;else it.c=c;drArc=c;toolsUI()}
        else if(a.startsWith("cone:")){it.c=a.slice(5);if(it.c===DR_CONE[0])delete it.c;drCone=a.slice(5);toolsUI()}
        else if(a.startsWith("cin:")){it.c=a.slice(4);if(it.c===DR_CIN[0])delete it.c;drCin=a.slice(4);toolsUI()}
        else if(a.startsWith("fill:")){const c=a.slice(5);if(c)it.fill=c;else delete it.fill}
        else if(a==="thicker"||a==="thinner"){it.w=Math.max(.25,Math.min(2.5,Math.round((drAW(it)+(a==="thicker"?.25:-.25))*100)/100));if(it.w===DR_AW)delete it.w}
        else if(a==="flip"){if(it.lf)delete it.lf;else it.lf=1}
        else if(a==="bigger")it.s=Math.min(it.t==="goal"?4:2,Math.round(((it.s||1)+(it.t==="goal"&&(it.s||1)>=2?.25:.15))*100)/100);
        else if(a==="smaller")it.s=Math.max(.5,Math.round(((it.s||1)-.15)*100)/100);
        else if(a==="num"){const n=+it.n||0;if(n>=11)delete it.n;else it.n=n?n+1:nextNum(it.team)}
        if(it.s===1)delete it.s}
      items();commit()};
    /* spessore freccia: cursore da trascinare; mentre trascini si ridisegna solo il campo */
    if(sbEl){sbEl.addEventListener("input",ev=>{const r=ev.target.closest("[data-drw]");if(!r||sel==null)return;const it=D().draw.items[sel];if(!it||it.t!=="a")return;
        if(!r.dataset.s){r.dataset.s=1;snap()}const v=+r.value;if(v===DR_AW*100)delete it.w;else it.w=v/100;
        const lb=r.closest(".dr-thk");lb.style.setProperty("--p",((v-25)/2.25).toFixed(1)+"%");lb.querySelector("b").textContent=v+"%";
        const g2=ov.querySelector(".dr-items");if(g2)g2.innerHTML=drItemsInner(D().draw,{sel,preview,guide,uid:"ed"})});
      sbEl.addEventListener("change",ev=>{if(!ev.target.closest("[data-drw]"))return;items();commit()})}
    const bd=ov.querySelector(".dr-board"),isv=ov.querySelector(".dr-items");if(isv){
    /* sul campo vuoto il dito scorre la pagina; su un oggetto, o mentre disegni, no */
    isv.addEventListener("touchstart",ev=>{if(isDraw()||(tool&&tool!=="move")||ev.target.closest("[data-i],[data-rot],[data-h],[data-lab]"))ev.preventDefault()},{passive:false});void bd;
    isv.onpointerdown=ev=>{const P=pt(ev),lb=ev.target.closest("[data-lab]"),h=ev.target.closest("[data-h]"),r=ev.target.closest("[data-rot]"),g2=ev.target.closest("[data-i]");
      if(lb){ev.preventDefault();rename(+lb.dataset.lab);return}
      const capture=()=>{try{isv.setPointerCapture(ev.pointerId)}catch(_){}};
      if(h){const [i,e]=h.dataset.h.split(":").map(Number);snap();drag={mode:"end",i,e};capture();return}
      if(r){snap();drag={mode:"rot",i:+r.dataset.rot};capture();return}
      const dt=isDraw();
      /* tocco sullo sfondo scuro fuori dal campo verde (spazio libero): si toglie la selezione e si torna a Sposta */
      if(!g2&&D().draw.field==="free"&&!drOnPitch(P.x,P.y)){if(tool!=="move"||sel!=null){tool="move";sel=null;toolsUI();items()}return}
      const flatHit=g2&&(()=>{const t0=(D().draw.items[+g2.dataset.i]||{}).t;return t0==="r"||t0==="l"||t0==="a"})();
      /* con un elemento scelto, toccare sopra un riquadro, una linea o una freccia mette l'elemento lì */
      if(g2&&+g2.dataset.i>=0&&!(flatHit&&tool!=="move"&&!dt)){const i=+g2.dataset.i,it=D().draw.items[i];
        if(dt){drag={mode:"maybe",i,sx:P.x,sy:P.y};capture();return}
        if(tool!=="move"){tool="move";toolsUI()}
        sel=i;snap();drag={mode:"move",i,sx:P.x,sy:P.y,o:JSON.parse(JSON.stringify(it)),moved:false,el:null};capture();items();drag.el=ov.querySelector(`.dr-items [data-i="${i}"]`);return}
      if(dt){const k=tool.startsWith("a:")?{t:"a",kind:tool.slice(2),...(drArc!==DR_ARC[0]?{c:drArc}:{})}:{t:tool==="line"?"l":"r"};preview={...k,x1:P.x,y1:P.y,x2:P.x,y2:P.y};drag={mode:"draw"};capture();return}
      if(tool==="move"){if(sel!=null){sel=null;items()}return}
      /* posa un elemento */
      snap();const it=tool.startsWith("p:")?(isT?tacPlace(tool.slice(2),P):{t:"p",team:tool.slice(2),x:P.x,y:P.y,rot:90,v:Math.floor(Math.random()*DR_LOOKS.length)}):tool==="goal"?{t:"goal",x:P.x,y:P.y,rot:90}:tool==="txt"?{t:"txt",x:P.x,y:P.y,text:""}:tool==="cin"&&drCin!==DR_CIN[0]?{t:"cin",x:P.x,y:P.y,c:drCin}:tool==="cone"&&drCone!==DR_CONE[0]?{t:"cone",x:P.x,y:P.y,c:drCone}:{t:tool,x:P.x,y:P.y};
      D().draw.items.push(it);sel=D().draw.items.length-1;items();popEl(ov.querySelector(`.dr-items [data-i="${sel}"]`));commit();if(it.t==="txt")editText(sel,true)};
    isv.onpointermove=ev=>{if(!drag)return;const P=pt(ev),its=D().draw.items;
      if(drag.mode==="maybe"){if(Math.hypot(P.x-drag.sx,P.y-drag.sy)>1.6){const k=tool.startsWith("a:")?{t:"a",kind:tool.slice(2),...(drArc!==DR_ARC[0]?{c:drArc}:{})}:{t:tool==="line"?"l":"r"};preview={...k,x1:drag.sx,y1:drag.sy,x2:P.x,y2:P.y};drag={mode:"draw"};schedule()}return}
      if(drag.mode==="draw"){preview.x2=P.x;preview.y2=P.y;guide=null;if(preview.t==="l"){const sn=drSnapLine(preview.x1,preview.y1,P.x,P.y,D().draw.field);if(sn){preview.x2=sn.x;preview.y2=sn.y;guide=sn.g}}schedule();return}
      const it=its[drag.i];if(!it)return;
      if(drag.mode==="rot"){let a=Math.atan2((P.y-it.y)/1.9,(P.x-it.x)/4.6)*180/Math.PI;a=(Math.round(((a%360)+360)%360/15)*15)%360;if(a!==it.rot){it.rot=a;schedule()}return}
      if(drag.mode==="end"){let x=P.x,y=P.y;guide=null;if(it.t==="l"){const fx=drag.e===1?it.x2:it.x1,fy=drag.e===1?it.y2:it.y1,sn=drSnapLine(fx,fy,x,y,D().draw.field);if(sn){x=sn.x;y=sn.y;guide=sn.g}}
        if(drag.e===1){it.x1=x;it.y1=y}else{it.x2=x;it.y2=y}schedule();return}
      const dx=P.x-drag.sx,dy=P.y-drag.sy;if(Math.abs(dx)+Math.abs(dy)>.4)drag.moved=true;
      if(it.x1!=null){it.x1=+(drag.o.x1+dx).toFixed(1);it.y1=+(drag.o.y1+dy).toFixed(1);it.x2=+(drag.o.x2+dx).toFixed(1);it.y2=+(drag.o.y2+dy).toFixed(1)}else{it.x=Math.min(99,Math.max(1,+(drag.o.x+dx).toFixed(1)));it.y=Math.min(63,Math.max(1,+(drag.o.y+dy).toFixed(1)))}
      /* durante il trascinamento si sposta solo l'oggetto: niente ridisegno completo */
      const ox=it.x1!=null?it.x1-drag.o.x1:it.x-drag.o.x,oy=it.x1!=null?it.y1-drag.o.y1:it.y-drag.o.y;
      if(drag.el){drag.el.setAttribute("transform",`translate(${ox} ${oy})`);const ui=ov.querySelectorAll(".dr-items [data-lab],.dr-items [data-rot]");ui.forEach(u=>u.style.display="none")}else schedule()};
    const up=()=>{if(!drag)return;const m=drag.mode;guide=null;
      if(m==="maybe"){sel=drag.i;drag=null;items();return}
      if(m==="draw"){const pv=preview;preview=null;drag=null;
        if(Math.hypot(pv.x2-pv.x1,pv.y2-pv.y1)>2.5){snap();D().draw.items.push(pv);sel=D().draw.items.length-1;commit();items();
          const g3=ov.querySelector(`.dr-items [data-i="${sel}"] path`);if(g3&&g3.animate&&!reducedM()&&pv.t==="a"){const L=g3.getTotalLength?g3.getTotalLength():60;g3.animate([{strokeDasharray:`${L} ${L}`,strokeDashoffset:L},{strokeDasharray:`${L} ${L}`,strokeDashoffset:0}],{duration:320,easing:"ease-out"})}}
        else items();return}
      if(m==="move"&&!drag.moved)unsnap();else commit();
      drag=null;items()};
    isv.onpointerup=up;isv.onpointercancel=()=>{if(drag&&drag.mode==="move"&&drag.moved){up();return}if(drag&&drag.mode==="move"){unsnap()}drag=null;preview=null;items()};}
    const ab=ov.querySelector("#dr_arch");if(ab)ab.onclick=()=>{S.drills=S.drills||[];const copy=JSON.parse(JSON.stringify(d));delete copy.src;
      const ex=d.src&&S.drills.find(x=>x.id===d.src);if(ex){Object.assign(ex,copy,{id:ex.id});toast("Esercizio aggiornato nell'archivio")}else{copy.id=drId();copy.created=Date.now();if(ABD_ME&&ABD_ME.first)copy.by=ABD_ME.first;S.drills.push(copy);d.src=copy.id;toast("Esercizio salvato nell'archivio")}
      ab.textContent="Aggiorna nell'archivio";commit(true)};
    const sv=ov.querySelector("#dr_save");if(sv)sv.onclick=()=>{commit(true);toast(isT?"Tattica salvata":isX?"Test salvato":"Esercizio salvato");close()};
    const db=ov.querySelector("#dr_del");db.onclick=()=>{if(!db.dataset.c){db.dataset.c=1;db.textContent="Tocca di nuovo per confermare";return}ref.remove();commit(true);ov.id="";document.removeEventListener("pointerdown",onDocDown,true);ov.remove();if(!document.querySelector(".evo"))lockScroll(false);ref.back&&ref.back()}};
  draw();ovIn(ov);
  const key=ev=>{if(ev.key==="Escape"&&ov.isConnected&&!document.getElementById("sheetbg")){close();document.removeEventListener("keydown",key)}};document.addEventListener("keydown",key)}
const DR_BIN='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',DR_PEN='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/></svg>';
/* targhette degli esercizi: trascinando a sinistra compaiono Modifica ed Elimina, come nella Rosa */
function bindDrSwipe(root,onTap,onEdit,onDel){const W=176;
  const closeAll=ex=>root.querySelectorAll(".dsw.swiped").forEach(w=>{if(w!==ex){w.classList.remove("swiped");w.querySelector(".dr-item").style.transform="";const d=w.querySelector(".pl-act.del");if(d){d.classList.remove("confirm");d.querySelector("span").textContent="Elimina"}}});
  root.querySelectorAll(".dsw").forEach(w=>{const card=w.querySelector(".dr-item"),i=+w.dataset.dsw;let st=null;
    w.querySelector("[data-dmod]").onclick=()=>{closeAll(null);onEdit(i)};
    const db=w.querySelector("[data-ddel]");db.onclick=()=>{if(!db.classList.contains("confirm")){db.classList.add("confirm");db.querySelector("span").textContent="Conferma";return}
      if(w.animate&&!reducedM())w.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateX(-40px)"}],{duration:240,easing:"ease-in",fill:"forwards"}).onfinish=()=>onDel(i);else onDel(i)};
    card.onpointerdown=e=>{if(e.target.closest("[data-up],[data-dn]"))return;st={x:e.clientX,y:e.clientY,base:w.classList.contains("swiped")?-W:0,mode:null,id:e.pointerId,lx:e.clientX,lt:performance.now(),v:0}};
    card.onpointermove=e=>{if(!st)return;const dx=e.clientX-st.x,dy=e.clientY-st.y,now=performance.now();st.v=(e.clientX-st.lx)/Math.max(8,now-st.lt);st.lx=e.clientX;st.lt=now;
      if(!st.mode){if(Math.abs(dx)<4&&Math.abs(dy)<4)return;st.mode=Math.abs(dx)>Math.abs(dy)*.7?"x":"y";if(st.mode==="x"){try{card.setPointerCapture(st.id)}catch(_){}card.classList.add("dragging");closeAll(w)}}
      if(st.mode!=="x")return;let x=Math.min(0,st.base+dx*1.25);if(x<-W)x=-W+(x+W)*.3;card.style.transform=`translateX(${x}px)`;st.cx=x};
    const up=()=>{if(!st)return;const s0=st;st=null;card.classList.remove("dragging");
      if(!s0.mode){if(w.classList.contains("swiped")){closeAll(null);return}onTap(i);return}
      if(s0.mode!=="x")return;const cx=s0.cx??s0.base,opening=s0.base===0;
      if(opening?(cx<-34||s0.v<-.35):(cx<-W+40&&s0.v<.35)){w.classList.add("swiped");card.style.transform=`translateX(${-W}px)`}else{w.classList.remove("swiped");card.style.transform=""}};
    card.onpointerup=up;card.onpointercancel=()=>{if(st&&st.mode==="x")up();else st=null};card.onclick=ev=>ev.stopPropagation()})}
const DR_STAR="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z";
const drStarsTxt=v=>true?`<span class="dr-st ${v?"":"none"}" aria-label="${v?`Difficoltà ${v} su 5`:"Difficoltà non indicata"}">${[1,2,3,4,5].map(n=>`<svg viewBox="0 0 24 24" width="12" height="12" class="${n<=v?"on":""}"><path d="${DR_STAR}"/></svg>`).join("")}</span>`:"";
function drCardHTML(d,i,extra){return `<div class="dr-item" data-dri="${i}"><div class="dr-thumb ${d.nodraw?"nd":""}">${d.nodraw?'<svg viewBox="0 0 48 32" width="44" height="30" aria-hidden="true"><path d="M13 9h22M13 15h22M13 21h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>':drillSVG(d.draw,{uid:"t"+i})}</div><div class="dr-it"><b>${esc(d.title||"Esercizio senza nome")}</b>${drStarsTxt(+d.diff||0)}<small>${d.by?`<span class="dr-by">di ${esc(d.by)}</span> · `:""}${d.dur?esc(d.dur)+" min":"durata da inserire"}${d.desc?" · "+esc(String(d.desc).slice(0,60))+(String(d.desc).length>60?"…":""):""}</small>${(d.ser&&d.ser.length)||grpSizes(d.grp).length?`<span class="dr-tags">${d.ser&&d.ser.length?`<i>${esc(serTxt(d.ser))}</i>`:""}${grpSizes(d.grp).length?`<i>${esc(grpTxt(d.grp))}</i>`:""}</span>`:""}</div>${extra||""}</div>`}
function tacCardHTML(d,i,extra){const nt=String(d.note||"").trim();return `<div class="dr-item" data-dri="${i}"><div class="dr-thumb">${drillSVG(d.draw,{uid:"tt"+i})}</div><div class="dr-it"><b>${esc(d.title||"Tattica senza nome")}</b><small>${d.by?`<span class="dr-by">di ${esc(d.by)}</span>${nt?" · ":""}`:""}${nt?esc(nt.slice(0,80))+(nt.length>80?"…":""):(d.by?"":"nessuna nota")}</small></div>${extra||""}</div>`}
/* tattiche collegate a un tempo di una partita: le guardi, ne crei una nuova dalla formazione del tempo o la prendi dall'archivio */
function openTacLinks(mid,per){const e=S.events.find(x=>x.id===mid);if(!e||!canEdit||FAM)return;
  const P=()=>tacOf(mid,per).periods[per],arch=()=>S.tacArch||[],ids=()=>(P().tacs||[]).filter(id=>arch().some(x=>x.id===id));
  const back=()=>{lockScroll(true);openTacLinks(mid,per)};
  const open=id=>{closeSheet();setTimeout(()=>openDrill({kind:"tac",get:()=>arch().find(x=>x.id===id),remove:()=>{S.tacArch=arch().filter(x=>x.id!==id);if(!S.tacArch.length)delete S.tacArch;Object.values(S.tactics||{}).forEach(t=>(t.periods||[]).forEach(pp=>{if(pp.tacs)pp.tacs=pp.tacs.filter(x=>x!==id)}))},back:()=>{render();back()}}),180)};
  const list=ids().map(id=>{const t=arch().find(x=>x.id===id);return `<div class="tl-row"><button type="button" class="tl-open" data-tlo="${id}"><span class="tl-th">${drillSVG(t.draw,{uid:"tl"+id})}</span><span class="tl-t"><b>${esc(t.title||"Tattica senza nome")}</b><small>${esc(String(t.note||"").trim().slice(0,70)||"Nessuna nota")}</small></span></button><button type="button" class="tl-x" data-tlx="${id}" aria-label="Scollega">×</button></div>`}).join("");
  sheet(`<h3>Tattiche · ${per+1}° tempo</h3><p class="sheet-sub">vs ${esc(e.opponent||"")} · ${esc(dayLabel(e.date))}</p>
    <div class="tl-list">${list||'<div class="card sk-empty">Nessuna tattica per questo tempo. Creane una dalla formazione del tempo, oppure scegline una dall\'archivio.</div>'}</div>
    <div class="sheet-actions"><button class="btn" id="tl_arch">Scegli dall'archivio</button><div><button class="btn" id="tl_x">Chiudi</button><button class="btn primary" id="tl_new">+ Nuova tattica</button></div></div>`,bg=>{
    bg.querySelectorAll("[data-tlo]").forEach(b=>b.onclick=()=>open(b.dataset.tlo));
    bg.querySelectorAll("[data-tlx]").forEach(b=>b.onclick=()=>{if(!b.dataset.c){b.dataset.c=1;b.textContent="Scollega?";b.classList.add("c");return}const pp=P();pp.tacs=(pp.tacs||[]).filter(x=>x!==b.dataset.tlx);if(!pp.tacs.length)delete pp.tacs;dirty=true;autosave();closeSheet();render();setTimeout(()=>openTacLinks(mid,per),200)});
    bg.querySelector("#tl_x").onclick=closeSheet;
    bg.querySelector("#tl_arch").onclick=()=>{closeSheet();setTimeout(()=>openArchive("tac",{mid,per},()=>{render()}),180)};
    bg.querySelector("#tl_new").onclick=()=>{const t=tacNew(P());t.title=`vs ${e.opponent||""} · ${per+1}° tempo`;t.created=Date.now();if(ABD_ME&&ABD_ME.first)t.by=ABD_ME.first;S.tacArch=[...arch(),t];const pp=P();pp.tacs=[...(pp.tacs||[]),t.id];dirty=true;autosave();render();open(t.id)}})}
function testCardHTML(d,i,extra){const res=d.res||{},n=S.players.filter(p=>String(res[p.id]||"").trim()).length,ds=String(d.desc||"").trim();return `<div class="dr-item" data-dri="${i}"><div class="dr-thumb">${drillSVG(d.draw,{uid:"te"+i})}</div><div class="dr-it"><b>${esc(d.title||"Test senza nome")}</b><small>${d.by?`<span class="dr-by">di ${esc(d.by)}</span> · `:""}${n?`${n}/${S.players.length} risultati`:"nessun risultato"}${ds?" · "+esc(ds.slice(0,60))+(ds.length>60?"…":""):""}</small></div>${extra||""}</div>`}
/* scheda di un allenamento: elenco degli esercizi */
function openPlan(eid){
  const E=()=>S.events.find(x=>x.id===eid);if(!E()||!canEdit||FAM)return;
  const old=$("#plOpen");if(old)old.remove();
  const ov=document.createElement("div");ov.className="evo plo";ov.id="plOpen";document.body.appendChild(ov);lockScroll(true);
  const close=()=>{if(!ov.id)return;ov.id="";let once=false;ovOut(ov,()=>{if(once)return;once=true;ov.remove();if(!document.querySelector(".evo"))lockScroll(false);const t=$("#trOpen");if(t){lockScroll(true);const tt=t.querySelector(".tr-tiles");const cur=E();if(tt&&cur){tt.innerHTML=trainTiles(cur);t.dispatchEvent(new Event("tiles"))}}})};
  const draw=()=>{const e=E();if(!e){close();return}const pl=e.plan||[],d=pd(e.date);
    ov.innerHTML=`<button class="evo-back" aria-label="Indietro"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>
    <div class="evo-in drx-in" role="dialog" aria-modal="true" aria-label="Scheda allenamento">
      <div class="dr-top"><small>Scheda allenamento</small><h2>${DR_GG[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()]}</h2><span>${esc(e.time||"")}${e.end?"–"+esc(e.end):""}${e.place?" · "+esc(e.place):""}${pl.length?` · ${pl.length} ${pl.length>1?"esercizi":"esercizio"}${drMins(pl)?" · "+drMins(pl)+" min":""}`:""}</span></div>
      <div class="dr-list">${pl.map((x,i)=>drCardHTML(x,i,`<div class="dr-ord">${i?`<button type="button" data-up="${i}" aria-label="Sposta su">▲</button>`:""}${i<pl.length-1?`<button type="button" data-dn="${i}" aria-label="Sposta giù">▼</button>`:""}</div>`)).join("")||'<div class="card sk-empty">Nessun esercizio. Creane uno nuovo o prendilo dall\'archivio.</div>'}</div>
      <div class="dr-add"><button class="btn" id="pl_new">+ Nuovo esercizio</button><button class="btn" id="pl_arch">Dall'archivio</button></div>
      ${pl.length?`<div class="evo-act"><button class="btn primary cv-pdf" id="pl_pdf"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg><span>Crea PDF</span></button></div>`:""}
    </div>`;
    ov.querySelector(".evo-back").onclick=close;
    const edit=i=>{const e2=E(),idd=(e2.plan[i]||{}).id;openDrill({kind:"plan",get:()=>{const c=E();return c&&(c.plan||[]).find(x=>x.id===idd)},remove:()=>{const c=E();c.plan=(c.plan||[]).filter(x=>x.id!==idd);if(!c.plan.length)delete c.plan},back:()=>{if(ov.isConnected){lockScroll(true);draw()}}})};
    ov.querySelectorAll("[data-dri]").forEach(c=>c.onclick=ev=>{if(ev.target.closest("[data-up],[data-dn]"))return;edit(+c.dataset.dri)});
    ov.querySelectorAll("[data-up],[data-dn]").forEach(b=>b.onclick=()=>{const e2=E(),i=+(b.dataset.up??b.dataset.dn),j=b.dataset.up!=null?i-1:i+1;[e2.plan[i],e2.plan[j]]=[e2.plan[j],e2.plan[i]];dirty=true;autosave();draw()});
    ov.querySelector("#pl_new").onclick=()=>drChoose(nd=>{const e2=E();e2.plan=e2.plan||[];e2.plan.push(drNew(nd));dirty=true;autosave();draw();edit(e2.plan.length-1)});
    ov.querySelector("#pl_arch").onclick=()=>openDrills(eid,()=>{if(ov.isConnected)draw()});
    const pb=ov.querySelector("#pl_pdf");if(pb)pb.onclick=()=>{const e2=E(),d2=pd(e2.date);openDrillPdf({title:"Scheda allenamento",sub:`${DR_GG[d2.getDay()]} ${d2.getDate()} ${MESI[d2.getMonth()]} ${d2.getFullYear()}${e2.time?" · ore "+e2.time+(e2.end?"–"+e2.end:""):""}${e2.place?" · "+e2.place:""}`,list:e2.plan||[],plan:true},pb)}};
  draw();ovIn(ov);
  ov.addEventListener("click",ev=>{if(ev.target===ov)close()})}
/* archivio degli esercizi: si apre da Allenamenti, o dalla scheda per sceglierne uno */
/* archivio esercizi: cartelle rinominabili; dentro ogni cartella gli esercizi si ordinano per nome, data o difficoltà */
const DR_FOLD_IC='<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H10l2 2.2h6.5A2.5 2.5 0 0 1 21 9.7v7.8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" fill="currentColor"/></svg>';
const DR_FOLD_COL=["#f0a81c","#1f9d6b","#e0453a","#8e44d6","#14a3b8","#e84393","#ff7a12","#2f6fe0"];
/* cartella disegnata: dorso, fogli che spuntano e sportello davanti, che si apre quando la tocchi */
const drFolderSVG=(c,n)=>`<svg class="fo-svg" viewBox="0 0 120 92" aria-hidden="true"><defs><linearGradient id="fg${c.slice(1)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${drShade(c,1.18)}"/><stop offset="1" stop-color="${c}"/></linearGradient></defs>
  <path class="fo-back" d="M8 14a8 8 0 0 1 8-8h26l9 9h53a8 8 0 0 1 8 8v55a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z" fill="${drShade(c,.72)}"/>
  ${n>1?'<g class="fo-p2"><rect x="24" y="18" width="70" height="52" rx="5" fill="#e9edf6"/><path d="M33 30h44M33 38h36M33 46h40" stroke="#c5cbe0" stroke-width="3" stroke-linecap="round"/></g>':""}
  ${n>0?'<g class="fo-p1"><rect x="20" y="22" width="76" height="52" rx="5" fill="#fff"/><rect x="28" y="30" width="30" height="19" rx="3" fill="#3f9b48"/><path d="M43 30v19" stroke="#fff" stroke-width="1.2"/><path d="M64 33h24M64 40h18M28 57h56M28 64h40" stroke="#c5cbe0" stroke-width="3" stroke-linecap="round"/></g>':""}
  <path class="fo-front" d="M6 34a8 8 0 0 1 8-8h92a8 8 0 0 1 8 8l-4 44a8 8 0 0 1-8 8H18a8 8 0 0 1-8-8z" fill="url(#fg${c.slice(1)})"/><path class="fo-shine" d="M14 30h92" stroke="#fff" stroke-opacity=".45" stroke-width="2.5" stroke-linecap="round"/></svg>`;
const drCreated=d=>d.created||parseInt(String(d.id||"").slice(1,9),36)||0;
let drSort=(()=>{try{return JSON.parse(localStorage.getItem("ab_drsort"))||{k:"date",dir:-1}}catch(_){return {k:"date",dir:-1}}})();
function openDrills(pickFor,after){openArchive("dr",pickFor,after)}
function openTactics(after){openArchive("tac",null,after)}
function openTests(after){openArchive("test",null,after)}
const ARCH_CFG={
  dr:{lk:"drills",fk:"drillFolders",kind:"arch",title:"Archivio esercizi",all:"Tutti gli esercizi",one:"esercizio",many:"esercizi",nw:"Nuovo esercizio",diff:true,fph:"Es. Riscaldamento, Possesso, Portieri",fsub:"Per tema, età o momento della seduta",
    empty:cur=>cur==="*"?"L'archivio è vuoto. Crea un esercizio qui, oppure salvalo nell'archivio dalla scheda di un allenamento.":"Questa cartella è vuota. Crea un esercizio qui, oppure spostalo da un'altra cartella aprendolo.",
    card:(d,i,x)=>drCardHTML(d,i,x),choose:cb=>drChoose(cb),mk:nd=>drNew(nd)},
  tac:{lk:"tacArch",fk:"tacFolders",kind:"tac",title:"Archivio tattiche",all:"Tutte le tattiche",one:"tattica",many:"tattiche",nw:"Nuova tattica",diff:false,fph:"Es. Uscita dal basso, Pressing, Palle inattive",fsub:"Per fase di gioco, modulo o avversario",
    empty:cur=>cur==="*"?"L'archivio è vuoto. Crea la prima tattica: disegnala sul campo e aggiungi le note.":"Questa cartella è vuota. Crea una tattica qui, oppure spostala da un'altra cartella aprendola.",
    card:(d,i,x)=>tacCardHTML(d,i,x),choose:cb=>cb(false),mk:()=>tacNew()},
  test:{lk:"testArch",fk:"testFolders",kind:"test",title:"Archivio test",all:"Tutti i test",one:"test",many:"test",nw:"Nuovo test",diff:false,fph:"Es. Velocità, Resistenza, Tecnica",fsub:"Per capacità, periodo o età",
    empty:cur=>cur==="*"?"L'archivio è vuoto. Crea il primo test: disegnalo, descrivilo e scrivi i risultati dei ragazzi.":"Questa cartella è vuota. Crea un test qui, oppure spostalo da un'altra cartella aprendolo.",
    card:(d,i,x)=>testCardHTML(d,i,x),choose:cb=>cb(false),mk:()=>({id:drId(),title:"",desc:"",draw:{field:"full",items:[]}})}
};
function openArchive(T,pickFor,after){const C=ARCH_CFG[T];
  if(!canEdit||FAM)return;const old=$("#daOpen");if(old)old.remove();
  const ov=document.createElement("div");ov.className="evo dao";ov.id="daOpen";document.body.appendChild(ov);lockScroll(true);
  let cur=null;/* null = elenco delle cartelle; "*" = tutti; "-" = senza cartella; altrimenti id della cartella */
  const close=()=>{if(!ov.id)return;ov.id="";let once=false;ovOut(ov,()=>{if(once)return;once=true;ov.remove();if(!document.querySelector(".evo"))lockScroll(false);else lockScroll(true);after&&after()})};
  const folders=()=>S[C.fk]||[],fname=id=>id==="*"?C.all:id==="-"?"Senza cartella":((folders().find(f=>f.id===id)||{}).name||"Cartella");
  const inF=(x,id)=>id==="*"||(id==="-"?!x.folder||!folders().some(f=>f.id===x.folder):x.folder===id);
  const sorted=list=>{const k=drSort.k,dir=drSort.dir,nm=x=>String(x.title||"").toLocaleLowerCase("it");
    return list.slice().sort((a,b)=>{let r=k==="name"?nm(a).localeCompare(nm(b),"it"):k==="diff"?(+a.diff||0)-(+b.diff||0):drCreated(a)-drCreated(b);if(!r)r=nm(a).localeCompare(nm(b),"it");return r*dir})};
  let mode="first";const view=m=>{mode=m;draw()};
  const folderSheet=f=>{const isNew=!f;sheet(`<h3>${isNew?"Nuova cartella":"Rinomina cartella"}</h3><div class="field"><label>Nome della cartella</label><input id="df_n" value="${esc(f?f.name:"")}" placeholder="${C.fph}" maxlength="40" enterkeyhint="done"></div>
      <div class="field"><label>Colore</label><div class="df-cols">${DR_FOLD_COL.map((c,k)=>`<button type="button" class="${(f?f.c||DR_FOLD_COL[folders().indexOf(f)%DR_FOLD_COL.length]:DR_FOLD_COL[folders().length%DR_FOLD_COL.length])===c?"on":""}" data-dfc="${c}" style="--c:${c}" aria-label="Colore ${k+1}"></button>`).join("")}</div></div>
      <div class="sheet-actions">${isNew?"<span></span>":'<button class="btn danger-t" id="df_del">Elimina cartella</button>'}<div><button class="btn" id="df_x">Annulla</button><button class="btn primary" id="df_ok">${isNew?"Crea":"Salva"}</button></div></div>`,bg=>{bg.style.zIndex=70;const inp=bg.querySelector("#df_n");setTimeout(()=>inp.focus(),60);let col=(bg.querySelector("[data-dfc].on")||{}).dataset?.dfc;
      bg.querySelectorAll("[data-dfc]").forEach(b=>b.onclick=()=>{col=b.dataset.dfc;bg.querySelectorAll("[data-dfc]").forEach(x=>x.classList.toggle("on",x===b))});
      const save=()=>{const v=inp.value.trim();if(!v){inp.focus();return}if(isNew){const nf={id:drId(),name:v,c:col||DR_FOLD_COL[folders().length%DR_FOLD_COL.length]};S[C.fk]=[...folders(),nf];cur=nf.id;dirty=true;autosave();closeSheet();view("in")}else{f.name=v;if(col)f.c=col;dirty=true;autosave();closeSheet();view("ren")}};
      bg.querySelector("#df_ok").onclick=save;bg.querySelector("#df_x").onclick=closeSheet;inp.onkeydown=ev=>{if(ev.key==="Enter"){ev.preventDefault();save()}};
      const del=bg.querySelector("#df_del");if(del)del.onclick=()=>{if(!del.dataset.c){del.dataset.c=1;del.textContent="Tocca di nuovo: "+(T==="tac"?"le ":T==="test"?"i ":"gli ")+C.many+" restano, senza cartella";return}
        S[C.fk]=folders().filter(x=>x.id!==f.id);if(!S[C.fk].length)delete S[C.fk];(S[C.lk]||[]).forEach(x=>{if(x.folder===f.id)delete x.folder});cur=null;dirty=true;autosave();closeSheet();view("back")}})};
  const draw=()=>{const ar=S[C.lk]||[],F=folders();if(cur&&cur!=="*"&&cur!=="-"&&!F.some(f=>f.id===cur))cur=null;
    const back=`<button class="evo-back" aria-label="Indietro"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>`;
    let body;
    if(cur===null){const noF=ar.filter(x=>inF(x,"-")).length;
      const tile=(id,name,n,cls="",c)=>`<button type="button" class="da-fold ${cls}" data-fo="${id}" style="--fc:${c}">${drFolderSVG(c,n)}<span class="fo-n">${n}</span><b>${esc(name)}</b><small>${n?n+" "+(n===1?C.one:C.many):"vuota"}</small></button>`;
      const stars=!C.diff?0:ar.filter(x=>+x.diff).length?(ar.reduce((a,x)=>a+(+x.diff||0),0)/ar.filter(x=>+x.diff).length):0;
      body=`<div class="da-hero"><small>${pickFor?(T==="tac"?"Scegli una tattica da collegare":"Scegli un esercizio da aggiungere"):"Condiviso tra tutti i mister dell'annata"}</small><h2>${C.title}</h2>
        <div class="da-stats"><div><b data-count="${ar.length}">${ar.length}</b><span>${ar.length===1?C.one:C.many}</span></div><div><b data-count="${F.length}">${F.length}</b><span>cartell${F.length===1?"a":"e"}</span></div>${stars?`<div><b>${stars.toFixed(1).replace(".",",")}</b><span>difficoltà media</span></div>`:""}</div>
        <svg class="da-hero-art" viewBox="0 0 200 120" aria-hidden="true"><rect x="10" y="10" width="180" height="100" rx="10" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="2"/><path d="M100 10v100" stroke="#fff" stroke-opacity=".22" stroke-width="2"/><circle cx="100" cy="60" r="16" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="2"/><path class="da-art-a" d="M40 85Q70 40 120 50" fill="none" stroke="#46c8ff" stroke-width="3" stroke-dasharray="6 5" stroke-linecap="round"/><circle cx="40" cy="85" r="6" fill="#f0a81c"/><circle cx="120" cy="50" r="6" fill="#fff"/><circle cx="150" cy="75" r="6" fill="#e0453a"/></svg></div>
        <div class="da-folds">${tile("*",C.all,ar.length,"all","#2a4bd0")}${F.map((f,k)=>tile(f.id,f.name,ar.filter(x=>x.folder===f.id).length,"",f.c||DR_FOLD_COL[k%DR_FOLD_COL.length])).join("")}${F.length&&noF?tile("-","Senza cartella",noF,"none","#8a93ad"):""}
          <button type="button" class="da-fold add" id="da_nf"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 6v12M6 12h12"/></svg><b>Nuova cartella</b><small>${C.fsub}</small></button></div>
        ${pickFor?"":`<div class="dr-add"><button class="btn primary" id="da_new">+ ${C.nw}</button></div>`}`}
    else{const list=sorted(ar.map((x,i)=>({x,i})).filter(o=>inF(o.x,cur)).map(o=>Object.assign(o.x,{}))),real=cur!=="*"&&cur!=="-";
      const sb=(k,l)=>`<button type="button" class="${drSort.k===k?"on":""}" data-so="${k}">${l}${drSort.k===k?`<i>${k==="name"?(drSort.dir>0?"A-Z":"Z-A"):k==="date"?(drSort.dir<0?"recenti":"vecchi"):(drSort.dir<0?"difficili":"facili")}</i>`:""}</button>`;
      body=`<div class="dr-top"><button type="button" class="da-up" id="da_up"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>Cartelle</button>
          <h2 ${real?'class="da-ren" id="da_ren" role="button" tabindex="0" title="Rinomina"':""} style="--fc:${cur==="*"?"#2a4bd0":cur==="-"?"#8a93ad":((folders().find(f=>f.id===cur)||{}).c||"#f0a81c")}"><i class="da-dot"></i>${esc(fname(cur))}${real?'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>':""}</h2><span>${list.length} ${list.length===1?C.one:C.many}</span></div>
        <div class="da-sort"><span>Ordina per</span><div class="dr-seg">${sb("name","Nome")}${sb("date","Data")}${C.diff?sb("diff","Difficoltà"):""}</div></div>
        <div class="dr-list">${list.map(x=>C.card(x,ar.indexOf(x),pickFor?`<span class="dr-pick">${T==="tac"?"Collega":"Aggiungi"}</span>`:"")).join("")||`<div class="card sk-empty">${C.empty(cur)}</div>`}</div>
        ${pickFor?"":`<div class="dr-add"><button class="btn primary" id="da_new">+ ${C.nw}</button></div>`}`}
    /* FLIP: quando cambia l'ordinamento le schede scivolano al loro nuovo posto */
    const before={};if(mode==="sort")ov.querySelectorAll(".dr-item[data-dri]").forEach(el=>before[el.dataset.dri]=el.getBoundingClientRect().top);
    ov.innerHTML=back+`<div class="evo-in drx-in da-view m-${mode}" role="dialog" aria-modal="true" aria-label="${C.title}">${body}</div>`;
    ov.querySelectorAll(".da-fold,.dr-list>.dr-item,.dr-list>.sk-empty").forEach((el,k)=>el.style.setProperty("--i",k));
    if(mode==="sort"&&!reducedM())ov.querySelectorAll(".dr-item[data-dri]").forEach(el=>{const b0=before[el.dataset.dri];if(b0==null)return;const dy=b0-el.getBoundingClientRect().top;if(Math.abs(dy)>1&&el.animate)el.animate([{transform:`translateY(${dy}px)`},{transform:"none"}],{duration:420,easing:"cubic-bezier(.2,.8,.2,1)"})});
    if(!reducedM())ov.querySelectorAll("[data-count]").forEach(el=>{const n=+el.dataset.count;if(!n||mode!=="first")return;const t0=performance.now(),step=t=>{const p=Math.min(1,(t-t0)/700),e2=1-Math.pow(1-p,3);el.textContent=Math.round(n*e2);if(p<1)requestAnimationFrame(step)};requestAnimationFrame(step)});
    ov.querySelector(".evo-back").onclick=()=>{if(cur!==null){cur=null;view("back")}else close()};
    const up=ov.querySelector("#da_up");if(up)up.onclick=()=>{cur=null;view("back")};
    /* entrando in una cartella lo sportello si apre, poi la vista scorre */
    ov.querySelectorAll("[data-fo]").forEach(b=>b.onclick=()=>{if(b.classList.contains("opening"))return;b.classList.add("opening");setTimeout(()=>{cur=b.dataset.fo;view("in");ov.scrollTop=0},reducedM()?0:230)});
    const nf=ov.querySelector("#da_nf");if(nf)nf.onclick=()=>folderSheet(null);
    const rn=ov.querySelector("#da_ren");if(rn){rn.onclick=()=>folderSheet(folders().find(f=>f.id===cur));rn.onkeydown=ev=>{if(ev.key==="Enter")rn.click()}}
    ov.querySelectorAll("[data-so]").forEach(b=>b.onclick=()=>{const k=b.dataset.so;if(drSort.k===k)drSort.dir*=-1;else drSort={k,dir:k==="name"?1:-1};try{localStorage.setItem("ab_drsort",JSON.stringify(drSort))}catch(_){}view("sort")});
    const edit=idd=>openDrill({kind:C.kind,get:()=>(S[C.lk]||[]).find(x=>x.id===idd),remove:()=>{S[C.lk]=(S[C.lk]||[]).filter(x=>x.id!==idd);if(!S[C.lk].length)delete S[C.lk]},back:()=>{if(ov.isConnected){lockScroll(true);view("none")}}});
    ov.querySelectorAll("[data-dri]").forEach(c=>c.onclick=()=>{const src=(S[C.lk]||[])[+c.dataset.dri];if(!src)return;
      if(pickFor&&T==="tac"){const P=tacOf(pickFor.mid,pickFor.per).periods[pickFor.per];P.tacs=P.tacs||[];if(!P.tacs.includes(src.id))P.tacs.push(src.id);dirty=true;autosave();toast("Tattica collegata al "+(pickFor.per+1)+"° tempo");close();return}
      if(pickFor){const e=S.events.find(x=>x.id===pickFor);if(!e)return;const cp=JSON.parse(JSON.stringify(src));delete cp.folder;delete cp.created;cp.src=src.id;cp.id=drId();e.plan=e.plan||[];e.plan.push(cp);dirty=true;autosave();toast("Esercizio aggiunto all'allenamento");close()}
      else edit(src.id)});
    const nb=ov.querySelector("#da_new");if(nb)nb.onclick=()=>C.choose(nd=>{S[C.lk]=S[C.lk]||[];const d=C.mk(nd);d.created=Date.now();if(ABD_ME&&ABD_ME.first)d.by=ABD_ME.first;if(cur&&cur!=="*"&&cur!=="-")d.folder=cur;S[C.lk].push(d);dirty=true;autosave();view("none");edit(d.id)})};
  draw();ovIn(ov);
  ov.addEventListener("click",ev=>{if(ev.target===ov)close()})}
/* PDF degli esercizi (una scheda allenamento o un singolo esercizio) */
async function drillCanvases(o){
  try{await Promise.all([...["400","600","700","800"].map(w=>document.fonts.load(`${w} 20px Sora`)),document.fonts.load("700 20px Antonio")])}catch(_){}
  const s=7.88,W=Math.round(210*s),H=Math.round(297*s),M=v=>v*s;
  const F=(w,pt,fam)=>`${w} ${pt*0.3528*s}px ${fam==="d"?"Antonio, 'Arial Narrow', sans-serif":"Sora, system-ui, sans-serif"}`;
  const NAVY="#0f1d5c",BLUE="#2a4bd0",GOLD="#c9a46a",INK="#131a33",MUTE="#6b7491",LINE="#e3e6ef",SOFT="#f3f5fa";
  const logo=await loadImg((S.logos||{})[S.team]||LOGO);
  const imgs=await Promise.all(o.list.map((d,i)=>{if(d.nodraw)return null;const u=URL.createObjectURL(new Blob([drillSVG(d.draw,{xmlns:true,w:1400,uid:"p"+i})],{type:"image/svg+xml"}));return loadImg(u).finally(()=>URL.revokeObjectURL(u))}));
  const pages=[];let g,y;
  const txt=(t,x,yy,font,col,op={})=>{g.font=font;g.fillStyle=col;g.textAlign=op.al||"left";g.textBaseline=op.bl||"alphabetic";if("letterSpacing" in g)g.letterSpacing=op.ls?(op.ls+"px"):"0px";g.fillText(t,x,yy);if("letterSpacing" in g)g.letterSpacing="0px"};
  const wrap=(t,font,maxW)=>{g.font=font;const L=[];String(t||"").split(/\n/).forEach(par=>{let cur="";par.split(/\s+/).filter(Boolean).forEach(w=>{const tr=cur?cur+" "+w:w;if(g.measureText(tr).width>maxW&&cur){L.push(cur);cur=w}else cur=tr});L.push(cur)});return L};
  const rr=(x,yy,w,h,r)=>{g.beginPath();g.roundRect?g.roundRect(x,yy,w,h,r):g.rect(x,yy,w,h)};
  const newPage=first=>{const cv=document.createElement("canvas");cv.width=W;cv.height=H;g=cv.getContext("2d");pages.push(cv);g.fillStyle="#fff";g.fillRect(0,0,W,H);
    if(first){const hh=M(52),gr=g.createLinearGradient(0,0,W,hh);gr.addColorStop(0,"#2f55e4");gr.addColorStop(.55,"#1a2f8f");gr.addColorStop(1,NAVY);g.fillStyle=gr;g.fillRect(0,0,W,hh);
      g.save();g.globalAlpha=.09;g.fillStyle="#fff";for(let i=0;i<7;i++){g.beginPath();g.moveTo(M(112+i*16),0);g.lineTo(M(142+i*16),0);g.lineTo(M(102+i*16),hh);g.lineTo(M(72+i*16),hh);g.closePath();g.fill()}g.restore();
      const gb=g.createLinearGradient(0,0,W,0);gb.addColorStop(0,"#c9a46a");gb.addColorStop(.5,"#f1d39c");gb.addColorStop(1,"#c9a46a");g.fillStyle=gb;g.fillRect(0,hh,W,M(1.6));
      const lw=logo?M(27)*logo.width/logo.height:0;if(logo)g.drawImage(logo,M(14),M(11.5),lw,M(27));const tx=M(14)+lw+M(6);
      txt(`${(S.team||"").toUpperCase()} · ${(S.categoria||"").toUpperCase()}`,tx,M(18),F(700,9.5),"#f6d28f",{ls:M(.55)});
      txt((o.head||o.title).toUpperCase(),tx,M(31.5),F(700,29,"d"),"#fff",{ls:M(.3)});
      if(o.sub)txt(o.sub,tx,M(41),F(500,10.5),"#e3e8ff");
      txt("STAGIONE",M(196),M(18),F(700,8.5),"#f6d28f",{al:"right",ls:M(.6)});txt(S.stagione||"",M(196),M(30),F(700,21,"d"),"#fff",{al:"right"});
      y=M(61)}
    else{g.fillStyle=NAVY;g.fillRect(0,0,W,M(13));const gb=g.createLinearGradient(0,0,W,0);gb.addColorStop(0,"#c9a46a");gb.addColorStop(.5,"#f1d39c");gb.addColorStop(1,"#c9a46a");g.fillStyle=gb;g.fillRect(0,M(13),W,M(.9));
      txt(`${(o.head||o.title).toUpperCase()}${o.sub?" · "+o.sub.toUpperCase():""}`,M(14),M(8.6),F(700,7.5),"#fff",{ls:M(.4)});txt(S.stagione||"",M(196),M(8.6),F(700,8),"#f6d28f",{al:"right"});y=M(24)}};
  const need=h=>{if(y+h>H-M(16))newPage(false)};
  const title=(t,sub,col=BLUE)=>{need(M(14));g.fillStyle=col;rr(M(14),y-M(4.6),M(1.6),M(6.4),M(.8));g.fill();txt(t.toUpperCase(),M(18.5),y+M(.8),F(800,10.5),INK,{ls:M(.25)});if(sub)txt(sub,M(196),y+M(.8),F(600,7.5),MUTE,{al:"right"});y+=M(7.5)};
  const PAL=["#2f6fe0","#e0453a","#1f9d6b","#f08c00","#8e44d6","#14a3b8","#e84393","#5d6d7e"];
  const tint=(hex,a)=>{const n=parseInt(hex.slice(1),16);return `rgba(${n>>16},${(n>>8)&255},${n&255},${a})`};
  const chip=(t,x,yy,font,fg,bg)=>{g.font=font;const w=g.measureText(t).width+M(5);rr(x,yy-M(3.6),w,M(5.2),M(2.6));g.fillStyle=bg;g.fill();txt(t,x+M(2.5),yy,font,fg);return w};
  /* legenda: squadre usate negli esercizi (con i loro colori e nomi) poi materiale e frecce */
  const LEG=[],seen=new Set(),used=new Set();
  o.list.forEach(d=>{const dw=d.draw||{};(dw.items||[]).filter(it=>it.t!=="txt").forEach(it=>used.add(it.t==="p"?"p:"+it.team:it.t==="a"?"a:"+it.kind:it.t==="l"?"line":it.t==="r"?"rect":it.t));
    drTeams(dw).forEach(t=>{const k="p:"+t.id;if(!seen.has(k)&&(dw.items||[]).some(it=>it.t==="p"&&it.team===t.id)){seen.add(k);LEG.push([k,t.name,t.c])}})});
  DR_OBJ.forEach(([k,l])=>LEG.push([k,l]));
  const legImgs=await Promise.all(LEG.map(([k,,c])=>{const u=URL.createObjectURL(new Blob([drToolIcon(k,c).replace("<svg ",'<svg xmlns="http://www.w3.org/2000/svg" ').replace(/currentColor/g,"#131a33")],{type:"image/svg+xml"}));return loadImg(u).catch(()=>null).finally(()=>URL.revokeObjectURL(u))}));
  const legend=()=>{if(!used.size)return;let x=M(14),yy=y+M(1);
    LEG.forEach(([k,l],i)=>{if(!used.has(k))return;g.font=F(500,6.8);const w=M(6)+g.measureText(l).width+M(3.5);if(x+w>M(196)){x=M(14);yy+=M(6)}
      if(legImgs[i])g.drawImage(legImgs[i],x,yy-M(3.9),M(4.6),M(4.6));txt(l,x+M(5.4),yy,F(500,6.8),MUTE);x+=w});y=yy+M(7)};
  newPage(true);
  /* tema: nastro colorato subito sotto l'intestazione */
  /* tema e tempo totale con lo stesso stile delle altre sezioni */
  if(o.tema){title("Tema");wrap(o.tema,F(500,10.5),M(180)).forEach(l=>{txt(l,M(14),y+M(1.2),F(500,10.5),INK);y+=M(5.4)});y+=M(5)}
  if(o.mins){title("Tempo totale");txt(durTxt(o.mins),M(14),y+M(1.2),F(500,10.5),INK);y+=M(10.4)}
  /* programma: barra colorata con la durata di ogni esercizio, poi l'elenco su due colonne */
  if(o.plan&&o.list.length){title("Programma",`${o.list.length} eserciz${o.list.length===1?"io":"i"}`);
    y+=M(2.5);
    const half=Math.ceil(o.list.length/2);o.list.forEach((d,i)=>{const c=i<half||o.list.length<4?0:1,r=o.list.length<4?i:i<half?i:i-half,cx=M(14)+c*M(93),yy=y+r*M(6.2),cw=o.list.length<4?M(182):M(89);
      g.fillStyle=PAL[i%PAL.length];g.beginPath();g.arc(cx+M(2.4),yy-M(1.3),M(2.4),0,7);g.fill();txt(String(i+1),cx+M(2.4),yy-M(.1),F(800,7),"#fff",{al:"center"});
      let t=d.title||"Esercizio senza nome";g.font=F(500,9);while(g.measureText(t).width>cw-M(22)&&t.length>4)t=t.slice(0,-2)+"…";txt(t,cx+M(7),yy,F(500,9),INK);if(d.dur)txt(d.dur+" min",cx+cw,yy,F(500,8.5),MUTE,{al:"right"})});
    y+=(o.list.length<4?o.list.length:half)*M(6.2)+M(5)}
  /* presenze: nomi a chip verdi, assenti a chip rossi */
  if(o.att&&o.att.tot){title("Presenze",`${o.att.pres.length} su ${o.att.tot}`,"#1f9d6b");let x=M(14),yy=y+M(1.5);const font=F(500,7.5);
    const put=(n,fg,bg)=>{g.font=font;const w=g.measureText(n).width+M(5);if(x+w>M(196)){x=M(14);yy+=M(6.4)}chip(n,x,yy,font,fg,bg);x+=w+M(1.6)};
    o.att.pres.forEach(n=>put(n,"#14724d","#e3f6ec"));o.att.abs.forEach(n=>put(n,"#b42318","#fde7e5"));y=yy+M(9)}
  /* esercizi: card colorata con disegno piccolo a sinistra e testi a destra */
  const sec=[["grp","Gruppi"],["ser","Serie"],["desc","Descrizione"],["obj","Obiettivi primari"],["obj2","Obiettivi secondari"],["vars","Varianti"]];
  o.list.forEach((d,i)=>{const col=PAL[(o.plan?i:0)%PAL.length],im=imgs[i],iw=d.nodraw?0:M(104),ih=d.nodraw?0:iw*.64,tx0=d.nodraw?M(20):M(14)+iw+M(6),tw=M(196)-tx0-M(4);
    const blocks=sec.map(([k,t])=>{const v=k==="grp"?grpTxt(d.grp):k==="ser"?serTxt(d.ser):String(d[k]||"").trim();if(!v)return null;return {t,L:wrap(v,F(500,9.6),tw)}}).filter(Boolean);
    const th=blocks.reduce((a,b)=>a+M(5)+b.L.length*M(4.9)+M(2.8),0),bodyH=Math.max(ih,th)+M(6),headH=M(10);
    /* testo molto lungo: il disegno in alto e il testo sotto, a tutta larghezza, che continua nelle pagine seguenti */
    const long=headH+bodyH>M(235);
    if(long)need(headH+(d.nodraw?M(30):ih+M(16)));else need(headH+bodyH+M(4));
    if(!long){rr(M(14),y,M(182),headH+bodyH,M(3.5));g.fillStyle=tint(col,.06);g.fill();g.strokeStyle=tint(col,.25);g.lineWidth=M(.3);g.stroke()}
    g.save();rr(M(14),y,M(182),headH+M(4),M(3.5));g.clip();const hg=g.createLinearGradient(M(14),0,M(196),0);hg.addColorStop(0,col);hg.addColorStop(1,tint(col,.75));g.fillStyle=hg;g.fillRect(M(14),y,M(182),headH);g.restore();
    if(o.plan||o.list.length>1){g.fillStyle="#fff";g.beginPath();g.arc(M(20.5),y+headH/2,M(3.2),0,7);g.fill();txt(String(i+1),M(20.5),y+headH/2+M(1.2),F(800,9),col,{al:"center"})}
    let t=d.title||"Esercizio senza nome";g.font=F(800,10);while(g.measureText(t).width>M(+d.diff?112:140)&&t.length>4)t=t.slice(0,-2)+"…";txt(t,M(o.plan||o.list.length>1?26:19),y+headH/2+M(1.3),F(800,10),"#fff");
    if(+d.diff){/* difficoltà: stelle bianche nella fascia del titolo, a sinistra della durata */g.font=F(800,8);const dwp=d.dur?g.measureText(d.dur+" min").width+M(6)+M(3):0,sp=M(4.6),x0=M(194)-dwp-sp*5,P=new Path2D(DR_STAR);
      for(let k=0;k<5;k++){g.save();g.translate(x0+k*sp,y+M(2.7));g.scale(M(4)/24,M(4)/24);g.fillStyle=k<+d.diff?"#fff":"rgba(255,255,255,.3)";g.fill(P);g.restore()}}
    if(d.dur){g.font=F(800,8);const dw2=g.measureText(d.dur+" min").width+M(6);rr(M(194)-dw2,y+M(2.4),dw2,M(5.2),M(2.6));g.fillStyle="rgba(255,255,255,.95)";g.fill();txt(d.dur+" min",M(194)-dw2/2,y+M(6.1),F(800,8),col,{al:"center"})}
    const by=y+headH+M(4);if(!d.nodraw){rr(M(18),by,iw,ih,M(2.5));g.save();g.clip();if(im)g.drawImage(im,M(18),by,iw,ih);g.restore()}
    if(long){y=by+(d.nodraw?0:ih+M(7));
      sec.forEach(([k,t])=>{const v=k==="grp"?grpTxt(d.grp):k==="ser"?serTxt(d.ser):String(d[k]||"").trim();if(!v)return;need(M(14));txt(t.toUpperCase(),M(18),y,F(800,7.6),col,{ls:M(.3)});y+=M(5);
        wrap(v,F(500,9.6),M(174)).forEach(l=>{need(M(5));txt(l,M(18),y,F(500,9.6),INK);y+=M(4.9)});y+=M(2.8)});y+=M(6);return}
    let ty=by+M(3.2);blocks.forEach(b=>{txt(b.t.toUpperCase(),tx0,ty,F(800,7.6),col,{ls:M(.3)});ty+=M(5);b.L.forEach(l=>{txt(l,tx0,ty,F(500,9.6),INK);ty+=M(4.9)});ty+=M(2.8)});
    if(!blocks.length)txt("Nessuna descrizione",tx0,by+M(4),F(500,8.5),MUTE);
    y+=headH+bodyH+M(5)});
  /* partitella: sempre in fondo, con le due formazioni affiancate e il tema */
  if(o.pt){const pw=M(78),ph=pw*1.5;need(M(16)+ph+M(16));title("Partitella","");
    if(o.ptTema){const L=wrap(o.ptTema,F(700,9.5),M(160));const h=M(6)+L.length*M(4.8);rr(M(14),y-M(1),M(182),h,M(2.5));g.fillStyle="#eef2ff";g.fill();txt("TEMA",M(18),y+M(3.4),F(800,6.8),BLUE,{ls:M(.4)});L.forEach((l,j)=>txt(l,M(31),y+M(3.6)+j*M(4.8),F(700,9.5),INK));y+=h+M(4)}
    need(ph+M(14));o.pt.forEach((T,t)=>{const x0=M(14)+t*M(104)+M(4),y0=y+M(8),tc=t?"#e0453a":"#2f6fe0";
      g.fillStyle=tc;g.beginPath();g.arc(x0+M(2),y+M(2.2),M(1.8),0,7);g.fill();txt(T.name,x0+M(6),y+M(3.6),F(800,10),INK);txt(`${T.pl.filter(Boolean).length} giocatori · ${T.mod}`,x0+pw,y+M(3.6),F(600,7.5),MUTE,{al:"right"});
      const pg=g.createLinearGradient(0,y0,0,y0+ph);pg.addColorStop(0,"#3f9b48");pg.addColorStop(1,"#2d7c37");rr(x0,y0,pw,ph,M(3));g.fillStyle=pg;g.fill();
      g.save();rr(x0,y0,pw,ph,M(3));g.clip();g.fillStyle="rgba(255,255,255,.06)";for(let k=0;k<9;k+=2)g.fillRect(x0,y0+k*ph/9,pw,ph/9);g.restore();
      const X=v=>x0+pw*v/60,Y=v=>y0+ph*v/90;g.strokeStyle="rgba(255,255,255,.85)";g.lineWidth=M(.4);
      g.strokeRect(X(3),Y(3),X(57)-X(3),Y(87)-Y(3));g.beginPath();g.moveTo(X(3),Y(45));g.lineTo(X(57),Y(45));g.stroke();g.beginPath();g.arc(X(30),Y(45),pw*7.5/60,0,7);g.stroke();
      [[3,1],[87,-1]].forEach(([yy,dd])=>{g.strokeRect(X(16),dd>0?Y(yy):Y(yy-13),X(44)-X(16),Y(13)-Y(0));g.strokeRect(X(24),dd>0?Y(yy):Y(yy-5),X(36)-X(24),Y(5)-Y(0))});
      T.xy.forEach((p,i)=>{const pl=T.pl[i],cx=x0+pw*p[0]/100,cy=y0+ph*(100-p[1])/100*.9+ph*.05;
        g.fillStyle="rgba(0,0,0,.25)";g.beginPath();g.ellipse(cx,cy+M(3.6),M(3.4),M(1),0,0,7);g.fill();
        g.fillStyle=pl?(i===0?"#f0a21e":tc):"rgba(255,255,255,.35)";g.beginPath();g.arc(cx,cy,M(3.4),0,7);g.fill();g.strokeStyle="#fff";g.lineWidth=M(.45);g.stroke();
        txt(pl&&pl.num!=null?String(pl.num):pl?"":"+",cx,cy+M(1.3),F(800,9),"#fff",{al:"center"});
        if(pl){g.font=F(700,6.4);const nm=pl.name.toUpperCase(),w=g.measureText(nm).width+M(3);rr(cx-w/2,cy+M(4.4),w,M(4),M(2));g.fillStyle="rgba(255,255,255,.95)";g.fill();txt(nm,cx,cy+M(7.3),F(700,6.4),INK,{al:"center"})}})});
    y+=ph+M(14)}
  const staff=(S.staff||[]).join(" · ");
  pages.forEach((cv,i)=>{g=cv.getContext("2d");g.fillStyle=LINE;g.fillRect(M(14),H-M(13),M(182),M(.3));
    txt(`${S.team||""}${staff?" · "+(S.staff.length>1?"Allenatori: ":"Allenatore: ")+staff:""}`,M(14),H-M(7.5),F(500,6.5),MUTE);txt(`pagina ${i+1} di ${pages.length}`,M(196),H-M(7.5),F(500,6.5),MUTE,{al:"right"})});
  return pages}
function openDrillPdf(o,btn){
  if(btn){btn.disabled=true;btn.dataset.l=btn.innerHTML;btn.textContent="Creo il PDF…"}
  (async()=>{const cvs=await drillCanvases(o),pages=[];for(const cv of cvs){const b=await new Promise(r=>cv.toBlob(r,"image/jpeg",.9));pages.push({jpg:new Uint8Array(await b.arrayBuffer()),w:cv.width,h:cv.height})}
    return {cvs,pdf:pdfFromJpegs(pages),name:(o.file||("Esercizio-"+o.title)).replace(/[^\wÀ-ÿ]+/g,"-").replace(/^-|-$/g,"")+".pdf"}})()
  .then(({cvs,pdf,name})=>{if(btn){btn.disabled=false;btn.innerHTML=btn.dataset.l}
    const file=new File([pdf],name,{type:"application/pdf"}),canShare=!!(navigator.canShare&&navigator.canShare({files:[file]}));
    sheet(`<h3>${esc(o.title)}</h3><p class="ev-sub">${cvs.length} ${cvs.length>1?"pagine":"pagina"} · resta solo sul tuo dispositivo, nessuna notifica.</p>
      <div class="skp-pages">${cvs.map((c,i)=>`<img class="cvp-img" src="${c.toDataURL("image/jpeg",.7)}" alt="Pagina ${i+1}">`).join("")}</div>
      <div class="sheet-actions"><span></span><div><button class="btn" id="skp_x">Chiudi</button><button class="btn primary" id="skp_go">${canShare?"Condividi":"Scarica"}</button></div></div>`,bg=>{bg.style.zIndex=60;
      bg.querySelector("#skp_x").onclick=closeSheet;
      bg.querySelector("#skp_go").onclick=()=>{if(canShare){navigator.share({files:[file],title:name.replace(/\.pdf$/,"")}).catch(()=>{});return}
        const a=document.createElement("a"),u=URL.createObjectURL(pdf);a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}})})
  .catch(err=>{console.error(err);if(btn){btn.disabled=false;btn.innerHTML=btn.dataset.l}toast("Non sono riuscito a creare il PDF")})}
document.addEventListener("click",ev=>{if(ev.target.closest&&ev.target.closest("#drArch"))openDrills(null,()=>{if(typeof render==="function")render()})});
document.addEventListener("click",ev=>{if(ev.target.closest&&ev.target.closest("#testArch"))openTests(()=>{if(typeof render==="function")render()})});
document.addEventListener("click",ev=>{if(ev.target.closest&&ev.target.closest("#tView"))openTacLinks(tMatch,tPer)});
document.addEventListener("click",ev=>{if(ev.target.closest&&ev.target.closest("#tacArch"))openTactics(()=>{if(typeof render==="function")render()})});
/* tastiera: un tocco fuori dai campi la chiude, senza chiudere la finestra aperta */
(()=>{let blurAt=0;
  document.addEventListener("pointerdown",ev=>{const a=document.activeElement;
    if(a&&a.matches&&a.matches("input:not([type=checkbox]):not([type=radio]),textarea,[contenteditable=true]")&&!ev.target.closest("input,textarea,select,label,button,[contenteditable=true]")){a.blur();blurAt=Date.now()}},true);
  document.addEventListener("click",ev=>{if(Date.now()-blurAt<700&&ev.target.matches&&ev.target.matches(".evo,.sheet-bg,.pv-wrap")){ev.stopPropagation();ev.preventDefault()}},true)})();
/* ---------- SCHEDA GIOCATORE (solo mister): elenco di parametri modificabili + PDF ---------- */
const SK_CATS=[["Tecnica",[["ctrl","Controllo palla"],["pass","Passaggio"],["tiro","Tiro"],["drib","Dribbling"],["testa","Colpo di testa"]]],
  ["Fisico-atletica",[["vel","Velocità"],["res","Resistenza"],["coord","Coordinazione"],["agi","Agilità"],["forza","Forza"]]],
  ["Comportamento",[["imp","Impegno"],["reg","Rispetto delle regole"],["team","Spirito di squadra"],["conc","Concentrazione"],["punt","Puntualità"]]]];
/* commento a parole per ogni area, dentro ogni valutazione */
const SK_CK=["tec","fis","comp"];
/* livello e tendenza a parole, al posto delle medie in numeri */
const skLevel=a=>a==null?"—":a<1.75?"Da sviluppare":a<2.5?"In sviluppo":a<3.25?"Discreto":a<4?"Buono":a<4.6?"Molto buono":"Eccellente";
const skTrend=d=>d>=.2?"In crescita":d<=-.2?"In calo":"Stabile";
const SK_NOTES=[["health","Area sanitaria e infortuni","Eventuali infortuni, problemi fisici o note mediche"],["forza","Punti di forza","Cosa fa bene, dove è migliorato"],
  ["miglior","Aree di miglioramento","Su cosa deve lavorare"],["obiettivi","Obiettivi di crescita","Obiettivi concreti per i prossimi mesi"]];
function skConv(pid){const ms=S.events.filter(e=>e.type==="partita"&&(played(e)||e.date<todayISO));return {yes:ms.filter(e=>!(e.nc||[]).includes(pid)).length,tot:ms.length}}
function skTeamRpe(){let s=0,n=0;S.events.filter(e=>e.type!=="partita").forEach(e=>Object.values(e.att||{}).forEach(r=>{if(r&&r.in&&r.rpe!=null){s+=r.rpe;n++}}));return n?s/n:null}
function skDate(d){if(!d)return "—";const [y,m,g]=String(d).split("-");return g&&m&&y?`${g}/${m}/${y}`:"—"}
function skMonths(a,b){if(!a||!b)return 0;const x=pd(a),y=pd(b);let m=(y.getFullYear()-x.getFullYear())*12+y.getMonth()-x.getMonth();if(y.getDate()<x.getDate())m--;return Math.max(0,m)}
function skFacts(p){const sk=p.sk||{},a0=playerAtt(p.id),c0=skConv(p.id),tr=skTeamRpe();
  /* convocazioni e presenze si possono correggere a mano: se il mister le scrive, valgono quelle */
  const ov=(x,k1,k2,f1,f2)=>{const o={...x};if(sk[k1]!=null&&sk[k1]!=="")o[f1]=+sk[k1];if(sk[k2]!=null&&sk[k2]!=="")o[f2]=+sk[k2];return o};
  const c=ov(c0,"convY","convT","yes","tot"),a=ov(a0,"attP","attT","pres","tot");a.auto=a0;c.auto=c0;
  const nm=String(p.name||"").trim(),sp=nm.indexOf(" ");
  const pos1=(p.pos1||[]).map(k=>POS[k]||k),pos2=(p.pos2||[]).filter(k=>!(p.pos1||[]).includes(k)).map(k=>POS[k]||k);
  return {sk,a,c,tr,first:sp<0?nm:nm.slice(0,sp),last:sp<0?"":nm.slice(sp+1),main:pos1[0]||p.role||"—",alt:[...pos1.slice(1),...pos2].join(", ")||(p.role2&&p.role2!==p.role?p.role2:"—")}}
function skDots(v,key,ei){v=+v||0;let h="";for(let i=1;i<=5;i++){const c=v>=i?"f":v>=i-.5?"h":"";h+=`<button type="button" class="skd ${c}" data-skv="${ei}:${key}:${i}" aria-label="${i}"></button>`}return `<span class="skdots">${h}</span>`}
function openScheda(pid){
  const P=()=>S.players.find(x=>x.id===pid);if(!P()||!canEdit||FAM)return;
  const old=$("#skOpen");if(old)old.remove();
  const ov=document.createElement("div");ov.className="evo sko";ov.id="skOpen";document.body.appendChild(ov);lockScroll(true);
  let sT=null,skTap=null;
  /* ogni modifica si salva da sola */
  const commit=(now)=>{clearTimeout(sT);const run=()=>{const p=P();if(!p)return;const w=p.sk||{};const sk={};
      ["birth","foot","health","forza","miglior","obiettivi"].forEach(k=>{const v=String(w[k]||"").trim();if(v)sk[k]=w[k]});if(w.pdf)sk.pdf=w.pdf;
      ["convY","convT","attP","attT"].forEach(k=>{if(w[k]!=null&&w[k]!==""&&!isNaN(+w[k]))sk[k]=Math.max(0,Math.round(+w[k]))});
      const ev=(w.evals||[]).filter(e=>e.date||Object.keys(e.v||{}).length||Object.keys(e.c||{}).length);if(ev.length)sk.evals=ev;
      if(Object.keys(sk).length)p.sk=sk;else delete p.sk;dirty=true;autosave()};if(now)run();else sT=setTimeout(run,500)};
  const W=()=>{const p=P();if(!p.sk)p.sk={};return p.sk};
  const close=()=>{if(!ov.id)return;commit(true);ov.id="";ov.classList.add("out");
    setTimeout(()=>{ov.remove();if(!document.querySelector(".evo"))lockScroll(false)})};
  const draw=()=>{const p=P();if(!p){close();return}
    const f=skFacts(p),sk=f.sk,ev=sk.evals||[];
    const auto=(l,v)=>`<div class="sk-r auto"><span>${l}</span><b>${v}</b></div>`;
    const evHTML=(e,i)=>`<div class="sk-eval ${i===ev.length-1?"cur":""}">
      <div class="sk-eh"><span class="sk-badge">${i+1}ª valutazione${i===ev.length-1&&ev.length>1?" · attuale":""}</span>
        <label class="sk-edate"><span>del</span><input type="date" data-skdate="${i}" value="${esc(e.date||"")}"></label></div>
      ${SK_CATS.map(([t,items],ci)=>`<div class="sk-cat"><h4>${t}</h4>${items.map(([k,l])=>`<div class="sk-it"><span>${l}</span>${skDots((e.v||{})[k],k,i)}</div>`).join("")}
        <span class="sk-req">*campo obbligatorio</span><textarea class="sk-cc" data-skc="${i}:${SK_CK[ci]}" rows="2" required aria-required="true" placeholder="Commento su ${t.toLowerCase()}: come sta andando, cosa è cambiato">${esc((e.c||{})[SK_CK[ci]]||"")}</textarea></div>`).join("")}
      ${ev.length>1?`<button type="button" class="sk-delev" data-skdel="${i}">Elimina questa valutazione</button>`:""}</div>`;
    ov.innerHTML=`<button class="evo-back" aria-label="Indietro"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>
    <div class="evo-in sk-in" role="dialog" aria-modal="true" aria-label="Scheda giocatore ${esc(p.name)}">
      <div class="sk-head">${photoBox(p,"sk-ph")}<div><small>Scheda giocatore · ${esc(S.stagione||"")}</small><b>${nameHTML(p.name)}</b><span>#${esc(p.num)} · ${esc(f.main)}</span></div></div>
      <div class="card sk-sec"><h3 class="sk-h">Dati anagrafici</h3>
        ${auto("Nome",esc(f.first)||"—")}${auto("Cognome",esc(f.last)||"—")}
        <label class="sk-r"><span>Data di nascita</span><input type="date" id="sk_birth" value="${esc(sk.birth||"")}"></label>
        ${auto("Ruolo principale",esc(f.main))}${auto("Ruoli alternativi",esc(f.alt))}
        <label class="sk-r"><span>Piede preferito</span><select id="sk_foot"><option value="">—</option>${["Destro","Sinistro","Ambidestro"].map(o=>`<option ${sk.foot===o?"selected":""}>${o}</option>`).join("")}</select></label>
        ${(()=>{const row=(l,ky,kt,cur,auto)=>{const man=(sk[ky]!=null&&sk[ky]!=="")||(sk[kt]!=null&&sk[kt]!=="");
          return `<div class="sk-r sk-num"><span>${l}${man?`<button type="button" class="sk-auto" data-skauto="${ky}:${kt}">usa i dati dell'app (${auto[0]} su ${auto[1]})</button>`:""}</span>
            <span class="sk-nn"><input type="number" min="0" inputmode="numeric" data-skn="${ky}" value="${esc(sk[ky]??"")}" placeholder="${auto[0]}" aria-label="${l}: quante"><em>su</em><input type="number" min="0" inputmode="numeric" data-skn="${kt}" value="${esc(sk[kt]??"")}" placeholder="${auto[1]}" aria-label="${l}: totale"></span></div>`};
          return row("Convocazioni","convY","convT",f.c,[f.c.auto.yes,f.c.auto.tot])+row("Presenze agli allenamenti","attP","attT",f.a,[f.a.auto.pres,f.a.auto.tot])})()}
        ${auto("RPE medio",f.a.rpe==null?"—":f.a.rpe.toFixed(1))}${auto("RPE squadra",f.tr==null?"—":f.tr.toFixed(1))}
        <p class="sk-hint">Le voci in grigio si aggiornano da sole. Convocazioni e presenze le prende l'app dalle partite e dagli allenamenti, ma puoi correggerle scrivendo i numeri.</p></div>
      <div class="card sk-sec"><h3 class="sk-h">Valutazioni <small>scala 1–5 · 1 = da sviluppare · 5 = eccellente</small></h3>
        ${ev.map(evHTML).join("")||'<p class="sk-hint">Nessuna valutazione: aggiungi la prima.</p>'}
        <button type="button" class="btn sk-addev" id="sk_addev">+ ${ev.length?"Nuova valutazione":"Prima valutazione"}</button>
        <p class="sk-hint">Tocca un pallino per colorare fino a lì; tocca due volte di seguito per lasciare l'ultimo a metà. La nuova valutazione parte dai voti della precedente.</p></div>
      ${SK_NOTES.map(([k,t,ph])=>`<div class="card sk-sec"><h3 class="sk-h">${t}</h3><textarea data-sknote="${k}" rows="3" placeholder="${ph}">${esc(sk[k]||"")}</textarea></div>`).join("")}
      <div id="sk_saved"></div>
      <div class="evo-act"><button class="btn primary cv-pdf" id="sk_pdf"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg><span>Crea PDF</span></button></div>
    </div>`;
    bindPhotos(ov);
    ov.querySelector(".evo-back").onclick=close;
    const red=()=>{const y=ov.scrollTop;draw();ov.scrollTop=y};
    ov.querySelector("#sk_birth").onchange=ev2=>{W().birth=ev2.target.value;commit()};
    ov.querySelector("#sk_foot").onchange=ev2=>{W().foot=ev2.target.value;commit()};
    ov.querySelectorAll("[data-skn]").forEach(i=>{i.oninput=()=>{const v=i.value.trim();if(v==="")delete W()[i.dataset.skn];else W()[i.dataset.skn]=v;commit()};
      i.onchange=()=>{commit(true);red()};i.onkeydown=ev2=>{if(ev2.key==="Enter"){ev2.preventDefault();i.blur()}}});
    ov.querySelectorAll("[data-skauto]").forEach(b2=>b2.onclick=()=>{b2.dataset.skauto.split(":").forEach(k=>delete W()[k]);commit(true);red()});
    ov.querySelectorAll("[data-sknote]").forEach(t=>{t.oninput=()=>{W()[t.dataset.sknote]=t.value;commit()};
      const fit=()=>{t.style.height="auto";t.style.height=Math.max(t.scrollHeight,72)+"px"};fit();t.addEventListener("input",fit)});
    ov.querySelectorAll("[data-skc]").forEach(t=>{const [ei,ck]=t.dataset.skc.split(":");
      t.oninput=()=>{const e=W().evals[+ei];if(!e)return;const c={...(e.c||{})};if(t.value.trim())c[ck]=t.value;else delete c[ck];if(Object.keys(c).length)e.c=c;else delete e.c;commit()};
      const fit=()=>{t.style.height="auto";t.style.height=Math.max(t.scrollHeight,58)+"px"};fit();t.addEventListener("input",fit)});
    ov.querySelectorAll("[data-skdate]").forEach(i=>i.onchange=()=>{W().evals[+i.dataset.skdate].date=i.value;commit()});
    const dotTap=ev2=>{const btn=ev2.currentTarget;const [ei,k,n]=btn.dataset.skv.split(":");const e=W().evals[+ei];e.v=e.v||{};
      /* un tocco = pieno fino a quel pallino; due tocchi rapidi = fino a quel pallino, ma l'ultimo a metà */
      const i=+n,now=Date.now(),dbl=skTap&&skTap.k===ei+":"+k&&skTap.i===i&&now-skTap.t<450;skTap={k:ei+":"+k,i,t:now};
      const nv=dbl?i-.5:i;if(nv>0)e.v[k]=nv;else delete e.v[k];
      const box=btn.parentElement;if(box)box.outerHTML=skDots(e.v[k],k,ei);commit();popEl(ov.querySelector(`[data-skv="${ei}:${k}:${i}"]`),.75);
      ov.querySelectorAll(`[data-skv^="${ei}:${k}:"]`).forEach(x=>x.onclick=dotTap)};
    ov.querySelectorAll("[data-skv]").forEach(x=>x.onclick=dotTap);
    ov.querySelector("#sk_addev").onclick=()=>{const w=W();w.evals=w.evals||[];const last=w.evals[w.evals.length-1];w.evals.push({date:todayISO,v:last?{...last.v}:{}});commit();red();
      const evs=ov.querySelectorAll(".sk-eval");const l=evs[evs.length-1];if(l)l.scrollIntoView({block:"start",behavior:reducedM()?"auto":"smooth"})};
    ov.querySelectorAll("[data-skdel]").forEach(x=>x.onclick=()=>{if(!x.dataset.c){x.dataset.c=1;x.textContent="Tocca di nuovo per eliminare";return}W().evals.splice(+x.dataset.skdel,1);commit();red()});
    const pb=ov.querySelector("#sk_pdf");pb.onclick=()=>{commit(true);
      /* commenti obbligatori: senza tutti i commenti di tutte le valutazioni il PDF non si crea */
      const miss=[...ov.querySelectorAll("textarea[data-skc]")].filter(t=>!t.value.trim());
      ov.querySelectorAll("textarea[data-skc]").forEach(t=>t.classList.toggle("err",!t.value.trim()&&miss.length>0));
      if(miss.length){toast("Compila i campi obbligatori");miss[0].scrollIntoView({behavior:"smooth",block:"center"});setTimeout(()=>miss[0].focus({preventScroll:true}),350);return}
      openSkPdf(P(),pb,showSaved)};
    ov.querySelectorAll("textarea[data-skc]").forEach(t=>t.addEventListener("input",()=>{if(t.value.trim())t.classList.remove("err")}));showSaved()};
  /* PDF già creato su questo dispositivo: si riapre come le convocazioni pubblicate */
  const showSaved=async()=>{const box=ov.querySelector("#sk_saved"),pb=ov.querySelector("#sk_pdf");if(!box)return;
    const p=P(),m=p&&p.sk&&p.sk.pdf,loc=await LOC.get("sk:"+pid);if(!ov.isConnected)return;
    /* vale la più recente tra la copia condivisa e quella sul dispositivo */
    const at=Math.max(m?m.at:0,loc?loc.at:0);if(!at){box.innerHTML="";return}
    const here=loc&&loc.at===at,by=here?loc.by:m&&m.by,n=here?loc.imgs.length:m.n;
    box.innerHTML=`<button type="button" class="card cv-pub sk-pub" aria-label="Apri il PDF della scheda già creato">
      <span class="cv-pub-t"><small>PDF della scheda</small><b>Creato il ${esc(skWhen(at))}${by?" da "+esc(by):""}</b><span>Tocca per aprirlo · tieni premuto per eliminarlo</span></span>
      <span class="cv-thumb">${here?`<img src="${loc.imgs[0]}" alt="">`:'<span class="spin" aria-hidden="true"></span>'}</span></button>`;
    const b=box.querySelector("button");
    const get=async()=>here?loc:await skFetch(P());
    /* tenendo premuto: elimina il PDF (con conferma) */
    let lp=null,long=false;const cancel=()=>{clearTimeout(lp);lp=null;b.classList.remove("press")};
    b.addEventListener("contextmenu",ev=>ev.preventDefault());
    b.addEventListener("pointerdown",()=>{long=false;b.classList.add("press");lp=setTimeout(()=>{long=true;cancel();if(navigator.vibrate)navigator.vibrate(12);
      sheet(`<h3>Eliminare il PDF della scheda?</h3><p class="ev-sub">Il PDF di ${esc(String(P().name).split(" ")[0])} viene tolto per tutti i mister. Valutazioni, commenti e note restano: puoi ricrearlo quando vuoi.</p>
        <div class="sheet-actions"><span></span><div><button class="btn" id="skd_x">Annulla</button><button class="btn danger" id="skd_ok">Elimina</button></div></div>`,bg=>{bg.style.zIndex=70;
        bg.querySelector("#skd_x").onclick=closeSheet;
        const ok=bg.querySelector("#skd_ok");ok.onclick=async()=>{if(!ok.dataset.c){ok.dataset.c=1;ok.textContent="Tocca di nuovo per eliminare";return}
          ok.disabled=true;const r=await skDelete(P());closeSheet();toast(r?"PDF della scheda eliminato":"Non riesco a eliminarlo ora: serve la connessione");showSaved();
          const pb2=ov.querySelector("#sk_pdf span");if(r&&pb2)pb2.textContent="Crea PDF"}})},550)});
    ["pointerup","pointerleave","pointercancel"].forEach(t=>b.addEventListener(t,cancel));
    b.addEventListener("pointermove",ev=>{if(lp&&(Math.abs(ev.movementX)>6||Math.abs(ev.movementY)>6))cancel()});
    b.onclick=async()=>{if(long){long=false;return}if(b.dataset.busy)return;b.dataset.busy=1;try{const o=await get();if(o)await skZoom(P(),o)}catch(x){console.error(x);toast("Non riesco a scaricare il PDF: serve la connessione")}delete b.dataset.busy};
    if(!here)get().then(o=>{const t=b.querySelector(".cv-thumb");if(o&&t&&ov.isConnected)t.innerHTML=`<img src="${o.imgs[0]}" alt="">`}).catch(()=>{});
    if(pb){const sp=pb.querySelector("span");if(sp)sp.textContent="Crea di nuovo (aggiornato)"}};
  draw();ovIn(ov);
  ov.addEventListener("click",ev=>{if(ev.target===ov)close()});
  const key=ev=>{if(ev.key==="Escape"&&ov.isConnected&&!document.getElementById("sheetbg")){close();document.removeEventListener("keydown",key)}};document.addEventListener("keydown",key)}
/* PDF a più pagine (una immagine JPEG per pagina) */
function pdfFromJpegs(pages){const enc=new TextEncoder(),parts=[],offs=[];let len=0;
  const put=x=>{const b=typeof x==="string"?enc.encode(x):x;parts.push(b);len+=b.length};
  const Wp=595.28,Hp=841.89,n=pages.length;put("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const obj=(i,s)=>{offs[i]=len;put(`${i} 0 obj\n${s}\nendobj\n`)};
  obj(1,"<< /Type /Catalog /Pages 2 0 R >>");
  obj(2,`<< /Type /Pages /Kids [${pages.map((_,k)=>`${3+k*3} 0 R`).join(" ")}] /Count ${n} >>`);
  pages.forEach((pg,k)=>{const o=3+k*3,cs=`q ${Wp} 0 0 ${Hp} 0 0 cm /Im0 Do Q`;
    obj(o,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${Wp} ${Hp}] /Resources << /XObject << /Im0 ${o+2} 0 R >> >> /Contents ${o+1} 0 R >>`);
    obj(o+1,`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
    offs[o+2]=len;put(`${o+2} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pg.w} /Height ${pg.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.jpg.length} >>\nstream\n`);put(pg.jpg);put("\nendstream\nendobj\n")});
  const tot=3+n*3,x=len;put(`xref\n0 ${tot}\n0000000000 65535 f \n`+Array.from({length:tot-1},(_,i)=>String(offs[i+1]).padStart(10,"0")+" 00000 n \n").join(""));
  put(`trailer\n<< /Size ${tot} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`);return new Blob(parts,{type:"application/pdf"})}
async function skCanvases(p){
  try{await Promise.all([...["400","600","700","800"].map(w=>document.fonts.load(`${w} 20px Sora`)),document.fonts.load("700 20px Antonio")])}catch(_){}
  const s=7.88,W=Math.round(210*s),H=Math.round(297*s),M=v=>v*s;
  const F=(w,pt,fam)=>`${w} ${pt*0.3528*s}px ${fam==="d"?"Antonio, 'Arial Narrow', sans-serif":"Sora, system-ui, sans-serif"}`;
  const NAVY="#0f1d5c",BLUE="#2a4bd0",GOLD="#c9a46a",INK="#131a33",MUTE="#6b7491",LINE="#e3e6ef",SOFT="#f3f5fa";
  const f=skFacts(p),sk=f.sk,ev=sk.evals||[],e0=ev[0],e1=ev.length>1?ev[ev.length-1]:null,cur=e1||e0;
  try{await document.fonts.load("800 20px Outfit")}catch(_){}
  const jsvg=jersey(p).replace(/<text[\s\S]*?<\/text>/,"").replace('<svg class="jersey"','<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"');
  const jurl=URL.createObjectURL(new Blob([jsvg],{type:"image/svg+xml"}));
  const [logo,photo,jsy]=await Promise.all([loadImg((S.logos||{})[S.team]||LOGO),p.photo?storeImg("foto",p.photo).then(loadImg).catch(()=>null):Promise.resolve(null),loadImg(jurl)]);URL.revokeObjectURL(jurl);
  const pages=[];let g,y;
  const txt=(t,x,yy,font,col,o={})=>{g.font=font;g.fillStyle=col;g.textAlign=o.al||"left";g.textBaseline=o.bl||"alphabetic";
    if("letterSpacing" in g)g.letterSpacing=o.ls?(o.ls+"px"):"0px";g.fillText(t,x,yy);if("letterSpacing" in g)g.letterSpacing="0px"};
  const wrap=(t,font,maxW)=>{g.font=font;const L=[];String(t||"").split(/\n/).forEach(par=>{let cur="";par.split(/\s+/).filter(Boolean).forEach(w=>{const tr=cur?cur+" "+w:w;if(g.measureText(tr).width>maxW&&cur){L.push(cur);cur=w}else cur=tr});L.push(cur)});return L};
  const rr=(x,yy,w,h,r)=>{g.beginPath();g.roundRect?g.roundRect(x,yy,w,h,r):g.rect(x,yy,w,h)};
  const newPage=(first)=>{const cv=document.createElement("canvas");cv.width=W;cv.height=H;g=cv.getContext("2d");pages.push(cv);
    g.fillStyle="#fff";g.fillRect(0,0,W,H);
    if(first){/* copertina: fascia blu con il nome in grande */
      const hh=M(80),gr=g.createLinearGradient(0,0,W,hh);gr.addColorStop(0,"#2648c9");gr.addColorStop(.6,"#132a7a");gr.addColorStop(1,NAVY);g.fillStyle=gr;g.fillRect(0,0,W,hh);
      g.save();g.globalAlpha=.08;g.fillStyle="#fff";for(let i=0;i<7;i++){g.beginPath();g.moveTo(M(120+i*16),0);g.lineTo(M(150+i*16),0);g.lineTo(M(90+i*16),hh);g.lineTo(M(60+i*16),hh);g.closePath();g.fill()}g.restore();
      g.fillStyle=GOLD;g.fillRect(0,hh,W,M(1.4));
      if(logo){const lh=M(19),lw=lh*logo.width/logo.height;g.drawImage(logo,M(14),M(12),lw,lh)}
      txt(`${(S.team||"").toUpperCase()} · ${(S.categoria||"").toUpperCase()}`,M(14)+M(19)*(logo?logo.width/logo.height:0)+M(5),M(20),F(700,8.5),"#f1d39c",{ls:M(.6)});
      txt("SCHEDA GIOCATORE",M(14)+M(19)*(logo?logo.width/logo.height:0)+M(5),M(29.5),F(700,22,"d"),"#fff",{ls:M(.3)});
      txt("STAGIONE",M(196),M(17),F(700,7.5),"#f1d39c",{al:"right",ls:M(.6)});txt(S.stagione||"",M(196),M(27),F(700,19,"d"),"#fff",{al:"right"});
      /* maglietta come nella Rosa (rossa per i portieri), con il numero */
      if(jsy){const js=M(38),jx=M(16),jy=M(36);
        /* bagliore sottile che segue il contorno della maglia */
        g.save();g.shadowColor="rgba(255,255,255,.95)";g.shadowBlur=M(1.6);for(let i=0;i<3;i++)g.drawImage(jsy,jx,jy,js,js);g.restore();g.drawImage(jsy,jx,jy,js,js);
        const gk=p.role==="Portiere",n=String(p.num||"");g.font=`800 ${js*(n.length>1?.36:.42)}px Outfit, system-ui, sans-serif`;g.textAlign="center";g.textBaseline="middle";
        g.lineJoin="round";g.lineWidth=js*.032;g.strokeStyle=gk?"#5c0d09":"#0b1650";g.strokeText(n,jx+js*.5,jy+js*.565);g.fillStyle="#fff";g.fillText(n,jx+js*.5,jy+js*.565)}
      /* foto del ragazzo, se c'è, in un cerchio a destra */
      if(photo){const cx=M(170),cy=M(55),r=M(15);g.save();g.beginPath();g.arc(cx,cy,r+M(1),0,7);g.fillStyle="#fff";g.fill();g.beginPath();g.arc(cx,cy,r,0,7);g.clip();
        const k=Math.max(2*r/photo.width,2*r/photo.height);g.drawImage(photo,cx-photo.width*k/2,cy-photo.height*k/2,photo.width*k,photo.height*k);g.restore()}
      txt(f.first,M(60),M(50),F(400,20),"#fff");txt(f.last.toUpperCase(),M(60),M(62),F(800,24),"#fff");
      g.font=F(700,9);const pill=`#${p.num} · ${f.main}`,pw=g.measureText(pill).width+M(8);rr(M(60),M(66.5),pw,M(7.5),M(3.75));g.fillStyle="rgba(255,255,255,.16)";g.fill();txt(pill,M(64),M(71.8),F(700,9),"#fff");
      if(!photo)txt(String(p.num||""),M(198),M(76),F(700,62,"d"),"rgba(255,255,255,.10)",{al:"right"});
      y=M(91)}
    else{g.fillStyle=NAVY;g.fillRect(0,0,W,M(14));g.fillStyle=GOLD;g.fillRect(0,M(14),W,M(.8));
      txt(`SCHEDA GIOCATORE · ${p.name.toUpperCase()}`,M(14),M(9.2),F(700,8.5),"#fff",{ls:M(.5)});txt(S.stagione||"",M(196),M(9.2),F(700,8.5),"#f1d39c",{al:"right"});y=M(26)}};
  const need=h=>{if(y+h>H-M(18))newPage(false)};
  const title=(t,sub,x0,noAdv)=>{if(x0==null)need(M(16));const x=M(x0==null?14:x0);g.fillStyle=BLUE;rr(x,y-M(5),M(1.6),M(7),M(.8));g.fill();txt(t.toUpperCase(),x+M(4.5),y+M(1),F(800,11.5),INK,{ls:M(.25)});if(sub)txt(sub,M(196),y+M(1),F(500,7.5),MUTE,{al:"right"});if(!noAdv)y+=M(9)};
  newPage(true);
  /* indicatori */
  const stat=(x,w,lab,big,small,pct,col)=>{rr(M(x),y,M(w),M(27),M(4));g.fillStyle=SOFT;g.fill();
    txt(lab.toUpperCase(),M(x+5),y+M(7.5),F(700,7),MUTE,{ls:M(.35)});txt(big,M(x+5),y+M(19.5),F(800,20),col||INK);if(small){g.font=F(800,20);const bw=g.measureText(big).width;txt(small,M(x+5)+bw+M(1.5),y+M(19.5),F(600,10),MUTE)}
    if(pct!=null){const cx=M(x+w-9.5),cy=y+M(17),r=M(5.6);g.lineWidth=M(2.2);g.strokeStyle=LINE;g.beginPath();g.arc(cx,cy,r,0,7);g.stroke();g.strokeStyle=col||BLUE;g.lineCap="round";g.beginPath();g.arc(cx,cy,r,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.min(1,pct));g.stroke();g.lineCap="butt";txt(Math.round(pct*100)+"%",cx,cy+M(.3),F(800,5.4),INK,{al:"center",bl:"middle"})}};
  const rc=v=>v==null?MUTE:v<=3?"#2f9e5a":v<=5?"#c99a1e":v<=7?"#e07a1f":"#d0412f";
  title("Presenze e carico");
  stat(14,43,"Convocazioni",f.c.tot?String(f.c.yes):"—",f.c.tot?`/ ${f.c.tot}`:"",f.c.tot?f.c.yes/f.c.tot:null,BLUE);
  stat(60,43,"Allenamenti",f.a.tot?String(f.a.pres):"—",f.a.tot?`/ ${f.a.tot}`:"",f.a.tot?f.a.pres/f.a.tot:null,"#2f9e5a");
  stat(106,43,"RPE medio",f.a.rpe==null?"—":f.a.rpe.toFixed(1),"",null,rc(f.a.rpe));
  stat(152,44,"RPE squadra",f.tr==null?"—":f.tr.toFixed(1),"",null,rc(f.tr));
  y+=M(35);
  /* dati anagrafici in griglia */
  title("Dati anagrafici");
  const cells=[["Nome",f.first||"—"],["Cognome",f.last||"—"],["Data di nascita",skDate(sk.birth)],["Ruolo principale",f.main],["Ruoli alternativi",f.alt],["Piede preferito",sk.foot||"—"]];
  cells.forEach(([l,v],i)=>{const cx=M(14+(i%3)*61),cy=y+Math.floor(i/3)*M(17);txt(l.toUpperCase(),cx,cy,F(700,6.8),MUTE,{ls:M(.35)});
    const L=wrap(v,F(600,10.5),M(56));txt(L[0]+(L.length>1?"…":""),cx,cy+M(6.5),F(600,10.5),INK);g.fillStyle=LINE;g.fillRect(cx,cy+M(10),M(56),M(.3))});
  y+=M(33);
  /* valutazioni: radar + dettaglio per area */
  const avg=(e,items)=>{if(!e)return null;const v=items.map(([k])=>+(e.v||{})[k]||0).filter(x=>x>0);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null};
  if(cur){
    need(M(100));y+=M(4);title("Valutazione tecnica",e1?`${skDate(e0.date)} → ${skDate(e1.date)} · ${skMonths(e0.date,e1.date)} mesi`:`al ${skDate(e0.date)}`);
    need(M(84));const top=y;
    /* radar delle 15 voci */
    const all=SK_CATS.flatMap(([,it])=>it),cx=M(58),cy=top+M(37),R=M(28),N=all.length,ang=i=>-Math.PI/2+i*2*Math.PI/N;
    g.strokeStyle=LINE;g.lineWidth=M(.3);for(let l=1;l<=5;l++){g.beginPath();all.forEach((_,i)=>{const a=ang(i),rr2=R*l/5;g[i?"lineTo":"moveTo"](cx+Math.cos(a)*rr2,cy+Math.sin(a)*rr2)});g.closePath();g.stroke()}
    all.forEach((_,i)=>{const a=ang(i);g.beginPath();g.moveTo(cx,cy);g.lineTo(cx+Math.cos(a)*R,cy+Math.sin(a)*R);g.stroke()});
    const poly=(e,fill,stroke,dash)=>{g.beginPath();all.forEach(([k],i)=>{const a=ang(i),v=(+(e.v||{})[k]||0)/5*R;g[i?"lineTo":"moveTo"](cx+Math.cos(a)*v,cy+Math.sin(a)*v)});g.closePath();g.fillStyle=fill;g.fill();g.setLineDash(dash||[]);g.strokeStyle=stroke;g.lineWidth=M(.9);g.lineJoin="round";g.stroke();g.setLineDash([])};
    if(e1)poly(e0,"rgba(240,138,36,.16)","#f08a24",[M(1.4),M(1)]);poly(cur,"rgba(42,75,208,.24)",BLUE);
    all.forEach(([,l],i)=>{const a=ang(i),lx=cx+Math.cos(a)*(R+M(4)),ly=cy+Math.sin(a)*(R+M(4));txt(l,lx,ly,F(500,5.6),MUTE,{al:Math.abs(Math.cos(a))<.2?"center":Math.cos(a)>0?"left":"right",bl:"middle"})});
    /* medie per area */
    SK_CATS.forEach(([t,items],k)=>{const x=M(112),yy=top+M(4)+k*M(24),a1=avg(cur,items),a0=e1?avg(e0,items):null;rr(x,yy,M(84),M(21),M(4));g.fillStyle=SOFT;g.fill();
      txt(t.toUpperCase(),x+M(5),yy+M(7.5),F(700,7),MUTE,{ls:M(.35)});txt(skLevel(a1),x+M(5),yy+M(17),F(800,11),INK);
      g.fillStyle=LINE;rr(x+M(44),yy+M(13.4),M(34),M(2.6),M(1.3));g.fill();if(a1!=null){g.fillStyle=BLUE;rr(x+M(44),yy+M(13.4),M(34)*a1/5,M(2.6),M(1.3));g.fill()}
      if(a0!=null&&a1!=null){const d=a1-a0;const w2=skTrend(d),s2=(w2==="In crescita"?"▲ ":w2==="In calo"?"▼ ":"")+w2.toLowerCase();txt(s2,x+M(79),yy+M(8),F(700,7),w2==="In crescita"?"#2f9e5a":w2==="In calo"?"#d0412f":MUTE,{al:"right"})}});
    if(e1){const ly=top+M(77);g.fillStyle=BLUE;g.fillRect(M(30),ly-M(2),M(5),M(2));txt(`Attuale (${skDate(e1.date)})`,M(37),ly,F(500,6.5),MUTE);g.strokeStyle="#f08a24";g.setLineDash([M(1.4),M(1)]);g.lineWidth=M(.9);g.beginPath();g.moveTo(M(76),ly-M(1));g.lineTo(M(81),ly-M(1));g.stroke();g.setLineDash([]);txt(`Prima (${skDate(e0.date)})`,M(83),ly,F(500,6.5),MUTE)}
    y=top+M(84);
    const ACOL=[BLUE,"#f08a24","#1f9d6b"];
    /* ogni valutazione: per ogni area i pallini e sotto, ben in vista, il commento a parole; niente medie in numeri */
    ev.forEach((e,ri)=>{const n=ri+1,cw=M(58);
      const com=SK_CATS.map((_,k)=>{const tx=String((e.c||{})[SK_CK[k]]||"").trim();return tx?wrap(tx,F(500,7.8),cw-M(13)):[]});
      const cl=Math.max(0,...com.map(L=>L.length)),ch=cl?M(6.5)+cl*M(4.2):0,bh=cl?M(50)+ch+M(3):M(52);need(bh+M(12));
      title(`${n}ª valutazione${n===ev.length?" · attuale":""}`,`al ${skDate(e.date)}`);const t2=y;
      SK_CATS.forEach(([t,items],k)=>{const x=M(14+k*61.5),w=cw,a=avg(e,items);rr(x,t2,w,bh,M(4));g.strokeStyle=n===ev.length?"rgba(42,75,208,.45)":LINE;g.lineWidth=M(.4);g.stroke();
        txt(t.toUpperCase(),x+M(4),t2+M(7.5),F(800,7.5),INK,{ls:M(.3)});txt(skLevel(a),x+w-M(4),t2+M(7.6),F(700,6.4),ACOL[k],{al:"right"});
        g.fillStyle=GOLD;g.fillRect(x+M(4),t2+M(9.8),w-M(8),M(.5));
        const d0=t2;
        items.forEach(([key,l],i)=>{const yy=d0+M(16.5)+i*M(7.2),v=+(e.v||{})[key]||0;txt(l,x+M(4),yy,F(500,6.6),MUTE);
          for(let d=1;d<=5;d++){const dx=x+w-M(4)-(5-d)*M(4.1)-M(1.6),dy=yy-M(1.6),r=M(1.55);g.beginPath();g.arc(dx,dy,r,0,7);
            if(v>=d){g.fillStyle=BLUE;g.fill()}else if(v>=d-.5){g.save();g.clip();g.fillStyle=BLUE;g.fillRect(dx-r,dy-r,r,2*r);g.restore();g.beginPath();g.arc(dx,dy,r,0,7);g.strokeStyle=BLUE;g.lineWidth=M(.35);g.stroke()}
            else{g.strokeStyle="#c6cbe0";g.lineWidth=M(.35);g.stroke()}}});
        if(cl){const by=t2+M(50);rr(x+M(3),by,w-M(6),ch,M(3));g.fillStyle=n===ev.length?"#eef2ff":SOFT;g.fill();g.fillStyle=ACOL[k];rr(x+M(3),by,M(1.2),ch,M(.6));g.fill();
          if(com[k].length)com[k].forEach((l,i)=>txt(l,x+M(6.5),by+M(5.6)+i*M(4.2),F(500,7.8),INK));else txt("—",x+M(6.5),by+M(6),F(500,8),MUTE)}});
      y=t2+bh+M(7)});
    /* andamento delle tre aree, sotto le valutazioni (se non ci sta, passa alla pagina dopo) */
    if(ev.length>1){title("Andamento per area",`${ev.length} valutazioni`);need(M(48));const t3=y,cx0=M(26),cw=M(160),ch=M(30),cy0=t3+M(2);
      g.strokeStyle=LINE;g.lineWidth=M(.3);for(let l=1;l<=5;l++){const yy=cy0+ch-(l-1)/4*ch;g.beginPath();g.moveTo(cx0,yy);g.lineTo(cx0+cw,yy);g.stroke();if(l%2)txt(["Da sviluppare","","Nella media","","Eccellente"][l-1],cx0-M(2),yy,F(600,5.8),MUTE,{al:"right",bl:"middle"})}
      const X=i=>cx0+(ev.length===1?cw/2:i*cw/(ev.length-1));
      ev.forEach((e,i)=>txt(skDate(e.date),X(i),cy0+ch+M(5),F(600,6.3),MUTE,{al:i===0?"left":i===ev.length-1?"right":"center"}));
      SK_CATS.forEach(([t,items],k)=>{const pts=ev.map((e,i)=>[X(i),avg(e,items)]).filter(p2=>p2[1]!=null);g.strokeStyle=ACOL[k];g.lineWidth=M(.9);g.lineJoin="round";g.beginPath();
        pts.forEach(([x,v],i)=>{const yy=cy0+ch-(v-1)/4*ch;g[i?"lineTo":"moveTo"](x,yy)});g.stroke();
        pts.forEach(([x,v])=>{const yy=cy0+ch-(v-1)/4*ch;g.beginPath();g.arc(x,yy,M(1.4),0,7);g.fillStyle="#fff";g.fill();g.lineWidth=M(.7);g.stroke()})});
      SK_CATS.forEach(([t],k)=>{const lx=M(26+k*45);g.fillStyle=ACOL[k];rr(lx,cy0+ch+M(9),M(6),M(2.2),M(1.1));g.fill();txt(t,lx+M(8),cy0+ch+M(10.8),F(600,7),INK)});
      y=cy0+ch+M(20)}
    /* ogni valutazione nella sua scheda completa, dalla meno recente alla più recente */
  }else{title("Valutazione tecnica");txt("Nessuna valutazione inserita.",M(14),y+M(4),F(500,9),MUTE);y+=M(14)}
  /* note in due colonne, dopo tutte le valutazioni */
  [[SK_NOTES[0],SK_NOTES[1]],[SK_NOTES[2],SK_NOTES[3]]].forEach(pair=>{const Ls=pair.map(([k])=>{const tx=String(sk[k]||"").trim()||"—";return {k,tx,L:wrap(tx,F(400,9),M(80))}});
    const h=M(10)+Math.max(...Ls.map(o=>o.L.length))*M(5);need(h+M(18));
    pair.forEach(([k,t],j)=>title(t,null,14+j*92,true));y+=M(9);
    Ls.forEach((o,j)=>{const x=M(14+j*92);rr(x,y-M(2),M(90),h,M(4));g.fillStyle=o.k==="health"?"#fff6f3":SOFT;g.fill();
      o.L.forEach((l,i)=>txt(l,x+M(5),y+M(5)+i*M(5),F(400,9),o.tx==="—"?MUTE:INK))});y+=h+M(9)});
  /* piè di pagina con numero */
  const staff=(S.staff||[]).join(" · ");
  pages.forEach((cv,i)=>{g=cv.getContext("2d");g.fillStyle=LINE;g.fillRect(M(14),H-M(13),M(182),M(.3));
    txt(`${S.team||""}${staff?" · "+(S.staff.length>1?"Allenatori: ":"Allenatore: ")+staff:""}`,M(14),H-M(7.5),F(500,6.5),MUTE);
    const d=new Date();txt(`Aggiornata al ${d.getDate()} ${MESI[d.getMonth()]} ${d.getFullYear()} · pagina ${i+1} di ${pages.length}`,M(196),H-M(7.5),F(500,6.5),MUTE,{al:"right"})});
  return pages}
async function skPdf(p){const cvs=await skCanvases(p),pages=[];
  for(const cv of cvs){const b=await new Promise(r=>cv.toBlob(r,"image/jpeg",.9));pages.push({jpg:new Uint8Array(await b.arrayBuffer()),w:cv.width,h:cv.height})}
  return {cvs,pdf:pdfFromJpegs(pages),name:"Scheda-"+String(p.name||"giocatore").replace(/[^\wÀ-ÿ]+/g,"-").replace(/^-|-$/g,"")+".pdf"}}
/* PDF della scheda: copia veloce sul dispositivo + copia condivisa per i mister dell'annata
   (cartella privata "schede": la leggono solo i mister, mai le famiglie; nessuna notifica) */
const LOC={_db:null,db(){if(this._db)return this._db;this._db=new Promise((ok,ko)=>{try{const r=indexedDB.open("ab-local",1);r.onupgradeneeded=()=>r.result.createObjectStore("files");r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)}catch(x){ko(x)}});this._db.catch(()=>this._db=null);return this._db},
  async get(k){try{const d=await this.db();return await new Promise(ok=>{const q=d.transaction("files").objectStore("files").get(k);q.onsuccess=()=>ok(q.result||null);q.onerror=()=>ok(null)})}catch(_){return null}},
  async put(k,v){try{const d=await this.db();await new Promise((ok,ko)=>{const t=d.transaction("files","readwrite");t.objectStore("files").put(v,k);t.oncomplete=ok;t.onerror=()=>ko(t.error)});return true}catch(_){return false}},
  async del(k){try{const d=await this.db();await new Promise(ok=>{const t=d.transaction("files","readwrite");t.objectStore("files").delete(k);t.oncomplete=ok;t.onerror=ok})}catch(_){}}};
const skWhen=at=>{const d=new Date(at);return `${d.getDate()} ${MESI[d.getMonth()].toLowerCase()} alle ${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`};
const SK_BUCKET="schede";
async function skUpload(p,o,blobs){if(!SB||!navigator.onLine)return false;
  try{const base=`${p.id}/${o.at}`,st=SB.storage.from(SK_BUCKET);
    let r=await st.upload(`${base}/scheda.pdf`,o.pdf,{contentType:"application/pdf",upsert:true});if(r.error)throw r.error;
    for(let i=0;i<blobs.length;i++){r=await st.upload(`${base}/p${i+1}.jpg`,blobs[i],{contentType:"image/jpeg",upsert:true});if(r.error)throw r.error}
    const old=p.sk&&p.sk.pdf;
    if(!p.sk)p.sk={};p.sk.pdf={at:o.at,n:blobs.length,by:ABD_ME?ABD_ME.first:""};dirty=true;autosave();
    if(old&&old.at!==o.at){const ob=`${p.id}/${old.at}`;st.remove([`${ob}/scheda.pdf`,...Array.from({length:old.n||0},(_,i)=>`${ob}/p${i+1}.jpg`)]).catch(()=>{})}
    return true}catch(x){console.error(x);return false}}
/* elimina il PDF della scheda: copia condivisa (per tutti i mister) e copia sul dispositivo */
async function skDelete(p){const m=p.sk&&p.sk.pdf;
  if(m&&SB){const b=`${p.id}/${m.at}`;try{const r=await SB.storage.from(SK_BUCKET).remove([`${b}/scheda.pdf`,...Array.from({length:m.n||0},(_,i)=>`${b}/p${i+1}.jpg`)]);if(r&&r.error)throw r.error}catch(x){console.error(x);if(navigator.onLine===false)return false}}
  if(p.sk)delete p.sk.pdf;await LOC.del("sk:"+p.id);dirty=true;autosave();return true}
/* scarica la copia condivisa (se sul dispositivo non c'è o è più vecchia) e la tiene anche qui */
async function skFetch(p){const m=p.sk&&p.sk.pdf;if(!m||!SB)return null;const loc=await LOC.get("sk:"+p.id);if(loc&&loc.at===m.at)return loc;
  const st=SB.storage.from(SK_BUCKET),base=`${p.id}/${m.at}`;
  const toURL=b=>new Promise(ok=>{const fr=new FileReader();fr.onload=()=>ok(fr.result);fr.readAsDataURL(b)});
  const pdf=await st.download(`${base}/scheda.pdf`);if(pdf.error||!pdf.data)throw pdf.error||new Error("vuoto");
  const imgs=[];for(let i=1;i<=(m.n||1);i++){const r=await st.download(`${base}/p${i}.jpg`);if(r.error||!r.data)throw r.error||new Error("vuoto");imgs.push(await toURL(r.data))}
  const o={pdf:pdf.data,name:`Scheda ${p.name}.pdf`,at:m.at,imgs,by:m.by};await LOC.put("sk:"+p.id,o);return o}
/* tutte le pagine una sotto l'altra in un'unica immagine, da aprire nel visore come le convocazioni */
async function skStitch(o){if(o._st)return o._st;const ims=await Promise.all(o.imgs.map(u=>loadImg(u)));const W=1100,gap=24;
  const hs=ims.map(im=>Math.round(im.height*W/im.width)),cv=document.createElement("canvas");cv.width=W;cv.height=hs.reduce((a,b)=>a+b,0)+gap*(ims.length-1);
  const g=cv.getContext("2d");g.fillStyle="#3a4058";g.fillRect(0,0,cv.width,cv.height);let y=0;ims.forEach((im,i)=>{g.drawImage(im,0,y,W,hs[i]);y+=hs[i]+gap});
  o._st=cv.toDataURL("image/jpeg",.85);return o._st}
function skShare(o){const file=new File([o.pdf],o.name,{type:"application/pdf"});
  if(navigator.canShare&&navigator.canShare({files:[file]})){navigator.share({files:[file],title:o.name.replace(/\.pdf$/,"")}).catch(()=>{});return}
  const a=document.createElement("a"),u=URL.createObjectURL(o.pdf);a.href=u;a.download=o.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
async function skZoom(p,o){const src=await skStitch(o);const can=!!(navigator.canShare&&navigator.canShare({files:[new File([o.pdf],o.name,{type:"application/pdf"})]}));
  openZoom(src,"Scheda di "+p.name,{label:can?"Condividi":"Scarica",run:()=>skShare(o)})}
function skShowPdf(p,o){const file=new File([o.pdf],o.name,{type:"application/pdf"}),canShare=!!(navigator.canShare&&navigator.canShare({files:[file]}));
  sheet(`<h3>Scheda di ${esc(String(p.name).split(" ")[0])}</h3><p class="ev-sub">${o.imgs.length} ${o.imgs.length>1?"pagine":"pagina"} · creata il ${esc(skWhen(o.at))}${o.by?" da "+esc(o.by):""} · ${o.shared===false?"salvata solo su questo dispositivo":"la vedono solo i mister dell'annata"}, nessuna notifica.</p>
    <div class="skp-pages">${o.imgs.map((u,i)=>`<img class="cvp-img" src="${u}" alt="Pagina ${i+1} della scheda">`).join("")}</div>
    <div class="sheet-actions"><span></span><div><button class="btn" id="skp_x">Chiudi</button><button class="btn primary" id="skp_go">${canShare?"Condividi":"Scarica"}</button></div></div>`,bg=>{bg.style.zIndex=60;
    bg.querySelector("#skp_x").onclick=closeSheet;
    bg.querySelector("#skp_go").onclick=()=>{if(canShare){navigator.share({files:[file],title:o.name.replace(/\.pdf$/,"")}).catch(()=>{});return}
      const a=document.createElement("a"),u=URL.createObjectURL(o.pdf);a.href=u;a.download=o.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}})}
function openSkPdf(p,btn,after){
  if(btn){btn.disabled=true;btn.dataset.l=btn.innerHTML;btn.textContent="Creo il PDF…"}
  skPdf(p).then(async({cvs,pdf,name})=>{
    const o={pdf,name,at:Date.now(),imgs:cvs.map(c=>c.toDataURL("image/jpeg",.7)),by:ABD_ME?ABD_ME.first:""};
    if(btn)btn.textContent="Salvo sul giocatore…";
    const blobs=await Promise.all(cvs.map(c=>new Promise(r=>c.toBlob(r,"image/jpeg",.8))));
    o.shared=await skUpload(p,o,blobs);
    await LOC.put("sk:"+p.id,o);if(btn){btn.disabled=false;btn.innerHTML=btn.dataset.l}if(after)after();skShowPdf(p,o);
    if(!o.shared)toast("Salvata solo su questo dispositivo: per condividerla con gli altri mister serve la connessione e la cartella «schede» su Supabase")
  }).catch(err=>{console.error(err);if(btn){btn.disabled=false;btn.innerHTML=btn.dataset.l}toast("Non sono riuscito a creare il PDF")})}
/* apertura del resoconto di un giocatore: il riquadro si rivela dall'alto e le schede sotto scivolano (solo transform, niente ricalcolo a ogni fotogramma) */
let plAnim=false;
function plToggle(w,open){const rm=reducedM()||!document.body.animate;
  const others=[...document.querySelectorAll(".plw.open")].filter(x=>x!==w);
  const flip=(change,after)=>{const all=[...document.querySelectorAll(".plw,.role-group>h3,.staff")],top0=new Map(all.map(el=>[el,el.getBoundingClientRect().top]));
    change();if(rm){after&&after();return}
    all.forEach(el=>{const dy=top0.get(el)-el.getBoundingClientRect().top;if(Math.abs(dy)>.5)el.animate([{transform:`translateY(${dy}px)`},{transform:"none"}],{duration:420,easing:"cubic-bezier(.22,1,.36,1)"})});after&&after()};
  const setOpen=(x,v)=>{x.classList.toggle("open",v);const c=x.querySelector(".pl");if(c)c.setAttribute("aria-expanded",String(v))};
  const reveal=x=>{const inn=x.querySelector(".pl-rep");if(!inn||rm)return;
    inn.animate([{clipPath:"inset(0 0 100% 0 round 0 0 22px 22px)",opacity:.4},{clipPath:"inset(0 0 0% 0 round 0 0 22px 22px)",opacity:1}],{duration:440,easing:"cubic-bezier(.22,1,.36,1)"});
    inn.querySelectorAll(".rep-head,.rep-att>div,.rg-list>div,.sk-btn").forEach((el,i)=>el.animate([{opacity:0,transform:"translateY(8px)"},{opacity:1,transform:"none"}],{duration:360,delay:90+Math.min(i,10)*40,easing:"cubic-bezier(.22,1,.36,1)",fill:"backwards"}));
    const gb=inn.querySelector(".rg-h b");if(gb){const n=parseInt(gb.textContent)||0;if(n>0){const t0=performance.now(),st=t=>{const p=Math.min(1,(t-t0)/600);gb.textContent=Math.round(n*(1-Math.pow(1-p,3)));if(p<1)requestAnimationFrame(st)};gb.textContent="0";requestAnimationFrame(st)}}};
  const hide=(x,done)=>{const inn=x.querySelector(".pl-rep");if(!inn||rm){done();return}
    const an=inn.animate([{clipPath:"inset(0 0 0% 0 round 0 0 22px 22px)",opacity:1},{clipPath:"inset(0 0 100% 0 round 0 0 22px 22px)",opacity:.3}],{duration:200,easing:"ease-in",fill:"forwards"});an.onfinish=()=>{done();an.cancel()}};
  if(plAnim)return;plAnim=true;setTimeout(()=>plAnim=false,rm?0:260);
  if(open){if(others.length){others.forEach(x=>hide(x,()=>{}));setTimeout(()=>flip(()=>{others.forEach(x=>setOpen(x,false));setOpen(w,true)},()=>reveal(w)),rm?0:190)}
    else flip(()=>setOpen(w,true),()=>reveal(w))}
  else hide(w,()=>flip(()=>setOpen(w,false)))}
/* schermo largo: a destra l'elenco delle schede giocatore (solo mister); aprendo un giocatore l'elenco scende in basso */
function rosaSide(){if(!canEdit||FAM||!S.players.length)return "";
  const ord=ROLES.flatMap(r=>S.players.filter(p=>p.role===r).sort((a,b)=>a.num-b.num));
  const st=p=>{const sk=p.sk||{},m=sk.pdf,n=(sk.evals||[]).length;
    return m?`PDF del ${skWhen(m.at).replace(/ alle.*/,"")}${m.by?" · "+esc(m.by):""}`:n?`${n} ${n>1?"valutazioni":"valutazione"} · PDF da creare`:"Da compilare"};
  return `<aside class="rsk" aria-label="Schede giocatore"><h4>Schede giocatore <span>${ord.length}</span></h4><div class="rsk-list">${rskRows()}</div></aside>`}
function rskRows(){const ord=ROLES.flatMap(r=>S.players.filter(p=>p.role===r).sort((a,b)=>a.num-b.num));
  const st=p=>{const sk=p.sk||{},m=sk.pdf,n=(sk.evals||[]).length;
    return m?`PDF del ${skWhen(m.at).replace(/ alle.*/,"")}${m.by?" · "+esc(m.by):""}`:n?`${n} ${n>1?"valutazioni":"valutazione"} · PDF da creare`:"Da compilare"};
  return ord.map(p=>`<button type="button" class="rsk-row" data-rsk="${esc(p.id)}" style="--rc:${RCOL[p.role]}">${jersey(p)}<span><b>${nameHTML(p.name)}</b><small class="${p.sk&&p.sk.pdf?"ok":""}">${st(p)}</small></span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`).join("")}
/* in verticale: l'elenco delle schede si apre con il tasto in Rosa */
function openRskSheet(){sheet(`<h3>Schede giocatore</h3><p class="ev-sub">Tocca un giocatore per aprire la sua scheda.</p><div class="rsk-list rsk-sheet">${rskRows()}</div>
  <div class="sheet-actions"><span></span><div><button class="btn" id="rsk_x">Chiudi</button></div></div>`,bg=>{bg.querySelector("#rsk_x").onclick=closeSheet;
  bg.querySelectorAll("[data-rsk]").forEach(b=>b.onclick=()=>{closeSheet();openScheda(b.dataset.rsk)})})}
/* sposta l'elenco sotto il resoconto aperto (o lo riporta in alto) */
function rskPlace(){const a=document.querySelector(".rsk");if(!a||getComputedStyle(a).position!=="fixed")return;
  const d=document.querySelector("main.ros3 .plw.open .pl-det"),top=hdrB()+16;
  a.style.top=(d?top+Math.round(d.getBoundingClientRect().height)+14:top)+"px";a.classList.toggle("low",!!d)}
function vRosa(){
  const g=goalsMap();
  const groups=ROLES.map(r=>({r,ps:S.players.filter(p=>p.role===r).sort((a,b)=>a.num-b.num)})).filter(x=>x.ps.length);
  const topG=Math.max(0,...Object.values(g));
  const BALL='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7.5l3.8 2.8-1.4 4.5H9.6l-1.4-4.5z" fill="currentColor"/></svg>';
  const STAR='<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>';
  const byMatch=id=>S.events.filter(e=>e.type==="partita"&&(e.scorers||{})[id]>0).sort((a,b)=>a.date.localeCompare(b.date));
  const BIN='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
  const PEN='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/></svg>';
  /* famiglie, schermo largo: il proprio ragazzo è aperto di default e resta aperto quando non c'è nessun altro selezionato */
  const myKid=FAM&&WIDE()&&CUR_F&&S.players.some(x=>x.id===CUR_F.pid)?CUR_F.pid:null;
  const item=p=>{const ms=byMatch(p.id);const open=plOpen===p.id||(!plOpen&&myKid===p.id);
    return `<div class="plw ${open?"open":""}" data-plw="${p.id}">
      ${canEdit?`<div class="pl-acts"><button class="pl-act" data-edit-pl="${p.id}" aria-label="Modifica ${esc(p.name)}" tabindex="-1">${PEN}<span>Modifica</span></button><button class="pl-act del" data-del-pl="${p.id}" aria-label="Elimina ${esc(p.name)}" tabindex="-1">${BIN}<span>Elimina</span></button></div>`:""}
      <div class="card pl r-${ROLEKEY[p.role]||"cen"}" data-pl="${p.id}" role="button" tabindex="0" aria-expanded="${open}">
        <span class="pl-wm" aria-hidden="true">${esc(p.num)}</span>
        ${jersey(p)}<div><div class="pl-name">${nameHTML(p.name)}</div>${rolesHTML(p)}</div>${g[p.id]?`<span class="goalb ${g[p.id]===topG?"top":""}" title="Gol segnati">${g[p.id]===topG?STAR:BALL}<b>${g[p.id]}</b></span>`:""}
      </div>
      <div class="pl-det"><div class="pl-det-in"><div class="card pl-rep" style="--rc:${RCOL[p.role]}">
        <div class="rep-top">${jersey(p)}<div><small>${esc(p.role)}</small><b class="pl-name">${nameHTML(p.name)}</b></div></div>
        <div class="rep-head">${photoBox(p,"rep-ph")}<div class="rep-pos"><small>Posizioni in campo ${canEdit?`<button class="rep-ed" data-edit-pl="${p.id}">Modifica</button>`:""}</small><div class="pchips">${posChips(p)}</div>
            ${(p.pos2||[]).length?'<span class="pleg"><i></i>principale <i class="d"></i>alternativa</span>':""}</div></div>
        ${canEdit&&!FAM?`<button type="button" class="btn primary sk-btn" data-sk="${p.id}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/></svg><span>Scheda giocatore</span></button>`:""}
        ${(()=>{if(FAM)return "";const a=playerAtt(p.id);return a.tot?`<div class="rep-att"><div><small>Presenze allenamenti</small><b>${a.pres}<i>/${a.tot}</i> <em>${Math.round(a.pres/a.tot*100)}%</em></b></div><div><small>RPE medio</small><b style="color:${RPEC(a.rpe==null?null:Math.round(a.rpe))}">${a.rpe==null?"–":a.rpe.toFixed(1)}</b></div></div>`:""})()}
        ${FAM&&!FAM_STATS?"":`<div class="rep-goals"><div class="rg-h"><small>Gol stagione</small><b>${g[p.id]||0}</b></div>
          ${ms.length?`<div class="rg-list">${ms.map(e=>{const d=pd(e.date);return `<div><span>${crestImg(e.opponent,false,"sm")}vs ${esc(e.opponent)}</span><span class="rg-d">${d.getDate()} ${MESI[d.getMonth()].slice(0,3)}</span><b>${e.scorers[p.id]}</b></div>`}).join("")}</div>`:'<div class="ev-sub">Ancora nessun gol in partita.</div>'}
        </div>`}
      </div></div></div>
    </div>`};
  return `<section><h2>Rosa · ${S.players.length} giocatori ${canEdit?'<button class="btn small primary addbtn" data-add="player">+ Giocatore</button>':""}</h2>
  ${S.players.length?`<div class="rsum">${ROLES.map(r=>{const n=S.players.filter(p=>p.role===r).length;return `<button class="rsum-t" style="--c:${RCOL[r]}" data-jump="${r}"><b>${n}</b><span>${PLUR[r]}</span></button>`}).join("")}</div>`:""}
  ${canEdit&&S.players.length?'<p class="ev-sub rhint">Tocca un giocatore per il resoconto, trascinalo verso sinistra per modificarlo.</p>':""}
  ${canEdit&&!FAM&&S.players.length?`<button type="button" class="card rsk-open" id="rskOpen"><span class="rsk-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg></span><span><b>Schede giocatore</b><small>${S.players.filter(p=>p.sk&&p.sk.pdf).length} PDF creati su ${S.players.length}</small></span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`:""}
  <div class="role-group">${groups.map(x=>`<h3 id="rg-${ROLEKEY[x.r]}" style="--rc:${RCOL[x.r]}"><span>${PLUR[x.r]}</span><em>${x.ps.length}</em></h3>
    <div class="players">${x.ps.map(item).join("")}</div>`).join("")}
  ${!S.players.length?'<div class="card empty">Nessun giocatore. Tocca + Giocatore per aggiungerne uno.</div>':""}
  ${(S.staff||[]).length?`<h3 style="--rc:var(--pitch)"><span>Mister</span><em>${S.staff.length}</em></h3>
    <div class="staff">${S.staff.map(n=>{const own=isOwnerAcc();return `<${own?`button type="button" data-staffph="${esc(n)}"`:"div"} class="st-row">${photoBox({photo:staffPhoto(n)},"st-ph")}<span class="pl-name">${nameHTML(n)}<small>Mister</small></span>${own?'<span class="st-edit">Foto</span>':""}</${own?"button":"div"}>`}).join("")}</div>`:""}</div></section>`;
}
function bindRosa(){
  if(tab!=="rosa")return;
  document.querySelectorAll("[data-staffph]").forEach(b=>b.onclick=()=>editStaffPhoto(b.dataset.staffph));
  document.querySelectorAll("[data-sk]").forEach(b=>b.onclick=ev=>{ev.stopPropagation();openScheda(b.dataset.sk)});
  document.querySelectorAll("[data-jump]").forEach(b=>b.onclick=()=>{const h=document.getElementById("rg-"+ROLEKEY[b.dataset.jump]);if(!h)return;
    const y=h.getBoundingClientRect().top+window.scrollY-90;window.scrollTo({top:y,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})});
  const W=170;
  document.querySelectorAll("[data-del-pl]").forEach(b=>b.onclick=()=>{
    if(!b.classList.contains("confirm")){b.classList.add("confirm");b.querySelector("span").textContent="Conferma";return}
    const id=b.dataset.delPl;S.players=S.players.filter(x=>x.id!==id);
    const clear=t=>{if(!t)return;t.slots&&t.slots.forEach(sl=>{if(sl.pid===id)sl.pid=null});t.periods&&t.periods.forEach(clear)};clear(S.tactic);Object.values(S.tactics||{}).forEach(clear);
    const w=b.closest(".plw");if(w&&w.animate&&!matchMedia("(prefers-reduced-motion: reduce)").matches){w.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateX(-40px)"}],{duration:260,easing:"ease-in",fill:"forwards"}).onfinish=()=>changed()}else changed()});
  const closeAll=except=>document.querySelectorAll(".plw.swiped").forEach(w=>{if(w!==except){w.classList.remove("swiped");w.querySelector(".pl").style.transform="";const d=w.querySelector(".pl-act.del");if(d){d.classList.remove("confirm");d.querySelector("span").textContent="Elimina"}}});
  document.querySelectorAll("[data-pl]").forEach(card=>{
    const w=card.closest(".plw"), id=card.dataset.pl;let st=null;
    const toggle=()=>{if(w.classList.contains("swiped")){closeAll(null);return}
      const kid=FAM&&WIDE()&&CUR_F?CUR_F.pid:null,kw=kid&&document.querySelector(`.plw[data-plw="${CSS.escape(kid)}"]`);
      if(kw){const was=w.classList.contains("open");
        if(id===kid){if(!was)plToggle(w,true);plOpen=null}          /* il proprio ragazzo non si chiude */
        else if(was){plToggle(kw,true);plOpen=null}                    /* chiudendo un altro, torna il proprio ragazzo */
        else{plToggle(w,true);plOpen=id}
        return}
      const was=w.classList.contains("open");plToggle(w,!was);plOpen=was?null:id;[40,240,520].forEach(t=>setTimeout(rskPlace,t))};
    card.onkeydown=k=>{if(k.key==="Enter"||k.key===" "){k.preventDefault();toggle()}};
    card.onpointerdown=e=>{st={x:e.clientX,y:e.clientY,base:w.classList.contains("swiped")?-W:0,mode:null,id:e.pointerId,lx:e.clientX,lt:performance.now(),v:0}};
    card.onpointermove=e=>{if(!st)return;const dx=e.clientX-st.x,dy=e.clientY-st.y;
      const now=performance.now();st.v=(e.clientX-st.lx)/Math.max(8,now-st.lt);st.lx=e.clientX;st.lt=now;
      if(!st.mode){if(Math.abs(dx)<4&&Math.abs(dy)<4)return;st.mode=(canEdit&&Math.abs(dx)>Math.abs(dy)*.7)?"x":"y";if(st.mode==="x"){try{card.setPointerCapture(st.id)}catch(_){}card.classList.add("dragging");closeAll(w)}}
      if(st.mode!=="x")return;let x=Math.min(0,st.base+dx*1.25);if(x<-W)x=-W+(x+W)*.3;card.style.transform=`translateX(${x}px)`;st.cx=x};
    const up=()=>{if(!st)return;const s0=st;st=null;card.classList.remove("dragging");
      if(!s0.mode){toggle();return}
      if(s0.mode!=="x")return;
      const cx=s0.cx??s0.base, opening=s0.base===0;
      if(opening?(cx<-34||s0.v<-.35):(cx<-W+40&&s0.v<.35)){w.classList.add("swiped");card.style.transform=`translateX(${-W}px)`}else{w.classList.remove("swiped");card.style.transform=""}};
    card.onpointerup=up;card.onpointercancel=()=>{if(st&&st.mode==="x"){st.mode="x";up()}else st=null};
  });
}

/* ---------- GIOCATORE (account famiglia): resoconto del proprio ragazzo ---------- */
let MYKID=(()=>{try{return JSON.parse(localStorage.getItem("ab-kid")||"null")}catch(_){return null}})(),kidLoaded=false;
async function loadKid(){if(!FAM||!SB)return;try{const {data,error}=await SB.rpc("ab_my_player");if(error)throw error;
  const same=JSON.stringify(MYKID)===JSON.stringify(data||null),first=!kidLoaded;MYKID=data||null;kidLoaded=true;try{localStorage.setItem("ab-kid",JSON.stringify(MYKID))}catch(_){}if(!same&&(tab==="giocatore"||tab==="rosa")){anim="";render()}else if(first&&!same)render()}catch(x){console.warn("ab_my_player",x);kidLoaded=true}}
/* foto dei giocatori: cartella privata "foto" su Supabase */
const imgCache=new Map();
async function storeImg(bucket,path){if(!path||!SB)return null;const k=bucket+"/"+path;if(imgCache.has(k))return imgCache.get(k);
  const pr=(async()=>{const {data,error}=await SB.storage.from(bucket).download(path);if(error||!data)throw error||new Error("vuoto");return URL.createObjectURL(data)})();
  imgCache.set(k,pr);pr.catch(()=>imgCache.delete(k));return pr}
function bindPhotos(root){(root||document).querySelectorAll("[data-photo]").forEach(el=>{const p=el.dataset.photo;if(!p||el.dataset.done)return;el.dataset.done=1;
  storeImg("foto",p).then(u=>{if(!u)return;const i=new Image();i.alt="";i.onload=()=>{el.innerHTML="";el.appendChild(i);el.classList.add("has")};i.src=u}).catch(()=>{})})}
/* riquadro foto: se non c'è la foto, l'omino del profilo nei colori dell'app */
const AVATAR='<svg class="avatar" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="25" r="11" fill="currentColor"/><path d="M11 61c2.5-11.5 10.6-18 21-18s18.5 6.5 21 18z" fill="currentColor"/></svg>';
function photoBox(p,cls){return `<div class="ph-box ${cls||""}"${p&&p.photo?` data-photo="${esc(p.photo)}"`:""}>${AVATAR}</div>`}
/* foto dei mister: le carica solo Mattia; si vedono nella Rosa e nel profilo del menu */
const staffKey=n=>String(n||"").toLowerCase().replace(/\s+/g," ").trim();
function staffPhoto(n){return (S.staffPh||{})[staffKey(n)]||null}
function myStaffPhoto(){if(FAM||!ABD_ME)return null;return staffPhoto(`${ABD_ME.first} ${ABD_ME.last}`)}
async function uploadSquare(file,folder){
  const bmp=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=URL.createObjectURL(file)});
  const S0=640,c=document.createElement("canvas");c.width=c.height=S0;const m=Math.min(bmp.naturalWidth,bmp.naturalHeight);
  c.getContext("2d").drawImage(bmp,(bmp.naturalWidth-m)/2,(bmp.naturalHeight-m)/2*0.6,m,m,0,0,S0,S0);
  const blob=await new Promise(r=>c.toBlob(r,"image/jpeg",.86)),path=`${folder}/${Date.now()}.jpg`;
  const {error}=await SB.storage.from("foto").upload(path,blob,{contentType:"image/jpeg",upsert:true});if(error)throw error;
  imgCache.set("foto/"+path,Promise.resolve(URL.createObjectURL(blob)));return path}
function editStaffPhoto(name){
  const k=staffKey(name),cur=staffPhoto(name);
  sheet(`<h3>Foto di ${esc(name)}</h3>
    <div class="ph-row">${photoBox({photo:cur},"ph-prev big")}
      <label class="btn small ph-pick">${cur?"Cambia foto":"Scegli foto"}<input type="file" accept="image/*" id="sp_photo" hidden></label>
      ${cur?'<button type="button" class="btn small danger" id="sp_x">Togli</button>':""}</div>
    <div class="sheet-actions"><span></span><div><button class="btn" id="cancel">Chiudi</button></div></div>`,bg=>{
    bindPhotos(bg);bg.querySelector("#cancel").onclick=closeSheet;
    const pick=bg.querySelector(".ph-pick"),inp=bg.querySelector("#sp_photo"),x=bg.querySelector("#sp_x");
    inp.onchange=async()=>{const f=inp.files&&inp.files[0];inp.value="";if(!f)return;
      if(!SB||!navigator.onLine){toast("Serve la connessione per caricare la foto");return}
      pick.classList.add("busy");
      try{const path=await uploadSquare(f,"staff-"+k.replace(/[^a-z0-9]+/g,"-"));
        S.staffPh=Object.assign({},S.staffPh,{[k]:path});changed();
        if(cur)SB.storage.from("foto").remove([cur]).catch(()=>{});closeSheet();toast("Foto aggiornata")}
      catch(e){console.error(e);toast("Non sono riuscito a caricare la foto");pick.classList.remove("busy")}};
    if(x)x.onclick=()=>{if(!x.dataset.c){x.dataset.c=1;x.textContent="Conferma";return}
      const n=Object.assign({},S.staffPh);delete n[k];S.staffPh=n;changed();SB&&SB.storage.from("foto").remove([cur]).catch(()=>{});closeSheet();toast("Foto tolta")}})}
/* gol e presenze per le famiglie: spenti per l'U12, si riaccendono dall'U14 */
const FAM_STATS=false;
const KID_SAMPLE={id:"_esempio",name:"Nome Cognome",num:10,role:"Centrocampista",role2:"Attaccante",pos1:["CC"],pos2:["TRQ"],att:{pres:18,tot:22},_sample:true};
function vGiocatore(){
  const k=(CUR_F?followKid():null)||MYKID||(kidLoaded||!SB?KID_SAMPLE:null);
  if(!k)return `<section><h2>Giocatore</h2><div class="card empty"><span class="spin" aria-hidden="true"></span> Carico il resoconto…</div></section>`;
  const sample=!!k._sample,p=sample?k:Object.assign({},S.players.find(x=>x.id===k.id)||{},k);
  const g=sample?3:(goalsMap()[p.id]||0);
  const ms=sample?[]:S.events.filter(e=>e.type==="partita"&&(e.scorers||{})[p.id]>0).sort((a,b)=>a.date.localeCompare(b.date));
  const conv=sample?6:S.events.filter(e=>e.type==="partita"&&e.cv&&(e.cv.yes||[]).includes(p.id)).length;
  const a=k.att||{pres:0,tot:0},pct=a.tot?Math.round(a.pres/a.tot*100):0;
  const n=String(p.name||"").trim(),sp=n.indexOf(" "),fn=sp<0?n:n.slice(0,sp),sn=sp<0?"":n.slice(sp+1);
  return `<section><h2>Giocatore</h2>
  ${sample?`<div class="card gk-note">${k._demo?"Stai seguendo il <b>ragazzo demo</b>: è un esempio di come appare questa sezione a genitori e giocatori.":"Questo account non è collegato a nessun ragazzo: qui sotto vedi un <b>esempio</b> di come appare la sezione alle famiglie."}</div>`:""}
  <div class="card gk-hero r-${ROLEKEY[p.role]||"cen"}" style="--rc:${RCOL[p.role]||"var(--accent)"}">
    ${photoBox(p,"gk-photo")}
    <div class="gk-id"><small>Maglia n° ${esc(p.num)}</small><h3>${esc(fn)} <b>${esc(sn.toUpperCase())}</b></h3>${rolesHTML(p)}</div>
    <span class="pl-wm" aria-hidden="true">${esc(p.num)}</span>
  </div>
  ${FAM_STATS||!FAM?`  <div class="gk-stats">
    <div class="card gk-st"><small>Presenze allenamenti</small><b>${a.pres}<i>/${a.tot}</i></b><div class="gk-bar"><span style="width:${pct}%"></span></div><em>${pct}%</em></div>
    <div class="card gk-st"><small>Gol stagione</small><b>${g}</b><em>${g===1?"gol":"gol"} in partita</em></div>
    <div class="card gk-st"><small>Convocazioni</small><b>${conv}</b><em>partite</em></div>
  </div>`:kidGoalsHTML(p,sample)}
  <div class="card gk-box gk-rolebox"><span class="gk-jersey">${jersey(p)}</span><small class="gk-h">Ruoli</small>
    <div class="gk-roles"><div><span>Principale</span><b><i style="background:${RCOL[p.role]}"></i>${esc(p.role||"–")}</b></div>
    <div><span>Secondo ruolo</span>${p.role2&&p.role2!==p.role?`<b><i style="background:${RCOL[p.role2]}"></i>${esc(p.role2)}</b>`:`<b class="none">Nessuno</b>`}</div></div>
  </div>
  ${posPitchHTML(p)}
  ${FAM_STATS||!FAM?`  <div class="card gk-box rep-goals"><div class="rg-h"><small>Gol stagione</small><b>${g}</b></div>
    ${ms.length?`<div class="rg-list">${ms.map(e=>{const d=pd(e.date);return `<div><span>${crestImg(e.opponent,false,"sm")}vs ${esc(e.opponent)}</span><span class="rg-d">${d.getDate()} ${MESI[d.getMonth()].slice(0,3)}</span><b>${e.scorers[p.id]}</b></div>`}).join("")}</div>`:`<div class="ev-sub">${sample?"Qui compare l'elenco dei gol, partita per partita.":"Ancora nessun gol in partita."}</div>`}
  </div>`:""}
  </section>`}
/* ---------- MARCATORI ---------- */
function vMarcatori(){
  const g=goalsMap();
  const list=Object.entries(g).map(([id,n])=>({id,n,name:pname(id),num:(S.players.find(p=>p.id===id)||{}).num})).sort((a,b)=>b.n-a.n||bySur(a,b));
  const pl=S.events.filter(played);
  const gf=pl.reduce((s,e)=>s+(+e.gf||0),0), ga=pl.reduce((s,e)=>s+(+e.ga||0),0);
  const max=list[0]?list[0].n:1;
  const top=[list[1],list[0],list[2]];
  const pod=list.length?`<div class="podium">${top.map((x,i)=>{const r=[2,1,3][i];return x?`<div class="pod r${r}"><span class="rk">${r}°</span><span class="g">${x.n}</span><span class="n">${esc(x.name)}</span></div>`:"<div></div>"}).join("")}</div>`:"";
  return `<section><h2>Classifica marcatori</h2>${pod}
  <div class="card list" style="margin-top:10px">${list.map((x,i)=>`<div class="sc-row"><span class="rk">${i+1}</span>
    <div style="min-width:0"><div class="pl-name">${x.num!=null?"("+esc(x.num)+") ":""}${esc(x.name)}</div><div class="bar" style="width:${Math.max(6,x.n/max*100)}%"></div></div>
    <span class="g">${x.n}</span></div>`).join("")||'<div class="empty">Ancora nessun gol. I marcatori si aggiungono dal risultato di ogni partita.</div>'}</div>
  </section>`;
}

/* ---------- TATTICA ---------- */
const MODULI={ /* calcio a 9: portiere + 8. y = distanza dalla nostra porta (0-100), x = da sinistra */
 "3-3-2":[[50,7],[20,26],[50,24],[80,26],[18,50],[50,48],[82,50],[34,67],[65,76]],
 "3-2-3":[[50,7],[20,26],[50,24],[80,26],[35,48],[65,48],[16,72],[50,76],[84,72]],
 "2-3-3":[[50,7],[30,25],[70,25],[16,48],[50,46],[84,48],[16,72],[50,76],[84,72]],
 "3-4-1":[[50,7],[20,26],[50,24],[80,26],[12,50],[37,48],[63,48],[88,50],[50,76]],
 "2-4-2":[[50,7],[30,25],[70,25],[12,50],[37,48],[63,48],[88,50],[35,74],[65,74]]};
let tFirst=true, tTop=false, tSel=null, tMatch=null, tPer=0, tEdit=false, tLastTap=0, tCapMode=null;
const tHist={};
try{Object.assign(tHist,JSON.parse(sessionStorage.getItem("abd-thist")||"{}"))}catch(_){}
function saveHist(){try{sessionStorage.setItem("abd-thist",JSON.stringify(tHist))}catch(_){}}
const clone=o=>JSON.parse(JSON.stringify(o));
const reducedM=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
function futureMatches(){const nowT=new Date().toTimeString().slice(0,5);
  return sorted().filter(e=>e.type==="partita"&&!played(e)&&(e.date>todayISO||(e.date===todayISO&&e.time>nowT)))}
/* partite in tattica: le precedenti (più vecchie a sinistra) e poi quelle da giocare */
function tacMatches(){const fm=futureMatches(),f=new Set(fm.map(e=>e.id));
  const past=sorted().filter(e=>e.type==="partita"&&!f.has(e.id));return {fm,all:[...past,...fm],np:past.length}}
/* ogni partita ha 4 formazioni, una per tempo; un tempo nuovo parte dalla copia del precedente */
function tacOf(mid,upto){ensureTactic();S.tactics=S.tactics||{};let t=S.tactics[mid];
  if(!t)t=S.tactics[mid]={periods:[{module:S.tactic.module,slots:clone(S.tactic.slots)}],note:""};
  else if(!t.periods)t=S.tactics[mid]={periods:[{module:t.module,slots:t.slots}],note:t.note||""};
  ncPurge(S.events.find(x=>x.id===mid));
  for(let i=1;i<=(upto||0);i++)if(!t.periods[i])t.periods[i]=clone(t.periods[i-1]);
  return t}
function getT(){return tacOf(tMatch,tPer).periods[tPer]}
function hk(){return tMatch+":"+tPer}
function hist(){return tHist[hk()]||(tHist[hk()]={p:[],f:[]})}
function pushHist(){const h=hist();h.p.push(JSON.stringify(getT()));if(h.p.length>40)h.p.shift();h.f=[];saveHist();
  const T=getT();if(T.sug){delete T.sug;const b=document.querySelector(".sugg");if(b){b.classList.add("out");setTimeout(()=>b.remove(),260)}}}
/* campo orizzontale sui tablet in orizzontale; sugli schermi larghi torna verticale, grande, con tutto il resto a destra */
const WIDE=()=>!!(window.matchMedia&&matchMedia("(orientation: landscape) and (min-width:1160px)").matches);
const HZ=()=>!!(window.matchMedia&&matchMedia("(orientation: landscape) and (min-width:600px)").matches)&&!WIDE();
/* in orizzontale il campo si gira: la nostra porta a sinistra, l'attacco a destra */
function tokXY(x,y){return HZ()?`left:${(8+y*.85).toFixed(2)}%;top:${(4+x*.92).toFixed(2)}%`:`left:${x}%;top:${100-y}%`}
function tokPos(){return [...document.querySelectorAll("[data-slot]")].map(el=>[el.style.left,el.style.top])}
function flipTok(prev){if(reducedM()||!prev)return;
  document.querySelectorAll("[data-slot]").forEach((el,i)=>{if(!prev[i])return;const nl=el.style.left,nt=el.style.top;
    if(nl===prev[i][0]&&nt===prev[i][1])return;
    el.style.transition="none";el.style.left=prev[i][0];el.style.top=prev[i][1];void el.offsetWidth;
    el.style.transition="";requestAnimationFrame(()=>{el.style.left=nl;el.style.top=nt})})}
function tChanged(){dirty=true;S.tactic={module:getT().module,slots:clone(getT().slots)};
  if(!tEdit){clearTimeout(asT);asT=setTimeout(()=>{if(dirty&&!saving)save()},1200)}}
function ensureTactic(){
  if(S.tactic&&S.tactic.slots)return;
  const srt=(a,b)=>ROLES.indexOf(a.role)-ROLES.indexOf(b.role)||a.num-b.num;
  const gk=S.players.filter(p=>p.role==="Portiere").sort(srt)[0];
  const order=[gk,...S.players.filter(p=>p.role!=="Portiere").sort(srt)].filter(Boolean);
  S.tactic={module:"3-3-2",note:"",slots:MODULI["3-3-2"].map((p,i)=>({x:p[0],y:p[1],pid:order[i]?order[i].id:null}))};
}
function miniForm(m){const pts=MODULI[m];
  return `<svg class="mf" viewBox="0 0 40 54" aria-hidden="true"><rect x="1" y="1" width="38" height="52" rx="4"/><line x1="1" y1="27" x2="39" y2="27"/><rect x="12" y="45" width="16" height="8"/>
    ${pts.map((p,i)=>`<circle cx="${(p[0]*.38+1).toFixed(1)}" cy="${((100-p[1])*.5+2).toFixed(1)}" r="${i===0?2.6:2.9}" class="${i===0?"g":""}"/>`).join("")}</svg>`}
function vTattica(){
  const TMs=tacMatches(),fm=TMs.all;
  if(!fm.length)return `<section><h2>Tattica</h2><div class="card empty">Nessuna partita in programma. Quando aggiungi le prossime partite, qui potrai preparare la formazione per ognuna.</div></section>${canEdit&&!FAM?`<section><button type="button" class="dr-archbtn" id="tacArch"><span class="dab-ic">${drFolderSVG("#2fbf71",(S.tacArch||[]).length)}</span><span><em>Le idee della squadra</em><b>Archivio tattiche</b><small>${(S.tacArch||[]).length?`${S.tacArch.length} ${S.tacArch.length>1?"tattiche":"tattica"} · condiviso tra i mister`:"Disegna e salva le tattiche, con le note"}</small></span><i>›</i></button></section>`:""}`;
  if(!fm.some(e=>e.id===tMatch))tMatch=(TMs.fm[0]||fm[fm.length-1]).id;
  const M=fm.find(e=>e.id===tMatch);
  const TM=tacOf(tMatch,tPer), T=TM.periods[tPer], can=canEdit, ed=can&&tEdit, H=hist();
  const me=S.short||S.team, L=S.logos||{};
  const chips=`<div class="mbar" id="mbar">${fm.map((e,i)=>{const d=pd(e.date);return `<button class="mchip ${e.id===tMatch?"on":""}${i<TMs.np?" past":""}" data-tm="${e.id}">
      <span class="mc-crests">${crestImg(e.home?me:e.opponent,e.home,"sm")}${crestImg(e.home?e.opponent:me,!e.home,"sm")}</span>
      <span class="mc-t"><b>${esc(e.opponent)}</b><small>${i===TMs.np?"Prossima · ":i<TMs.np?(played(e)?`${e.gf}-${e.ga} · `:"Giocata · "):""}${GG[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()].slice(0,3)}</small></span></button>`}).join("")}</div>`;
  const onField=new Set(T.slots.map(x=>x.pid).filter(Boolean));
  const filled=T.slots.filter(x=>x.pid&&S.players.some(p=>p.id===x.pid)).length;
  const ncs=new Set(M.nc||[]);
  const bench=S.players.filter(p=>!onField.has(p.id)&&!ncs.has(p.id)).sort((a,b)=>ROLES.indexOf(a.role)-ROLES.indexOf(b.role)||a.num-b.num);
  const d=pd(M.date);
  const hero=`<div class="thero">
      ${MATCHBG?`<div class="th-bg" style="background-image:url('${MATCHBG}')"></div>`:""}
      <div class="th-top"><span>${esc(M.note&&/^Giornata/.test(M.note)?M.note:"Partita")}</span><span>${GG[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()].slice(0,3)} · ${esc(M.time)}</span></div>
      <div class="th-vs">
        <div class="th-t">${crestImg(M.home?me:M.opponent,M.home)}<span>${esc(M.home?me:M.opponent)}</span></div>
        <b>VS</b>
        <div class="th-t">${crestImg(M.home?M.opponent:me,!M.home)}<span>${esc(M.home?M.opponent:me)}</span></div>
      </div>
      <div class="th-stats">
        <div><b>${esc(T.module)}</b><small>Modulo</small></div>
        <div><b>${filled}<i>/9</i></b><small>In campo</small></div>
        <div><b>${bench.length}</b><small>Panchina</small></div>
        <div><b>${M.home?"Casa":"Trasf."}</b><small>Dove</small></div>
      </div>
    </div>`;
  const SP=SLOTPOS[T.module]||[];
  const tok=(sl,i)=>{const p=S.players.find(x=>x.id===sl.pid);const k=SP[i],f=p?fitSlot(p,T.module,i):null;
    const surname=p?(p.name.includes(" ")?p.name.slice(p.name.indexOf(" ")+1):p.name):"";
    return `<button class="tok ${i===0?"gk":""} ${p?"":"empty"} ${tSel===i?"sel":""}" data-slot="${i}" style="${tokXY(sl.x,sl.y)};--rc:${p?RCOL[p.role]:"#fff"}" ${ed?"":"disabled tabindex=\"-1\""} aria-label="${p?esc(p.name):"Posto libero"}">
      <span class="tok-sh" aria-hidden="true"></span>${p&&TM.cap===p.id?`<span class="tok-cap" title="Capitano">C</span>`:p&&TM.vice===p.id?`<span class="tok-cap v" title="Vice capitano">VC</span>`:""}${k?`<span class="tok-pos f${f==null?"x":f}" title="${esc(POS[k])}">${k}</span>`:""}
      <span class="tok-n">${p?jersey(i===0?{...p,role:"Portiere"}:{...p,role:p.role==="Portiere"?"Difensore":p.role}):"+"}</span>
      <span class="tok-l">${p?esc(surname):"Libero"}</span></button>`};
  return `<section class="tsec"><h2>Partita</h2>${chips}${hero}</section>
  ${canEdit&&!FAM?`<section><button type="button" class="dr-archbtn" id="tacArch"><span class="dab-ic">${drFolderSVG("#2fbf71",(S.tacArch||[]).length)}</span><span><em>Le idee della squadra</em><b>Archivio tattiche</b><small>${(S.tacArch||[]).length?`${S.tacArch.length} ${S.tacArch.length>1?"tattiche":"tattica"} · condiviso tra i mister`:"Disegna e salva le tattiche, con le note"}</small></span><i>›</i></button></section>`:""}
  <section><h2>Modulo · ${tPer+1}° tempo</h2>
    <div class="mods">${Object.keys(MODULI).map(m=>`<button class="mod ${T.module===m?"on":""}" data-mod="${m}" ${can?"":"disabled"}>${miniForm(m)}<span>${m}</span></button>`).join("")}</div></section>
  <section><h2>Tempo</h2>
    <div class="tper" style="--i:${tPer}"><span class="tper-ind" aria-hidden="true"></span>${[0,1,2,3].map(i=>`<button class="${i===tPer?"on":""}" data-per="${i}"><b>${i+1}°</b><small>${TM.periods[i]?esc(TM.periods[i].module):"—"}</small></button>`).join("")}</div>
    ${can?(()=>{const n=(T.tacs||[]).filter(id=>(S.tacArch||[]).some(x=>x.id===id)).length;return `<button type="button" class="btn tview" id="tView"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/><circle cx="12" cy="12" r="2.5"/><path d="M6.5 9l3 3-3 3"/></svg><span>Vedi tattica · ${tPer+1}° tempo</span>${n?`<b class="tview-n">${n}</b>`:""}</button>`})():""}</section>
  <section class="tsec-pitch"><h2 class="h-form">${T.sug?"Formazione":`Formazione · ${tPer+1}° tempo`}${T.sug?`<span class="sugg">Consigliata</span>`:""}${can?`<span class="hist"><button id="tUndo" aria-label="Annulla" ${H.p.length?"":"disabled"}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg></button><button id="tRedo" aria-label="Ripeti" ${H.f.length?"":"disabled"}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg></button></span>`:""}</h2>
    <div class="pitch ${ed?"editing":""} ${HZ()?"hz":""}" id="pitch">
      <div class="p-crest" style="background-image:url('${L[S.team]||LOGO}')" aria-hidden="true"></div>
      <svg class="pitch-lines hz-l" viewBox="0 0 90 60" preserveAspectRatio="none" aria-hidden="true">
        <rect x="3" y="3" width="84" height="54" rx="1"/><line x1="45" y1="3" x2="45" y2="57"/><circle cx="45" cy="30" r="7.5"/>
        <rect x="3" y="16" width="13" height="28"/><rect x="3" y="24" width="5" height="12"/><path d="M16 24 Q20.5 30 16 36"/>
        <rect x="74" y="16" width="13" height="28"/><rect x="82" y="24" width="5" height="12"/><path d="M74 24 Q69.5 30 74 36"/>
        <rect x="1.2" y="26" width="1.8" height="8" class="goal"/><rect x="87" y="26" width="1.8" height="8" class="goal"/>
        <circle cx="45" cy="30" r=".7" class="dot"/></svg>
      <svg class="pitch-lines vt-l" viewBox="0 0 60 90" preserveAspectRatio="none" aria-hidden="true">
        <rect x="3" y="3" width="54" height="84" rx="1"/><line x1="3" y1="45" x2="57" y2="45"/><circle cx="30" cy="45" r="7.5"/>
        <rect x="16" y="3" width="28" height="13"/><rect x="24" y="3" width="12" height="5"/><path d="M24 16 Q30 20.5 36 16"/>
        <rect x="16" y="74" width="28" height="13"/><rect x="24" y="82" width="12" height="5"/><path d="M24 74 Q30 69.5 36 74"/>
        <rect x="26" y="1.2" width="8" height="1.8" class="goal"/><rect x="26" y="87" width="8" height="1.8" class="goal"/>
        <circle cx="30" cy="45" r=".7" class="dot"/><circle cx="30" cy="11.5" r=".5" class="dot"/><circle cx="30" cy="78.5" r=".5" class="dot"/></svg>
      <span class="p-lab top" aria-hidden="true">Attacco</span>
      ${ed?`<div class="capbar" role="group" aria-label="Fascia"><button data-capm="cap" class="${tCapMode==="cap"?"on":""}" aria-label="Scegli il capitano"><b>C</b><small>Capitano</small></button><button data-capm="vice" class="${tCapMode==="vice"?"on":""}" aria-label="Scegli il vice capitano"><b>VC</b><small>Vice</small></button></div>`:""}
      ${T.slots.map(tok).join("")}
    </div>
    ${can?`<div class="p-bar ${ed?"on":""}">${ed?`<span id="tHint">${tCapMode?`Tocca il giocatore da fare ${tCapMode==="cap"?"capitano":"vice capitano"}`:tSel!==null?"Tocca un compagno o un panchinaro per scambiarli":"Trascina per spostare, tocca per scambiare"}</span><button class="btn small primary" id="tDone">Fine</button>`:`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11V6a1.5 1.5 0 0 1 3 0v4"/><path d="M12 10V4.5a1.5 1.5 0 0 1 3 0V10"/><path d="M15 10V6.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-.5a6 6 0 0 1-5-2.7L4 14.5a1.6 1.6 0 0 1 2.6-1.8L9 15V11"/></svg><span>Tocca due volte il campo per modificare</span>`}</div>`:""}</section>
  <section><h2>Panchina · ${bench.length}</h2>
    <div class="bench">${bench.map(p=>`<button class="bch ${ed&&tSel!==null?"pick":""}" data-bench="${p.id}" style="--rc:${RCOL[p.role]}" ${ed?"":"disabled"}><span class="tok-n">${jersey(p)}</span><span class="bfit" aria-hidden="true"></span><span class="bch-t"><b>${nameHTML(p.name)}</b><small>${esc(POSS[(p.pos1||[])[0]]||p.role)}</small></span></button>`).join("")||'<div class="card empty" style="width:100%">Tutti in campo.</div>'}</div></section>
  <section><h2>Note per la partita</h2>
    <div class="chalk"><div class="chalk-h"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/></svg>Lavagna del mister</div>
    <textarea id="t_note" class="tnote" rows="4" placeholder="Es. pressare alto, uscire palla a terra dal portiere…" ${can?"":"readonly"}>${esc(TM.note||"")}</textarea></div></section>`;
}
function e2sum(e){const d=pd(e.date);return `${e.note?e.note+" · ":""}${dayLabel(e.date)}, ore ${e.time} · ${e.home?"in casa":"in trasferta"}`}
function setSel(i){tSel=i;
  const mod=getT().module,k=i!==null?(SLOTPOS[mod]||[])[i]:null;
  document.querySelectorAll(".bch").forEach(b=>{const p=S.players.find(x=>x.id===b.dataset.bench);const f=k?fitSlot(p,mod,i):null;
    b.dataset.fit=f==null?"":f;const e=b.querySelector(".bfit");if(e)e.textContent=f==null?"":f===2?"✓ "+k:f===1?"≈ "+k:"✕ "+k});
  document.querySelectorAll("[data-slot]").forEach(el=>el.classList.toggle("sel",+el.dataset.slot===i));
  document.querySelectorAll(".bch").forEach(b=>b.classList.toggle("pick",i!==null));
  const h=$("#tHint");if(h)h.textContent=i!==null?"Tocca un compagno o un panchinaro per scambiarli":"Trascina per spostare, tocca per scambiare"}
function swapFx(pairs,done){
  if(matchMedia("(prefers-reduced-motion: reduce)").matches){done();return}
  const pos={};document.querySelectorAll("[data-slot]").forEach(el=>{pos[el.dataset.slot]=el.querySelector(".tok-n").getBoundingClientRect()});
  done();
  pairs.forEach(([from,to])=>{const el=document.querySelector(`[data-slot="${to}"]`),a=pos[from];if(!el||!a)return;const b=el.querySelector(".tok-n").getBoundingClientRect();
    el.querySelectorAll(".tok-n,.tok-l").forEach(n=>n.animate([{transform:`translate(${a.left-b.left}px,${a.top-b.top}px)`},{transform:"none"}],{duration:620,easing:"cubic-bezier(.22,1,.36,1)"}))});
}
function tSwitch(dir,mut,oldPer){
  const prev=tokPos(), sl=($("#mbar")||{}).scrollLeft||0, sy=window.scrollY;
  mut();tSel=null;anim=dir>0?"a-sw-l":"a-sw-r";render();window.scrollTo(0,sy);
  const mb=$("#mbar");if(mb){mb.scrollLeft=sl;const c=mb.querySelector(".mchip.on");
    if(c)mb.scrollTo({left:c.offsetLeft-(mb.clientWidth-c.offsetWidth)/2,behavior:reducedM()?"auto":"smooth"})}
  if(oldPer!=null){const tp=document.querySelector(".tper");if(tp){tp.style.setProperty("--i",oldPer);void tp.offsetWidth;requestAnimationFrame(()=>tp.style.setProperty("--i",tPer))}}
  flipTok(prev);
}
function setEdit(on){
  tEdit=on;tSel=null;tCapMode=null;anim="";
  const sy=window.scrollY;render();window.scrollTo(0,sy);
  const p=$("#pitch");if(p&&!reducedM())p.animate([{transform:"scale(1)"},{transform:on?"scale(1.025)":"scale(.985)"},{transform:"scale(1)"}],{duration:420,easing:"cubic-bezier(.3,1.3,.5,1)"});
  if(!on&&dirty){clearTimeout(asT);asT=setTimeout(()=>{if(dirty&&!saving)save()},450)}
}
function histStep(back){const h=hist();const from=back?h.p:h.f,to=back?h.f:h.p;if(!from.length)return;
  const prev=tokPos();to.push(JSON.stringify(getT()));Object.assign(getT(),JSON.parse(from.pop()));saveHist();
  tSel=null;anim="";const sy=window.scrollY;tChanged();render();window.scrollTo(0,sy);flipTok(prev)}
function bindTattica(){
  if(tab!=="tattica")return;
  if(tTop){tTop=false;requestAnimationFrame(()=>window.scrollTo({top:0,behavior:reducedM()?"auto":"smooth"}))}
  if(tFirst){tFirst=false;const mb=$("#mbar"),c=mb&&mb.querySelector(".mchip.on");if(c)mb.scrollLeft+=c.getBoundingClientRect().left-mb.getBoundingClientRect().left-(c.previousElementSibling?34:2)}
  const fm=tacMatches().all;
  document.querySelectorAll("[data-tm]").forEach(b=>b.onclick=()=>{if(b.dataset.tm===tMatch)return;
    const oi=fm.findIndex(e=>e.id===tMatch),ni=fm.findIndex(e=>e.id===b.dataset.tm);
    if(b.dataset.tmtop){tFirst=true;tTop=true}
    tSwitch(ni>oi?1:-1,()=>{tMatch=b.dataset.tm;tPer=0})});
  document.querySelectorAll("[data-per]").forEach(b=>b.onclick=()=>{const n=+b.dataset.per;if(n===tPer)return;const o=tPer;
    tSwitch(n>o?1:-1,()=>{tPer=n},o)});
  if(!canEdit||!$("#pitch"))return;
  const T=getT(), TM=tacOf(tMatch,tPer), pitch=$("#pitch");
  const mutate=(fn,{keepRender}={})=>{pushHist();fn();tSel=null;tChanged();if(!keepRender){anim="";const sy=window.scrollY;render();window.scrollTo(0,sy)}};
  const u=$("#tUndo"),r=$("#tRedo");if(u)u.onclick=()=>histStep(true);if(r)r.onclick=()=>histStep(false);
  const dn=$("#tDone");if(dn)dn.onclick=()=>setEdit(false);
  /* doppio tocco sul campo: entra o esce dalla modifica */
  pitch.addEventListener("pointerup",ev=>{if(tEdit&&ev.target.closest(".tok,.capbar"))return;const now=Date.now();
    if(now-tLastTap<330){tLastTap=0;setEdit(!tEdit)}else tLastTap=now});
  document.querySelectorAll("[data-mod]").forEach(b=>b.onclick=()=>{const m=b.dataset.mod;if(m===T.module)return;
    const prev=tokPos();mutate(()=>{T.module=m;T.slots=MODULI[m].map((p,i)=>({x:p[0],y:p[1],pid:T.slots[i]?T.slots[i].pid:null}))});flipTok(prev)});
  const nt=$("#t_note");nt.oninput=()=>{TM.note=nt.value;dirty=true};
  nt.onblur=()=>{if(dirty&&!tEdit){clearTimeout(asT);asT=setTimeout(()=>{if(dirty&&!saving)save()},600)}};
  if(!tEdit)return;
  document.querySelectorAll("[data-bench]").forEach(b=>b.onclick=()=>{if(tSel===null){toast("Prima tocca il giocatore in campo da sostituire");return}
    const j=tSel;const rr=b.getBoundingClientRect();mutate(()=>{T.slots[j].pid=b.dataset.bench});
    const t=document.querySelector(`[data-slot="${j}"]`);if(t&&t.animate&&!reducedM()){const q=t.querySelector(".tok-n").getBoundingClientRect();
      t.querySelectorAll(".tok-n,.tok-l").forEach(el=>el.animate([{transform:`translate(${rr.left+30-q.left}px,${rr.top+14-q.top}px) scale(.7)`,opacity:.4},{transform:"none",opacity:1}],{duration:600,easing:"cubic-bezier(.22,1,.36,1)"}))}});
  document.querySelectorAll("[data-capm]").forEach(b=>b.onclick=()=>{const m=b.dataset.capm;tCapMode=tCapMode===m?null:m;tSel=null;
    const sy=window.scrollY;anim="";render();window.scrollTo(0,sy)});
  document.querySelectorAll("[data-slot]").forEach(el=>{
    const i=+el.dataset.slot;let sx,sy,moved=false;
    el.onpointerdown=ev=>{ev.preventDefault();el.setPointerCapture(ev.pointerId);sx=ev.clientX;sy=ev.clientY;moved=false;el.classList.add("drag")};
    el.onpointermove=ev=>{if(!el.classList.contains("drag"))return;if(Math.hypot(ev.clientX-sx,ev.clientY-sy)>6)moved=true;if(!moved)return;
      const rc=pitch.getBoundingClientRect();const x=Math.min(96,Math.max(4,(ev.clientX-rc.left)/rc.width*100)),y=Math.min(97,Math.max(3,(ev.clientY-rc.top)/rc.height*100));
      el.style.left=x+"%";el.style.top=y+"%";const hz=pitch.classList.contains("hz");el.dataset.x=hz?Math.min(100,Math.max(0,(y-4)/.92)):x;el.dataset.y=hz?100-Math.min(100,Math.max(0,(x-8)/.85)):y};
    el.onpointerup=el.onpointercancel=()=>{el.classList.remove("drag");
      if(moved){mutate(()=>{T.slots[i].x=+el.dataset.x;T.slots[i].y=100-el.dataset.y});return}
      if(tCapMode){const pid=T.slots[i].pid,key=tCapMode;tCapMode=null;
        if(!pid){const sy=window.scrollY;render();window.scrollTo(0,sy);return}
        {if(TM[key]===pid)delete TM[key];else{TM[key]=pid;const o=key==="cap"?"vice":"cap";if(TM[o]===pid)delete TM[o]}
          tSel=null;tChanged();anim="";const sy=window.scrollY;render();window.scrollTo(0,sy)}
        const c=document.querySelector(`[data-slot="${i}"] .tok-cap`);if(c&&c.animate&&!reducedM()){const B="translateX(calc(-50% - 22px)) ";c.animate([{transform:B+"scale(.2)",opacity:0},{transform:B+"scale(1.2)",opacity:1,offset:.6},{transform:B+"scale(1)",opacity:1}],{duration:420,easing:"cubic-bezier(.22,1,.36,1)"})};
        return}
      if(tSel===null){setSel(i)}else if(tSel===i){setSel(null)}else{const j=tSel;swapFx([[j,i],[i,j]],()=>mutate(()=>{const a=T.slots[j].pid;T.slots[j].pid=T.slots[i].pid;T.slots[i].pid=a}))}};
  });
}

/* ---------- MODIFICA ---------- */
function sheet(html,onMount,pre){
  closeSheet();
  const bg=document.createElement("div");bg.className="sheet-bg";bg.id="sheetbg";
  bg.innerHTML=`${pre?`<div class="pv-wrap">${pre}</div>`:""}<div class="sheet" role="dialog" aria-modal="true" tabindex="-1">${html}</div>`;
  bg.addEventListener("click",e=>{if(e.target===bg)closeSheet()});
  document.body.appendChild(bg);lockScroll(true);onMount&&onMount(bg);
  /* niente tastiera all'apertura: il fuoco va al pannello, non a un campo */
  const sh=bg.querySelector(".sheet");sh.focus({preventScroll:true});
  /* quando compare la tastiera, il pannello sale sopra di lei */
  const vv=window.visualViewport;
  if(vv){const fit=()=>{const kb=Math.max(0,window.innerHeight-vv.height-vv.offsetTop);bg.style.paddingBottom=kb+"px";sh.style.maxHeight=(vv.height*(pre?.62:.88))+"px"};
    vv.addEventListener("resize",fit);vv.addEventListener("scroll",fit);bg._off=()=>{vv.removeEventListener("resize",fit);vv.removeEventListener("scroll",fit)};fit()}
  /* targhetta in rilievo mentre si scrive */
  const pv=bg.querySelector(".pv-wrap");
  if(pv){bg.addEventListener("focusin",e=>{if(e.target.matches("input,select,textarea"))pv.classList.add("lift")});
    bg.addEventListener("focusout",()=>setTimeout(()=>{if(!bg.querySelector(":focus")?.matches("input,select,textarea"))pv.classList.remove("lift")},0))}
}
let asT=null, resumeBack=null, saveFailed=false;
function autosave(){if(!dirty||!canEdit||!art)return;clearTimeout(asT);asT=setTimeout(()=>{if(dirty&&!saving)save()},450)}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"&&dirty&&!saving&&canEdit&&art){clearTimeout(asT);save()}});
function unswipeAll(){document.querySelectorAll(".plw.swiped").forEach(w=>{w.classList.remove("swiped");const c=w.querySelector(".pl");if(c){c.classList.remove("dragging");c.style.transform=""}
  const d=w.querySelector(".pl-act.del");if(d){d.classList.remove("confirm");d.querySelector("span").textContent="Elimina"}})}
function closeSheet(){unswipeAll();const b=$("#sheetbg");if(!b)return;b.id="";b._off&&b._off();setTimeout(autosave,0);
  if(!document.querySelector("#evOpen,#mOpen,#cvOpen,#trOpen,#rpOpen"))lockScroll(false);
  const pv=b.querySelector(".pv-wrap");if(pv)pv.remove();
  if(matchMedia("(prefers-reduced-motion: reduce)").matches){b.remove();return}
  b.classList.add("out");setTimeout(()=>b.remove(),240)}
function changed(){dirty=true;render()}

/* fine stagione: quella indicata l'ultima volta, altrimenti il 31 maggio dell'anno della stagione */
function seasonEnd(){if(S.seasonEnd)return S.seasonEnd;const m=String(S.stagione||"").match(/(\d{4})\D+(\d{2,4})/);
  let y=m?+m[2]:new Date().getFullYear()+1;if(y<100)y+=2000;return `${y}-05-31`}
function editEvent(id,newType){
  const e=id?S.events.find(x=>x.id===id):{id:uid(),type:newType||"allenamento",date:selDay||todayISO,time:"18:00",end:"19:30",place:"",opponent:"",home:true,gf:null,ga:null,scorers:{},note:""};
  const isNew=!id;
  const scorers=S.players.slice().sort((a,b)=>a.num-b.num).map(p=>`<label class="scorer"><span>#${esc(p.num)} ${esc(p.name)}</span><input type="number" min="0" inputmode="numeric" id="sc_${p.id}" data-sc="${p.id}" value="${(e.scorers||{})[p.id]||""}" placeholder="0"></label>`).join("");
  sheet(`<h3>${isNew?"Nuovo impegno":"Modifica impegno"}</h3>
   <div class="seg"><label><input type="radio" name="type" id="ty_a" value="allenamento" ${e.type!=="partita"?"checked":""}>Allenamento</label><label><input type="radio" name="type" id="ty_p" value="partita" ${e.type==="partita"?"checked":""}>Partita</label></div>
   <label class="field">Data<input type="date" id="f_date" value="${esc(e.date)}"></label>
   <div class="grid2" id="tmTrain"><label class="field">Dalle<input type="time" id="f_time" value="${esc(e.time)}"></label><label class="field">Alle<input type="time" id="f_end" value="${esc(e.end||"")}"></label></div>
   <div class="grid2" id="tmMatch"><label class="field">Ritrovo<input type="time" id="f_rit" value="${esc(ritrovo(e))}"></label><label class="field">Calcio d'inizio<input type="time" id="f_kick" value="${esc(e.time)}"></label></div>
   <label class="field">Luogo<input id="f_place" value="${esc(e.place)}" placeholder="Campo comunale"></label>
   ${e.ser&&!isNew?`<div class="field rep-box"><span class="rep-info"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg>Si ripete ogni ${GGF[pd(e.date).getDay()].toLowerCase()} fino al ${esc(dayLabel(e.serUntil||e.date))}</span>
     <span class="rep-q">Modifiche ed eliminazione valgono per:</span>
     <div class="seg"><label><input type="radio" name="f_scope" value="one" checked>Solo questo</label><label><input type="radio" name="f_scope" value="next">Questo e i successivi</label></div></div>`
   :`<div class="field rep-box"><label class="rep-sw"><input type="checkbox" id="f_rep"><span class="sw" aria-hidden="true"></span><span id="f_replab">Ripeti ogni settimana</span></label>
     <div id="repOpts" hidden><label class="field">Fino a fine stagione<input type="date" id="f_until" value="${esc(seasonEnd())}"></label><small class="ev-sub" id="f_repn"></small></div></div>`}
   <div id="matchFields">
    <div style="display:flex;flex-direction:column;gap:14px">
     <div class="grid2"><label class="field">Avversario<input id="f_opp" value="${esc(e.opponent||"")}"></label>
     <label class="field">Dove<select id="f_home"><option value="1" ${e.home!==false?"selected":""}>In casa</option><option value="0" ${e.home===false?"selected":""}>In trasferta</option></select></label></div>
     <div id="resFields" style="display:flex;flex-direction:column;gap:14px">
     <div class="grid2"><label class="field">Gol ${esc(S.team)}<input type="number" min="0" inputmode="numeric" id="f_gf" value="${e.gf??""}" placeholder="—"></label><label class="field">Gol avversari<input type="number" min="0" inputmode="numeric" id="f_ga" value="${e.ga??""}" placeholder="—"></label></div>
     <div class="field">Marcatori<div class="scorers">${scorers||'<span class="ev-sub">Aggiungi prima i giocatori nella Rosa.</span>'}</div></div>
     </div>
    </div>
   </div>
   <label class="field">Note<input id="f_note" value="${esc(e.note||"")}" placeholder="Es. portare borraccia"></label>
   ${!isNew&&e.date>=todayISO&&!played(e)?`<label class="rep-sw ntf"><input type="checkbox" id="f_notify" checked><span class="sw" aria-hidden="true"></span><span>Se cambi data, orario o luogo, avvisa tutti con una notifica</span></label>`:""}
   <div class="sheet-actions">${isNew?"<span></span>":'<button class="btn danger" id="del">Elimina</button>'}<div><button class="btn" id="cancel">Annulla</button><button class="btn primary" id="ok">Fatto</button></div></div>`,
  bg=>{
    const nowT=new Date().toTimeString().slice(0,5);
    const isP=()=>bg.querySelector("#ty_p").checked,fK=bg.querySelector("#f_kick"),fR=bg.querySelector("#f_rit"),fT=bg.querySelector("#f_time");
    /* il ritrovo segue l'inizio partita (un'ora prima) finché il mister non lo cambia a mano */
    let ritAuto=!(e.rit&&ritrovo(e)!==ritDefault(e));
    fR.addEventListener("input",()=>{ritAuto=false});
    fK.addEventListener("input",()=>{if(ritAuto)fR.value=ritDefault({time:fK.value})});
    const sync=()=>{const p=isP();bg.querySelector("#matchFields").hidden=!p;bg.querySelector("#tmTrain").hidden=p;bg.querySelector("#tmMatch").hidden=!p;
      const d=bg.querySelector("#f_date").value,t=(p?fK.value:fT.value)||"00:00";
      bg.querySelector("#resFields").hidden=!(played(e)||d<todayISO||(d===todayISO&&t<=nowT))};sync();
    bg.querySelector("#f_date").addEventListener("change",sync);fT.addEventListener("change",sync);fK.addEventListener("change",sync);
    bg.querySelectorAll('input[name=type]').forEach(r=>r.addEventListener("change",sync));
    bg.querySelector("#cancel").onclick=closeSheet;
    /* ripetizione settimanale */
    const repCb=bg.querySelector("#f_rep"),scopeNext=()=>{const r=bg.querySelector("input[name=f_scope]:checked");return !!r&&r.value==="next"};
    const repDates=()=>{const d0=bg.querySelector("#f_date").value,u=(bg.querySelector("#f_until")||{}).value;if(!d0||!u)return [];
      const out=[];let d=pd(d0);d.setDate(d.getDate()+7);while(iso(d)<=u&&out.length<60){out.push(iso(d));d.setDate(d.getDate()+7)}return out};
    const repSync=()=>{if(!repCb)return;const d0=bg.querySelector("#f_date").value;bg.querySelector("#repOpts").hidden=!repCb.checked;
      bg.querySelector("#f_replab").textContent=d0?"Ripeti ogni "+GGF[pd(d0).getDay()].toLowerCase():"Ripeti ogni settimana";
      const n=repDates().length;bg.querySelector("#f_repn").textContent=n?`Oltre a questo verranno creati altri ${n} impegni, uno ogni settimana.`:"Scegli una data di fine dopo questo impegno."};
    if(repCb){repCb.addEventListener("change",repSync);bg.querySelector("#f_date").addEventListener("change",repSync);bg.querySelector("#f_until").addEventListener("change",repSync);repSync()}
    const del=bg.querySelector("#del"); if(del) del.onclick=()=>{if(del.dataset.c){const nx=e.ser&&scopeNext();S.events=S.events.filter(x=>!(x.id===e.id||(nx&&x.ser===e.ser&&x.date>=e.date)));closeSheet();changed()}else{del.dataset.c=1;del.textContent=e.ser&&scopeNext()?"Conferma: elimina anche i successivi":"Conferma eliminazione"}};
    bg.querySelector("#ok").onclick=()=>{
      const v=s=>bg.querySelector(s).value.trim();
      const type=bg.querySelector("#ty_p").checked?"partita":"allenamento";
      if(!v("#f_date")){bg.querySelector("#f_date").focus();return}
      let n={id:e.id,type,date:v("#f_date"),time:(type==="partita"?v("#f_kick"):v("#f_time"))||"00:00",end:type==="partita"?"":v("#f_end"),place:v("#f_place"),note:v("#f_note")};
      /* modificando un impegno si tengono convocazioni, tempi, presenze e il resto */
      if(!isNew)n=Object.assign({},e,n);
      if(type==="partita"){const r=v("#f_rit");if(r&&r!==ritDefault(n))n.rit=r;else delete n.rit}
      if(type==="partita"){
        n.opponent=v("#f_opp")||"Avversario";n.home=v("#f_home")==="1";
        n.gf=v("#f_gf")===""?null:+v("#f_gf");n.ga=v("#f_ga")===""?null:+v("#f_ga");
        n.scorers={};bg.querySelectorAll("[data-sc]").forEach(i=>{const k=+i.value;if(k>0)n.scorers[i.dataset.sc]=k});if(id&&e.scorers&&e.scorers[OG]>0)n.scorers[OG]=e.scorers[OG];
      }
      if(e.ser&&!isNew){n.ser=e.ser;n.serUntil=e.serUntil}
      if(type==="partita")stUpdate(n,isNew||e.type!=="partita"?null:e.gf,isNew||e.type!=="partita"?null:e.ga);
      if(isNew)S.events.push(n);else S.events[S.events.findIndex(x=>x.id===e.id)]=n;
      /* nuova serie settimanale: copie con gli stessi dati (senza risultato) fino a fine stagione */
      if(repCb&&repCb.checked){const ds=repDates(),u=bg.querySelector("#f_until").value;if(ds.length){n.ser=uid();n.serUntil=u;S.seasonEnd=u;
        ds.forEach(d=>{if(S.events.some(x=>x.type===n.type&&x.date===d&&x.time===n.time))return;
          const c=Object.assign({},n,{id:uid(),date:d});if(c.type==="partita"){c.gf=null;c.ga=null;c.scorers={}}S.events.push(c)})}}
      /* serie esistente: le modifiche passano anche ai successivi (stesso spostamento di giorni) */
      if(e.ser&&!isNew&&scopeNext()){const shift=Math.round((pd(n.date)-pd(e.date))/864e5);
        S.events.forEach((x,i)=>{if(x.ser!==e.ser||x.id===e.id||x.date<e.date)return;const d=pd(x.date);d.setDate(d.getDate()+shift);
          S.events[i]=Object.assign({},x,{type:n.type,time:n.time,end:n.end,place:n.place,note:n.note,date:iso(d)},n.type==="partita"?{opponent:n.opponent,home:n.home}:{});if(n.type==="partita"){if(n.rit)S.events[i].rit=n.rit;else delete S.events[i].rit}})}
      selDay=n.date;const d=pd(n.date);calY=d.getFullYear();calM=d.getMonth();
      /* avviso alle famiglie se cambia qualcosa di importante */
      const nf=bg.querySelector("#f_notify");
      if(nf&&nf.checked&&(n.date!==e.date||n.time!==e.time||(n.rit||"")!==(e.rit||"")||(n.place||"")!==(e.place||""))&&n.date>=todayISO){
        const what=n.date!==e.date?"cambio data":n.time!==e.time?"cambio orario":(n.rit||"")!==(e.rit||"")?"cambio orario di ritrovo":"cambio campo";
        const t=n.type==="partita"?`Partita: ${what}`:`Allenamento: ${what}`;
        const b=`${n.type==="partita"?matchTitle(n)+" · ":""}${dayLabel(n.date)} ore ${n.time}${n.place?" · "+n.place:""}${e.ser&&scopeNext()?" (anche i successivi)":""}`;
        setTimeout(()=>notifyTeam(t,b,"ev-"+n.id,false,"./?cv="+encodeURIComponent(n.id)).then(r=>toast(r&&!r.err?"Avviso inviato":"Avviso non inviato")),900)}
      closeSheet();changed();
    };
  });
}
function editPlayer(id){
  const p=id?S.players.find(x=>x.id===id):{id:uid(),num:(Math.max(0,...S.players.map(x=>+x.num||0))+1),name:"",role:"Centrocampista"};
  const isNew=!id;
  const pvHTML=d=>`<span class="pl-wm" aria-hidden="true">${esc(d.num||"")}</span>${jersey(d)}<div><div class="pl-name">${d.name?nameHTML(d.name):"Nuovo giocatore"}</div>${rolesHTML(d)}</div>`;
  const pvCard=`<div class="card pl pv r-${ROLEKEY[p.role]||"cen"}" id="pvCard">${pvHTML(p)}</div>`;
  sheet(`<h3>${isNew?"Nuovo giocatore":"Modifica giocatore"}</h3>
   ${canEdit&&!FAM?`<div class="field">Foto<div class="ph-row"><span class="ph-prev" id="p_phv"${p.photo?` data-photo="${esc(p.photo)}"`:""}>${AVATAR}</span>
     <label class="btn small ph-pick">${p.photo?"Cambia foto":"Scegli foto"}<input type="file" accept="image/*" id="p_photo" hidden></label>
     <button type="button" class="btn small danger" id="p_phx"${p.photo?"":" hidden"}>Togli</button></div>
     <span class="ev-sub" style="font-weight:500">Facoltativa. La vede solo la famiglia del ragazzo, nella Rosa e nella sezione Giocatore. Chiedi prima il consenso ai genitori.</span></div>`:""}
   <label class="field">Numero di maglia<input type="number" min="0" inputmode="numeric" id="p_num" value="${esc(p.num)}"></label>
   <div class="field">Ruolo principale<div class="rchips">${ROLES.map((r,i)=>`<label style="--rc:${RCOL[r]}"><input type="radio" name="p_role" id="pr1_${i}" value="${r}" ${r===p.role?"checked":""}><span>${r}</span></label>`).join("")}</div></div>
   <div class="field">Secondo ruolo<div class="rchips">${["",...ROLES].map((r,i)=>`<label style="--rc:${r?RCOL[r]:"var(--muted)"}"><input type="radio" name="p_role2" id="pr2_${i}" value="${r}" ${(p.role2||"")===r?"checked":""}><span>${r||"Nessuno"}</span></label>`).join("")}</div></div>
   <label class="field">Nome<input id="p_name" value="${esc(p.name)}" placeholder="Nome e iniziale del cognome"></label>
   <div class="field">Posizioni in campo<span class="ev-sub" style="font-weight:500">Scegli il modulo, poi tocca un posto: una volta <b>principale</b>, due <b>alternativa</b>, tre per toglierlo.</span>
     <div class="mod-chips" role="tablist">${Object.keys(MODULI).map(m=>`<button type="button" role="tab" data-mod="${m}">${m}<i></i></button>`).join("")}</div>
     <div id="p_pitch"></div><span class="pleg gk-leg"><i class="j"></i>principale <i class="j alt"></i>alternativa</span>
     <span class="ev-sub mod-note" id="p_modnote"></span></div>
   <div class="sheet-actions">${isNew?"<span></span>":'<button class="btn danger" id="del">Togli dalla rosa</button>'}<div><button class="btn" id="cancel">Annulla</button><button class="btn primary" id="ok">Fatto</button></div></div>`,
  bg=>{
    const rv=n=>(bg.querySelector(`input[name=${n}]:checked`)||{}).value||"";
    /* foto: ritagliata quadrata e rimpicciolita, poi caricata nella cartella privata */
    let photo=p.photo||null;const ups=[];bindPhotos(bg);
    const phv=bg.querySelector("#p_phv"),phx=bg.querySelector("#p_phx"),phi=bg.querySelector("#p_photo"),pick=bg.querySelector(".ph-pick");
    if(phi)phi.onchange=async()=>{const f=phi.files&&phi.files[0];phi.value="";if(!f)return;
      if(!SB||!navigator.onLine){toast("Serve la connessione per caricare la foto");return}
      pick.classList.add("busy");
      try{const bmp=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=URL.createObjectURL(f)});
        const S0=640,c=document.createElement("canvas");c.width=c.height=S0;const m=Math.min(bmp.naturalWidth,bmp.naturalHeight);
        c.getContext("2d").drawImage(bmp,(bmp.naturalWidth-m)/2,(bmp.naturalHeight-m)/2*0.6,m,m,0,0,S0,S0);
        const blob=await new Promise(r=>c.toBlob(r,"image/jpeg",.86)),path=`${p.id}/${Date.now()}.jpg`;
        const {error}=await SB.storage.from("foto").upload(path,blob,{contentType:"image/jpeg",upsert:true});if(error)throw error;
        ups.push(path);photo=path;imgCache.set("foto/"+path,Promise.resolve(URL.createObjectURL(blob)));
        phv.dataset.photo=path;delete phv.dataset.done;bindPhotos(bg);phx.hidden=false;pick.firstChild.textContent="Cambia foto"}
      catch(x){console.error(x);toast("Non sono riuscito a caricare la foto")}
      pick.classList.remove("busy")};
    if(phx)phx.onclick=()=>{photo=null;phx.hidden=true;phv.classList.remove("has");delete phv.dataset.photo;delete phv.dataset.done;phv.innerHTML=AVATAR;pick.firstChild.textContent="Scegli foto"};
    const dropUps=keep=>{const x=ups.filter(u=>u!==keep);if(x.length&&SB)SB.storage.from("foto").remove(x).catch(()=>{})};
    const live=()=>{const d={num:bg.querySelector("#p_num").value,name:bg.querySelector("#p_name").value.trim(),role:rv("p_role")||"Centrocampista",role2:rv("p_role2")};
      const c=bg.querySelector("#pvCard");c.className=`card pl pv r-${ROLEKEY[d.role]||"cen"}`;c.innerHTML=pvHTML(d)};
    bg.querySelectorAll("#p_num,#p_name,input[name=p_role],input[name=p_role2]").forEach(i=>{i.addEventListener("input",live);i.addEventListener("change",live)});
    const curPl=()=>({num:bg.querySelector("#p_num").value,role:rv("p_role")||p.role});
    /* posizioni per modulo: mp[modulo] = {indice posto: 2 principale / 1 alternativa} */
    const mp=JSON.parse(JSON.stringify(p.mpos||{})),MODS=Object.keys(MODULI);
    const stOf=mod=>{const K=SLOTPOS[mod]||[];return K.map((k,i)=>mp[mod]?(+mp[mod][i]||0):(fit(p,k)||0))};
    let curMod=MODS.find(m=>mp[m]&&Object.keys(mp[m]).length)||(()=>{try{return getT().module}catch(_){return null}})()||MODS[0];if(!MODULI[curMod])curMod=MODS[0];
    const pitchBox=bg.querySelector("#p_pitch"),note=bg.querySelector("#p_modnote");
    const drawPitch=(dir)=>{const st=stOf(curMod);pitchBox.innerHTML=posPickHTML(curPl(),curMod,st);
      bg.querySelectorAll("[data-mod]").forEach(b=>{b.classList.toggle("on",b.dataset.mod===curMod);b.classList.toggle("set",!!(mp[b.dataset.mod]&&Object.keys(mp[b.dataset.mod]).length))});
      note.textContent=mp[curMod]?"Posizioni indicate per il "+curMod+".":"Per il "+curMod+" non hai ancora indicato nulla: si usano ruolo e posizioni generiche. Tocca il campo per sceglierle.";
      if(dir&&pitchBox.animate&&!reducedM())pitchBox.animate([{opacity:0,transform:`translateX(${dir*24}px)`},{opacity:1,transform:"none"}],{duration:300,easing:"cubic-bezier(.22,1,.36,1)"});
      pitchBox.querySelectorAll("[data-slot]").forEach(b=>b.onclick=()=>{const i=+b.dataset.slot,st=stOf(curMod);
        if(!mp[curMod]){mp[curMod]={};st.forEach((v,j)=>{if(v)mp[curMod][j]=v})}
        const n=st[i]===0?2:st[i]===2?1:0;if(n)mp[curMod][i]=n;else delete mp[curMod][i];
        const k=(SLOTPOS[curMod]||[])[i];b.className=`pp-spot pp-btn f${n}`;b.innerHTML=spotInner(k,n,curPl(),slotLabel(curMod,i));
        bg.querySelector(`[data-mod="${curMod}"]`).classList.add("set");note.textContent="Posizioni indicate per il "+curMod+".";
        if(b.animate&&!reducedM())b.animate([{transform:"translate(-50%,-50%) scale(.85)"},{transform:"translate(-50%,-50%) scale(1.08)"},{transform:"translate(-50%,-50%)"}],{duration:340,easing:"cubic-bezier(.3,1.3,.5,1)"})})};
    bg.querySelectorAll("[data-mod]").forEach(b=>b.onclick=()=>{if(b.dataset.mod===curMod)return;const dir=MODS.indexOf(b.dataset.mod)>MODS.indexOf(curMod)?1:-1;curMod=b.dataset.mod;drawPitch(dir)});
    drawPitch();
    /* se cambi numero o ruolo, le maglie sul campo si aggiornano */
    bg.querySelector("#p_num").addEventListener("input",()=>drawPitch());bg.querySelectorAll("input[name=p_role]").forEach(r=>r.addEventListener("change",()=>drawPitch()));
    bg.querySelector("#cancel").onclick=()=>{dropUps(null);closeSheet()};
    const del=bg.querySelector("#del"); if(del) del.onclick=()=>{if(del.dataset.c){dropUps(null);if(p.photo&&SB)SB.storage.from("foto").remove([p.photo]).catch(()=>{});S.players=S.players.filter(x=>x.id!==p.id);closeSheet();changed()}else{del.dataset.c=1;del.textContent="Conferma"}};
    bg.querySelector("#ok").onclick=()=>{
      const name=bg.querySelector("#p_name").value.trim(); if(!name){bg.querySelector("#p_name").focus();return}
      const r2=rv("p_role2");const n={id:p.id,num:+bg.querySelector("#p_num").value||0,name,role:rv("p_role")||"Centrocampista"};if(r2&&r2!==n.role)n.role2=r2;
      /* posizioni per modulo + riepilogo generico (serve alla sezione Giocatore e ai moduli non indicati) */
      Object.keys(mp).forEach(m=>{if(!Object.keys(mp[m]).length)delete mp[m]});
      if(Object.keys(mp).length){n.mpos=mp;const a=new Set(),b2=new Set();
        Object.entries(mp).forEach(([m,o])=>Object.entries(o).forEach(([i,v])=>{const k=(SLOTPOS[m]||[])[i];if(!k)return;(+v===2?a:b2).add(k)}));
        n.pos1=[...a];n.pos2=[...b2].filter(k=>!a.has(k))}
      else{n.pos1=p.pos1||[];n.pos2=p.pos2||[]}
      if(photo)n.photo=photo;dropUps(photo);if(p.photo&&p.photo!==photo&&SB)SB.storage.from("foto").remove([p.photo]).catch(()=>{});
      if(isNew)S.players.push(n);else S.players[S.players.findIndex(x=>x.id===p.id)]=n;
      closeSheet();changed();
    };
  },pvCard);
}
function editStandings(){
  const row=(r,i)=>`<tr data-i="${i}"><td><input id="st_t_${i}" value="${esc(r.team)}" aria-label="Squadra"></td>${["v","n","p","gf","gs"].map(k=>`<td><input id="st_${k}_${i}" type="number" min="0" inputmode="numeric" data-k="${k}" value="${esc(r[k])}" aria-label="${k}"></td>`).join("")}<td><button class="btn small danger" data-rm="${i}" aria-label="Rimuovi">×</button></td></tr>`;
  let rows=S.standings.map(r=>({...r}));
  const draw=bg=>{bg.querySelector("tbody").innerHTML=rows.map(row).join("");bg.querySelectorAll("[data-rm]").forEach(b=>b.onclick=()=>{read(bg);rows.splice(+b.dataset.rm,1);draw(bg)})};
  const read=bg=>{rows=[...bg.querySelectorAll("tbody tr")].map(tr=>{const i=tr.dataset.i;const o={team:tr.querySelector(`#st_t_${i}`).value.trim()};["v","n","p","gf","gs"].forEach(k=>o[k]=+tr.querySelector(`#st_${k}_${i}`).value||0);return o})};
  sheet(`<h3>Classifica</h3><p class="ev-sub" style="margin:0">Vinte, pareggiate, perse, gol fatti e subiti. Punti e posizione si calcolano da soli. Scrivi la tua squadra esattamente come "${esc(S.team)}" per evidenziarla.</p>
   <div class="tbl-wrap"><table class="st-edit"><thead><tr><th>Squadra</th><th>V</th><th>N</th><th>P</th><th>GF</th><th>GS</th><th></th></tr></thead><tbody></tbody></table></div>
   <button class="btn small" id="addRow">+ Squadra</button>
   <details><summary class="ev-sub" style="cursor:pointer">Nome squadra, categoria e stagione</summary>
    <div style="display:flex;flex-direction:column;gap:10px;margin-top:10px">
    <label class="field">Nome squadra<input id="s_team" value="${esc(S.team)}"></label>
    <div class="grid2"><label class="field">Categoria<input id="s_cat" value="${esc(S.categoria)}"></label><label class="field">Stagione<input id="s_sea" value="${esc(S.stagione)}"></label></div>
    <label class="field" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="s_ex" style="width:auto" ${S.esempio?"checked":""}> Mostra avviso "dati di esempio"</label></div>
   </details>
   <div class="sheet-actions"><span></span><div><button class="btn" id="cancel">Annulla</button><button class="btn primary" id="ok">Fatto</button></div></div>`,
  bg=>{
    draw(bg);
    bg.querySelector("#addRow").onclick=()=>{read(bg);rows.push({team:"",v:0,n:0,p:0,gf:0,gs:0});draw(bg)};
    bg.querySelector("#cancel").onclick=closeSheet;
    bg.querySelector("#ok").onclick=()=>{
      read(bg);
      const oldTeam=S.team;S.team=bg.querySelector("#s_team").value.trim()||S.team;
      S.standings=rows.filter(r=>r.team).map(r=>r.team===oldTeam?{...r,team:S.team}:r);
      S.categoria=bg.querySelector("#s_cat").value.trim();S.stagione=bg.querySelector("#s_sea").value.trim();
      S.esempio=bg.querySelector("#s_ex").checked;
      closeSheet();changed();
    };
  });
}

/* ---------- SALVATAGGIO ---------- */
function toast(msg){const t=document.createElement("div");t.className="toast";t.setAttribute("role","status");t.textContent=msg;document.body.appendChild(t);setTimeout(()=>t.remove(),Math.min(7000,2600+String(msg).length*45))}
function buildDoc(){
  const reset='<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style></head><body>';
  const keep=[...document.querySelectorAll("[data-keep]")];
  const head=keep.filter(el=>el.id!=="appjs").map(el=>el.outerHTML).join("\n");
  const js=keep.find(el=>el.id==="appjs").outerHTML;
  const json=JSON.stringify(S).replace(/</g,"\\u003c");
  return reset+head+'\n<div id="app"></div>\n<script type="application/json" id="data">'+json+'<\/script>\n'+js+"</body></html>";
}
async function save(){if(FAM)return false;
  if(!SB||!MYID||saving)return false;saving=true;const wasFailed=saveFailed;
  const snap=JSON.stringify(stripLogos(S));
  try{const {data,error}=await SB.from("app_state").update({data:JSON.parse(snap),updated_by:MYID}).eq("id","main").select("updated_at").single();
    if(error)throw error;
    REMOTE_AT=data&&data.updated_at||REMOTE_AT;saving=false;saveFailed=false;cacheS();setPending(false);
    if(JSON.stringify(stripLogos(S))===snap)dirty=false;else autosave();
    if(wasFailed)render();return true}
  catch(e){saving=false;saveFailed=true;cacheS();setPending(true);
    toast(!navigator.onLine?"Sei offline: le modifiche restano sul telefono e le salvo appena torna la connessione.":"Salvataggio non riuscito. Riprova tra poco.");
    render();return false}
}

/* iPad e computer in orizzontale: le sezioni stanno in una colonna a sinistra, la pillola scorre in verticale */
const SIDEBAR=()=>!!(window.matchMedia&&matchMedia("(min-width:900px) and (orientation: landscape)").matches);
const gOff=b=>SIDEBAR()?b.offsetTop:b.offsetLeft, gLen=b=>SIDEBAR()?b.offsetHeight:b.offsetWidth;
const gTr=(p,sq)=>SIDEBAR()?`translateY(${p}px)${sq?` scale(${sq[1]},${sq[0]})`:""}`:`translateX(${p}px)${sq?` scale(${sq[0]},${sq[1]})`:""}`;
function glassX(){const g=$("#glass");if(!g)return 0;try{const m=new DOMMatrixReadOnly(getComputedStyle(g).transform);return SIDEBAR()?m.m42:m.m41}catch(_){return 0}}
function placeGlass(fromX){
  const g=$("#glass"),b=document.querySelector('.tabbar button[aria-current="page"]');if(!g||!b)return;
  const x=gOff(b),w=gLen(b);if(SIDEBAR()){g.style.height=w+"px";g.style.width=""}else{g.style.width=w+"px";g.style.height=""}
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(fromX==null||reduced||Math.abs(fromX-x)<1){g.style.transition="none";g.style.transform=gTr(x);void g.offsetWidth;g.style.transition="";return}
  g.style.transition="none";g.style.transform=gTr(fromX,[1.18,.86]);void g.offsetWidth;g.style.transition="";
  requestAnimationFrame(()=>{g.style.transform=gTr(x)});
}
function goTab(t,fromX){
  if(t===tab)return;
  const from=ORDER.indexOf(tab),to=ORDER.indexOf(t);anim=to>from?"a-in-l":"a-in-r";
  pillFromX=fromX??glassX();if(t==='giocatore'){if(CUR_F){const pid=CUR_F.pid;if(KID_GOALS.pid===pid&&KID_GOALS.list)setTimeout(()=>loadKidGoals(pid),700)}else setTimeout(loadKid,700)}if(t==='tattica'&&tab!=='tattica'){tMatch=null;tPer=0;tFirst=true}tab=t;try{history.replaceState(null,"","#"+tab)}catch(_){location.hash=tab}
  render();window.scrollTo(0,0);autosave();
}
/* trascinamento della "goccia" sul menu: segue il dito senza ritardi.
   Misure prese una volta all'inizio, un solo aggiornamento per fotogramma, niente transizioni mentre si trascina. */
function bindGlass(){
  const bar=document.querySelector(".tabbar .in"),g=$("#glass");if(!bar||!g)return;
  const btns=[...bar.querySelectorAll("button")];let st=null,raf=0;
  const V=SIDEBAR(),cp=e=>V?e.clientY:e.clientX,tr=(p,sq)=>V?`translate3d(0,${p}px,0)${sq?` scale(${sq[1]},${sq[0]})`:""}`:`translate3d(${p}px,0,0)${sq?` scale(${sq[0]},${sq[1]})`:""}`;
  const near=(c,M)=>{let bi=0,bd=1e9;M.cs.forEach((x,i)=>{const d=Math.abs(x-c);if(d<bd){bd=d;bi=i}});return bi};
  const frame=()=>{raf=0;if(!st||!st.drag)return;const M=st.m,x=Math.min(M.max,Math.max(4,st.gx+st.dx));
    const sx=1+Math.min(.22,st.v*.3);g.style.transform=tr(x,[1.08*sx,1.08/sx]);st.cx=x;
    const i=near(x+M.gl/2,M);if(i!==st.hi){if(st.hi!=null)btns[st.hi].classList.remove("hov");btns[i].classList.add("hov");st.hi=i}};
  bar.onpointerdown=e=>{const gl=V?g.offsetHeight:g.offsetWidth;
    st={x:cp(e),gx:glassX(),dx:0,v:0,drag:false,lx:cp(e),lt:performance.now(),cx:glassX(),id:e.pointerId,hi:null,
      m:{gl,max:(V?bar.clientHeight:bar.clientWidth)-gl-4,cs:btns.map(b=>(V?b.offsetTop:b.offsetLeft)+(V?b.offsetHeight:b.offsetWidth)/2)}}};
  bar.onpointermove=e=>{if(!st)return;const c=cp(e),dx=c-st.x;
    if(!st.drag){if(Math.abs(dx)<7)return;st.drag=true;try{bar.setPointerCapture(st.id)}catch(_){}g.style.transition="none";g.classList.add("lift")}
    const now=performance.now();st.v=st.v*.6+.4*Math.abs(c-st.lx)/Math.max(8,now-st.lt);st.lx=c;st.lt=now;st.dx=dx;
    if(!raf)raf=requestAnimationFrame(frame)};
  const end=()=>{if(!st)return;const s=st;st=null;if(raf){cancelAnimationFrame(raf);raf=0}if(!s.drag)return;
    g.classList.remove("lift");g.style.transition="";btns.forEach(b=>b.classList.remove("hov"));
    dragJustEnded=true;setTimeout(()=>dragJustEnded=false,60);
    const t=ORDER[near(s.cx+s.m.gl/2,s.m)];
    if(t===tab){g.style.transform=gTr(gOff(btns[ORDER.indexOf(t)]));return}
    goTab(t,s.cx)};
  bar.onpointerup=end;bar.onpointercancel=end;
}
addEventListener("resize",()=>placeGlass(null));
function bindPushAsk(){const y=$("#paYes"),n=$("#paNo");if(!y)return;
  const gone=()=>{try{localStorage.setItem("ab-push-ask","1")}catch(_){}const c=$(".push-ask");if(c){c.style.transition="opacity .25s,transform .25s";c.style.opacity=0;c.style.transform="scale(.97)";setTimeout(()=>{const y0=scrollY;render();scrollTo(0,y0)},260)}};
  n.onclick=gone;y.onclick=async()=>{y.disabled=true;const ok=await pushSub(true).catch(()=>false);toast(ok?"Notifiche attivate":"Notifiche non attivate");gone()}}
/* colonna di destra della Home: parte alla stessa altezza del tasto "+ Impegno" (anche con l'avviso delle notifiche sopra) */
/* colonne laterali (schermo largo): quello che si scorre sopra di loro muove solo loro, mai la pagina,
   anche se un attimo prima stavi scorrendo la colonna centrale; se non hanno niente da scorrere, non si muove nulla */
function trapScroll(el){if(!el||el._trap)return;el._trap=1;
  const on=()=>WIDE()&&getComputedStyle(el).position!=="static";
  el.addEventListener("wheel",ev=>{if(!on()||ev.ctrlKey)return;ev.preventDefault();
    const k=ev.deltaMode===1?32:ev.deltaMode===2?el.clientHeight:1;el.scrollTop+=ev.deltaY*k},{passive:false});
  let y0=0;el.addEventListener("touchstart",ev=>{y0=ev.touches[0].clientY},{passive:true});
  el.addEventListener("touchmove",ev=>{if(!on()||ev.touches.length>1)return;const y=ev.touches[0].clientY,dy=y0-y,max=el.scrollHeight-el.clientHeight;
    /* niente da scorrere in quella direzione: il gesto si ferma qui invece di passare alla pagina */
    if(max<=0||(dy<0&&el.scrollTop<=0)||(dy>0&&el.scrollTop>=max-1))ev.preventDefault()},{passive:false})}
/* fondo della striscia blu in alto (cambia con la barra di stato dell'iPad e con l'app installata): le colonne fisse partono da lì */
function hdrB(){const h=document.querySelector("header.top");const b=h?Math.round(h.getBoundingClientRect().bottom):72;document.documentElement.style.setProperty("--hdrB",b+"px");return b}
addEventListener("resize",()=>{hdrB();if(typeof rskPlace==="function")rskPlace()});
/* colonna destra separata: parte all'altezza del primo titolo (sotto un eventuale avviso), mai sotto la striscia blu */
function hsTop(){const hs=document.querySelector("body .hside");if(!hs||getComputedStyle(hs).position!=="fixed")return;
  const ref=document.querySelector("main.home3 section h2"),abs=el=>{let y=0;for(;el;el=el.offsetParent)y+=el.offsetTop;return y};
  const t=Math.max(hdrB()+16,ref?abs(ref):0);document.documentElement.style.setProperty("--hsTop",t+"px")}
addEventListener("resize",()=>hsTop());
/* Rosa su schermo largo con un giocatore già aperto: durante l'entrata della sezione il riquadro fisso
   verrebbe trascinato dall'animazione (salto visibile). Resta nascosto finché l'entrata finisce, poi compare
   già al suo posto; l'elenco delle schede si mette subito sotto, senza scivolare. */
function rosaEnter(){const m=document.querySelector("main.ros3");if(!m||!WIDE())return;
  const a=document.querySelector("aside.rsk");if(a){a.style.transition="none";rskPlace();void a.offsetHeight;requestAnimationFrame(()=>a.style.transition="")}
  if(!m.querySelector(".plw.open")||!/\ba-(in-l|in-r|fade|open)\b/.test(m.className))return;
  m.classList.add("pl-wait");setTimeout(()=>{m.classList.remove("pl-wait");rskPlace()},620)}
function bindTraps(){hdrB();hsTop();rosaEnter();document.querySelectorAll("main.ros3 .pl-det-in,aside.rsk .rsk-list,aside.hside").forEach(trapScroll);
  const ro=document.getElementById("rskOpen");if(ro)ro.onclick=openRskSheet;
  document.querySelectorAll("[data-rsk]").forEach(b=>b.onclick=()=>openScheda(b.dataset.rsk));rskPlace()}
function bind(){bindPushAsk();bindTodo();bindTraps();
  document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{if(dragJustEnded)return;if(b.dataset.tab===tab){window.scrollTo({top:0,behavior:"smooth"});return}goTab(b.dataset.tab)});
  const sv=$("#save");if(sv)sv.onclick=save;
  const pm=$("#prevM"),nm=$("#nextM");
  if(pm)pm.onclick=()=>{calAnim="cal-r";calM--;if(calM<0){calM=11;calY--}render()};
  if(nm)nm.onclick=()=>{calAnim="cal-l";calM++;if(calM>11){calM=0;calY++}render()};
  document.querySelectorAll("[data-day]").forEach(b=>b.onclick=()=>{dayTouched=!(dayTouched&&selDay===b.dataset.day);selDay=b.dataset.day;dayAnim=true;const d=pd(selDay);if(d.getMonth()!==calM)calAnim=d<new Date(calY,calM,1)?"cal-r":"cal-l";calY=d.getFullYear();calM=d.getMonth();render()});
  document.querySelectorAll("[data-edit-ev]").forEach(b=>b.onclick=()=>editEvent(b.dataset.editEv));
  document.querySelectorAll("[data-edit-pl]").forEach(b=>b.onclick=()=>{unswipeAll();editPlayer(b.dataset.editPl)});
  document.querySelectorAll('[data-add="event"]').forEach(b=>b.onclick=()=>editEvent(null));
  document.querySelectorAll('[data-add="match"]').forEach(b=>b.onclick=()=>editEvent(null,"partita"));
  document.querySelectorAll('[data-add="player"]').forEach(b=>b.onclick=()=>editPlayer(null));
  const es=$("#editSt");if(es)es.onclick=editStandings;
  document.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>goTab(b.dataset.go));
  document.querySelectorAll("[data-att]").forEach(b=>b.onclick=()=>FAM?openEvent(b.dataset.att,b):openTrain(b.dataset.att,b));
  bindPres();
  document.querySelectorAll("[data-match]").forEach(el=>el.onclick=()=>openMatch(el.dataset.match,el));
  /* un allenamento apre la sua schermata, con Resoconto e Presenze e RPE */
  const openEv=el=>{const ev=S.events.find(x=>x.id===el.dataset.open);
    if(ev&&ev.type!=="partita"&&!FAM){openTrain(ev.id,el);return}
    if(ev&&canEdit&&!FAM&&matchStarted(ev)){openMatch(ev.id,el,!played(ev));return}
    openEvent(el.dataset.open,el)};
  document.querySelectorAll("[data-open]").forEach(el=>{el.onclick=()=>openEv(el);el.onkeydown=k=>{if(k.key==="Enter"||k.key===" "){k.preventDefault();openEv(el)}}});
  bindTattica();
  bindRosa();bindPhotos();
}
addEventListener("keydown",e=>{if(e.key==="Escape"){closeSheet();closeMatch();const o=$("#evOpen .evo-back");o&&o.click()}});
addEventListener("hashchange",()=>{const h=location.hash.slice(1);if(ORDER.includes(h)&&h!==tab)goTab(h)});
addEventListener("beforeunload",e=>{if(dirty&&!saving){e.preventDefault();e.returnValue=""}});

if(RESUME){if(RESUME.tMatch)tMatch=RESUME.tMatch;if(RESUME.tPer)tPer=RESUME.tPer;if(RESUME.tEdit)tEdit=true;if(RESUME.selDay){selDay=RESUME.selDay;calY=RESUME.calY;calM=RESUME.calM}}
render();
if(RESUME){window.scrollTo(0,RESUME.y||0);if(RESUME.mOpen)openMatch(RESUME.mOpen,null);
  if(RESUME.back){const row=document.querySelector(`#app [data-match="${RESUME.back}"]`);if(row)row.classList.add("returned")}}
function dropBoot(slow){const b=document.getElementById("boot");if(!b)return;if(!slow){b.remove();return}
  b.style.transition="opacity .35s ease";requestAnimationFrame(()=>{b.style.opacity="0"});setTimeout(()=>b.remove(),400)}
function runSplash(){if(RESUME&&ABD_ME){RESUME=null;anim="a-open";document.body.classList.add("ready");render();dropBoot(true);return}
  const sp=document.createElement("div");sp.className="splash";if(ABD_ME)sp.setAttribute("aria-hidden","true");
  sp.innerHTML=`<canvas></canvas><div class="sp-row"><div class="sp-logo-wrap"><img class="sp-logo" src="${LOGO}" alt=""><div class="sp-sheen" style="--m:url('${LOGO}')"></div></div><div class="sp-side"><div class="sp-line"></div><div class="sp-text"><span>Alta</span><span>Brianza</span></div></div></div>`;
  document.body.appendChild(sp);
  /* il logo resta fermo al centro, come all'avvio, finché l'animazione è pronta a partire */
  /* a tutto schermo come l'immagine d'avvio di iPhone (anche sotto la barra in basso) */
  if(window.ABTRI&&ABTRI.fh){sp.style.bottom="auto";sp.style.height=ABTRI.fh()+"px"}
  /* lo stesso stemma dell'avvio passa nell'intro, già caricato: nessun buco */
  /* si parte dal blu scuro dell'avvio: l'intro emerge piano da lì */
  sp.style.opacity="0";const hold={remove(){}},still=null;

  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const q=s=>sp.querySelector(s);
  const row=q(".sp-row"),wrap=q(".sp-logo-wrap"),line=q(".sp-line"),[t1,t2]=sp.querySelectorAll(".sp-text span"),sheen=q(".sp-sheen");
  /* sfondo a triangoli blu che luccicano piano */
  const cv=q("canvas"),cx=cv.getContext("2d");let tris=[],raf=0,t0=performance.now(),alive=true;
  const shades=[[20,48,150],[26,58,170],[16,38,128],[32,70,190],[14,30,110],[24,52,160]];
  const T=window.ABTRI;
  function build(){const z=T.size(cv);tris=T.build(z.W,z.H)}
  function draw(now){
    const t=(now-t0)/1000;cx.clearRect(0,0,cv.width,cv.height);T.draw(cx,tris,t);
    if(alive&&!reduced)raf=requestAnimationFrame(draw);
  }
  let t0set=false;build();draw(performance.now());addEventListener("resize",()=>{if(alive){if(window.ABTRI&&ABTRI.fh)sp.style.height=ABTRI.fh()+"px";build();if(reduced)draw(performance.now())}});

  let done=false;
  const hide=()=>{if(done)return;done=true;clearTimeout(safety);anim="a-open";document.body.classList.add("ready");render();setTimeout(()=>{if(anim==="a-open")anim=""},1400);
    const end=()=>{alive=false;cancelAnimationFrame(raf);sp.remove()};
    if(reduced||!sp.animate){end();return}
    row.animate([{transform:getComputedStyle(row).transform==="none"?"none":getComputedStyle(row).transform,opacity:1,filter:"blur(0)"},{transform:"scale(1.08)",opacity:0,filter:"blur(6px)"}],{duration:550,easing:"cubic-bezier(.4,0,.2,1)",fill:"forwards"});
    sp.animate([{opacity:1},{opacity:0}],{duration:650,delay:120,easing:"ease",fill:"forwards"}).onfinish=end;
  };
  sp.addEventListener("click",()=>{if(ABD_ME)hide()});
  /* primo accesso: dopo l'animazione compare il tasto Accedi */
  let gated=false;
  const gate=async()=>{await sessReady;
    if(!IS_APP&&!webOK()){if(gated)return;gated=true;clearTimeout(safety);showInstall();return}
    if(ABD_ME){hide();return}if(gated)return;gated=true;clearTimeout(safety);showLogin()};
  /* aperta dal link (non dall'icona): prima si installa nella schermata Home */
  function showInstall(){
    const ua=navigator.userAgent||"",isIOS=/iPad|iPhone|iPod/.test(ua)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
    const isPad=isIOS&&(/iPad/.test(ua)||Math.min(screen.width,screen.height)>=700),isAndroid=/Android/i.test(ua);
    const inApp=/FBAN|FBAV|Instagram|Line\/|WhatsApp|GSA\//.test(ua)||(isIOS&&!/Safari\//.test(ua));
    const iosV=(()=>{const m=ua.match(/OS (\d+)_/);return m?+m[1]:0})(),newSafari=iosV>=26;
    const SH='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/></svg>';
    const PL='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
    const DOTS='<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
    const VD='<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';
    const ICO=`<img src="icons/apple-touch-icon.png" alt="" width="22" height="22" style="border-radius:6px">`;
    const step=(n,ic,t)=>`<li><span class="in-n">${n}</span><span class="in-ic">${ic}</span><span>${t}</span></li>`;
    let steps="",arrow="",btn="",note="";
    if(inApp){
      steps=step(1,isIOS?DOTS:VD,`Tocca il menu del browser ${isIOS?"(in basso o in alto)":"(i tre puntini)"}`)+step(2,isIOS?"🧭":"🌐",`Scegli <b>Apri in ${isIOS?"Safari":"Chrome"}</b>`)+step(3,PL,"Lì potrai aggiungerla alla Home");
      note="Da WhatsApp o Instagram non si può installare: va aperta nel browser.";
    }else if(isIOS){
      steps=step(1,SH,"Tocca <b>Condividi</b>")
        +step(2,PL,"Scorri e tocca <b>Aggiungi alla schermata Home</b>")+step(3,ICO,"Apri l'app dall'icona <b>Alta Brianza</b>");
      arrow=isPad?"top":(newSafari?"br":"bc");
      note="Se l'hai aperta da WhatsApp e non trovi l'opzione, aprila prima in Safari.";
    }else if(isAndroid){
      btn=`<button type="button" class="sp-go" id="inGo" ${window.__bip?"":"hidden"}>Installa</button>`;
      steps=step(1,VD,"Tocca il menu <b>⋮</b> di Chrome")+step(2,PL,"Scegli <b>Installa app</b> o <b>Aggiungi a schermata Home</b>")+step(3,ICO,"Apri l'app dall'icona <b>Alta Brianza</b>");
    }else{
      steps=step(1,"📱","Apri questo link <b>dal telefono</b>")+step(2,PL,"Aggiungila alla schermata Home")+step(3,ICO,"Aprila dall'icona <b>Alta Brianza</b>");
    }
    const lg=document.createElement("div");lg.className="sp-login";
    lg.innerHTML=`<div class="sp-form sp-inst" role="dialog" aria-label="Installa l'app">
        <b class="sp-ft">Installa l'app</b>
        <p class="in-sub">La trovi nella Home e si apre a tutto schermo, come un'app vera.</p>
        ${btn}<ol class="in-steps">${steps}</ol>
        ${note?`<p class="in-note">${note}</p>`:""}
        <button type="button" class="in-web" id="inWeb">Continua nel browser</button>
      </div>${arrow?`<div class="in-arrow ${arrow}" aria-hidden="true"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v15M6 13l6 6 6-6"/></svg></div>`:""}`;
    sp.appendChild(lg);sp.removeAttribute("aria-hidden");
    requestAnimationFrame(()=>{lg.classList.add("in");sp.classList.add("login-open")});
    lg.addEventListener("click",e=>e.stopPropagation());
    const go=lg.querySelector("#inGo");
    if(go){const show=()=>{go.hidden=false;lg.querySelector(".in-steps").classList.add("alt");lg.querySelector(".in-sub").textContent="Un tocco e la trovi nella Home, a tutto schermo come un'app vera. Oppure:"};if(window.__bip)show();else window.__bipcb=show;
      go.onclick=async()=>{const ev=window.__bip;if(!ev)return;ev.prompt();try{const r=await ev.userChoice;if(r&&r.outcome==="accepted"){go.textContent="Installata! Aprila dalla Home";go.classList.add("ok");go.disabled=true}}catch(_){}window.__bip=null}}
    lg.querySelector("#inWeb").onclick=()=>{try{localStorage.setItem("ab-web","1")}catch(_){}
      lg.style.transition="opacity .3s ease";lg.style.opacity="0";sp.classList.remove("login-open");
      setTimeout(()=>{lg.remove();gated=false;gate()},320)};
  }
  function showLogin(){
    const lg=document.createElement("div");lg.className="sp-login";
    lg.innerHTML=`<button type="button" class="sp-acc" id="spAcc">Accedi</button>
      <form class="sp-form" id="spForm" novalidate autocomplete="on">
        <button type="button" class="sp-x" id="spX" aria-label="Chiudi">×</button>
        <b class="sp-ft">Accedi</b>
        ${(()=>{const l=accList().filter(a=>!a.fam),fr=followRowsHTML("sp-ac");return l.length||fr?`<div class="sp-accs"><small>Account salvati</small>${fr}${l.map(a=>`<button type="button" class="sp-ac" data-sacc="${esc(a.id)}"><span class="pp-av">${esc(((a.me||{}).first||"?")[0])}${esc(((a.me||{}).last||"?")[0])}</span><span><b>${esc(accName(a))}</b><small>${a.fam?"Famiglia":"Mister"}</small></span></button>`).join("")}<small class="sp-or">oppure entra con un altro account</small></div>`:""})()}
        <div class="sp-seg" role="tablist" aria-label="Come vuoi entrare"><button type="button" role="tab" data-mode="m" aria-selected="true" class="on">Mister</button><button type="button" role="tab" data-mode="f" aria-selected="false">Genitore / giocatore</button></div>
        <div class="sp-pane" data-pane="f" hidden><div id="spFam"></div></div>
        <div class="sp-pane" data-pane="m">
        <label>Nome e cognome<input id="spName" autocomplete="username" autocapitalize="words" enterkeyhint="next" placeholder="Es. Mario Rossi"></label>
        <label>Codice persona<span class="sp-pw"><input id="spCode" type="password" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="Il tuo codice"><button type="button" class="sp-eye" id="spEye" aria-label="Mostra codice" aria-pressed="false"><svg class="e-on" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg><svg class="e-off" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17.4 17.4 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg></button></span></label>
        <p class="sp-err" id="spErr" role="alert"></p>
        <button type="submit" class="sp-go" id="spGo">Entra</button>
        </div>
      </form>`;
    sp.appendChild(lg);
    let busy=false;
    const acc=lg.querySelector("#spAcc"),form=lg.querySelector("#spForm"),nm=lg.querySelector("#spName"),cd=lg.querySelector("#spCode"),err=lg.querySelector("#spErr"),go=lg.querySelector("#spGo");
    requestAnimationFrame(()=>lg.classList.add("in"));
    const open=on=>{sp.classList.toggle("login-open",on);if(on){setTimeout(()=>nm.focus({preventScroll:true}),320)}else{nm.blur();cd.blur();err.textContent=""}};
    acc.onclick=e=>{e.stopPropagation();open(true)};
    lg.querySelector("#spX").onclick=e=>{e.stopPropagation();open(false)};
    lg.querySelectorAll("[data-sacc]").forEach(b=>b.onclick=async e=>{e.preventDefault();e.stopPropagation();if(busy)return;busy=true;b.classList.add("busy");
      const ok=await accSwitch(b.dataset.sacc,false,true);busy=false;b.classList.remove("busy");
      if(!ok){b.remove();return}
      lg.style.transition="opacity .35s ease, transform .45s cubic-bezier(.4,0,.2,1)";lg.style.opacity="0";lg.style.transform="translateY(-10px) scale(.97)";hide()});
    lg.addEventListener("click",e=>e.stopPropagation());
    /* genitore / giocatore: annata → codice squadra (solo la prima volta) → chi sei */
    let mode="m";const fam=lg.querySelector("#spFam");
    const finish=()=>{lg.style.transition="opacity .35s ease, transform .45s cubic-bezier(.4,0,.2,1)";lg.style.opacity="0";lg.style.transform="translateY(-10px) scale(.97)";hide()};
    bindFollowRows(lg);lg.querySelectorAll("[data-fol]").forEach(b=>{const f0=b.onclick;b.onclick=async e=>{if(busy)return;busy=true;await f0(e);busy=false;if(FAM&&CUR_F)finish()}});
    const setMode=m=>{mode=m;lg.querySelectorAll(".sp-seg button").forEach(b=>{const on=b.dataset.mode===m;b.classList.toggle("on",on);b.setAttribute("aria-selected",on)});
      lg.querySelectorAll(".sp-pane").forEach(p=>p.hidden=p.dataset.pane!==m);err.textContent="";if(m==="f")famStep("team")};
    lg.querySelectorAll(".sp-seg button").forEach(b=>b.onclick=e=>{e.preventDefault();setMode(b.dataset.mode)});
    const back=to=>`<button type="button" class="sp-back" data-back="${to}">‹ Indietro</button>`;
    function famStep(step,team,extra){
      if(step==="team"){fam.innerHTML=`<small class="sp-st">Scegli la tua annata</small><div class="sp-teams">${TEAMS.map(t=>`<button type="button" class="sp-team" data-team="${t.k}">${crestImg(S.team||"Alta Brianza",true,"sm")}<span><b>${esc(t.cat)}</b><small>Stagione ${esc(t.season)} · nati nel ${esc(t.born)}</small></span><i>›</i></button>`).join("")}</div>`;
        fam.querySelectorAll("[data-team]").forEach(b=>b.onclick=async()=>{const t=teamOf(b.dataset.team);b.classList.add("busy");
          const ss=await famEnsure(t).catch(()=>null);b.classList.remove("busy");if(ss)famStep("kid",t,ss);else famStep("code",t)});return}
      if(step==="code"){fam.innerHTML=`${back("team")}<small class="sp-st">${esc(team.cat)} · codice squadra</small>
        <label>Codice squadra<small class="sp-hint">Lo trovi nel messaggio del gruppo della squadra. Si scrive una volta sola su questo telefono.</small><input id="spTCode" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="Lo trovi nel gruppo della squadra"></label>
        <p class="sp-err" id="spTErr" role="alert"></p><button type="button" class="sp-go" id="spTGo">Avanti</button>`;
        const inp=fam.querySelector("#spTCode"),te=fam.querySelector("#spTErr"),tg=fam.querySelector("#spTGo");
        const goC=async()=>{if(busy)return;if(!inp.value.trim()){te.textContent="Scrivi il codice squadra.";shake();return}
          busy=true;tg.disabled=true;tg.innerHTML='<span class="spin" aria-hidden="true"></span>Avanti';
          try{if(!FAM&&MYID)await accRemember();const ss=await famEnsure(team,inp.value);busy=false;inp.blur();famStep("kid",team,ss)}
          catch(x){busy=false;tg.disabled=false;tg.textContent="Avanti";te.textContent=(x&&x.msg)||"Codice non corretto.";shake()}};
        tg.onclick=goC;inp.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();goC()}});
        if(extra){inp.value=extra;goC()}else setTimeout(()=>inp.focus({preventScroll:true}),200);bindBack();return}
      if(step==="kid"){fam.innerHTML=`${back("team")}<small class="sp-st">Chi sei?</small><div class="sp-kids"><span class="spin" aria-hidden="true"></span></div>`;bindBack();
        const box=fam.querySelector(".sp-kids");
        teamPlayers().then(pl=>{pl.sort((a,b)=>(+a.num||99)-(+b.num||99));const all=pl;
          box.innerHTML=all.map(p=>`<button type="button" class="sp-kid${p._demo?" demo":""}" data-kid="${esc(p.id)}">${photoBox(p,"kid-ph")}<span class="kid-n">${esc(p.num)}</span><b>${esc(p.name)}</b>${p._demo?"<small>prova</small>":""}</button>`).join("")||'<span class="ev-sub">Nessun ragazzo in rosa.</span>';
          bindPhotos(box);
          box.querySelectorAll("[data-kid]").forEach(b=>b.onclick=async()=>{if(busy)return;busy=true;b.classList.add("busy");
            const kid=all.find(p=>p.id===b.dataset.kid);
            try{await followEnter(team,kid._demo?DEMO_KID:kid,extra);finish()}catch(x){console.error(x);busy=false;b.classList.remove("busy");toast("Non riesco a entrare: riprova")}})})
        .catch(()=>{box.innerHTML='<span class="sp-err">Non riesco a caricare la rosa: controlla la connessione.</span>'});return}}
    function bindBack(){fam.querySelectorAll("[data-back]").forEach(b=>b.onclick=e=>{e.preventDefault();famStep(b.dataset.back)})}
    const lnk=(()=>{try{const u=new URL(location.href);return {a:u.searchParams.get("a"),c:u.searchParams.get("c")}}catch(_){return {}}})();
    if(LOGIN_MODE==="fam"||lnk.a){setTimeout(()=>{open(true);setMode("f");const t=teamOf(lnk.a);if(t&&lnk.c){famStep("code",t,lnk.c);try{history.replaceState(null,"",location.pathname)}catch(_){}}},60)}
    LOGIN_MODE=null;
    const eye=lg.querySelector("#spEye");
    eye.addEventListener("pointerdown",e=>e.preventDefault()); /* la tastiera resta aperta */
    eye.onclick=e=>{e.preventDefault();e.stopPropagation();const show=cd.type==="password";cd.type=show?"text":"password";
      eye.setAttribute("aria-pressed",show);eye.setAttribute("aria-label",show?"Nascondi codice":"Mostra codice");eye.classList.toggle("on",show)};
    nm.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();cd.focus()}});
    const norm=t=>t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().split(/\s+/).filter(Boolean);
    form.onsubmit=async e=>{e.preventDefault();if(busy||mode!=="m")return;err.textContent="";
      const w=norm(nm.value);
      if(!w.length||!cd.value.trim()){err.textContent=w.length?"Scrivi il codice.":"Scrivi il nome e il codice.";shake();return}
      busy=true;go.disabled=true;go.innerHTML='<span class="spin" aria-hidden="true"></span>Entra';
      try{const me=await abdSignIn(w,cd.value);
        nm.blur();cd.blur();go.disabled=false;go.classList.add("ok");go.textContent=FAM?"Benvenuti!":"Ciao "+me.first+"!";
        setTimeout(()=>{lg.style.transition="opacity .35s ease, transform .45s cubic-bezier(.4,0,.2,1)";lg.style.opacity="0";lg.style.transform="translateY(-10px) scale(.97)";hide()},650)}
      catch(x){busy=false;go.disabled=false;go.textContent="Entra";err.textContent=(x&&x.msg)||"Accesso non riuscito.";shake()}};
    function shake(){if(!reduced&&form.animate)form.animate([{transform:"translateX(0)"},{transform:"translateX(-9px)"},{transform:"translateX(8px)"},{transform:"translateX(-5px)"},{transform:"translateX(0)"}],{duration:380,easing:"ease-out"})}
  }

  let fl;try{fl=document.fonts&&document.fonts.load?document.fonts.load('700 40px "Antonio"').catch(()=>{}):null}catch(_){fl=null}
  const fontReady=Promise.race([fl||Promise.resolve(),new Promise(r=>setTimeout(r,700))]);
  const safety=setTimeout(()=>gate(),4500); /* in ogni caso l'intro si chiude */
  const showFinal=()=>{sp.style.opacity="1";dropBoot(false);[wrap,t1,t2,line].forEach(el=>{el.style.opacity=1;el.style.transform="none"})};
  if(reduced||!sp.animate){sp.style.opacity="1";dropBoot(false);
    [wrap,t1,t2,line].forEach(el=>{el.style.opacity=1;el.style.transform="none"});
    setTimeout(gate,1600);return;
  }
  /* il logo entra subito, centrato */
  const E="cubic-bezier(.16,1,.3,1)", S="cubic-bezier(.65,0,.35,1)";
  fontReady.then(()=>{try{
    const rw=row.getBoundingClientRect().width, lw=wrap.getBoundingClientRect().width;
    const dx=(rw-lw)/2;
    const D=380; /* pausa sul blu scuro: copre l'attimo di assestamento all'apertura */
    sp.animate([{opacity:0},{opacity:1}],{duration:700,delay:D,easing:"cubic-bezier(.4,0,.2,1)",fill:"forwards"}).onfinish=()=>{sp.style.opacity="1";dropBoot(false)};
    wrap.animate([
      {opacity:0,transform:`translateX(${dx}px) scale(.62)`,filter:"blur(14px)",easing:E},
      {opacity:1,transform:`translateX(${dx}px) scale(1.04)`,filter:"blur(0px)",offset:.38,easing:"ease-in-out"},
      {opacity:1,transform:`translateX(${dx}px) scale(1)`,filter:"blur(0px)",offset:.5,easing:S},
      {opacity:1,transform:"translateX(0px) scale(1)",filter:"blur(0px)"}],
      {duration:2000,delay:D,fill:"both"});
    sheen.animate([{backgroundPosition:"-150% 0"},{backgroundPosition:"250% 0"}],{duration:900,delay:D+650,easing:"ease-in-out",fill:"both"});
    line.animate([{opacity:0,transform:"scaleY(0)"},{opacity:1,transform:"scaleY(1)"}],{duration:650,delay:D+1250,easing:E,fill:"forwards"});
    [t1,t2].forEach((el,i)=>el.animate([
      {opacity:0,transform:"translateX(-28px)",filter:"blur(8px)",clipPath:"inset(0 100% 0 0)"},
      {opacity:1,transform:"translateX(0)",filter:"blur(0)",clipPath:"inset(0 0% 0 0)"}],
      {duration:850,delay:D+1400+i*140,easing:E,fill:"forwards"}));
    setTimeout(gate,D+3300);
  }catch(_){showFinal();setTimeout(gate,1200)}}).catch(()=>{showFinal();setTimeout(gate,1200)});
}
runSplash();
/* profilo in alto a destra: nome di chi è collegato ed Esci */
function closeProf(){const m=document.querySelector(".prof-pop");if(!m)return;m.classList.add("out");document.querySelector("#profBtn")?.setAttribute("aria-expanded","false");setTimeout(()=>m.remove(),200)}
document.addEventListener("click",e=>{
  const b=e.target.closest("#profBtn");
  if(b){e.stopPropagation();if(document.querySelector(".prof-pop:not(.out)")){closeProf();return}
    if(!ABD_ME)return;const r=b.getBoundingClientRect();
    const m=document.createElement("div");m.className="prof-pop";m.setAttribute("role","menu");
    m.style.top=(r.bottom+8)+"px";m.style.right=Math.max(12,innerWidth-r.right)+"px";
    m.innerHTML=`<div class="pp-who"><span class="pp-av">${esc(ABD_ME.first[0])}${esc(ABD_ME.last[0])}</span><div><small>Collegato come</small><b>${esc(ABD_ME.first)} ${esc(ABD_ME.last)}</b><em>${FAM?(CUR_F?"Genitore / giocatore":"Famiglia"):"Mister"}</em></div></div>
      <button class="pp-out" id="profOut" role="menuitem"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5M5 12h11"/></svg>${outLabel()}</button>`;
    document.body.appendChild(m);b.setAttribute("aria-expanded","true");
    m.querySelector("#profOut").onclick=ev=>{ev.stopPropagation();closeProf();doLogout()};
    return}
  if(!e.target.closest(".prof-pop"))closeProf();
},true);
function outLabel(){if(FAM&&CUR_F){const k=followKid();return "Smetti di seguire "+((k&&k.name||"").split(" ")[0]||"il ragazzo")}return "Esci"}
function doLogout(){
      const out=async()=>{try{if(SB)await SB.auth.signOut({scope:"local"})}catch(_){}
        try{if(rtChan){SB.removeChannel(rtChan);rtChan=null}}catch(_){}
        ABD_ME=null;MYID=null;art=null;canEdit=false;dirty=false;REMOTE_AT=null;
        try{["abd-user","ab-cache","ab-pending","ab-myid","ab-kid"].forEach(k=>localStorage.removeItem(k))}catch(_){}
        /* anche le copie dei PDF delle schede tenute sul dispositivo (contengono note sanitarie) */
        try{LOC._db=null;indexedDB.deleteDatabase("ab-local")}catch(_){}MYKID=null;kidLoaded=false;setFam(false);
        S=withLogos(null);RESUME=null;render();runSplash()};
      /* chi segue un ragazzo: smette di seguirlo; se ne segue altri passa a quelli, altrimenti a un account mister */
      if(FAM&&CUR_F){const cf=CUR_F,rest=follows().filter(f=>!(f.team===cf.team&&f.pid===cf.pid));followsSet(rest);setCurF(null);
        const nf=rest[0],om=accList().find(a=>!a.fam);
        const go2=async()=>{if(!rest.length)await pushForget();if(nf&&navigator.onLine&&await followSwitch(nf,true))return;
          if(om&&navigator.onLine){if(await accSwitch(om.id,true))return}
          if(!rest.length)famSessSet(cf.team,null);out()};
        go2();return}
      /* esce solo da questo account: se sul telefono ce n'è un altro salvato, si passa a quello */
      const gone=MYID,other=accList().find(a=>a.id!==gone&&!a.fam);
      const go=async()=>{await pushForget();if(gone)accForget(gone);if(other&&navigator.onLine){try{await SB.auth.signOut({scope:"local"})}catch(_){}
          if(await accSwitch(other.id,true))return}out()};
      if(dirty&&!saving&&canEdit&&art){clearTimeout(asT);save().finally(go)}else go()}
addEventListener("scroll",closeProf,{passive:true});

/* ---------- MENU LATERALE (come nel Fanta Consigliere) ---------- */
const DB_REGION="";  /* regione del server Supabase, da indicare nell'informativa */
function curTheme(){const t=document.documentElement.dataset.theme;return t==="light"||t==="dark"?t:"auto"}
let themeT=null;
function setTheme(t){const html=document.documentElement;clearTimeout(themeT);
  if(!reducedM()){html.classList.add("theme-anim");themeT=setTimeout(()=>html.classList.remove("theme-anim"),620)}
  if(t==="auto")delete html.dataset.theme;else html.dataset.theme=t;
  try{t==="auto"?localStorage.removeItem("ab-theme"):localStorage.setItem("ab-theme",t)}catch(_){}
  const sg=$("#themeSeg");if(sg){sg.dataset.val=t;sg.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.th===t)))}}
function drawerHTML(){const me=ABD_ME,th=curTheme();
  const ini=me?esc((me.first||"?")[0])+esc((me.last||"?")[0]):"";
  return `<div class="dr-head"><img src="${LOGO}" alt=""><div><b>Alta Brianza Calcio</b><small>${esc(S.categoria||"")} · ${esc(S.stagione||"")}</small></div></div>
    <button type="button" class="dr-btn" id="drSet" aria-expanded="false" aria-controls="drSetP"><span class="dr-ic"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></span>Impostazioni<span class="dr-chev" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></span></button>
    <div class="dr-pan" id="drSetP"><div class="dr-in">
      <strong>Notifiche</strong>
      ${(()=>{const st=pushState();
        if(st==="no")return `<small class="dr-note">Su iPhone e iPad le notifiche arrivano solo con l'app aggiunta alla schermata Home (Condividi → Aggiungi alla schermata Home).</small>`;
        if(st==="denied")return `<small class="dr-note">Bloccate: riattivale da Impostazioni del telefono → Notifiche → Alta Brianza.</small>`;
        if(st==="granted")return `<div class="push-on"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>Attive su questo dispositivo</div>${isOwnerAcc()?'<button type="button" class="btn small" id="drPushTest">Invia notifica di prova</button>':""}`;
        return `<button type="button" class="btn small primary" id="drPush">Attiva notifiche</button><small class="dr-note">Ti avvisiamo quando escono le convocazioni.</small>`})()}
      <strong>Aspetto</strong>
      <div class="seg3" id="themeSeg" data-val="${th}" role="group" aria-label="Aspetto">
        <button type="button" data-th="auto" aria-pressed="${th==="auto"}">Automatico</button>
        <button type="button" data-th="light" aria-pressed="${th==="light"}">☀ Chiaro</button>
        <button type="button" data-th="dark" aria-pressed="${th==="dark"}">☾ Scuro</button>
      </div>
      <small class="dr-note">Automatico segue l'impostazione del telefono.</small>
      <strong>App</strong>
      <small class="dr-note">${(()=>{const n=+APP_V;if(!(n>1e9))return "Si aggiorna da sola";const d=new Date(n*1000);return `Aggiornata il ${d.getDate()} ${MESI[d.getMonth()].toLowerCase()} ${d.getFullYear()} · si aggiorna da sola`})()}</small>
    </div></div>
    <button type="button" class="dr-btn" id="drPriv"><span class="dr-ic"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg></span>Informativa sulla privacy<span class="dr-chev r" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></span></button>
    ${isOwnerAcc()?`<button type="button" class="dr-btn" id="drBackup"><span class="dr-ic"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg></span><span>Scarica backup</span></button>`:""}
    ${me?`<div class="dr-prof">
      <div class="dr-pan up" id="drProfP"><div class="dr-in">
        ${accHTML()}
        ${FAM?"":`<button type="button" class="dr-act" id="drEdit"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>Modifica profilo</button>`}
        <button type="button" class="dr-act out" id="drOut"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5M5 12h11"/></svg>${outLabel()}</button>
      </div></div>
      <button type="button" class="dr-me" id="drMe" aria-expanded="false" aria-controls="drProfP">${(()=>{const ph=FAM&&CUR_F?(followKid()||{}).photo:myStaffPhoto();return `<span class="pp-av"${ph?` data-photo="${esc(ph)}"`:""}>${ini}</span>`})()}<span class="dr-me-t"><b>${esc(me.first)} ${esc(me.last)}</b><small>${FAM?(CUR_F?"Genitore / giocatore":"Famiglia"):"Mister"} · collegato</small></span><span class="dr-chev" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg></span></button>
    </div>`:""}`}
function openDrawer(){if($("#drawer"))return;
  const sc=document.createElement("div");sc.className="dr-scrim";sc.id="drScrim";
  const d=document.createElement("nav");d.className="drawer";d.id="drawer";d.setAttribute("aria-label","Menu");d.innerHTML=drawerHTML();
  document.body.append(sc,d);$("#menuBtn")?.setAttribute("aria-expanded","true");bindPhotos(d);
  /* niente blocco dello scorrimento sulla pagina (su iPhone faceva saltare la barra in alto):
     si fermano solo i trascinamenti sullo sfondo e sul menu quando non ha niente da scorrere */
  const stop=e=>{if(e.cancelable)e.preventDefault()};
  sc.addEventListener("touchmove",stop,{passive:false});sc.addEventListener("wheel",stop,{passive:false});
  d.addEventListener("touchmove",e=>{if(d.scrollHeight<=d.clientHeight+1)stop(e)},{passive:false});
  d.classList.add("open");sc.classList.add("on");
  if(!reducedM()&&d.animate){
    d.animate([{transform:"translate3d(-102%,0,0)"},{transform:"translate3d(0,0,0)"}],{duration:460,easing:"cubic-bezier(.32,.72,0,1)"});
    sc.animate([{opacity:0},{opacity:1}],{duration:400,easing:"ease-out"})}
  const q=x=>d.querySelector(x);
  const tg=(btn,pan)=>{const o=!pan.classList.contains("open");pan.classList.toggle("open",o);btn.setAttribute("aria-expanded",String(o))};
  q("#drSet").onclick=()=>tg(q("#drSet"),q("#drSetP"));
  q("#themeSeg").querySelectorAll("button").forEach(b=>b.onclick=()=>setTheme(b.dataset.th));
  d.querySelectorAll("[data-acc]").forEach(b=>b.onclick=async()=>{if(b.dataset.acc===MYID)return;b.classList.add("busy");closeDrawer();await accSwitch(b.dataset.acc)});
  const dp=q("#drPush");if(dp)dp.onclick=async()=>{dp.disabled=true;const ok=await pushSub(true).catch(()=>false);toast(ok?"Notifiche attivate":"Notifiche non attivate");closeDrawer()};
  const pt=q("#drPushTest");if(pt)pt.onclick=async()=>{pt.disabled=true;pt.textContent="Invio…";await pushSub(false).catch(()=>{});
    const r=await notifyTeam("Notifica di prova","Se la vedi, le notifiche funzionano su questo dispositivo.","test",true);
    pt.disabled=false;pt.textContent="Invia notifica di prova";
    toast(r&&!r.err?(r.sent?"Inviata: dovrebbe arrivare tra pochi secondi":"Questo dispositivo non risulta iscritto: riapri l'app e riprova"):notifyMsg(r).replace("notifica non inviata","prova non riuscita"))};
  bindFollowRows(d,closeDrawer);
  const aa=q("#accAdd");if(aa)aa.onclick=()=>{closeDrawer();setTimeout(accAdd,200)};
  q("#drPriv").onclick=()=>{closeDrawer();setTimeout(openPrivacy,180)};
  const dbk=q("#drBackup");if(dbk)dbk.onclick=()=>doBackup(dbk);
  const me=q("#drMe");if(me)me.onclick=()=>tg(me,q("#drProfP"));
  const ed=q("#drEdit");if(ed)ed.onclick=()=>{closeDrawer();setTimeout(editProfile,180)};
  const ou=q("#drOut");if(ou)ou.onclick=()=>{if(!ou.dataset.c){ou.dataset.c=1;ou.lastChild.textContent=FAM&&CUR_F?"Tocca di nuovo per confermare":"Tocca di nuovo per uscire";setTimeout(()=>{if(ou.isConnected){delete ou.dataset.c;ou.lastChild.textContent=outLabel()}},4000);return}closeDrawer();doLogout()};
  sc.onclick=closeDrawer;
  /* trascinando verso sinistra il menu si chiude */
  let sx=null;d.addEventListener("touchstart",e=>{sx=e.touches[0].clientX},{passive:true});
  d.addEventListener("touchend",e=>{if(sx!=null&&sx-e.changedTouches[0].clientX>60)closeDrawer();sx=null},{passive:true})}
function closeDrawer(){const d=$("#drawer"),sc=$("#drScrim");if(!d)return;d.id="";if(sc)sc.id="";
  d.classList.remove("open");sc&&sc.classList.remove("on");$("#menuBtn")?.setAttribute("aria-expanded","false");
  setTimeout(()=>{d.remove();sc&&sc.remove()},reducedM()?0:360)}
document.addEventListener("click",e=>{if(e.target.closest("#menuBtn")){e.stopPropagation();$("#drawer")?closeDrawer():openDrawer()}},true);
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeDrawer()});
function openPrivacy(){
  const ov=document.createElement("div");ov.className="evo prv";ov.id="prvOpen";document.body.appendChild(ov);lockScroll(true);
  const sec=(t,b)=>`<section class="card prv-s"><h4>${t}</h4>${b}</section>`;
  ov.innerHTML=`<button class="evo-back" aria-label="Indietro"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><div class="evo-in" role="dialog" aria-modal="true" aria-label="Informativa sulla privacy">
    <div class="cv-top"><span class="tr-ic prv-ic"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg></span><div><small>Informativa</small><b>Privacy e dati</b><span>Come l'app tratta i dati della squadra</span></div></div>
    ${sec("1. Chi è responsabile dei dati",`<p>Il titolare del trattamento è la società sportiva a cui appartiene la squadra (Alta Brianza Tavernerio). Gli allenatori e lo staff tecnico che usano l'app trattano i dati per conto della società e solo per le finalità descritte qui.</p><p>Per qualsiasi domanda ci si può rivolgere alla segreteria della società o ai mister della propria squadra.</p>`)}
    ${sec("2. Quali dati vengono trattati",`<ul><li><b>Giocatori</b>: nome, cognome, numero di maglia, ruolo e posizioni in campo</li><li><b>Allenamenti</b>: presenze, assenze e RPE, cioè la fatica percepita indicata a fine allenamento su una scala da 1 a 10</li><li><b>Partite</b>: convocazioni, formazioni, risultati, marcatori, note tecniche e link ai video delle partite</li><li><b>Organizzazione</b>: calendario, orari e luoghi di allenamenti e partite, contenuti degli allenamenti</li><li><b>Scheda giocatore</b> (visibile solo ai mister): data di nascita, piede preferito, valutazioni tecniche con commenti, punti di forza, aree di miglioramento, obiettivi e una breve nota su eventuali infortuni o problemi fisici legati all'attività sportiva</li><li><b>Foto dei giocatori</b>, se caricate dai mister</li><li><b>Utenti dell'app</b> (allenatori e staff): nome, cognome, un indirizzo interno usato solo per l'accesso e il codice personale, salvato in forma cifrata</li><li><b>Famiglie</b>: il ragazzo che seguono e il codice squadra; non serve nessuna email o registrazione</li></ul><p>La nota su infortuni e problemi fisici è un dato relativo alla salute: si inserisce solo con il consenso esplicito dei genitori e solo quanto serve per adattare gli allenamenti. Non vengono raccolti indirizzi, numeri di telefono, email delle famiglie, documenti o dati di pagamento.</p>`)}
    ${sec("3. Perché vengono trattati",`<ul><li>Organizzare allenamenti, partite e convocazioni</li><li>Preparare formazioni equilibrate e far giocare tutti in modo corretto</li><li>Seguire la partecipazione e il carico di lavoro, per adattare gli allenamenti all'età dei ragazzi</li><li>Conservare lo storico della stagione (risultati, statistiche, video)</li><li>Seguire la crescita di ogni ragazzo con la scheda giocatore e condividerla con la famiglia</li><li>Informare le famiglie su calendario, convocazioni e ritrovo</li></ul><p>I dati sono trattati nell'ambito dell'attività sportiva a cui il giocatore è iscritto e del legittimo interesse della società a organizzarla. Non vengono usati per pubblicità, profilazione o decisioni automatiche.</p>`)}
    ${sec("4. Dove vengono salvati",`<ul><li><b>Database Supabase</b>: tutti i dati della squadra stanno in un unico archivio sul servizio cloud Supabase${DB_REGION?`, su server in ${esc(DB_REGION)}`:""}. L'archivio è protetto da regole di accesso: può essere letto e modificato solo da utenti autenticati.</li><li><b>Sul dispositivo dell'utente</b>: l'app tiene una copia dei dati nella memoria del telefono o del computer, così funziona anche senza connessione. La copia viene cancellata toccando Esci.</li><li><b>Foto, convocazioni pubblicate e PDF delle schede</b>: in cartelle private su Supabase, ciascuna leggibile solo da chi ne ha diritto (vedi punto 6).</li><li><b>GitHub Pages</b>: ospita solo il codice dell'app (grafica e funzioni). Lì non c'è nessun dato della squadra.</li></ul>`)}
    ${sec("5. Servizi tecnici esterni",`<p>Per funzionare l'app si appoggia ad alcuni fornitori. Supabase custodisce i dati della squadra; gli altri, come avviene per qualsiasi sito, ricevono solo dati tecnici di collegamento (ad esempio l'indirizzo IP del dispositivo):</p><ul><li><b>Supabase</b>: database e accesso degli utenti</li><li><b>GitHub</b>: pubblicazione dell'app</li><li><b>jsDelivr</b>: distribuzione della libreria che collega l'app al database</li><li><b>Google Fonts</b>: caratteri tipografici</li></ul><p>Alcuni di questi fornitori hanno sede o server fuori dall'Unione Europea; i trasferimenti avvengono secondo le garanzie previste dal GDPR adottate dai fornitori stessi. L'app non usa cookie di profilazione né strumenti di statistica o pubblicità.</p>`)}
    ${sec("6. Chi può vedere i dati",`<p><b>Mister e staff tecnico</b> autorizzati dalla società vedono e modificano tutti i dati, ognuno con un proprio account personale protetto da codice. Nuovi account vengono creati solo su indicazione della società e vengono disattivati quando la persona non fa più parte dello staff.</p><p><b>Le famiglie</b>, con il codice della squadra, vedono solo: calendario, orari e luoghi, risultati e classifica, nomi e numeri di maglia della rosa, le convocazioni pubblicate dai mister e la foto del proprio ragazzo. Non vedono schede giocatore, valutazioni, note sanitarie, presenze, RPE, esercizi né le foto degli altri ragazzi, e non possono modificare nulla.</p><p>I dati non vengono venduti né comunicati a terzi, salvo obblighi di legge.</p>`)}
    ${sec("7. Per quanto tempo",`<p>I dati restano salvati anche da una stagione all'altra, così il club conserva lo storico di ogni ragazzo (presenze, partite, schede). Non vengono cancellati a fine stagione: si cancellano solo quando il giocatore lascia la società o quando la famiglia lo chiede.</p>`)}
    ${sec("8. Sicurezza",`<ul><li>Collegamenti sempre cifrati (HTTPS)</li><li>Accesso solo con account personale e codice, che ciascun utente può cambiare dal menu</li><li>Archivio accessibile solo agli utenti autenticati</li><li>Copia locale (compresi i PDF delle schede) cancellata all'uscita dall'account</li><li>Le famiglie ricevono una copia ridotta dei dati, senza schede, valutazioni e note sanitarie</li></ul>`)}
    ${sec("9. Diritti delle famiglie",`<p>Il giocatore, o per lui i genitori o chi ne ha la responsabilità, può in qualsiasi momento chiedere di vedere i dati che lo riguardano, correggerli, cancellarli, limitarne l'uso, opporsi al trattamento o riceverne una copia, come previsto dagli articoli 15-22 del Regolamento UE 2016/679 (GDPR).</p><p>Le richieste si fanno alla società o ai mister della squadra. Resta sempre possibile presentare reclamo al Garante per la protezione dei dati personali (garanteprivacy.it).</p>`)}
    ${sec("10. Aggiornamenti",`<p>Questa informativa può essere aggiornata quando l'app cambia; la versione valida è sempre quella mostrata qui.</p><p class="prv-note">Ultimo aggiornamento: 13 dicembre 2026. Questa pagina descrive come funziona l'app e affianca, senza sostituirla, l'informativa privacy ufficiale della società.</p>`)}
    <div class="evo-act"><button class="btn" id="prvClose">Chiudi</button></div></div>`;
  const red=reducedM()||!ov.animate;
  if(!red)[...ov.querySelector(".evo-in").children].forEach((el,i)=>el.animate([{opacity:0,transform:"translateY(26px)"},{opacity:1,transform:"none"}],{duration:460,delay:i*55,easing:"cubic-bezier(.22,1,.36,1)",fill:"backwards"}));
  const close=()=>{if(!ov.id)return;ov.id="";lockScroll(false);if(red){ov.remove();return}
    ov.style.pointerEvents="none";ov.animate([{opacity:1},{opacity:0}],{duration:240,fill:"forwards"}).onfinish=()=>ov.remove();
    ov.querySelector(".evo-in").animate([{transform:"none"},{transform:"translateY(18px) scale(.97)"}],{duration:240,easing:"ease-in",fill:"forwards"})};
  ov.querySelector(".evo-back").onclick=close;ov.querySelector("#prvClose").onclick=close;ov.addEventListener("click",e=>{if(e.target===ov)close()})}
function editProfile(){if(!ABD_ME)return;const me=ABD_ME;
  sheet(`<h3>Modifica profilo</h3>
    <div class="grid2"><label class="field">Nome<input id="pf_f" value="${esc(me.first)}" autocomplete="given-name" maxlength="30"></label>
    <label class="field">Cognome<input id="pf_l" value="${esc(me.last)}" autocomplete="family-name" maxlength="30"></label></div>
    <label class="field">Nuovo codice persona <small style="font-weight:500;opacity:.7">(lascia vuoto per non cambiarlo)</small><span class="pw"><input id="pf_c" type="password" autocomplete="new-password" placeholder="Almeno 6 caratteri"><button type="button" class="eye" id="pf_eye" aria-label="Mostra codice"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button></span></label>
    <label class="field">Ripeti il nuovo codice<input id="pf_c2" type="password" autocomplete="new-password"></label>
    <p class="ev-sub" id="pf_err" hidden style="color:var(--loss)"></p>
    <p class="ev-sub">Per accedere continuerai a usare il tuo nome e cognome; il codice nuovo vale dal prossimo accesso, anche sugli altri dispositivi.</p>
    <div class="sheet-actions"><span></span><div><button class="btn" id="pf_no">Annulla</button><button class="btn primary" id="pf_ok">Fatto</button></div></div>`,
  bg=>{const g=x=>bg.querySelector(x),err=m=>{const e=g("#pf_err");e.textContent=m;e.hidden=false};
    g("#pf_no").onclick=closeSheet;
    g("#pf_eye").onclick=()=>{const t=g("#pf_c").type==="password"?"text":"password";g("#pf_c").type=t;g("#pf_c2").type=t};
    g("#pf_ok").onclick=async()=>{const f=g("#pf_f").value.trim(),l=g("#pf_l").value.trim(),c=g("#pf_c").value.trim(),c2=g("#pf_c2").value.trim();
      if(!f||!l){err("Nome e cognome non possono essere vuoti.");return}
      if(c&&c.length<6){err("Il codice deve avere almeno 6 caratteri.");return}
      if(c!==c2){err("I due codici non coincidono.");return}
      const nm={first:capW(f.toLowerCase()),last:l.toUpperCase()};
      if(!SB||!navigator.onLine){err("Serve la connessione per salvare il profilo.");return}
      const ok=g("#pf_ok");ok.disabled=true;ok.textContent="Salvo…";
      try{const upd={data:{first:nm.first,last:nm.last}};if(c)upd.password=c.toLowerCase();
        const r=await SB.auth.updateUser(upd);if(r.error)throw r.error;
        ABD_ME=nm;try{localStorage.setItem("abd-user",JSON.stringify(nm))}catch(_){}
        closeSheet();toast(c?"Profilo e codice aggiornati":"Profilo aggiornato")}
      catch(x){ok.disabled=false;ok.textContent="Fatto";err(/same|different/i.test(x&&x.message||"")?"Il nuovo codice è uguale a quello attuale.":"Non sono riuscito a salvare: riprova.")}}})}
/* aggiornamenti: quando torni nell'app controlla se c'è una versione nuova e si aggiorna da sola */
async function checkUpdate(){
  try{const r=await fetch("version.json?t="+Date.now(),{cache:"no-store"});if(!r.ok)return;const j=await r.json();
    let tried=null;try{tried=localStorage.getItem("ab-upd-try")}catch(_){}
    if(j.v&&j.v!==APP_V&&tried!==j.v){try{localStorage.setItem("ab-upd-try",j.v)}catch(_){}
      const go=()=>{const rl=()=>{try{sessionStorage.setItem("ab-upd",JSON.stringify({t:Date.now(),tab,y:window.scrollY}))}catch(_){}
        /* velo uguale alla schermata d'avvio: l'aggiornamento si vede come una breve dissolvenza, non come un salto */
        const v=document.createElement("div");const li=window.ABTRI&&ABTRI.launchImg&&ABTRI.launchImg();
        v.style.cssText="position:fixed;inset:0;z-index:90;opacity:0;transition:opacity .22s ease;background:#0b1854";
        document.body.appendChild(v);requestAnimationFrame(()=>{v.style.opacity="1"});setTimeout(()=>location.reload(),260)};if(dirty&&!saving&&MYID){save().finally(rl)}else rl()};
      const ok=()=>idleUI()&&!document.querySelector(".splash");if(ok())go();else{const t=setInterval(()=>{if(ok()){clearInterval(t);go()}},1500)}}
  }catch(_){}}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")checkUpdate()});
setTimeout(checkUpdate,6000);
/* quando l'app va in sottofondo, iPhone ne fotografa lo schermo e lo rimostra alla riapertura:
   copriamo l'app con l'immagine d'avvio, così la "foto" è identica e non si vede la barra delle sezioni per un attimo */
function veilOn(){if(document.getElementById("bgveil"))return;const li=window.ABTRI&&ABTRI.launchImg&&ABTRI.launchImg();
  const v=document.createElement("div");v.id="bgveil";
  v.style.cssText="position:fixed;left:0;top:0;width:100vw;height:"+((window.ABTRI&&ABTRI.fh)?ABTRI.fh():innerHeight)+"px;z-index:95;pointer-events:none;background:#0b1854";
  document.body.appendChild(v)}
function veilOff(){const v=document.getElementById("bgveil");if(!v)return;v.style.transition="opacity .35s ease";requestAnimationFrame(()=>{v.style.opacity="0"});setTimeout(()=>v.remove(),400)}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")veilOn();else setTimeout(veilOff,60)});
addEventListener("pagehide",veilOn);
addEventListener("pageshow",()=>setTimeout(veilOff,60));
/* app installata: la barra delle sezioni resta inchiodata al fondo dello schermo, anche mentre si scorre
   (su iPhone il bordo in basso "respira" durante lo scorrimento e la trascinava su) */
const pinBar=(()=>{if(!IS_APP)return ()=>{};
  const pr=document.createElement("div");pr.style.cssText="position:fixed;left:0;bottom:0;width:1px;height:1px;visibility:hidden;padding-bottom:env(safe-area-inset-bottom,0px);pointer-events:none";
  document.body.appendChild(pr);let sab=parseFloat(getComputedStyle(pr).paddingBottom)||0;
  return ()=>{const portrait=innerHeight>=innerWidth;const root=document.documentElement;
    if(!portrait){root.classList.remove("pinbar");return}
    const tb=document.querySelector(".tabbar");if(!tb)return;
    const now=parseFloat(getComputedStyle(pr).paddingBottom)||0;if(now>sab)sab=now; /* il valore più grande è quello vero */
    const fh=Math.max(innerHeight,screen.height),gap=Math.max(6,sab-14);
    root.style.setProperty("--tb-top",(fh-gap-tb.offsetHeight)+"px");root.classList.add("pinbar")}})();
const _render=render;render=function(){_render();pinBar()};
addEventListener("resize",()=>pinBar());
try{matchMedia("(min-width:900px) and (orientation: landscape)").addEventListener("change",()=>{placeGlass(null);bindGlass()})}catch(_){}
addEventListener("resize",()=>{clearTimeout(window._pgT);window._pgT=setTimeout(()=>placeGlass(null),120)});
/* girando il telefono la Tattica ridisegna il campo nel verso giusto */
try{matchMedia("(orientation: landscape) and (min-width:1160px)").addEventListener("change",()=>{if(tab!=="tattica"||!$("#pitch"))return;const y=window.scrollY;anim="";render();window.scrollTo(0,y)})}catch(_){}
try{matchMedia("(orientation: landscape) and (min-width:600px)").addEventListener("change",m=>{if(tab!=="tattica"||!$("#pitch"))return;const y=window.scrollY;anim="";render();window.scrollTo(0,y);
  /* appena girato in orizzontale, il campo si mette tutto in vista */
  if(m.matches)setTimeout(()=>{const p=$("#pitch");if(p)p.scrollIntoView({block:"start",behavior:reducedM()?"auto":"smooth"})},120)})}catch(_){}addEventListener("orientationchange",()=>setTimeout(pinBar,300));
pinBar();
})();
