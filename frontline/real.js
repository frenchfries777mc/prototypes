/* 전선 — 세계 긴장도, 전쟁 없는 합병·주민투표, 포위, 항전 의지, 인력, 전쟁 피로 (index.html·gov.js·eco.js의 전역 값을 부를 때 쓴다) */
const TENS_WAR=50,TENS_JOIN=35; // 민주주의 나라가 선전포고할 수 있는 긴장도, 동맹을 따라 참전하는 긴장도
const RL=()=>WD.rl||(WD.rl={tens:5,wear:{},mp:{},mp0:{},dead:{}});
const rlIdeo=n=>{const G=typeof gvOf==='function'?gvOf(n):null;return G?G.ideo:IDEO0[NAT[n-1].c]||'auth'},rlDem=n=>rlIdeo(n)==='dem';
const rlTens=()=>WD?RL().tens:0;
function tensAdd(v){if(!WD)return;const R=RL(),t0=R.tens;R.tens=clamp(t0+v,0,100);
  if(t0<TENS_JOIN&&R.tens>=TENS_JOIN)wNews('세계 긴장 '+Math.round(R.tens)+'% — 민주주의 나라들이 동맹을 따라 참전할 수 있게 됐다',2,0);
  if(t0<TENS_WAR&&R.tens>=TENS_WAR)wNews('세계 긴장 '+Math.round(R.tens)+'% — 민주주의 나라들도 먼저 선전포고할 수 있게 됐다',2,0);
  if(typeof govV!=='undefined')govV++}
// 동맹을 따라 전쟁에 들어가지 않고 남는 나라: 긴장도가 낮을 때의 민주주의 나라 (def: 침공당한 쪽의 동맹인가)
const rlStay=(m,def)=>rlDem(m)&&rlTens()<(def?TENS_JOIN:TENS_WAR);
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

/* ── 포위: 세 방향 넘게 적 군단에 둘러싸이면 더 크게 얻어맞고, 보급까지 끊긴 채 사흘을 넘기면 항복한다 ── */
let rlEncA=0,rlDayA=0;
function rlEnc(dt){const W=[];for(const u of units)if(!u.dead&&!u.sea&&isG(u)&&warN[u.nat])W.push(u);const R=2*DEG;
  for(const u of W){let m=0;for(const e of W){if(e.nat===u.nat||REL[u.nat*RN+e.nat]>=0)continue;const dx=e.x-u.x,dy=e.y-u.y;if(dx>R||dx<-R||dy>R||dy<-R||dx*dx+dy*dy>R*R)continue;m|=Math.abs(dx)>Math.abs(dy)?(dx>0?1:2):(dy>0?4:8);if(m===15)break}
    u.flk=(m&1)+((m>>1)&1)+((m>>2)&1)+((m>>3)&1);
    if(u.cut&&u.flk>=3){u.encT=(u.encT||0)+dt;if(u.encT>=3){u.dead=true;if(u.gen)assign(u.gen,null);const me=u.nat===PID||rel(PID,u.nat)!==0;log(u.name+' — 포위된 채 보급이 끊겨 항복',u.nat===PID||rel(PID,u.nat)>0,me?1:0)}}else u.encT=0}}
const rlFlank=u=>1+.2*Math.max(0,(u.flk||0)-1); // 두 방향 +20%, 세 방향 +40%, 네 방향 +60%

/* ── 전쟁 피로(봇), 인력(봇), 항전 의지 ── */
const rlWear=n=>WD&&WD.rl&&WD.rl.wear[n]||0;
const rlBig=n=>['SOV','CHI','USA'].includes(NAT[n-1].c);
function rlWill(n){const L=KEY[n];if(!L||!L.length)return 100;let lost=0;for(const c of L)if(!keyHeld(c,n))lost++;const cap=!keyHeld(L[0],n),b=rlBig(n),w=n===PID&&GOV?Math.min(1,GOV.warDays/400):rlWear(n);
  return Math.round(clamp(100-(b?35:60)*lost/L.length-(cap?(b?8:15):0)-35*w,0,100))}
function rlMp(n){const R=RL();if(R.mp[n]===undefined){let c=0;for(const u of units)if(!u.dead&&u.nat===n&&isG(u))c++;R.mp0[n]=c*.6+2;R.mp[n]=Math.max(2,c*.3)}return R.mp[n]}
function rlMpUse(n){rlMp(n);RL().mp[n]-=1}
function rlDay(dd){const R=RL();R.tens=Math.max(0,R.tens-.004*dd); // 긴장은 한 해에 0.7%쯤 가라앉는다
  const lv={},cnt={};for(const c of cities)if(c.nat)lv[c.nat]=(lv[c.nat]||0)+c.lvl;for(const u of units)if(u.dead&&isG(u)&&!u.rlD){u.rlD=1;cnt[u.nat]=(cnt[u.nat]||0)+1}
  for(let n=1;n<RN;n++){if(!GOV.cnt[n])continue;const war=!!warN[n],id=rlIdeo(n),k=id==='dem'?1.5:id==='fas'?.6:1;let w=R.wear[n]||0;
    w=war?w+.0012*k*dd:w-.004*dd;if(cnt[n])w+=.03*k*cnt[n];R.wear[n]=clamp(w,0,1);
    if(n!==PID&&!MP.hum[n]){rlMp(n);R.mp[n]=Math.min(R.mp0[n],R.mp[n]+(.004+(lv[n]||0)*.0004)*(war?1.5:1)*dd)}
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
let rlRB=null,rlRT=-1e9;function rlRegBase(n){if(!rlRB||rlRB.length!==RN||Math.abs(tDays-rlRT)>5){const R=REGS.length,O=new Float32Array(RN*R),Ct=new Uint8Array(RN*R);for(let k=0;k<NC;k++){const o=own[k];if(o&&cellLand[k])O[o*R+cellReg[k]]++}for(const c of cities)if(c.nat){const i=c.nat*R+cellReg[c.k];if(Ct[i]<9)Ct[i]++}
    rlRB=new Float32Array(RN);for(let m=1;m<RN;m++){let s=0;for(let r=0;r<R;r++){const o=O[m*R+r];if(o)s+=o/regTot[r]*(Ct[m*R+r]>=2?3:Ct[m*R+r]?2:1)}rlRB[m]=s}rlRT=tDays}return rlRB[n]}
function rlCap(n){if(typeof cellReg==='undefined'||!cellReg)return 3*Math.pow(Math.max(1,rlArea(n)),.3)*rlMob(n)+4;return rlRegBase(n)*rlMob(n)+4}
function rlArmyF(n){n=n||PID;let c=0;for(const u of units)if(!u.dead&&u.nat===n&&isG(u))c++;return 1-clamp((c/rlCap(n)-1)*.5,0,.35)}
// 화면에 쓰는 글
const rlTensH=()=>{const t=Math.round(rlTens());return '<div class="tn"><b>세계 긴장도</b><span class="tb"><i style="width:'+t+'%"></i><u style="left:'+TENS_JOIN+'%"></u><u style="left:'+TENS_WAR+'%"></u></span><em>'+t+'%</em></div>'};
