/* 전선 — 계절·기온·진흙철, 주요 도시, 전장의 안개 (index.html의 전역 값을 부를 때 쓴다) */
// ───── 날짜와 기후 ─────
const D0=Date.UTC(1935,0,1),SEASON=['봄','여름','가을','겨울'],COLDN='SOV FIN MON NOR SWE CAN ICE EST LAT';
const wDate=t=>new Date(D0+Math.floor(t+.25)*864e5);
const doyOf=t=>{const d=wDate(t);return (d-Date.UTC(d.getUTCFullYear(),0,1))/864e5};
const seasonOf=(t,la)=>{const s=[3,3,0,0,0,1,1,1,2,2,2,3][wDate(t).getUTCMonth()];return la<0?(s+2)%4:s};
function tempAt(x,y,t){ // 위도·대륙도·고도·계절로 낸 기온(°C)에 날마다 조금씩 흔들림을 더한다
  const la=LAT(y),lo=LON(x),al=Math.abs(la),doy=doyOf(t),Tm=Math.min(27,34-.48*al),
   cont=lo<-30?(lo<-60&&lo>-125?1:.6):.55+.75*clamp(lo/45,0,1),A=(2+.17*al)*cont,ph=Math.cos(2*Math.PI*(doy-15)/365)*(la<0?-1:1),
   k=cellAt(x,y),el=cellLand[k]?(1-cellTF[k])*11:0,w=Math.sin(t*.9+lo*.13)*2+Math.sin(t*.37+la*.21)*2.5;
  return Tm-A*ph-el+w+4*clamp(al/40,0,1)*Math.max(0,-ph)} // 따뜻한 철에는 한낮 더위만큼 더한다(중위도 한여름 +4°C)
function mudAt(x,y,t,T){ // 라스푸티차: 러시아·동유럽 평원의 봄 해빙기와 가을 장마철. 얼면 굳는다
  const lo=LON(x),la=LAT(y);if(la<44||la>63||lo<22||lo>62||T<-3)return 0;
  const n=cellNat[cellAt(x,y)],z=n===NID.SOV||lo>=27?1:.6,d=doyOf(t),win=(a,b)=>d>a&&d<b?Math.sin(Math.PI*(d-a)/(b-a)):0;
  return z*Math.min(1,1.6*Math.max(win(76,128),win(280,332)))}
function climU(u){const q=Math.floor(tDays*4);if(u.clq===q&&u.cl)return u.cl;u.clq=q;
  const T=tempAt(u.x,u.y,tDays),g=isG(u)&&!u.sea,m=g?mudAt(u.x,u.y,tDays,T):0,mech=KD(u).cls==='mech',hard=NAT[u.nat-1]&&COLDN.includes(NAT[u.nat-1].c)?.5:1;
  let mv=1,at=1;
  if(g&&T<-5){const c=clamp((-5-T)/25,0,1)*hard;mv*=1-.45*c-(mech?.2*c:0);at*=1-.25*c}
  if(g&&T>32){const h=clamp((T-32)/10,0,1);mv*=1-.15*h;at*=1-.1*h}
  if(m>0){mv*=1-(mech?.75:.6)*m;at*=1-.3*m}
  return u.cl={T,m,mv,at,frost:g&&T<-25?hard:0}}
const tFmt=T=>(T<0?'−':'')+Math.abs(Math.round(T))+'°C';
function climTxt(x,y){const T=tempAt(x,y,tDays),m=mudAt(x,y,tDays,T),la=LAT(y);return SEASON[seasonOf(tDays,la)]+' · '+tFmt(T)+(m>.15?' · 진흙철':'')}
function dateTxt(){const d=wDate(tDays);return d.getUTCFullYear()+'년 '+(d.getUTCMonth()+1)+'월 '+d.getUTCDate()+'일'}

// ───── 주요 도시 ─────
// 나라마다 셋. 하나라도 빼앗기면 그 나라 군의 사기가 크게 떨어지고, 셋 다 빼앗기면 항복한다(내 나라는 민심이 낮으면 내전)
const KEYC={GER:'베를린 함부르크 뮌헨',POL:'바르샤바 크라쿠프 우치',FRA:'파리 마르세유 리옹',VIC:'비시 리옹 마르세유',UKG:'런던 버밍엄 맨체스터',SOV:'모스크바 레닌그라드 스탈린그라드',ITA:'로마 밀라노 나폴리',
 JAP:'도쿄 오사카 나고야',USA:'워싱턴 뉴욕 시카고',CHI:'충칭 청두 시안',SPA:'마드리드 바르셀로나 발렌시아',HUN:'부다페스트 데브레첸 세게드',ROM:'부쿠레슈티 플로이에슈티 클루지',
 YUG:'베오그라드 자그레브 사라예보',GRE:'아테네 테살로니키 파트라스',TUR:'앙카라 이스탄불 이즈미르',NET:'암스테르담 로테르담 헤이그',BEL:'브뤼셀 안트베르펜 리에주',SWE:'스톡홀름 예테보리 말뫼',
 NOR:'오슬로 베르겐 트론헤임',FIN:'헬싱키 투르쿠 탐페레',DEN:'코펜하겐 오르후스 오덴세',POR:'리스본 포르투',SWI:'베른 취리히 제네바',BUL:'소피아 플로브디프 바르나',SLO:'브라티슬라바 코시체',
 CAN:'오타와 토론토 몬트리올',AUS:'시드니 멜버른 브리즈번',MAN:'신징 펑톈 하얼빈',EGY:'카이로 알렉산드리아',IRN:'테헤란 이스파한 타브리즈',IRQ:'바그다드 모술 바스라'};
