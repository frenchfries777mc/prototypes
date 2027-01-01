/* 전선 — 세계 긴장도, 전쟁 없는 합병·주민투표, 포위, 항전 의지, 인력, 전쟁 피로 (index.html·gov.js·eco.js의 전역 값을 부를 때 쓴다) */
const TENS_WAR=50,TENS_JOIN=35; // 봇이 맡은 민주주의 나라가 먼저 선전포고하는 긴장도, 동맹을 따라 참전하는 긴장도 (플레이어는 막지 않고 warCost로 값을 치른다)
const RL=()=>WD.rl||(WD.rl={tens:5,wear:{},mp:{},mp0:{},dead:{}});
const rlIdeo=n=>{const G=typeof gvOf==='function'?gvOf(n):null;return G?G.ideo:IDEO0[NAT[n-1].c]||'auth'},rlDem=n=>rlIdeo(n)==='dem';
const rlTens=()=>WD?RL().tens:0;
// 최근 1년 안에 먼저 전쟁을 걸었거나 남의 땅을 삼킨 나라 — 이런 나라를 치는 전쟁은 민주주의 여론도 받아들인다
const rlAggr=n=>!!(WD&&WD.agg&&WD.agg[n]!==undefined&&tDays-WD.agg[n]<=365*TSC),rlAggOn=n=>{if(WD&&n)(WD.agg||(WD.agg={}))[n]=tDays};
function tensAdd(v){if(!WD)return;const R=RL(),t0=R.tens;R.tens=clamp(t0+v,0,100);
  if(t0<TENS_JOIN&&R.tens>=TENS_JOIN)wNews('세계 긴장 '+Math.round(R.tens)+'% — 민주주의 나라들이 동맹을 따라 참전할 수 있게 됐다',2,0);
  if(t0<TENS_WAR&&R.tens>=TENS_WAR)wNews('세계 긴장 '+Math.round(R.tens)+'% — 민주주의 나라들의 여론이 전쟁을 받아들인다',2,0);
  if(typeof govV!=='undefined')govV++}
// 동맹을 따라 전쟁에 들어가지 않고 남는 나라: 긴장도가 낮을 때의 민주주의 나라 (def: 침공당한 쪽의 동맹인가)
const rlStay=(m,def)=>rlDem(m)&&rlTens()<(def?TENS_JOIN:TENS_WAR);
// 제국 안의 나라(영국·자치령·이집트, 일본·만주국)는 긴장도와 상관없이 서로를 지킨다
const RL_EMP=['UKG','CAN','AUS','NZL','SAF','EGY','JAP','MAN'],rlBound=(m,t)=>{const a=NAT[m-1].c,b=NAT[t-1].c;return RL_EMP.includes(a)&&RL_EMP.includes(b)&&SCEN.allies.some(p=>p[0]===a&&p[1]===b||p[0]===b&&p[1]===a)};
const rlMaj=n=>MAJ.includes(NAT[n-1].c);
const rlStr=n=>{let t=0;for(const u of units)if(!u.dead&&u.nat===n&&isG(u))t+=u.size*(u.str/100)*(.5+.5*u.org/100);return t};
const rlStrAll=n=>{let t=rlStr(n);for(let m=1;m<RN;m++)if(m!==n&&m!==PID&&rel(n,m)>0&&!rlStay(m,1))t+=rlStr(m);return t}; // 긴장도가 낮아 나서지 않을 민주주의 동맹은 셈에서 뺀다(유화)

/* ── 전쟁 없이 얻는 땅: 합병, 주민투표 ── */
function rlPleb(n){if(!PV||!PROV||!ETHP)return [];const my=ethCul(PID),cn=new Int32Array(PV.P.length);for(let k=0;k<NC;k++)if(own[k]===n&&PROV[k]>=0)cn[PROV[k]]++;
  const L=[];for(let p=0;p<cn.length;p++){if(!cn[p]||cn[p]*2<ETHP[p].n)continue;let s=0;for(const [c,f] of ethR(p))if(c===my)s+=f;if(s>=.5)L.push(p)}return L}
