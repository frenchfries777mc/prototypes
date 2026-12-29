/* ───── 설정과 저장·불러오기 ─────
   저장은 이 브라우저(IndexedDB)에 한 칸으로 둔다. 게임 상태 전체를 한 덩어리로 묶어, 부대·장군·도시가 서로 가리키는 관계까지 그대로 되살린다. */
const SET={vol:60,news:1,names:0,auto:1,fx:1,fog:1};
try{Object.assign(SET,JSON.parse(localStorage.getItem('fl_set')||'{}'))}catch(e){}SET.fog=1;
const SETDEF=[['vol','음악 음량',[[0,'끔'],[30,'작게'],[60,'보통'],[100,'크게']]],['news','호외 신문',[[0,'끔'],[1,'켬']]],['names','부대 이름',[[0,'가까이서'],[1,'항상']]],['fx','전투 효과',[[0,'끔'],[1,'켬']]],['auto','자동 저장',[[0,'끔'],[1,'켬']]]];
function setHTML2(){return SETDEF.map(d=>'<div class="sopt"><span>'+d[1]+'</span><div class="sg">'+d[2].map(o=>'<button data-o="'+d[0]+'" data-v="'+o[0]+'"'+(SET[d[0]]===o[0]?' class="on"':'')+'>'+o[1]+'</button>').join('')+'</div></div>').join('')}
function setOpt(k,v){SET[k]=+v;try{localStorage.setItem('fl_set',JSON.stringify(SET))}catch(e){}
  if(k==='vol'&&typeof anth!=='undefined'&&anth)anth.volume=SET.vol/100;
  if(k==='fog'&&typeof fogT!=='undefined'){fogT=-1;if(typeof units!=='undefined')fogTick(units.filter(u=>!u.dead))}
  if(winK==='set')document.getElementById('winc').innerHTML=setHTML2()}
let winK='',winOnClose=null;
function winOpen(t,html,k){winK=k;document.getElementById('wint').textContent=t;document.getElementById('winc').innerHTML=html;document.getElementById('win').classList.add('on')}
function winClose(){winK='';document.getElementById('win').classList.remove('on');if(winOnClose){const f=winOnClose;winOnClose=null;f()}}
document.getElementById('win').addEventListener('click',e=>{if(e.target.id==='win'||e.target.id==='winx'){winClose();return}const b=e.target.closest('button[data-o]');if(b)setOpt(b.dataset.o,b.dataset.v)});

const svB64=a=>{const b=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode.apply(null,b.subarray(i,i+32768));return btoa(s)};
const svUnB=(s,T)=>{const r=atob(s),b=new Uint8Array(r.length);for(let i=0;i<r.length;i++)b[i]=r.charCodeAt(i);return new T(b.buffer)};
const SVT={Uint8Array,Int8Array,Uint16Array,Int16Array,Int32Array,Uint32Array,Float32Array,Float64Array,Uint8ClampedArray};
function svPack(root){const ids=new Map(),tab=[];
  const enc=v=>{if(v===null)return null;const t=typeof v;if(t==='undefined'||t==='function'||t==='symbol')return {$u:1};if(t==='number')return Number.isFinite(v)?v:{$n:String(v)};if(t!=='object')return v;
    if(ids.has(v))return {$r:ids.get(v)};const id=tab.length;ids.set(v,id);tab.push(null);
    if(ArrayBuffer.isView(v))tab[id]=SVT[v.constructor.name]?{$t:v.constructor.name,d:svB64(v)}:null;
    else if(Array.isArray(v)){const a=new Array(v.length);for(let i=0;i<v.length;i++)a[i]=enc(v[i]);tab[id]=a}
    else if(v instanceof Map)tab[id]={$m:[...v].map(e=>[enc(e[0]),enc(e[1])])};
    else if(v instanceof Set)tab[id]={$s:[...v].map(enc)};
    else{const p=Object.getPrototypeOf(v);if(p===Object.prototype||p===null){const o={};for(const k in v)o[k]=enc(v[k]);tab[id]={$o:o}}else tab[id]=null}
    return {$r:id}};
  return {root:enc(root),tab}}
function svUnpack(P){const T=P.tab,O=new Array(T.length);
  for(let i=0;i<T.length;i++){const e=T[i];O[i]=e===null?null:Array.isArray(e)?new Array(e.length):e.$t?svUnB(e.d,SVT[e.$t]):e.$m?new Map():e.$s?new Set():{}}
  const dec=v=>v===null||typeof v!=='object'?v:'$r' in v?O[v.$r]:'$n' in v?Number(v.$n):undefined;
  for(let i=0;i<T.length;i++){const e=T[i],o=O[i];if(e===null||e.$t)continue;
    if(Array.isArray(e)){for(let j=0;j<e.length;j++){const x=dec(e[j]);if(x!==undefined)o[j]=x}}
    else if(e.$m)for(const p of e.$m)o.set(dec(p[0]),dec(p[1]));
    else if(e.$s)for(const x of e.$s)o.add(dec(x));
    else for(const k in e.$o){const x=dec(e.$o[k]);if(x!==undefined||e.$o[k]&&e.$o[k].$u)o[k]=x}}
  return dec(P.root)}