let KEY={},NCAP={};
function keyInit(keep){const K0=keep?KEY:{};KEY={};if(!keep)NCAP={};for(const c of cities){c.key=0;if(!keep)c.keyLost=false}
  for(let n=1;n<RN;n++){const N=NAT[n-1];if(!N||N.c==='REB')continue;if(K0[n]&&K0[n].some(c=>c.on===n)&&K0[n].every(c=>c.on===n||rel(n,c.on)<0)){KEY[n]=K0[n];for(const c of K0[n])c.key=n;continue} // 판 도중의 영토 변동으로 다시 정할 때: 적에게 빼앗긴 주요 도시를 다른 도시로 바꿔치지 않는다
    const own=cities.filter(c=>c.nat===n&&c.on===n),L=[];
    for(const nm of (KEYC[N.c]||'').split(' ')){const c=own.find(x=>x.name===nm);if(c)L.push(c)}
    for(const c of own.slice().sort((a,b)=>b.lvl-a.lvl||a.id-b.id)){if(L.length>=3)break;if(!L.includes(c))L.push(c)}
    if(L.length){KEY[n]=L;for(const c of L)c.key=n}}}
const keyRaw=(c,n)=>c.nat===n||rel(c.nat,n)>0,keyHeld=(c,n)=>keyRaw(c,n)||(c.kt0!=null&&tDays-c.kt0<20); // 적이 스무 날을 쥐고 있어야 잃은 것으로 친다(잠깐 들어온 습격으로 나라가 무너지지 않게) // 동맹이 쥐고 있으면 잃은 것으로 치지 않는다
function keyTick(){if(!cities.length)return;
  for(const k in KEY){const n=+k,L=KEY[n];if(NCAP[n])continue;let lost=0;
    for(const c of L){if(keyRaw(c,n))c.kt0=null;else if(c.kt0==null)c.kt0=tDays;const h=keyHeld(c,n);if(!h)lost++;
      if(!h&&!c.keyLost){c.keyLost=true;for(const u of units)if(!u.dead&&u.nat===n)u.mor=clamp(u.mor-25,1,100);if(n===PID&&GOV)GOV.sup=Math.max(0,GOV.sup-10);
        const me=n===PID||rel(PID,n)!==0;log(natName(n)+'의 주요 도시 '+c.name+' 함락 — '+natName(n)+'군 사기 급락',n===PID||rel(PID,n)>0,me||MAJ.includes(NAT[n-1].c))}
      else if(h&&c.keyLost){c.keyLost=false;for(const u of units)if(!u.dead&&u.nat===n)u.mor=clamp(u.mor+10,1,100);if(n===PID)log(c.name+' 탈환 — 사기 회복',0,1)}}
    if(lost>=L.length&&L.length>=2&&warN[n])keyFall(n)}}
function keyFall(n){
  if(n===PID&&GOV&&!GOV.fallen&&GOV.sup<45&&GOV.reb&&cities.filter(c=>c.nat===PID).length>=2){log('주요 도시를 모두 잃고 정권이 무너집니다',1,1);govCivilWar();if(GOV.fallen&&GOV.cnt[GOV.reb]){NCAP[n]=tDays;return}}
  // 주요 도시를 모두 잃으면 본토가 무너진다: 주요 도시 둘레(6도 안, 같은 땅덩이)의 남은 땅은 그 도시를 가장 많이 쥔 적에게 넘어가고 거기 있던 군은 해산한다.
  // 그 밖에 남은 땅이 있으면 그곳에서 전쟁을 이어 가고(휴전하지 않는다), 남은 땅이 없으면 항복한다.
  NCAP[n]=tDays;const en=[];for(let m=1;m<RN;m++)if(m!==n&&rel(n,m)<0)en.push(m);if(!en.length)return;
  const sc={},comp={};for(const c of KEY[n]||[]){if(en.includes(c.nat))sc[c.nat]=(sc[c.nat]||0)+1;if(typeof landComp!=='undefined'&&landComp)comp[landComp[c.k]]=1}
  let win=en[0],b=-1;for(const m of en)if((sc[m]||0)>b){b=sc[m]||0;win=m}
  const KC=KEY[n]||[],R6=6*DEG,home=k=>{if(typeof landComp!=='undefined'&&landComp&&!comp[landComp[k]])return false;const x=GX0+(k%GW+.5)*CW,y=GY0+(((k/GW)|0)+.5)*CH;for(const c of KC)if(Math.hypot(c.x-x,c.y-y)<R6)return true;return false};let left=0; // 본토: 주요 도시에서 6도 안, 같은 땅덩이
  for(let k=0;k<NC;k++)if(own[k]===n){if(home(k)){own[k]=win;ctl[k]=Math.max(ctl[k],.6);hadSup[k]=1}else left++}
  let dn=0;for(const u of units)if(!u.dead&&u.nat===n&&(!left||(isG(u)&&!u.sea&&home(cellAt(u.x,u.y))))){u.dead=true;dn++;if(u.gen&&typeof assign==='function')assign(u.gen,null)}
  for(const c of cities)if(c.nat===n&&own[c.k]!==n)c.nat=own[c.k];natCnt.fill(0);for(let k=0;k<NC;k++)natCnt[own[k]]++;
  if(GOV)govCount();dirtyAll();
  if(!left){defeat(n);govSync();return}
  govSync();if(typeof pruneSel==='function')pruneSel();
  log(natName(n)+' 본토 함락 — 남은 땅은 '+natName(win)+'에 넘어가고 군 '+dn+'개 해산. 남은 땅에서 항전을 이어 감',n===PID||rel(PID,n)>0,2);if(n===PID||MP.hum[n]){mpDefeat(n);if(n===PID)gameOver()}}