function rlWhy(kind,n){const D=GOV.dip[n],r=rel(PID,n);if(r!==0)return r>0?'동맹국':'교전 중';if(natOut[n])return '작전 구역 밖';if(D.gua||D.nap)return '조약을 맺은 상대';
  const me=rlStr(PID),it=rlStrAll(n);
  if(kind==='annex'){if(rlMaj(n))return '강대국은 합병할 수 없음';const kin=ethCul(n)===ethCul(PID),need=kin?1.5:3;return me>=need*it?'':'거절할 것 — 병력이 상대와 그 동맹의 '+need+'배 넘어야'}
  if(D.pleb)return '이미 한 번 치름';if(!rlPleb(n).length)return '내 민족이 다수인 주가 없음';return me>=it?'':'거절할 것 — 병력이 상대와 그 동맹 이상이어야'}
function rlAct(kind,n){const G=GOV,D=G.dip[n],nm=natName(n),w=rlWhy(kind,n);
  if(w){if(/^거절/.test(w)){D.msg={t:'요구를 거절했습니다.',ok:false,d:Math.floor(tDays)};D.rel=clamp(D.rel-25,-100,100);G.sup=Math.max(0,G.sup-2);tensAdd(2)}else toast(nm+': '+w,1);govV++;ecoKey='';cardKey2='';return}
  const kin=ethCul(n)===ethCul(PID),oth=v=>{for(const k in G.dip)if(+k!==n&&rel(PID,+k)===0)G.dip[k].rel=clamp(G.dip[k].rel-v,-100,100)};
  if(kind==='annex'){for(let k=0;k<NC;k++)if(own[k]===n){own[k]=PID;ctl[k]=Math.max(ctl[k],.7)}for(const u of units)if(!u.dead&&u.nat===n){u.dead=true;if(u.gen)assign(u.gen,null)}
    for(let a=1;a<RN;a++)if(REL[a*RN+n])REL[a*RN+n]=REL[n*RN+a]=0;oth(kin?6:12);G.sup=Math.min(100,G.sup+5);tensAdd(kin?8:12);
    log(nm+' 합병 — 총성 없이 '+natName(PID)+'의 땅이 됐습니다',0,2);wNews(jo(natName(PID),'이','가')+' '+nm+' 합병',2,0)}
  else{const P=new Uint8Array(PV.P.length);for(const p of rlPleb(n))P[p]=1;let got=0;for(let k=0;k<NC;k++)if(own[k]===n&&PROV[k]>=0&&P[PROV[k]]){own[k]=PID;ctl[k]=Math.max(ctl[k],.7);got++}
    D.pleb=true;D.rel=clamp(D.rel-25,-100,100);oth(5);G.sup=Math.min(100,G.sup+3);tensAdd(6);D.msg={t:'주민투표 결과를 받아들여 땅을 넘겼습니다.',ok:true,d:Math.floor(tDays)};
    log(nm+' 주민투표 — '+ethCul(PID)+'이 다수인 주가 '+natName(PID)+'에 넘어왔습니다',0,2);wNews(nm+'의 '+ethCul(PID)+' 거주 지역, 주민투표로 '+natName(PID)+'에 귀속',2,0)}
  natCnt.fill(0);for(let k=0;k<NC;k++)natCnt[own[k]]++;govCount();govSync();pruneSel();updateList();dirtyAll();govV++;ecoKey='';cardKey2=''}

/* ── 포위: 세 방향 넘게 적 군단에 둘러싸이면 더 크게 얻어맞고 (항복하지는 않는다: 없애려면 싸워서 무너뜨려야 한다) ── */
let rlEncA=0,rlDayA=0;
function rlEnc(dt){const W=[];for(const u of units)if(!u.dead&&!u.sea&&isG(u)&&warN[u.nat])W.push(u);const R=2*DEG;
  for(const u of W){let m=0;for(const e of W){if(e.nat===u.nat||REL[u.nat*RN+e.nat]>=0)continue;const dx=e.x-u.x,dy=e.y-u.y;if(dx>R||dx<-R||dy>R||dy<-R||dx*dx+dy*dy>R*R)continue;m|=Math.abs(dx)>Math.abs(dy)?(dx>0?1:2):(dy>0?4:8);if(m===15)break}
    u.flk=(m&1)+((m>>1)&1)+((m>>2)&1)+((m>>3)&1);
    }}