function svState(){const c8=new Uint8Array(NC);for(let k=0;k<NC;k++)c8[k]=Math.round(Math.max(0,Math.min(1,ctl[k]))*255);
  return {v:1,player:SCEN.player,names:NAT.map(n=>n.n),tDays,evI,supplyClock,ecoAcc,preT,own,c8,hadSup,REL,warN,natCnt,hadCity,units,depots,generals,logItems:logItems.slice(0,60),cities,ECO,trenches,cityLock,GOV,BST,BSH,WD,KEY,NCAP,CAS,PRE,stance,AIE,
    view:{s:view.s,x:view.x,y:view.y},mp:typeof mpSaveState==='function'?mpSaveState():null}}
function svApply(S){SCEN.player=S.player;resetSim();NAT.forEach((n,i)=>{if(S.names[i])n.n=S.names[i]});
  tDays=S.tDays;evI=S.evI;supplyClock=S.supplyClock||0;ecoAcc=S.ecoAcc||0;preT=S.preT;own.set(S.own);for(let k=0;k<NC;k++)ctl[k]=S.c8[k]/255;hadSup.set(S.hadSup);
  REL=S.REL;warN=S.warN;natCnt=S.natCnt;hadCity=S.hadCity;units=S.units;depots=S.depots;generals=S.generals;logItems=S.logItems||[];cities=S.cities;ECO=S.ECO;SBOX=!!ECO.sb;if(!ECO.tv){ECO.tv=1;const g=t=>{if(ECO.tech[t])return;ECO.tech[t]=1;for(const r of TECH[t].req||[])g(r)};for(const t of startTech(S.player))g(t)} // 연구 개편 전에 저장한 판
  trenches=S.trenches||[];cityLock=new Uint8Array(NC);
  GOV=S.GOV;BST=S.BST||{};BSH=S.BSH||{};WD=S.WD;KEY=S.KEY||{};NCAP=S.NCAP||{};CAS=S.CAS||[];PRE=S.PRE;
  for(const k in stance)delete stance[k];Object.assign(stance,S.stance);for(const k in AIE)delete AIE[k];Object.assign(AIE,S.AIE);
  casTick.t=tDays;selected=null;group=[];selCity=null;selNat=null;ecoPanel='';ecoKey='';govV++;cardKey2='';fogT=-1;
  refreshRel();computeSupply();fogTick(units.filter(u=>!u.dead));buildList();renderCard();if(typeof ecoRender==='function')ecoRender();
  if(S.view){view.s=S.view.s;view.x=S.view.x;view.y=S.view.y}dirtyAll()}

let svDbP=null;
const svDb=()=>svDbP||(svDbP=new Promise((ok,no)=>{try{const r=indexedDB.open('frontline',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}catch(e){no(e)}}));
const svPut=(k,v)=>svDb().then(d=>new Promise((ok,no)=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>ok();t.onerror=()=>no(t.error)}));
const svGet=k=>svDb().then(d=>new Promise((ok,no)=>{const r=d.transaction('kv').objectStore('kv').get(k);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}));
const svZip=async s=>{if(typeof CompressionStream==='undefined')return {z:0,d:s};const b=await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();return {z:1,d:b}};
const svUnzip=async r=>r.z?await new Response(new Blob([r.d]).stream().pipeThrough(new DecompressionStream('gzip'))).text():r.d;
let svBusy=false,svLast=0;
function svSave(say){if(svBusy||pickMode||TERR)return;let s;try{s=JSON.stringify(svPack(svState()))}catch(e){if(say)toast('저장하지 못했습니다',1);return}
  const meta={nat:natName(PID),date:dateOf(tDays),ts:Date.now()};svBusy=true;svLast=performance.now();
  svZip(s).then(r=>svPut('slot',{meta,r})).then(()=>{if(say)toast('저장했습니다')},()=>{if(say)toast('이 브라우저에서는 저장할 수 없습니다',1)}).then(()=>{svBusy=false})}
function svLoad(){svGet('slot').then(async x=>{if(!x)return;const S=svUnpack(JSON.parse(await svUnzip(x.r)));if(S.own.length!==NC)throw 0;
    svApply(S);pickMode=false;document.body.classList.remove('pick','lobby');document.getElementById('pick').innerHTML='';anthem('');setSpeed(0);svLast=performance.now();if(S.mp)mpResume(S.mp)}).catch(()=>toast('저장한 판을 불러오지 못했습니다',1))}
function svLobby(){svGet('slot').then(x=>{const b=document.querySelector('#lobby [data-l="load"]');if(!b||!x)return;b.classList.remove('off');b.querySelector('small').textContent=x.meta.nat+' · '+x.meta.date},()=>{})}
document.getElementById('save').addEventListener('click',()=>svSave(true));
document.getElementById('reset').addEventListener('click',()=>{if(SET.auto&&!gameEnd)svSave(false)});
document.getElementById('opt').addEventListener('click',()=>winOpen('설정',setHTML2(),'set'));
setInterval(()=>{if(SET.auto&&!pickMode&&!gameEnd&&performance.now()-svLast>30000)svSave(false)},5000); // 30초마다 자동 저장
addEventListener('pagehide',()=>{if(SET.auto&&!pickMode&&!gameEnd)svSave(false)});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&SET.auto&&!pickMode)svSave(false)});