function drawKeyMark(g2,c,x,y,RX){ // 주요 도시 표지: 도시 위의 작은 금빛 왕관, 빼앗기면 붉은 빗금
  const w=Math.max(7,RX*.9),yy=y-RX-4;g2.save();g2.lineJoin='round';g2.fillStyle=c.keyLost?'#e0533c':'#e9c463';g2.strokeStyle='#0c1114';g2.lineWidth=1.2;
  g2.beginPath();g2.moveTo(x-w,yy);g2.lineTo(x-w,yy-w*.9);g2.lineTo(x-w*.45,yy-w*.45);g2.lineTo(x,yy-w*1.1);g2.lineTo(x+w*.45,yy-w*.45);g2.lineTo(x+w,yy-w*.9);g2.lineTo(x+w,yy);g2.closePath();g2.fill();g2.stroke();g2.restore()}

// ───── 전장의 안개 ─────
// 적 부대는 내 쪽(나와 동맹) 부대·도시의 시야 안에서만 또렷이 보이고, 시야 가장자리나 내 땅 안에서는 흐릿한 표지로만 보인다.
// 어느 나라든 적에게 보이지 않던 부대가 교전을 시작하면 반나절 동안 기습 보너스를 받는다.
const SEE={inf:.9,art:.8,mech:1,nav:1.8,air:2.4};
const seeR=u=>(KD(u).id==='recon'?2.6:SEE[KD(u).cls]||.9)*DEG*(u.type==='air'&&u.atBase?.4:1);
const hideF=u=>{if(!isG(u)||u.sea)return 1;const t=cellTF[cellAt(u.x,u.y)];return t<.6?.6:t<.8?.8:1}; // 산과 고원에 있으면 눈에 덜 띈다
let fogT=-1;
function fogTick(live){if(Math.floor(tDays*5/TSC)===fogT)return;fogT=Math.floor(tDays*5/TSC);casTick(live);
  for(const u of live){u.vis=u.nat===PID||rel(PID,u.nat)>0||(!SET.fog&&rel(PID,u.nat)>=0)?2:0;u.hid=true}
  const hf=live.map(hideF);
  const wl=[],wh=[];for(let i=0;i<live.length;i++)if(warN[live[i].nat]){wl.push(live[i]);wh.push(hf[i])} // 전쟁 중인 나라의 부대끼리만 서로 본다
  let dwN=0;for(const g of generals)if(g.unit&&!g.unit.dead&&GSP[g.name]&&GSP[g.name][0]==='dowding'){dwN=g.unit.nat;break} // 다우딩: 부대를 맡고 있으면 그 나라의 모든 부대가 적 항공기를 더 멀리서 본다
  for(let i=0;i<wl.length;i++){const a=wl[i];if(a.dead)continue;const r0=seeR(a),mineA=a.nat===PID||rel(PID,a.nat)>0,dw=a.nat===dwN;
    for(let j=0;j<wl.length;j++){const b=wl[j];if(i===j||b.dead||a.nat===b.nat||REL[a.nat*RN+b.nat]>=0)continue;const ra=r0*wh[j]*(dw&&b.type==='air'?1.5:1),dx=b.x-a.x;if(dx>ra*1.7||dx<-ra*1.7)continue;const d=Math.hypot(dx,b.y-a.y);
      if(d<ra)b.hid=false;
      if(mineA){if(d<ra)b.vis=2;else if(d<ra*1.7&&b.vis<1)b.vis=1}}}
  for(const u of live){if(u.vis>=2||rel(PID,u.nat)>=0)continue;
    for(const c of cities){if(c.nat!==PID&&rel(PID,c.nat)<=0)continue;const d=Math.hypot(c.x-u.x,c.y-u.y);if(d<1.4*DEG){u.vis=2;break}if(d<2.2*DEG)u.vis=Math.max(u.vis,1)}
    if(u.vis<1&&isG(u)){const k=cellAt(u.x,u.y);if(own[k]&&(own[k]===PID||rel(PID,own[k])>0))u.vis=1}}
  if(SET.fog){const R=Math.round(1.5*DEG/CW),mine=o=>o&&(o===PID||rel(PID,o)>0); // 국경 기준: 내 땅·동맹 땅의 어느 국경에서든 1.5도 안에 있는 적은 보인다
    for(const u of live){if(u.vis>=2)continue;{const D=GOV&&GOV.dip[u.nat];if(D&&D.sp){u.vis=2;continue}} // 첩보원을 보낸 나라는 군단이 모두 보인다
      const k=cellAt(u.x,u.y),ci=k%GW,cj=(k/GW)|0;let see=false;
      for(let dj=-R;dj<=R&&!see;dj++){const j=cj+dj;if(j<0||j>=GH)continue;for(let di=-R;di<=R;di++){const i=ci+di;if(i<0||i>=GW||di*di+dj*dj>R*R)continue;if(mine(own[j*GW+i])){see=true;break}}}
      if(see)u.vis=2}}
  if(!SET.fog||MP.spec)for(const u of live)u.vis=2; // 설정 '시야'가 꺼져 있으면 모든 군단이 늘 보인다
  else for(const u of live){if(u.vis>=2)u.visT=tDays;else if(u.visT!=null&&tDays-u.visT<.6)u.vis=2} // 시야 가장자리에서 깜빡이지 않게, 놓친 뒤에도 반나절은 보인다
  for(const u of live){if(u.hid)u.seenT=null;else if(u.seenT==null)u.seenT=tDays}}