const rlFlank=u=>1+.2*Math.max(0,(u.flk||0)-1); // 두 방향 +20%, 세 방향 +40%, 네 방향 +60%

/* ── 전쟁 피로(봇), 인력(봇), 항전 의지 ── */
const rlWear=n=>WD&&WD.rl&&WD.rl.wear[n]||0;
const rlBig=n=>['SOV','CHI','USA'].includes(NAT[n-1].c);
function rlWill(n){const L=KEY[n];if(!L||!L.length)return 100;let lost=0;for(const c of L)if(!keyHeld(c,n))lost++;const cap=!keyHeld(L[0],n),b=rlBig(n),w=n===PID&&GOV?Math.min(1,GOV.warDays/400):rlWear(n);
  return Math.round(clamp(100-(b?35:60)*lost/L.length-(cap?(b?8:15):0)-35*w-(fearOn(n)?30:0),0,100))}
function rlMp(n){const R=RL();if(R.mp[n]===undefined){let c=0;for(const u of units)if(!u.dead&&u.nat===n&&isG(u))c++;R.mp0[n]=c*.6+2;R.mp[n]=Math.max(2,c*.3)}return R.mp[n]}
let rlGc=null,rlGt=-1e9;function rlLow(n,cp){if(!rlGc||Math.abs(tDays-rlGt)>3){rlGc=new Uint16Array(RN);for(const u of units)if(!u.dead&&isG(u))rlGc[u.nat]++;rlGt=tDays}return 1+2*Math.max(0,1-rlGc[n]/Math.max(1,cp))} // 군단이 상한보다 크게 모자라면 동원이 빨라진다(최대 3배): 한 번 밀린 쪽이 영영 못 일어나는 일을 막는다
function rlMpUse(n){rlMp(n);RL().mp[n]-=1}
function rlDay(dd){const R=RL();nukeTick(dd);if(typeof achDay==='function')achDay();if(typeof gspDay==='function')gspDay();if(typeof acadDay==='function')acadDay();
  for(const u of units){if(u.dead||u.sea||!isG(u))continue;const o=own[cellAt(u.x,u.y)];if(o&&o!==u.nat&&rel(u.nat,o)===0&&!accOK(u.nat,o)){u.nz=(u.nz||0)+1;if(u.nz<2)continue;const t=u.nat===PID&&u.path.length?u.path[u.path.length-1]:null;unitHome(u);if(t&&typeof order==='function')order(u,t.x,t.y,false,true)}else u.nz=0} // 땅 주인이 바뀌어 중립국 안에 갇힌 군단은 가장 가까운 제 편 땅으로 물러난다(폴란드 분할 뒤 소련 몫에 남은 독일군 등)
 R.tens=Math.max(0,R.tens-.004*dd); // 긴장은 한 해에 0.7%쯤 가라앉는다
  const lv={},cnt={};for(const c of cities)if(c.nat)lv[c.nat]=(lv[c.nat]||0)+c.lvl;for(const u of units)if(u.dead&&isG(u)&&!u.rlD){u.rlD=1;cnt[u.nat]=(cnt[u.nat]||0)+1}
  for(let n=1;n<RN;n++){if(!GOV.cnt[n])continue;const war=!!warN[n],id=rlIdeo(n),k=id==='dem'?1.5:id==='fas'?.6:1;let w=R.wear[n]||0;
    w=war?w+.0012*k*dd:w-.004*dd;if(cnt[n])w+=.03*k*cnt[n];R.wear[n]=clamp(w,0,1);
    if(n!==PID&&!MP.hum[n]){rlMp(n);const cp=rlCap(n);R.mp[n]=Math.min(Math.max(R.mp0[n],cp*.25),R.mp[n]+(.004+cp*.0012)*(war?1.5*rlLow(n,cp):1)*(NAT[n-1].c==='SOV'&&rlBigWar(n)?2:NAT[n-1].c==='CHI'&&war?2.2:NAT[n-1].c==='JAP'&&war?2:1)*dd)} // 중국은 인구가 많아 전시에 인력이 빨리 찬다
    if(war&&!NCAP[n]&&KEY[n]&&KEY[n].length>=2){let lost=0;for(const c of KEY[n])if(!keyHeld(c,n))lost++;
      if(lost>=1&&rlWill(n)<=20){const me=n===PID||rel(PID,n)!==0;log(natName(n)+' — 싸울 의지를 잃고 본토가 무너집니다',n===PID||rel(PID,n)>0,me||rlMaj(n)?2:0);keyFall(n)}}}}