const shown=u=>!u.dead&&(u.vis===undefined||u.vis>=2||u.nat===PID||rel(PID,u.nat)>0);
function drawGhost(u,now){const s=view.s,sx=u.x*s+view.x,sy=u.y*s+view.y;if(sx<-40||sy<-40||sx>VW+40||sy>VH+40)return; // 흐릿하게만 보이는 적: 정체를 알 수 없는 붉은 물음표
  const r=clamp(6+s*4,7,15),j=Math.sin(now/700+u.id)*2;g.save();g.globalAlpha=.55;g.fillStyle='rgba(40,12,10,.7)';g.strokeStyle=COL[-1][0];g.lineWidth=1.5;g.setLineDash([3,3]);
  g.beginPath();g.arc(sx+j,sy,r,0,7);g.fill();g.stroke();g.setLineDash([]);g.globalAlpha=.85;g.fillStyle='#f3d6cc';g.font='700 '+Math.round(r*1.1)+'px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('?',sx+j,sy+1);g.restore()}

// ───── 영토창: 외교 요구와 휴전의 영토는 지도에 직접 그어 정한다 ─────
// 승점 = 그때 점령한 면적(칸) + 소모한 병력에 비례한 값. 승점만큼의 칸까지 그을 수 있다.
let CAS=[],TERR=null,PRE=null,preT=-1;
function casTick(live){const dq=Math.max(0,Math.min(1,tDays-(casTick.t||tDays)));casTick.t=tDays;
  for(const u of live){if(u.tr===undefined)continue;const b=natQ(NAT[u.nat-1].c),fight=u.combat||u.combat0,mb=u.nat===PID&&GOV&&GOV.milb!==undefined?.4+2*GOV.milb:1;
    if(fight){u.tr=Math.min(95,u.tr+1.2*dq);u.of=Math.min(90,u.of+.3*dq)} // 실전 경험
    else if(u.gar&&u.tr<(u.gar.fac&&u.gar.fac.some(f=>f.t==='academy')?80:65))u.tr+=(u.gar.fac&&u.gar.fac.some(f=>f.t==='academy')?.15:.05)*dq*mb; // 주둔지 훈련, 사관학교가 있으면 더 빨리·더 높이
    if(u.stock<.4)u.eq=Math.max(20,u.eq-.6*dq);else if(u.eq<b.eq+(mb-1)*12)u.eq=Math.min(b.eq+(mb-1)*12,u.eq+.25*dq*mb); // 보급이 끊기면 장비가 닳는다
    u.q=qOf(u)}
  for(const u of live){if(u.s0!==undefined&&u.str<u.s0)CAS[u.nat]=(CAS[u.nat]||0)+(u.s0-u.str)*(u.size||1);u.s0=u.str}
  const d=Math.floor(tDays);if(!PRE||PRE.length!==NC||d<preT){PRE=Uint8Array.from(own);CAS=[];preT=d}
  if(d!==preT){preT=d;for(let k=0;k<NC;k++){const o=own[k];if(o&&!warN[o])PRE[k]=o}}} // 평시의 주인을 기억해 두면, 전쟁 중 빼앗은 땅이 '점령지'로 가려진다
const terrSide=n=>{const a=[PID];for(let m=1;m<RN;m++)if(m!==PID&&rel(PID,m)>0&&rel(m,n)<0)a.push(m);return a};
// 승점 = 적에게 입힌 손실 + 내가 소모한 병력(0.4배). 점령한 넓이는 세지 않는다. 한편이 여럿이면 입힌 손실은 각자 소모한 병력의 비율로 나눈다
function terrPts(a,foes,mates){let inf=0;for(const f of foes)inf+=CAS[f]||0;if(mates&&mates.length>1){let t=0;for(const m of mates)t+=CAS[m]||0;inf*=t>0?(CAS[a]||0)/t:1/mates.length}return Math.round((inf+.4*(CAS[a]||0))*.25)}
// 주 하나의 값: 스물네 칸까지는 넓이 그대로, 그보다 넓으면 넓이의 제곱근에 비례한다(시베리아 같은 넓고 빈 땅이 터무니없이 비싸지 않게)
const provCost=c=>c<=24?c:Math.round(24*Math.sqrt(c/24));
const terrOk=k=>cellLand[k]&&(TERR.kind==='peace'?(own[k]===TERR.n||(PRE[k]===TERR.n&&TERR.side.includes(own[k]))):own[k]===TERR.n);
// 주: 땅을 가장 가까운 도시에 딸린 구역으로 나눈다(같은 나라 안에서만 번진다)
// 주: 실제 행정구역(Natural Earth 1급 행정구역, 오늘날 경계). provs.json에서 읽어 지도 칸마다 어느 주인지 매긴다
let PROV=null,PV=null,pvLoad=null;
function provLoad(){return pvLoad||(pvLoad=fetch('provs.json').then(r=>r.json()).then(J=>{const P=J.p.map((R,id)=>{const rings=[],path=new Path2D();let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
      for(const d of R){const a=new Float32Array(d.length);let lx=0,ly=0;for(let i=0;i<d.length;i+=2){lx+=d[i];ly+=d[i+1];const x=X(lx/100),y=Y(ly/100);a[i]=x;a[i+1]=y;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;if(i)path.lineTo(x,y);else path.moveTo(x,y)}path.closePath();rings.push(a)}
      return {rings,path,x0,y0,x1,y1}});PV={n:J.n,P};provInit()}).catch(()=>{pvLoad=null}))}
const pip=(a,x,y)=>{let c=false;for(let i=0,j=a.length-2;i<a.length;j=i,i+=2){const yi=a[i+1],yj=a[j+1];if((yi>y)!==(yj>y)&&x<(a[j]-a[i])*(y-yi)/(yj-yi)+a[i])c=!c}return c};
function provInit(){PROV=new Int32Array(NC).fill(-1);PV.P.forEach((p,id)=>{const i0=Math.max(0,Math.floor((p.x0-GX0)/CW)),i1=Math.min(GW-1,Math.floor((p.x1-GX0)/CW)),j0=Math.max(0,Math.floor((p.y0-GY0)/CH)),j1=Math.min(GH-1,Math.floor((p.y1-GY0)/CH));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const k=j*GW+i;if(PROV[k]>=0||!cellLand[k])continue;const x=GX0+(i+.5)*CW,y=GY0+(j+.5)*CH;let c=0;for(const r of p.rings)if(pip(r,x,y))c^=1;if(c)PROV[k]=id}});
  // 경계를 다듬다 생긴 빈틈의 칸은 이웃 주에 붙인다
  let q=[];for(let k=0;k<NC;k++)if(PROV[k]>=0)q.push(k);while(q.length){const nx=[];for(const k of q){const i=k%GW;for(const j of [i>0?k-1:-1,i<GW-1?k+1:-1,k-GW,k+GW])if(j>=0&&j<NC&&PROV[j]<0&&cellLand[j]){PROV[j]=PROV[k];nx.push(j)}}q=nx}regInit()}