function rlStep(dt){if(!WD||!GOV||(MP.on&&!MP.host&&!MP.net))return;rlEncA+=dt;rlDayA+=dt;if(rlEncA>=.25){rlEnc(rlEncA);rlEncA=0}if(rlDayA>=1){rlDay(rlDayA);rlDayA=0}}
// 병력 부담: 도시 규모로 먹여 살릴 수 있는 군단 수를 넘으면 생산이 줄어든다
// 군단 수 상한(rlCap) 이를 넘기면 넘긴 만큼 생산이 더뎌진다(플레이어와 봇 모두)
// 징병 수준: 플레이어는 내정에서 정한 값, 봇은 체제에 따라(재군비한 독일은 높게)
function rlCon(n){if(n===PID&&GOV){const X={con:0};if(typeof focFx==='function')focFx(X);return GOV.con+X.con/100}const S=WD&&WD.bf&&WD.bf[n];return (rlDem(n)?.3:.45)+(S&&S.F.con||0)/100} // 중점으로 한도를 올릴 수 있다
// 동원 수준: 징병이 높을수록, 전쟁 중일수록 같은 도시로 더 많은 군단을 유지한다. 평시의 민주주의 나라는 여섯 할만 쓴다
function rlMob(n){return (.7+rlCon(n))*(warN[n]?(rlDem(n)?.75:1):rlDem(n)?.6:.85)}
// 군단 수의 기준은 영토다: 칸마다 땅의 값(사막·열대우림·한대·산지는 낮다)을 더한 넓이. 넓이가 커질수록 덜 늘어난다
let rlWA=null,rlWT=-1e9;function rlArea(n){if(!rlWA||rlWA.length!==RN||Math.abs(tDays-rlWT)>5){rlWA=new Float64Array(RN);for(let k=0;k<NC;k++)rlWA[own[k]]+=cellW[k];rlWT=tDays}return rlWA[n]}
// 지방 기준 한도: 지방마다 최대 3(도시가 없으면 1, 하나면 2, 둘 이상이면 3)에 그 지방에서 가진 땅의 비율을 곱해 더한다. 넓은 식민지도 지방 수만큼만 친다
let rlRB=null,rlRT=-1e9;function rlRegBase(n){if(!rlRB||rlRB.length!==RN||Math.abs(tDays-rlRT)>5){const R=REGS.length,O=new Float32Array(RN*R),Ct=new Uint8Array(RN*R);for(let k=0;k<NC;k++){const o=own[k];if(o&&cellLand[k])O[o*R+cellReg[k]]+=cellNat[k]&&cellNat[k]!==o&&rel(o,cellNat[k])<0?.25:1} /* 교전 중인 나라에게서 빼앗은 점령지는 4분의 1만 친다 */for(const c of cities)if(c.nat){const i=c.nat*R+cellReg[c.k];if(Ct[i]<9)Ct[i]++}
    rlRB=new Float32Array(RN);for(let m=1;m<RN;m++){let s=0;for(let r=0;r<R;r++){const o=O[m*R+r];if(o)s+=o/regTot[r]*(Ct[m*R+r]>=2?3:Ct[m*R+r]?2:1)}rlRB[m]=s}rlRT=tDays}return rlRB[n]}