// 지방(집단): 주마다 그 한가운데에서 가장 가까운 지방 중심에 묶는다. 주에 들지 않은 칸은 칸마다 묶는다
let cellReg=null,regTot=null;
function regInit(){const R=REGS.length,near=(lo,la)=>{let b=0,bd=1e9;const c=Math.cos(la*Math.PI/180);for(let r=0;r<R;r++){let dx=Math.abs(REGS[r][1]-lo);if(dx>180)dx=360-dx;dx*=c;const dy=REGS[r][2]-la,d=dx*dx+dy*dy;if(d<bd){bd=d;b=r}}return b};
  const np=PV.P.length,sx=new Float64Array(np),sy=new Float64Array(np),sn=new Uint32Array(np);for(let k=0;k<NC;k++){const p=PROV[k];if(p<0)continue;sx[p]+=k%GW;sy[p]+=(k/GW)|0;sn[p]++}
  const pr=new Int32Array(np).fill(-1);for(let p=0;p<np;p++)if(sn[p])pr[p]=near(LON(GX0+(sx[p]/sn[p]+.5)*CW),LAT(GY0+(sy[p]/sn[p]+.5)*CH));
  const C=new Uint16Array(NC),T=new Float64Array(R);for(let k=0;k<NC;k++){if(!cellLand[k])continue;const p=PROV[k],lo=LON(GX0+(k%GW+.5)*CW),la=LAT(GY0+(((k/GW)|0)+.5)*CH);let r=p>=0&&pr[p]>=0?pr[p]:near(lo,la);{let dx=Math.abs(REGS[r][1]-lo);if(dx>180)dx=360-dx;if(dx>20||Math.abs(REGS[r][2]-la)>14)r=near(lo,la)}C[k]=r;T[r]++} // 주가 엉뚱하게 먼 지방에 묶이면 칸 기준으로 바로잡는다
  cellReg=C;regTot=T;if(typeof rlRT!=='undefined')rlRT=-1e9}
const provName=p=>PV&&PV.n[p]||'외곽 지대';
function terrOpen(n,kind,sure){if(!PV){toast('주 지도를 불러오는 중입니다');provLoad().then(()=>{if(PV)terrOpen(n,kind,sure);else toast('주 지도를 불러오지 못했습니다',1)});return}if(!PRE)casTick([]);const side=kind==='peace'?terrSide(n):[PID];
  TERR={n,kind,side,sure:!!sure,pts:kind==='peace'?terrPts(PID,[n],side):Infinity,mask:new Uint8Array(NC),sel:new Set(),key:'',used:0,cost:0,pc:{},last:'',sp:speed};
  {const T=TERR,cv=document.createElement('canvas');cv.width=GW;cv.height=GH;const c=cv.getContext('2d'),im=c.createImageData(GW,GH);T.pids=new Set();for(let k=0;k<NC;k++)if(terrOk(k)){im.data[k*4+3]=255;if(PROV[k]>=0)T.pids.add(PROV[k])}c.putImageData(im,0,0);T.mcv=cv}
  ecoPanel='';ecoKey='';if(typeof ecoRender==='function')ecoRender();select(null);selNat=null;selCity=null;renderCard();if(!MP.on)setSpeed(0);document.body.classList.add('terr');terrBar()}
const terrLand=()=>{const T=TERR;let tot=0;for(let k=0;k<NC;k++)if(own[k]===T.n)tot++;let mine=0;for(let k=0;k<NC;k++)if(T.mask[k]&&own[k]===T.n)mine++;return tot?mine/tot*100:0};
function terrWill(){const T=TERR;if(T.kind!=='peace')return govStr(PID)/Math.max(.1,govStr(T.n))>=2.2+terrLand()*.08&&terrLand()<=60; // 평시 요구: 승점은 없다. 많이 요구할수록 더 압도적으로 강해야 굴복한다
  return ((Math.floor(tDays/10)*9301+T.n*49297)%233280)/233280<terrProb()} // 열흘 안에는 같은 조건을 다시 내도 결과가 같다
function terrProb(){const T=TERR;if(T.sure)return 1;const P=govPT(T.n);P.land=Math.round(terrLand());return govBal(T.n).p}
function terrBar(){const T=TERR,el=$('terr');if(!T){el.innerHTML='';return}const N=NAT[T.n-1];
  const oth=T.kind==='peace'?T.side.filter(a=>a!==PID).map(a=>[a,terrPts(a,[T.n],T.side)]).concat([[T.n,terrPts(T.n,T.side)]]):[];
  el.innerHTML='<div class="th"><small>'+(T.kind==='peace'?'휴전 협정':'영토 요구')+'</small><b>'+N.n+'</b></div>'+
   (T.kind==='peace'?'<div class="tp"><b>'+(T.pts-T.cost)+'</b><small>남은 승점 / '+T.pts+'</small></div><div class="tp"><b>'+Math.round(terrProb()*100)+'%</b><small>상대가 수락할 확률</small></div>':'<div class="tp"><b>'+Math.round(terrLand())+'%</b><small>요구하는 영토</small></div>')+
   (oth.length?'<div class="to">'+oth.map(o=>'<span><i style="background:rgb('+NAT[o[0]-1].col+')"></i>'+NAT[o[0]-1].n+' <b>'+o[1]+'</b></span>').join('')+'</div>':'')+
   '<div class="tv">'+(T.last||'')+'</div>'+
   '<div class="tb"><button data-t="clear">비우기</button><button data-t="cancel">취소</button><button data-t="ok" class="go">서명</button></div>'}
function terrTap(sx,sy){const T=TERR,[wx,wy]=toWorld(sx,sy),k=cellAt(wx,wy);if(!terrOk(k))return;let p=PROV[k];if(p<0)return;const L=[];
  for(let j=0;j<NC;j++)if(PROV[j]===p&&cellLand[j]&&terrOk(j))L.push(j);if(!L.length)return;
  if(T.sel.has(p)){T.sel.delete(p);for(const j of L)if(T.mask[j]){T.mask[j]=0;T.used--}T.cost-=T.pc[p]||0;delete T.pc[p];T.last=''}
  else if(T.cost+provCost(L.length)>T.pts){T.last=provName(p)+' '+provCost(L.length);toast('승점이 모자랍니다 — '+provName(p)+': '+provCost(L.length)+' 필요',1)}
  else{T.sel.add(p);for(const j of L){T.mask[j]=1;T.used++}T.cost+=T.pc[p]=provCost(L.length);T.last=provName(p)+' '+T.pc[p]}
  T.key='';terrBar()}
let terrCv=null;
// 주 경계는 지도 칸에서 다시 그린다: 나라 국경·해안과 어긋나지 않고, 고른 땅과 넘어가는 땅이 정확히 같다
function gridPath(K,inner){ // K: 칸마다의 값. inner면 두 쪽 다 0 이상인 경계만(주와 주 사이), 아니면 값이 다른 모든 경계(바깥 테두리 포함)
  const W=GW+1,adj=new Map(),add=(a,b)=>{let x=adj.get(a);if(!x)adj.set(a,x=[]);x.push(b);x=adj.get(b);if(!x)adj.set(b,x=[]);x.push(a)};
  for(let j=0;j<GH;j++)for(let i=0;i<GW;i++){const k=j*GW+i,v=K[k];
    if(i<GW-1){const r=K[k+1];if(v!==r&&(inner?v>=0&&r>=0:true))add(j*W+i+1,(j+1)*W+i+1)}
    if(j<GH-1){const d=K[k+GW];if(v!==d&&(inner?v>=0&&d>=0:true))add((j+1)*W+i,(j+1)*W+i+1)}}
  const path=new Path2D(),used=new Set(),ek=(a,b)=>a<b?a*4e6+b:b*4e6+a,px=v=>GX0+(v%W)*CW,py=v=>GY0+((v/W)|0)*CH;
  const emit=(V,loop)=>{let P=[];if(loop){for(let i=0;i<V.length;i++){const a=V[i],b=V[(i+1)%V.length];P.push([(px(a)+px(b))/2,(py(a)+py(b))/2])}}
    else{P.push([px(V[0]),py(V[0])]);for(let i=0;i+1<V.length;i++)P.push([(px(V[i])+px(V[i+1]))/2,(py(V[i])+py(V[i+1]))/2]);P.push([px(V[V.length-1]),py(V[V.length-1])])}
    for(let t=0;t<2;t++){const Q=[];const n=P.length;if(!loop)Q.push(P[0]);for(let i=0;i<(loop?n:n-1);i++){const a=P[i],b=P[(i+1)%n];Q.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25],[a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75])}if(!loop)Q.push(P[n-1]);P=Q}
    path.moveTo(P[0][0],P[0][1]);for(let i=1;i<P.length;i++)path.lineTo(P[i][0],P[i][1]);if(loop)path.closePath()};
  const walk=(a,b,stop)=>{const V=[a,b];used.add(ek(a,b));let p=a,c=b;for(;;){if(stop&&adj.get(c).length!==2)break;let n=-1;for(const x of adj.get(c))if(x!==p&&!used.has(ek(c,x))){n=x;break}if(n<0){for(const x of adj.get(c))if(!used.has(ek(c,x))){n=x;break}}if(n<0)break;used.add(ek(c,n));if(n===V[0]){return [V,true]}V.push(n);p=c;c=n}return [V,false]};
  if(inner)for(const [v,L] of adj)if(L.length!==2)for(const b of L)if(!used.has(ek(v,b))){const [V]=walk(v,b,true);emit(V,false)}
  for(const [v,L] of adj)for(const b of L)if(!used.has(ek(v,b))){const [V,lp]=walk(v,b,false);emit(V,lp)}
  return path}