function rlCap(n){if(typeof cellReg==='undefined'||!cellReg)return 3*Math.pow(Math.max(1,rlArea(n)),.3)*rlMob(n)+4;const R0=RL(),P=R0.capP||(R0.capP={});let b=rlRegBase(n)*rlMob(n)+4;if(!warN[n]||P[n]===undefined)P[n]=Math.max(b,warN[n]?0:b);b=Math.max(b,.7*(P[n]||0));return b*(NAT[n-1].c==='SOV'&&rlBigWar(n)?2.34:NAT[n-1].c==='USA'&&warN[n]?1.6:NAT[n-1].c==='CHI'&&warN[n]?1.2:NAT[n-1].c==='JAP'&&warN[n]?1.4:NAT[n-1].c==='GER'?1.3:1)}
function rlBigWar(n){for(const c of MAJ.split(' ')){const m=NID[c];if(m&&m!==n&&natCnt[m]&&rel(n,m)<0)return true}return false} // 군단 상한은 땅을 잃어도 평시 상한의 70% 밑으로는 내려가지 않는다 // 강대국과 싸우고 있는가(소련의 총동원은 핀란드 같은 작은 전쟁에는 걸리지 않는다) // 소련은 인구와 땅이 많아 군단을 훨씬 많이 거느린다
function rlArmyF(n){n=n||PID;let c=0;for(const u of units)if(!u.dead&&u.nat===n&&isG(u))c++;return 1-clamp((c/rlCap(n)-1)*.5,0,.35)}
// 화면에 쓰는 글
const rlTensH=()=>{const t=Math.round(rlTens());return '<div class="tn"><b>세계 긴장도</b><span class="tb"><i style="width:'+t+'%"></i><u style="left:'+TENS_JOIN+'%"></u><u style="left:'+TENS_WAR+'%"></u></span><em>'+t+'%</em></div>'};

/* ───── 핵무기 ─────
   핵폭탄은 원자연구소가 있어야 군수공장에서 만들고, 핵무기 발사 시설이 있어야 떨어뜨린다.
   맞은 도시는 한 해 동안 아무 기능도 못 하고, 둘레는 방사능 지대가 되어 그 안의 군단이 날마다 피해를 입는다.
   맞은 나라는 한 해 동안 '공포'에 빠진다: 공격력 −15%, 민심 −30, 모집 속도 절반, 항전 의지 −30. */
const NK_R=1.3,NK_DAYS=365;let nukeFx=[];
const fearOn=n=>!!(WD&&WD.fear&&WD.fear[n]>tDays);
function nukeWhy(c){if(!ECO||(ECO.res.nuke||0)<1)return '핵폭탄이 없음';if(rel(PID,c.nat)>=0)return '교전 중인 나라의 도시만';if(!cities.some(x=>x.nat===PID&&x.fac.some(f=>f.t==='silo')))return '핵무기 발사 시설이 필요';if(c.nk>tDays)return '이미 폐허가 된 도시';return ''}
function nukeNews(){log(natName(PID)+', 핵무기 개발에 성공',0,2,['여러 해에 걸친 비밀 연구 끝에 '+natName(PID)+'의 과학자들이 원자핵이 쪼개질 때 나오는 힘을 무기로 만드는 데 성공했다. 사막의 시험장에서 터진 첫 폭탄은 수십 킬로미터 밖에서도 보이는 섬광과 버섯 모양의 구름을 남겼다.','폭탄 한 발이 도시 하나를 없앨 수 있다. 원자연구소를 갖춘 군수공장에서 생산이 시작되면, 전쟁의 모습은 지금까지와 전혀 달라질 것이다.'])}
function nukeDrop(c){const w=nukeWhy(c);if(w){toast(w,1);return}const n=c.nat;ECO.res.nuke-=1;c.nk=tDays+NK_DAYS*TSC;if(c.hp!==undefined)c.hp=0;c.build=null;if(c.q)c.q.length=0;
  (WD.nk||(WD.nk=[])).push({x:c.x,y:c.y,t:c.nk,name:c.name});(WD.fear||(WD.fear={}))[n]=tDays+NK_DAYS*TSC;
  for(const u of units){if(u.dead||u.sea&&u.type!=='nav')continue;const d=Math.hypot(u.x-c.x,u.y-c.y)/DEG;if(d<NK_R){u.str=Math.max(0,u.str-(d<NK_R*.45?90:55));u.org=Math.min(u.org,10);u.mor=clamp(u.mor-40,1,100);if(u.str<=2){u.dead=true;if(u.gen&&typeof assign==='function')assign(u.gen,null)}}}
  for(const u of units)if(!u.dead&&u.nat===n)u.mor=clamp(u.mor-20,1,100);
  if(typeof gvOf==='function'){const G=gvOf(n);if(G){G.sup=clamp(G.sup-30,0,100);if(n===PID&&typeof stOn==='function')stOn('fear',NK_DAYS)}}
  if(typeof tensAdd==='function')tensAdd(25);nukeFx.push({x:c.x,y:c.y,t0:0,wait:1});if(typeof buildList==='function')buildList();
  log(c.name+'에 핵폭탄 투하',0,2,[natName(PID)+'의 폭격기가 '+natName(n)+'의 도시 '+c.name+' 상공에서 단 한 발의 폭탄을 떨어뜨렸다. 눈이 멀 듯한 섬광에 이어 거대한 버섯구름이 솟아올랐고, 도시는 순식간에 폐허가 됐다.','살아남은 이들의 말로는 시가지가 통째로 사라졌다고 한다. 도시의 공장과 항만은 한 해 동안 쓸 수 없고, 둘레의 땅은 사람이 머물기 어려운 곳이 됐다.',natName(n)+' 전역이 공포에 빠졌다. 같은 폭탄이 다시 떨어질 수 있다는 두려움이 전선과 후방을 가리지 않고 번지고 있다.'])}
function nukeTick(dd){if(!WD||!WD.nk||!WD.nk.length)return;WD.nk=WD.nk.filter(z=>z.t>tDays);
  for(const z of WD.nk){ // 방사능 지대는 지킬 수 없는 땅: 어느 세력이든 한 칸이라도 차지하면 지대 전체가 그 세력 것이 된다
    if(!z.Z){const k0=cellAt(z.x,z.y);z.own=own[k0];z.Z=[];const R=Math.ceil(NK_R*DEG/CW),x0=k0%GW,y0=(k0/GW)|0;for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){const x=x0+dx,y=y0+dy;if(x<0||y<0||x>=GW||y>=GH)continue;const k=y*GW+x;if(cellLand[k]&&!blocked[k]&&own[k]===z.own&&Math.hypot(GX0+(x+.5)*CW-z.x,GY0+(y+.5)*CH-z.y)<=NK_R*DEG)z.Z.push(k)}} // 투하 때 그 나라가 쥐고 있던 칸들
    let to=0;for(const k of z.Z)if(own[k]!==z.own&&rel(own[k],z.own)<0){to=own[k];break}
    if(to){for(const k of z.Z)if(own[k]!==to){own[k]=to;ctl[k]=Math.max(ctl[k],.6);hadSup[k]=1;if(typeof dirtyCell==='function')dirtyCell(k%GW,(k/GW)|0)}z.own=to;for(const c of cities)if(z.Z.includes(c.k))c.nat=to;if(typeof updateDepots==='function')updateDepots(true)}}