function terrDraw(){const T=TERR,s=view.s;
  if(!T.lp){const K=new Int32Array(NC);for(let k=0;k<NC;k++)K[k]=terrOk(k)?(PROV[k]>=0?PROV[k]:1e6):-1;T.lp=gridPath(K,true)}
  if(T.sk!==T.used+'.'+T.sel.size){T.sk=T.used+'.'+T.sel.size;T.sp2=T.used?gridPath(T.mask,false):null}
  g.save();g.translate(view.x,view.y);g.scale(s,s);g.lineJoin='round';g.lineCap='round';
  if(T.sp2){g.fillStyle='rgba(240,236,224,.5)';g.fill(T.sp2,'evenodd')}
  g.strokeStyle='rgba(24,26,28,.55)';g.lineWidth=1.2/s;g.stroke(T.lp);
  if(T.sp2){g.strokeStyle='rgba(240,236,224,.95)';g.lineWidth=1.6/s;g.stroke(T.sp2)}
  g.restore()}
function terrClose(){const sp=TERR?TERR.sp:1;TERR=null;document.body.classList.remove('terr');terrBar();if(!MP.on)setSpeed(sp||1)}
// 봇도 제 승점만큼 주 단위로 가져간다: 제가 점령한 주부터, 다음은 제 땅에 맞닿은 주
function provTake(a,n,pts,taken){if(!PROV||pts<=0)return 0;const M=new Map();
  for(let k=0;k<NC;k++){if(taken[k]||!cellLand[k])continue;const o=own[k];if(o!==n&&!(o===a&&PRE[k]===n))continue;const p=PROV[k];if(p<0)continue;let e=M.get(p);if(!e)M.set(p,e={c:[],occ:0});e.c.push(k);if(o===a)e.occ++}
  let got=0;const mine=k=>k>=0&&k<NC&&own[k]===a&&(PRE[k]!==n||taken[k]),slack=Math.max(4,pts*.15);
  for(let it=0;it<80&&M.size;it++){let bp=-1,bs=0;for(const [p,e] of M){const L=e.c.length;if(provCost(L)>pts-got+slack)continue;let adj=0;for(const k of e.c)if(mine(k-1)||mine(k+1)||mine(k-GW)||mine(k+GW))adj++;const sc=e.occ/L*2+(adj?1+Math.min(1,adj/Math.sqrt(L)/2):0);if(sc>bs){bs=sc;bp=p}}
    if(bp<0)break;for(const k of M.get(bp).c){own[k]=a;taken[k]=1;ctl[k]=Math.max(ctl[k],.6)}got+=provCost(M.get(bp).c.length);M.delete(bp);if(got>=pts)break}
  return got}
// 넘어간 땅을 다듬는다: 안쪽에 갇혀 잘려 나간 조각은 함께 넘기고, 삐져나온 칸은 둘레에 맞춘다
function terrTidy(n,taken){const q=new Int32Array(NC),nb=k=>[k-1,k+1,k-GW,k+GW];
  const flood=(ok,L)=>{const sz=[0];let id=0;for(let s=0;s<NC;s++){if(L[s]||!ok(s))continue;id++;let h=0,t=0;q[t++]=s;L[s]=id;while(h<t){const c=q[h++];for(const j of nb(c))if(j>=0&&j<NC&&!L[j]&&ok(j)){L[j]=id;q[t++]=j}}sz.push(t)}return sz};
  const L0=new Int32Array(NC),L1=new Int32Array(NC);flood(k=>cellLand[k]&&(own[k]===n||taken[k]),L0);const sz=flood(k=>cellLand[k]&&own[k]===n,L1);
  const big=new Map();for(let k=0;k<NC;k++)if(L1[k]){const b=big.get(L0[k]);if(!b||sz[L1[k]]>sz[b])big.set(L0[k],L1[k])}
  const vote={};for(let k=0;k<NC;k++){const c=L1[k];if(!c||big.get(L0[k])===c||sz[c]>160||sz[c]>sz[big.get(L0[k])]*.5)continue;const v=vote[c]||(vote[c]={});for(const j of nb(k))if(j>=0&&j<NC&&taken[j])v[own[j]]=(v[own[j]]||0)+1}
  const win={};for(const c in vote){let b=0,bn=0;for(const o in vote[c])if(vote[c][o]>bn){bn=vote[c][o];b=+o}if(b)win[c]=b}
  for(let k=0;k<NC;k++){const c=L1[k];if(c&&win[c]){own[k]=win[c];taken[k]=1;ctl[k]=Math.max(ctl[k],.6)}}
  for(let pass=0;pass<3;pass++){const ch=[];for(let k=GW+1;k<NC-GW-1;k++){if(!cellLand[k])continue;const mineN=own[k]===n&&!taken[k];if(!mineN&&!taken[k])continue;let ln=0,t=0,nn=0,to=0;
      for(let dy=-GW;dy<=GW;dy+=GW)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const j=k+dy+dx;if(!cellLand[j])continue;ln++;if(taken[j]){t++;to=own[j]}else if(own[j]===n)nn++}
      if(mineN&&t>=5&&t>=ln*.75)ch.push([k,to,1]);else if(!mineN&&nn>=5&&nn>=ln*.75)ch.push([k,n,0])}
    if(!ch.length)break;for(const [k,o,t] of ch){own[k]=o;taken[k]=t;ctl[k]=Math.max(ctl[k],.6)}}}