for(const z of WD.nk)for(const u of units){if(u.dead||u.sea||!isG(u))continue;if(Math.hypot(u.x-z.x,u.y-z.y)<NK_R*DEG){u.str-=2.5*dd;u.mor=clamp(u.mor-3*dd,1,100);if(u.str<=2){u.dead=true;if(u.gen&&typeof assign==='function')assign(u.gen,null);if(u.nat===PID)log(u.name+' — 방사능 지대에서 궤멸',1,1)}}}}
// 그리기: 방사능 지대의 테두리, 그리고 투하 순간의 섬광·불덩이·버섯구름
function nukeDraw(s){const g2=g;if(WD&&WD.nk)for(const z of WD.nk){if(z.t<=tDays)continue;const x=z.x*s+view.x,y=z.y*s+view.y,r=NK_R*DEG*s;if(x<-r||y<-r||x>VW+r||y>VH+r)continue;const G=g2.createRadialGradient(x,y,r*.1,x,y,r);G.addColorStop(0,'rgba(60,54,30,.55)');G.addColorStop(.7,'rgba(150,170,40,.22)');G.addColorStop(1,'rgba(150,170,40,0)');g2.fillStyle=G;g2.beginPath();g2.arc(x,y,r,0,7);g2.fill();
    g2.setLineDash([6,5]);g2.strokeStyle='rgba(214,226,90,.75)';g2.lineWidth=1.4;g2.beginPath();g2.arc(x,y,r*.92,0,7);g2.stroke();g2.setLineDash([]);}
  if(!nukeFx.length)return;const now=performance.now(),nw=document.getElementById('news'),busy=nw&&nw.classList.contains('on');for(const f of nukeFx)if(f.wait&&!busy){f.wait=0;f.t0=now} // 신문을 닫아야 폭발이 시작된다
  nukeFx=nukeFx.filter(f=>f.wait||now-f.t0<11000);
  const hsh=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v)};
  // 연기 덩이 하나: 위쪽에서 빛을 받고 아래는 어둡다. heat가 높을수록 속에서 불빛이 비친다
  const puff=(px,py,r,heat,al,dk)=>{if(r<.5||al<=.01)return;const G=g2.createRadialGradient(px-r*.28,py-r*.34,r*.06,px,py,r),L=1-dk*.55;
    G.addColorStop(0,'rgba('+Math.round((214+41*heat)*L)+','+Math.round((204+30*heat)*L)+','+Math.round((192-40*heat)*L)+','+al+')');
    G.addColorStop(.55,'rgba('+Math.round((128+120*heat)*L)+','+Math.round((112+18*heat)*L)+','+Math.round((104-50*heat)*L)+','+al*.92+')');
    G.addColorStop(1,'rgba('+Math.round((96+100*heat)*L)+','+Math.round(84*L)+','+Math.round(78*L)+',0)');g2.fillStyle=G;g2.beginPath();g2.arc(px,py,r,0,7);g2.fill()};
  for(const f of nukeFx){if(f.wait)continue;const t=(now-f.t0)/1000,x=f.x*s+view.x,y=f.y*s+view.y,K=clamp(20+s*13,30,66),ez=v=>1-Math.pow(1-clamp(v,0,1),3),fade=clamp((11-t)/3.5,0,1),heat=clamp(1-t/3.2,0,1),sd=f.t0%97;
    if(t<1.2){g2.fillStyle='rgba(255,252,238,'+Math.pow(1-t/1.2,1.5)+')';g2.fillRect(0,0,VW,VH)}
    {const rr=K*(.6+8*ez(t/4));g2.strokeStyle='rgba(255,244,222,'+(.6*clamp(1-t/4,0,1))+')';g2.lineWidth=2+K*.05*clamp(1-t/4,0,1);g2.beginPath();g2.ellipse(x,y,rr,rr*.4,0,0,7);g2.stroke()} // 지면을 훑는 충격파
    if(t<2.2){const r=K*(.35+1.1*ez(t/1.2)),a=clamp(1-t/2.2,0,1);const G=g2.createRadialGradient(x,y-r*.3,0,x,y-r*.3,r);G.addColorStop(0,'rgba(255,255,240,'+a+')');G.addColorStop(.45,'rgba(255,214,120,'+a*.9+')');G.addColorStop(1,'rgba(255,120,30,0)');g2.fillStyle=G;g2.beginPath();g2.arc(x,y-r*.3,r,0,7);g2.fill()} // 첫 불덩이
    const rise=ez(t/6),H=K*3.6*rise,top=y-H,capW=K*(.35+1.25*ez(t/7)),capH=capW*.5,roll=t*1.1;
    // 밑동: 바깥으로 낮게 퍼지는 먼지
    for(let i=0;i<34;i++){const a=i/34*6.283*3+sd,spread=K*(.4+1.9*ez(t/5))*(.75+.4*hsh(i+sd)),px=x+Math.cos(a)*spread,py=y+Math.sin(a)*spread*.34-K*.06,r=K*(.3+.3*hsh(i*3+1+sd))*(.6+.8*ez(t/4));puff(px,py,r,heat*.25,.3*fade,.35+.3*(Math.sin(a)>0?0:1))}
    // 기둥: 가늘고, 위로 갈수록 살짝 굵어지며 흔들린다
    {const n=Math.max(10,Math.round(H/(K*.05)));for(let i=0;i<n;i++){const u=i/n,py=y-H*u,sway=Math.sin(u*5+t*.9+sd)*K*.05*u,r=K*(.15+.1*u+.05*hsh(i+7+sd))*(1+.18*Math.sin(u*9-t*2.2));puff(x+sway+(hsh(i*5+sd)-.5)*K*.1,py,r,heat*(1-u*.5),.5*fade,.25+.25*hsh(i+sd))}}
    // 갓: 안에서 밖으로 말려 내려오는 고리(도넛) + 그 위를 덮는 둥근 머리
    if(rise>.12){const N=40;const P=[];for(let i=0;i<N;i++){const a=i/N*6.283+sd*.3,back=Math.sin(a)<0,ph=roll+hsh(i+sd)*6.283,rx=Math.cos(a)*capW*(.86+.14*Math.sin(ph)),ry=Math.sin(a)*capH*.38+Math.cos(ph)*capH*.2,r=capW*(.26+.13*hsh(i*7+2+sd))*(.9+.14*Math.sin(ph*1.7));P.push([x+rx,top+capH*.18+ry,r,back?1:0,heat*(.5+.5*Math.max(0,Math.cos(ph))),back?.6:.2+.3*Math.max(0,Math.sin(ph))])}
      P.sort((a,b)=>b[3]-a[3]||a[1]-b[1]);for(const q of P)if(q[3])puff(q[0],q[1],q[2],q[4],.7*fade,q[5]);
      for(let i=0;i<9;i++){const a=i/9*6.283+sd,rr=capW*.42*hsh(i*11+3+sd);puff(x+Math.cos(a)*rr,top-capH*(.18+.34*hsh(i+5+sd))+Math.sin(a)*capH*.12,capW*(.34+.14*hsh(i*13+sd)),heat*.8,.95*fade,.12)}
      puff(x,top-capH*.42,capW*.5,heat*.9,.95*fade,.05);for(const q of P)if(!q[3])puff(q[0],q[1],q[2],q[4],.7*fade,q[5]);
      if(heat>.02){const G=g2.createRadialGradient(x,top+capH*.25,0,x,top+capH*.25,capW*.8);G.addColorStop(0,'rgba(255,170,60,'+(.5*heat*fade)+')');G.addColorStop(1,'rgba(255,90,20,0)');g2.fillStyle=G;g2.beginPath();g2.ellipse(x,top+capH*.25,capW*.8,capH*.5,0,0,7);g2.fill()} // 갓 아래에서 비치는 불빛
      if(t>2.5){const a=.3*fade*clamp((t-2.5)/2,0,1);g2.strokeStyle='rgba(236,232,224,'+a+')';g2.lineWidth=1.6;g2.beginPath();g2.ellipse(x,top+capH*1.05,capW*.95,capH*.16,0,0,7);g2.stroke()}}} // 기둥에 걸린 응결 고리

}