function terrApply(){const T=TERR,n=T.n,res={me:0,oth:[]};const taken=new Uint8Array(NC);
  for(let k=0;k<NC;k++)if(T.mask[k]){taken[k]=1;own[k]=PID;ctl[k]=Math.max(ctl[k],.6)}
  if(T.kind==='peace'){
    for(const a of T.side)if(a!==PID)provTake(a,n,terrPts(a,[n],T.side),taken);
    for(let k=0;k<NC;k++){if(taken[k])continue;if(T.side.includes(own[k])&&PRE[k]===n&&own[k]!==PRE[k]){own[k]=n;ctl[k]=Math.max(ctl[k],.6)}} // 긋지 않은 점령지는 돌려준다
    let p=terrPts(n,T.side),g3=0;for(let k=0;k<NC;k++)if(own[k]===n&&PRE[k]!==n&&T.side.includes(PRE[k])){if(g3<p)g3++;else{own[k]=PRE[k];ctl[k]=Math.max(ctl[k],.6)}} // 상대도 제 승점만큼만 점령지를 지킨다
    if(g3)res.oth.push([n,g3])}
  terrTidy(n,taken);{const c={};for(let k=0;k<NC;k++)if(taken[k])c[own[k]]=(c[own[k]]||0)+1;res.me=c[PID]||0;for(const a in c)if(+a!==PID)res.oth.unshift([+a,c[a]])}
  if(T.kind==='peace'){CAS[n]=0;for(const a of T.side)CAS[a]=0}
  dirtyAll();return res}
// 서명: 고른 주를 들고 상대의 뜻을 묻는다 (멀티플레이에서는 방장 쪽에서 그 나라 자리로 처리한다)
function terrSign(n,kind,ids,sure){if(!PV||!PROV||!GOV||!GOV.dip[n])return;if(!PRE)casTick([]);const sv=TERR,D=GOV.dip[n];
  if(kind==='peace'){if(rel(PID,n)>=0)return;if(MP.as)sure=!!(D.prop&&D.prop.k==='peace'&&!D.prop.h);if(sure)D.prop=null}else if(kind!=='demand'||govWhy('demand',n))return;
  const side=kind==='peace'?terrSide(n):[PID];TERR={n,kind,side,sure:!!sure,pts:kind==='peace'?terrPts(PID,[n],side):Infinity,mask:new Uint8Array(NC),sel:new Set(ids),key:'',used:0,cost:0,pc:{},last:'',sp:1};
  try{const T=TERR;for(let k=0;k<NC;k++)if(T.sel.has(PROV[k])&&terrOk(k)){T.mask[k]=1;T.used++;T.pc[PROV[k]]=(T.pc[PROV[k]]||0)+1}
    for(const p in T.pc)T.cost+=T.pc[p]=provCost(T.pc[p]);
    if(T.cost>T.pts){toast('승점이 모자랍니다',1);return}
    if(kind==='peace'){if(!terrWill()){D.msg={t:'휴전 조건을 거절했습니다. 요구가 지나치다고 봅니다.',ok:false,d:Math.floor(tDays)};log(natName(n)+': 휴전 조건 거절',1,1);return}govOffer(n,true)}
    else if(!T.used)return;
    else if(!terrWill()){D.rel=clamp(D.rel-35,-100,100);GOV.sup=Math.max(0,GOV.sup-3);D.msg={t:'영토 요구를 거절했습니다.',ok:false,d:Math.floor(tDays)};log(natName(n)+': 영토 요구 거절',1,1)}else govAct('demand',n,1)}
  finally{TERR=sv;govV++;ecoKey='';cardKey2=''}}
function terrGo(t){const T=TERR;if(!T)return;
  if(t==='clear'){T.mask.fill(0);T.sel.clear();T.key='';T.used=0;T.cost=0;T.pc={};T.last='';terrBar()}
  else if(t==='cancel')terrClose();
  else if(t==='ok'){terrClose();terrSign(T.n,T.kind,[...T.sel],T.sure);govV++;ecoKey='';cardKey2='';renderCard()}}
addEventListener('DOMContentLoaded',()=>{});
{const el=document.createElement('div');el.id='terr';document.body.appendChild(el);el.addEventListener('click',e=>{const b=e.target.closest('button');if(b)terrGo(b.dataset.t)})}

/* 내 나라가 항복하면 판이 끝난다: 시간이 멈추고 패배 창이 뜬다 */
let gameEnd=false;
function gameOver(){if(mpOver())return;if(gameEnd)return;gameEnd=true;setSpeed(0);newsQ=[];document.getElementById('news').className='';
  winOnClose=null;winOpen('패배','<div class="pw"><p><b>'+natName(PID)+'</b> 항복<br>'+dateOf(tDays)+'</p><div class="pwb" style="grid-template-columns:1fr"><button data-go="lobby" class="go">처음으로</button></div></div>','over')}
document.getElementById('win').addEventListener('click',e=>{if(e.target.closest('button[data-go]')){winClose();document.getElementById('reset').click()}});
