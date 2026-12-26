/* ───── 장군 특수능력 ─────
   장군마다 고유한 능력이 있다. 전투 피해(gspHit)·이동 속도(gspMob, gspTF)·걸음마다의 처리(gspStep)·하루 처리(gspDay)에 끼어든다.
   능력은 그 장군이 군단을 지휘하는 동안에만 듣는다. */
const GSP={
 '에르빈 롬멜':['rommel','사막에서 기동력·공격력 +15%','보급이 바닥나면 방어력 +15%','적의 뒤를 치면 피해 +10%'],
 '에리히 폰 만슈타인':['manstein','물러날 때 기동력 +15%','적의 옆을 치면 피해 +20%'],
 '하인츠 구데리안':['guderian','숲에서 기동력·공격력 +15%','지형이 속도에 주는 영향 절반','포위되면 공격력·방어력 +15%'],
 '발터 모델':['model','도시에 주둔하면 방어력 +50%','싸우지 않는 동안 병력이 조금씩 회복'],
 '필리프 페탱':['petain','제자리를 지키면 사흘마다 공격력·방어력 +2.5% (최대 25%)'],
 '샤를 드 골':['degaulle','프랑스 본토와 동맹국 땅에서 사기가 떨어지지 않음','프랑스 본토에서는 싸우는 중에도 병력 회복'],
 '무스타파 케말 아타튀르크':['ataturk','곁에 아군 군단 둘이 있으면 셋 중 하나가 무너질 때까지 전선을 지킴'],
 '조지 패튼':['patton','전투 직후 5일간 기동력·공격력 +20%'],
 '드와이트 아이젠하워':['ike','곁의 아군 장군 능력치의 20%를 자기 능력치에 더함'],
 '버나드 몽고메리':['monty','병력이 많을수록 공격력 증가 (최대 +20%)'],
 '더글러스 맥아더':['macarthur','수송선에 탄 동안 방어력 +30%','도시를 점령하면 일주일간 공격력 +15%'],
 '게르트 폰 룬트슈테트':['rundstedt','곁의 아군 군단은 공격력·기동력 +10%','그렇게 받쳐 준 군단 하나마다 자신도 공격력·기동력 +5% (최대 25%)'],
 '알베르트 케셀링':['kesselring','도시에 주둔한 적에게 주는 피해 +30%','기계와 함대에게 주는 피해 +15%'],
 '카를 되니츠':['donitz','잠수함을 맡으면 공격력·방어력 +10%','함대에게 주는 피해 +20%'],
 '헤르만 호트':['hoth','군단이 빠를수록 주는 피해 증가 (최대 +30%)'],
 '에발트 폰 클라이스트':['kleist','전투가 시작될 때 25% 확률로 사흘 동안 피해를 받지 않고 적을 지나쳐 진격'],
 '페도어 폰 보크':['bock','가까이에 적 군단이 있으면 기동력 +20%'],
 '에리히 레더':['raeder','수송선에게 주는 피해 +40%'],
 '게오르기 주코프':['zhukov','아군 군단과 같은 적을 함께 치면 주는 피해 +30%'],
 '알렉산드르 바실렙스키':['vasilevsky','나라가 땅을 잃고 밀리는 동안 기동력·공격력 +20%'],
 '콘스탄틴 로코솝스키':['rokossovsky','포위된 적에게 주는 피해 +50%'],
 '이반 코네프':['konev','빼앗긴 본토를 되찾는 동안 기동력·공격력·방어력 +15%'],
 '세묜 티모셴코':['timoshenko','가까이 있는 적 군단 하나마다 공격력·방어력 +8% (최대 32%)'],
 '클로드 오킨렉':['auchinleck','맞붙은 적에게 그 적 공격력의 15%만큼 피해를 더 줌'],
 '앨런 브룩':['brooke','수송선일 때 받는 피해 −30%'],
 '휴 다우딩':['dowding','부대를 맡는 동안 우리 나라의 모든 부대가 적 항공기를 50% 더 먼 곳에서 발견'],
 '리처드 오코너':['oconnor','가까이에 적 군단이 있으면 기동력 +30%'],
 '막심 베이강':['weygand','강을 끼고 있으면 공격력·방어력 +20%'],
 '프랑수아 다를랑':['darlan','싸우지 않는 동안 지휘하는 함대가 날마다 조금씩 수리됨'],
 '모리스 가믈랭':['gamelin','적을 정면에서 치면 주는 피해 +15%'],
 '필리프 르클레르':['leclerc','사막에서 기동력·보급력 +20%'],
 '이탈로 발보':['balbo','항공기를 맡으면 날아다니는 동안 연료가 절반만 줄어듦'],
 '조반니 메세':['messe','맞붙은 적 군단의 공격력·방어력·기동력 −15%'],
 '우고 카발레로':['cavallero','보급이 끊겨도 사흘 동안은 보급 부족의 영향을 받지 않음'],
 '아메데오 디 사보이아아오스타':['aosta','평지에서 공격력 +10%','산지에서 방어력 +15%'],
 '이니고 캄피오니':['campioni','물러나는 동안 받는 피해 −45%'],
 '프란시스코 프랑코':['franco','도시를 점령하면 두 주 동안 공격력·방어력·기동력 +15%'],
 '에밀리오 몰라':['mola','적 군단을 무너뜨릴 때마다 나라의 안정도와 민심이 10% 오름'],
 '호세 엔리케 바렐라':['varela','가까이에 포위된 아군 군단이 있으면 기동력·방어력 +15%'],
 '엔리케 리스테르':['lister','곁의 아군 군단이 받는 피해를 10% 확률로 절반으로 줄이고 그 절반을 대신 받음'],
 '비센테 로호':['rojo','전선이 길수록 공격력·방어력 증가 (최대 +25%)'],
 '호세 미아하':['miaja','수도에 주둔하면 공격력·방어력 +25%'],
 '무타구치 렌야':['mutaguchi','적 군단을 무너뜨릴 때마다 보급 0.000001% 회복'],
 '야마시타 도모유키':['yamashita','지형이 속도에 주는 영향 30% 감소','보병을 맡으면 기동력 +10%'],
 '나구모 주이치':['nagumo','항공모함을 지휘하면 공격력 +30%'],
 '오자와 지사부로':['ozawa','주둔한 도시에서 함대를 모집하면 기간 −50%, 비용 −25%'],
 '타데우시 쿠트셰바':['kutrzeba','서 있다가 공격받으면 닷새 동안 공격력·방어력 +15%'],
 '브와디스와프 시코르스키':['sikorski','주둔한 도시의 모집 속도 +30%, 비용 −10%'],
 '스타니스와프 마체크':['maczek','받는 피해에서 상대 방어력의 15%만큼을 덜어 냄'],
 '오마 브래들리':['bradley','사기가 떨어지지 않음'],
 '조지 마셜':['marshall','부대를 맡는 동안 모든 도시의 모집 속도 +20%'],
 '체스터 니미츠':['nimitz','함대로 공격할 때 주는 피해 +20%'],
 '바이충시':['bai','바다에서 멀수록 공격력·방어력 증가 (최대 +25%)'],
 '쉐웨':['xueyue','나라가 땅을 잃고 밀리는 동안 기동력·공격력 +15%'],
 '장쉐량':['zhang','일본군과 싸우는 동안 사기가 떨어지지 않음'],
 '야마모토 이소로쿠':['yamamoto','교전 중 하루 15% 확률로 병력 10%를 바쳐 적에게 공격력의 500% 피해']};
const gsp=u=>u.gen&&GSP[u.gen.name]?GSP[u.gen.name][0]:'';
const gspDes=u=>{const lo=LON(u.x),la=LAT(u.y);let s=0;for(const b of DESERTS){const dx=(lo-b[0])/b[2],dy=(la-b[1])/b[3];s+=b[4]*Math.exp(-(dx*dx+dy*dy))}return s>.4},gspFor=u=>cellFor[cellAt(u.x,u.y)]>.3;
// b가 보는 방향을 기준으로 a가 어디서 치는가: 1 앞, 0 옆, -1 뒤
function gspSide(a,b){const dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy)||1,h=Math.hypot(b.hx,b.hy)||1,c=(dx*b.hx+dy*b.hy)/(d*h);return c>.5?1:c<-.5?-1:0}
// 공격력 배수(a가 b를 칠 때)와 방어력 배수(u가 맞을 때)
function gspAtk(a,b){switch(gsp(a)){
  case 'rommel':{const r=gspSide(a,b)<0;if(r)gspMark(a,'fl',b,1);return (gspDes(a)?1.15:1)*(r?1.1:1)}
  case 'manstein':{const s=gspSide(a,b)===0;if(s)gspMark(a,'fl',b,0);return s?1.2:1}
  case 'guderian':return (gspFor(a)?1.15:1)*(a.cut?1.15:1);
  case 'petain':return 1+(a.pet||0);
  case 'patton':return a.patT>tDays?1.2:1;
  case 'monty':return 1+.2*a.str/100;
  case 'macarthur':return a.macT>tDays?1.15:1;
  case 'rundstedt':return 1+.05*Math.min(5,a.rsN||0);
  case 'kesselring':{const c=KD(b).cls;return (b.gar&&isG(b)?1.3:1)*(c==='mech'||c==='nav'?1.15:1)}
  case 'donitz':return (KD(a).sub?1.1:1)*(KD(b).cls==='nav'?1.2:1);
  case 'hoth':return 1+.3*gspFast(a);
  case 'zhukov':{if(!(a.zkC>tDays)||a.zkB!==b.id){a.zkC=tDays+.1;a.zkB=b.id;a.zkOn=false;for(const e of units)if(e!==a&&!e.dead&&e.combat&&isG(e)&&(e.nat===a.nat||rel(a.nat,e.nat)>0)&&Math.hypot(e.x-b.x,e.y-b.y)<=.85*DEG*KD(e).rng){a.zkOn=true;break}}return a.zkOn?1.3:1}
  case 'raeder':return b.sea&&isG(b)?1.4:1;
  case 'weygand':return a.wgOn?1.2:1;
  case 'gamelin':return gspSide(a,b)>0?1.15:1;
  case 'bai':return 1+.25*(a.biF||0);
  case 'xueyue':return GSPB[a.nat]?1.15:1;
  case 'nimitz':return a.type==='nav'?1.2:1;
  case 'kutrzeba':return a.kuT>tDays?1.15:1;
  case 'nagumo':return KD(a).id==='cv'?1.3:1;
  case 'franco':return a.frT>tDays?1.15:1;
  case 'rojo':return 1+.25*(GSPF[a.nat]||0);
  case 'miaja':return gspCap(a)?1.25:1;
  case 'aosta':return AB_TER.pl[1](a)?1.1:1;
  case 'vasilevsky':return GSPB[a.nat]?1.2:1;
  case 'rokossovsky':return b.cut?1.5:1;
  case 'konev':return a.knT>tDays?1.15:1;
  case 'timoshenko':return 1+.08*(a.tmN||0)}return 1}
// 바실렙스키: 나라마다 두 주 전보다 땅이 줄었는지 하루에 한 번 잰다
const GSPB={},GSPH={};
// 호트: 군단의 기동력(병종 × 장군)을 0~1로. 보병 군단은 낮고 빠른 기갑 군단은 1에 가깝다
const gspFast=u=>clamp((kMob(u)*(1+.5*gS(u,'mob'))-1)/1.2,0,1);
function gspDef(u,a){switch(gsp(u)){
  case 'rommel':return u.stock<.15?1.15:1;
  case 'guderian':return u.cut?1.15:1;
  case 'model':return u.gar?1.5:1;
  case 'petain':return 1+(u.pet||0);
  case 'macarthur':return u.sea?1.3:1;
  case 'brooke':return u.sea?1/.7:1; // 수송선일 때 받는 피해 −30%
  case 'donitz':return KD(u).sub?1.1:1;
  case 'kleist':return u.klT>tDays?1e9:1;
  case 'bai':return 1+.25*(u.biF||0);
  case 'kutrzeba':return u.kuT>tDays?1.15:1;
  case 'maczek':return a?1/(1-.15*Math.min(2,KD(a).def*(1+gS(a,'def')))):1;
  case 'franco':return u.frT>tDays?1.15:1;
  case 'varela':return u.vrOn?1.15:1;
  case 'rojo':return 1+.25*(GSPF[u.nat]||0);
  case 'miaja':return gspCap(u)?1.25:1;
  case 'aosta':return abMt(u)?1.15:1;
  case 'campioni':return u.rout||(a&&u.path.length&&u.hx*(a.x-u.x)+u.hy*(a.y-u.y)<0)?1/.55:1;
  case 'weygand':return u.wgOn?1.2:1;
  case 'konev':return u.knT>tDays?1.15:1;
  case 'timoshenko':return 1+.08*(u.tmN||0)}return 1}
const gspHit=(a,b)=>((a.gen||b.gen)?gspAtk(a,b)/gspDef(b,a)*(typeof acadHit==='function'?acadHit(a,b):1):1)*(a.rsT>tDays?1.1:1)*(a.msT>tDays?.85:1)/(b.msT>tDays?.85:1);
function gspMob(u,back){const m=typeof acadMob==='function'?acadMob(u):1;switch(gsp(u)){
  case 'rommel':return m*(gspDes(u)?1.15:1);
  case 'manstein':return m*(back?1.15:1);
  case 'guderian':return m*(gspFor(u)?1.15:1);
  case 'patton':return m*(u.patT>tDays?1.2:1);
  case 'rundstedt':return m*(1+.05*Math.min(5,u.rsN||0));
  case 'bock':return m*(u.bkOn?1.2:1);
  case 'xueyue':return m*(GSPB[u.nat]?1.15:1);
  case 'yamashita':return m*(KD(u).cls==='inf'?1.1:1);
  case 'franco':return m*(u.frT>tDays?1.15:1);
  case 'varela':return m*(u.vrOn?1.15:1);
  case 'leclerc':return m*(gspDes(u)?1.2:1);
  case 'oconnor':return m*(u.bkOn?1.3:1);
  case 'vasilevsky':return m*(GSPB[u.nat]?1.2:1);
  case 'konev':return m*(u.knT>tDays?1.15:1)}return m}
const gspTF=u=>{const t=kTF(u),g=gsp(u);return g==='guderian'?(1+t)/2:g==='yamashita'?1-(1-t)*.7:t};
// 걸음마다: 회복·사기·제자리 누적·전투 직후 판정
function gspStep(u,dt){const g=gsp(u);if(!g)return;
  if(g==='model'){if(!u.combat)u.str=Math.min(100,u.str+.6*dt)}
  else if(g==='degaulle'){const o=own[cellAt(u.x,u.y)],F=NID.FRA,home=cellNat[cellAt(u.x,u.y)]===F,fr=home||(o&&(o===u.nat||rel(u.nat,o)>0));
    if(fr){if(u.dgM!==undefined&&u.mor<u.dgM)u.mor=u.dgM;u.dgM=u.mor}else u.dgM=undefined;if(home)u.str=Math.min(100,u.str+1.2*dt)}
  else if(g==='petain'){if(u.path.length){u.pet=0;u.petT=0}else{u.petT=(u.petT||0)+dt*TSC;u.pet=Math.min(.25,Math.floor(u.petT/3)*.025)}}
  else if(g==='patton'){if(u.combat0&&!u.combat)u.patT=tDays+5}
  else if(g==='kleist'){if(u.combat&&!u.combat0&&!(u.klT>tDays)&&Math.random()<.25){u.klT=tDays+3;if(u.nat===PID)log(u.gen.name+' — '+u.name+', 적을 지나쳐 진격',0,0)}}
  else if(g==='weygand'){if(!(u.wgC>tDays)){u.wgC=tDays+.2;u.wgOn=!u.sea&&gspRiver(u)}}
  else if(g==='leclerc'){u.gen.bon=gspDes(u)?{sup:u.gen.sup*.2}:null}
  else if(g==='messe'){if(u.combat&&!(u.msC>tDays)){u.msC=tDays+.1;for(const e of units)if(!e.dead&&e.combat&&rel(u.nat,e.nat)<0&&Math.abs(e.x-u.x)<1.2*DEG&&Math.hypot(e.x-u.x,e.y-u.y)<1.2*DEG)e.msT=tDays+.3}}
  else if(g==='cavallero'){if(u.sup<=0||u.cut){if(u.cvT===undefined){u.cvT=tDays+3;u.cvS=u.stock;u.cvM=u.mor}if(tDays<u.cvT){u.stock=Math.max(u.stock,u.cvS);u.mor=Math.max(u.mor,u.cvM)}}else u.cvT=undefined}
  else if(g==='varela'){if(!(u.vrC>tDays)){u.vrC=tDays+.2;u.vrOn=false;for(const e of units)if(e!==u&&!e.dead&&e.cut&&isG(e)&&(e.nat===u.nat||rel(u.nat,e.nat)>0)&&Math.abs(e.x-u.x)<2*DEG&&Math.hypot(e.x-u.x,e.y-u.y)<2*DEG){u.vrOn=true;break}}}
  else if(g==='lister'){if(!(u.lsC>tDays)){u.lsC=tDays+.2;for(const e of units)if(e!==u&&!e.dead&&isG(e)&&(e.nat===u.nat||rel(u.nat,e.nat)>0)&&Math.abs(e.x-u.x)<1.5*DEG&&Math.hypot(e.x-u.x,e.y-u.y)<1.5*DEG){e.lsT=tDays+.5;e.lsU=u.id}}}
  else if(g==='kutrzeba'){if(u.combat&&!u.combat0&&!u.path.length)u.kuT=tDays+5}
  else if(g==='bradley'){if(u.brM!==undefined&&u.mor<u.brM)u.mor=u.brM;u.brM=u.mor}
  else if(g==='bai'){if(!(u.biC>tDays)){u.biC=tDays+.5;u.biF=u.sea?0:gspInland(u)}}
  else if(g==='zhang'){const e=u.combat?units[u.hb]:null,jp=e&&!e.dead&&e.nat===NID.JAP;if(jp&&u.zhM!==undefined&&u.mor<u.zhM)u.mor=u.zhM;u.zhM=jp?u.mor:undefined}
  else if(g==='konev'){const k=cellAt(u.x,u.y);if(!u.sea&&cellNat[k]===u.nat&&(own[k]!==u.nat||ctl[k]<.98))u.knT=tDays+2}
  else if(g==='timoshenko'){if(!(u.tmC>tDays)){u.tmC=tDays+.2;let n=0;for(const e of units)if(!e.dead&&isG(e)&&rel(u.nat,e.nat)<0&&Math.abs(e.x-u.x)<2*DEG&&Math.hypot(e.x-u.x,e.y-u.y)<2*DEG&&++n>=4)break;u.tmN=n}}
  else if(g==='auchinleck'){if(u.combat&&u.eng){const e=units[u.hb];if(e&&!e.dead&&rel(u.nat,e.nat)<0&&Math.hypot(e.x-u.x,e.y-u.y)<2*DEG){e.str-=.15*power(e)*6/e.size*dt;e.hb=u.id}}}
  else if(g==='bock'||g==='oconnor'){if(!(u.bkC>tDays)){u.bkC=tDays+.2;u.bkOn=false;for(const e of units)if(!e.dead&&isG(e)&&rel(u.nat,e.nat)<0&&Math.abs(e.x-u.x)<2*DEG&&Math.hypot(e.x-u.x,e.y-u.y)<2*DEG){u.bkOn=true;break}}}}
// 아타튀르크: 곁(1.3도 안)에 아군 군단 둘이 있으면 셋 다 물러서지 않는다. 하나가 무너지면 둘만 남아 풀린다
function gspHold(live){for(const u of live){if(u.dead||gsp(u)!=='ataturk'||!isG(u)||u.sea)continue;const N=[];for(const e of live)if(e!==u&&!e.dead&&isG(e)&&!e.sea&&(e.nat===u.nat||rel(u.nat,e.nat)>0)&&Math.hypot(e.x-u.x,e.y-u.y)<1.3*DEG)N.push(e);
    if(N.length<2){gspX(u).trio=null;continue}N.sort((p,q)=>Math.hypot(p.x-u.x,p.y-u.y)-Math.hypot(q.x-u.x,q.y-u.y));gspX(u).trio=[N[0],N[1]];for(const e of [u,N[0],N[1]]){e.rout=false;if(e.org<16)e.org=16;if(e.mor<18)e.mor=18}}}
// 하루에 한 번: 아이젠하워의 능력치 가산, 이소로쿠의 결사 공격
// 오자와: 이 도시에 오자와의 부대가 주둔해 있는가
const gspOzawa=c=>units.some(u=>!u.dead&&u.gar===c&&u.nat===PID&&gsp(u)==='ozawa'),gspSikorski=c=>units.some(u=>!u.dead&&u.gar===c&&u.nat===PID&&gsp(u)==='sikorski'),gspMarshall=()=>generals.some(g=>g.unit&&!g.unit.dead&&g.unit.nat===PID&&GSP[g.name]&&GSP[g.name][0]==='marshall');
// 미아하: 그 나라의 첫째 핵심 도시(수도)에 주둔했는가
const gspCap=u=>!!u.gar&&typeof KEY!=='undefined'&&KEY[u.nat]&&KEY[u.nat][0]===u.gar;
// 로호: 적과 맞닿은 우리 땅의 길이를 0~1로 (2000km에서 가득 찬다)
const GSPF={};
function gspFront(n){let c=0;for(let k=0;k<NC;k++){if(own[k]!==n)continue;const i=k%GW,L=i>0?own[k-1]:0,R=i<GW-1?own[k+1]:0,U=k>=GW?own[k-GW]:0,D=k+GW<NC?own[k+GW]:0;if((L&&L!==n&&rel(n,L)<0)||(R&&R!==n&&rel(n,R)<0)||(U&&U!==n&&rel(n,U)<0)||(D&&D!==n&&rel(n,D)<0))c++}return clamp(c*CW/DEG*111/2000,0,1)}
// 몰라: 진 쪽(loser)을 마지막으로 때린 군단이 몰라의 군단이면 그 나라의 안정도와 민심이 오른다
function gspWin(loser){const k=units[loser.hb];if(k&&!k.dead&&gsp(k)==='mutaguchi'&&rel(k.nat,loser.nat)<0){k.stock=Math.min(1,k.stock+1e-8);return}if(!k||k.dead||gsp(k)!=='mola'||rel(k.nat,loser.nat)>=0)return;const ap=()=>{if(!GOV)return;GOV.sup=Math.min(100,GOV.sup*1.1);GOV.stab=Math.min(100,GOV.stab*1.1);govV++};
  if(k.nat===PID){ap();log(k.gen.name+'의 승전 — 안정도와 민심이 오름',0,0)}else if(MP.on&&MP.host&&MP.ctx&&MP.ctx[k.nat]){mpAs(k.nat,ap);MP.ctx[k.nat].dirty=1}}
// 리스테르: 곁에서 받쳐 주는 군단이 피해의 절반을 대신 받는다
function gspGuard(u,d){if(!(u.lsT>tDays)||d<=0||Math.random()>=.1)return d;const L=units[u.lsU];if(!L||L.dead||L===u)return d;L.str-=d*.5*u.size/L.size;gspMark(L,'fl',u,0);return d*.5}
// 바이충시: 가장 가까운 바다까지의 거리를 0~1로 (800km에서 가득 찬다)
function gspInland(u){const i0=clamp(Math.floor((u.x-GX0)/CW),0,GW-1),j0=clamp(Math.floor((u.y-GY0)/CH),0,GH-1),N=Math.ceil(800/111*DEG/CW);
  for(let r=1;r<=N;r+=Math.max(1,N>>5))for(let a=0;a<16;a++){const i=i0+Math.round(Math.cos(a*Math.PI/8)*r),j=j0+Math.round(Math.sin(a*Math.PI/8)*r);if(i<0||j<0||i>=GW||j>=GH)continue;if(!cellLand[j*GW+i])return clamp(r/N,0,1)}return 1}
// 베이강: 강줄기에서 0.5도(약 55km) 안인가
function gspRiver(u){const lo=LON(u.x),la=LAT(u.y),R=.5;for(const r of RIVERS)for(let i=0;i+3<r.length;i+=2){const ax=r[i],ay=r[i+1],bx=r[i+2],by=r[i+3];if(Math.min(ax,bx)-R>lo||Math.max(ax,bx)+R<lo||Math.min(ay,by)-R>la||Math.max(ay,by)+R<la)continue;
    const dx=bx-ax,dy=by-ay,t=clamp(((lo-ax)*dx+(la-ay)*dy)/(dx*dx+dy*dy||1),0,1);if(Math.hypot(lo-ax-t*dx,la-ay-t*dy)<R)return true}return false}
function gspDay(){{const d=Math.floor(tDays);for(const g of generals)if(g.unit&&GSP[g.name]&&(GSP[g.name][0]==='vasilevsky'||GSP[g.name][0]==='xueyue')){const n=g.unit.nat,H=GSPH[n]||(GSPH[n]=[]);if(!H.length||H[H.length-1][0]!==d)H.push([d,natCnt[n]||0]);while(H.length>15)H.shift();GSPB[n]=H.length>1&&H[H.length-1][1]<H[0][1]*.995}}
  for(const u of units){if(u.dead||!u.gen)continue;const g=gsp(u);
    if(g==='rojo'){GSPF[u.nat]=gspFront(u.nat)}
    else if(g==='darlan'){if(u.type==='nav'&&!u.combat&&u.str<100)u.str=Math.min(100,u.str+3)}
    else if(g==='rundstedt'){let n=0;if(isG(u))for(const e of units)if(e!==u&&!e.dead&&isG(e)&&(e.nat===u.nat||rel(u.nat,e.nat)>0)&&Math.hypot(e.x-u.x,e.y-u.y)<1.5*DEG){e.rsT=tDays+1.5;n++}u.rsN=n}
    if(g==='ike'){const B={};let nb=null,nd=1e9;for(const e of units){if(e.dead||e===u||!e.gen||!(e.nat===u.nat||rel(u.nat,e.nat)>0))continue;const d=Math.hypot(e.x-u.x,e.y-u.y);if(d>2*DEG)continue;if(d<nd){nd=d;nb=e}for(const [k] of GSTATS)B[k]=Math.max(B[k]||0,e.gen[k]*.2)}u.gen.bon=B;gspX(u).link=nb}
    else if(g==='yamamoto'&&(u.combat||u.combat0)&&u.str>25&&Math.random()<.15){let b=null,bd=2.2*DEG;for(const e of units){if(e.dead||rel(u.nat,e.nat)>=0)continue;const d=Math.hypot(e.x-u.x,e.y-u.y);if(d<bd){bd=d;b=e}}
      if(b){const hit=(1+.6*gS(u,'atk'))*(u.str/100)*u.q*KD(u).atk*(u.gm||1),dmg=Math.min(60,5*7*hit/b.size);u.str*=.9;b.str-=dmg;b.hb=u.id;gspMark(u,'st',b,0);if(typeof fx!=='undefined')fx.push({k:'f',x:b.x,y:b.y,t:0,life:.6});
        if(u.nat===PID||b.nat===PID)log(u.gen.name+'의 결사 공격 — '+b.name+' 큰 피해',b.nat===PID,1)}}}
  for(const g of generals)if(!g.unit&&g.bon)g.bon=null}
function gspCity(c,o){for(const u of units)if(!u.dead&&u.nat===o&&Math.hypot(u.x-c.x,u.y-c.y)<1.3*DEG){const g=gsp(u);if(g==='macarthur')u.macT=tDays+7;else if(g==='franco')u.frT=tDays+14}}
const gspHTML=gn=>GSP[gn.name]?'<div class="gsp">'+GSP[gn.name].slice(1).map(t=>'<span>'+t+'</span>').join('')+'</div>':'';

/* ───── 능력이 발동될 때의 연출 ─────
   글자 없이 무늬로만 보여준다. 발동하는 순간 장군 초상 둘레로 고리가 퍼지고, 듣는 동안 갈래별 무늬가 군단 곁에 돈다:
   공격(솟는 갈매기 무늬) · 방어(앞을 막는 호) · 기동(뒤로 흐르는 줄) · 회복(떠오르는 십자) · 누적(차오르는 눈금) · 전선 유지(셋을 잇는 줄) · 능력 가산(장군 사이의 점선) · 뒤/옆 치기(휘어 드는 화살표) · 결사 공격(일격과 폭발) */
const GSPX=new WeakMap(),gspX=u=>{let o=GSPX.get(u);if(!o){o={};GSPX.set(u,o)}return o};
function gspMark(u,k,e,rear){const o=gspX(u);o[k]={t:performance.now(),e,rear}}
const GFC={atk:'#e0604a',def:'#7fb0e0',mob:'#e6c35c',heal:'#86c98a',ac:'#ebe7dc'},gpl=(t,p)=>(t%p)/p;
function gspRing(c,x,y,r,a,w,col){if(a<=0||r<=0)return;c.save();c.globalAlpha=Math.min(1,a);c.strokeStyle=col||GFC.ac;c.lineWidth=w;c.beginPath();c.arc(x,y,r,0,7);c.stroke();c.restore()}
// 지금 듣고 있는 능력의 갈래들
function gspActive(u){const g=gsp(u),A=[];if(!g)return A;const X=gspX(u),now=performance.now(),mv=(u.mvA||0)>.02*DEG,fight=u.combat||u.combat0,fl=X.fl&&now-X.fl.t<900&&!X.fl.e.dead?X.fl:null;
  switch(g){
   case 'rommel':if(gspDes(u)&&(mv||fight))A.push('mob','atk');if(u.stock<.15&&fight)A.push('def');if(fl)A.push('flank');break;
   case 'manstein':if(u.rout&&mv)A.push('mobB');if(fl)A.push('flank');break;
   case 'guderian':if(gspFor(u)&&(mv||fight))A.push('mob','atk');else if(mv&&kTF(u)<.95)A.push('mob');if(u.cut)A.push('def','atk');break;
   case 'model':if(u.gar&&fight)A.push('def');if(!fight&&u.str<99.5)A.push('heal');break;
   case 'petain':if((u.pet||0)>0)A.push('stack');break;
   case 'degaulle':{const k=cellAt(u.x,u.y),o=own[k],home=cellNat[k]===NID.FRA;if(fight&&(home||(o&&(o===u.nat||rel(u.nat,o)>0))))A.push('hold1');if(home&&u.str<99.5)A.push('heal');break}
   case 'ataturk':if(X.trio&&fight&&!X.trio[0].dead&&!X.trio[1].dead)A.push('hold3');break;
   case 'patton':if(u.patT>tDays)A.push('mob','atk');break;
   case 'ike':if(X.link&&!X.link.dead&&X.link.gen&&Math.hypot(X.link.x-u.x,X.link.y-u.y)<2.2*DEG)A.push('link');break;
   case 'monty':if(fight)A.push('atk');break;
   case 'macarthur':if(u.sea)A.push('defS');if(u.macT>tDays)A.push('atk');break;
   case 'yamamoto':if(X.st&&now-X.st.t<1300)A.push('strike');break;
   case 'rundstedt':if((u.rsN||0)>0&&(mv||fight))A.push('mob','atk');break;
   case 'kesselring':case 'donitz':case 'raeder':if(fight)A.push('atk');break;
   case 'hoth':if(fight&&gspFast(u)>.3)A.push('atk');break;
   case 'kleist':if(u.klT>tDays)A.push('mobB','def');break;
   case 'zhukov':if(fight&&u.zkOn)A.push('atk');break;
   case 'vasilevsky':if(GSPB[u.nat]&&(mv||fight))A.push('mob','atk');break;
   case 'rokossovsky':if(fight)A.push('atk');break;
   case 'konev':if(u.knT>tDays)A.push('mob','atk','def');break;
   case 'timoshenko':if((u.tmN||0)>0)A.push('atk','def');break;
   case 'auchinleck':case 'gamelin':case 'messe':if(fight)A.push('atk');break;
   case 'bai':if(fight&&(u.biF||0)>.2)A.push('atk','def');break;
   case 'xueyue':if(GSPB[u.nat]&&(mv||fight))A.push('mob','atk');break;
   case 'zhang':if(u.zhM!==undefined)A.push('hold1');break;
   case 'nimitz':if(fight&&u.type==='nav')A.push('atk');break;
   case 'bradley':if(fight)A.push('hold1');break;
   case 'kutrzeba':if(u.kuT>tDays)A.push('atk','def');break;
   case 'maczek':if(fight)A.push('def');break;
   case 'nagumo':if(fight&&KD(u).id==='cv')A.push('atk');break;
   case 'yamashita':if(mv&&(kTF(u)<.95||KD(u).cls==='inf'))A.push('mob');break;
   case 'franco':if(u.frT>tDays)A.push('mob','atk','def');break;
   case 'varela':if(u.vrOn)A.push('mob','def');break;
   case 'rojo':if(fight&&(GSPF[u.nat]||0)>.1)A.push('atk','def');break;
   case 'miaja':if(gspCap(u)&&fight)A.push('atk','def');break;
   case 'cavallero':if(u.cvT!==undefined&&tDays<u.cvT)A.push('def');break;
   case 'aosta':if(fight){if(AB_TER.pl[1](u))A.push('atk');if(abMt(u))A.push('def')}break;
   case 'campioni':if(fight&&u.path.length)A.push('def');break;
   case 'weygand':if(u.wgOn&&fight)A.push('atk','def');break;
   case 'darlan':if(!fight&&u.str<99.5)A.push('heal');break;
   case 'leclerc':if(gspDes(u)&&mv)A.push('mob');break;
   case 'bock':case 'oconnor':if(u.bkOn&&mv)A.push('mob');break}
  return A}
// px,py,pr: 초상(또는 마름모 표식)의 자리와 반지름
function gspDraw(c,u,x,y,k,now,px,py,pr){const A=gspActive(u),X=gspX(u),key=A.join();if(key&&key!==X.key)X.pop=now;X.key=key;if(!key)return;const t=now/1000,face=u.hx<0?-1:1,S=view.s,sx=e=>e.x*S+view.x,sy=e=>e.y*S+view.y;
  {const p=(now-(X.pop||0))/1000;if(p<.9){gspRing(c,px,py,pr+p*70*k,.85-p,2.2);gspRing(c,px,py,pr+p*40*k,.6-p*.9,1.2)}}
  for(const f of A)switch(f){
   case 'atk':{const xx=x+face*30*k;for(let i=0;i<3;i++){const p=gpl(t+i*.33,1),yy=y-(8+p*26)*k;c.save();c.globalAlpha=Math.sin(p*Math.PI);c.strokeStyle=GFC.atk;c.lineWidth=1.3+k*.6;c.beginPath();c.moveTo(xx-7*k,yy+4*k);c.lineTo(xx,yy-2.5*k);c.lineTo(xx+7*k,yy+4*k);c.stroke();c.restore()}break}
   case 'def':case 'defS':{c.save();c.strokeStyle=GFC.def;c.lineWidth=1.4+k*.7;c.globalAlpha=.6+.3*Math.sin(t*5)**2;c.beginPath();if(f==='def')c.arc(x+face*2*k,y-12*k,30*k,face>0?-1.05:Math.PI-1.05,face>0?1.05:Math.PI+1.05);else c.arc(x,y-8*k,30*k,Math.PI*1.1,Math.PI*1.9);c.stroke();c.restore();break}
   case 'mob':case 'mobB':{const d=-face;c.save();c.strokeStyle=GFC.mob;c.lineCap='round';for(let i=0;i<5;i++){const p=gpl(t*1.6+i*.2,1),yy=y-(4+i*5.5)*k,x0=x+d*(18+p*34)*k,len=(8+((i*37)%7))*k*(1-p*.4);c.globalAlpha=(1-p)*.9;c.lineWidth=1.2+(i%2)*.8;c.beginPath();c.moveTo(x0,yy);c.lineTo(x0+d*len,yy);c.stroke()}c.restore();break}
   case 'heal':{c.save();c.strokeStyle=GFC.heal;c.lineWidth=1.6+k*.3;for(let i=0;i<4;i++){const p=gpl(t*.8+i*.25,1),xx=x+(-18+i*12)*k,yy=y-(6+p*34)*k,s=2.2*k;c.globalAlpha=Math.sin(p*Math.PI);c.beginPath();c.moveTo(xx-s,yy);c.lineTo(xx+s,yy);c.moveTo(xx,yy-s);c.lineTo(xx,yy+s);c.stroke()}c.restore();break}
   case 'stack':{const n=Math.round((u.pet||0)/.025),w=4.6*k,x0=x-5*w;c.save();c.strokeStyle=GFC.ac;c.fillStyle=GFC.ac;c.lineWidth=1;for(let i=0;i<10;i++){c.globalAlpha=i<n?1:.35;if(i<n)c.fillRect(x0+i*w,y+15*k,w*.7,2.6*k);else c.strokeRect(x0+i*w,y+15*k,w*.7,2.6*k)}c.restore();break}
   case 'hold1':{const p=gpl(t,1.6);gspRing(c,x,y-12*k,26*k,.8,1.6+k*.3);gspRing(c,x,y-12*k,(26+p*9)*k,.5*(1-p),1.2);break}
   case 'hold3':{const P=[X.trio[0],u,X.trio[1]].map(e=>[sx(e),sy(e)+18*k]);c.save();c.strokeStyle=GFC.ac;c.fillStyle=GFC.ac;c.lineWidth=1.6+k*.4;c.globalAlpha=.9;c.beginPath();P.forEach((q,i)=>i?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1]));c.stroke();for(const q of P)c.fillRect(q[0]-1.4*k,q[1]-3*k,2.8*k,6*k);
     const p=gpl(t,1.2),a=p<.5?P[0]:P[1],b=p<.5?P[1]:P[2],q=p<.5?p*2:p*2-1;c.fillStyle='#000';c.beginPath();c.arc(lerp(a[0],b[0],q),lerp(a[1],b[1],q),2.4*k,0,7);c.fill();c.stroke();c.restore();break}
   case 'link':{const e=X.link,ex=sx(e)+22*k,ey=sy(e)+13*k-50*k,mx=(px+ex)/2,my=Math.min(py,ey)-22*k;c.save();c.strokeStyle=GFC.ac;c.lineWidth=1.4+k*.3;c.setLineDash([6,5]);c.lineDashOffset=t*36;c.beginPath();c.moveTo(ex,ey);c.quadraticCurveTo(mx,my,px,py-pr);c.stroke();c.setLineDash([]);
     const p=gpl(t*.7,1),m=1-p,qx=m*m*ex+2*m*p*mx+p*p*px,qy=m*m*ey+2*m*p*my+p*p*(py-pr);c.fillStyle=GFC.ac;c.globalAlpha=Math.sin(p*Math.PI);c.beginPath();c.arc(qx,qy,2.2*k,0,7);c.fill();c.restore();break}
   case 'flank':{const F=X.fl,e=F.e,fx=sx(e),fy=sy(e)+2*k,p=Math.min(1,(now-F.t)/450),rear=F.rear,dx=fx-x,dy=fy-(y-12*k),dl=Math.hypot(dx,dy)||1,nx=-dy/dl,ny=dx/dl,sg=ny<0?1:-1;
     const P0=[x,y-12*k],P1=[x+dx*.5+nx*sg*40*k,y-12*k+dy*.5+ny*sg*40*k],P2=rear?[fx+dx/dl*22*k+nx*sg*20*k,fy+dy/dl*22*k+ny*sg*20*k]:[fx+nx*sg*30*k,fy+ny*sg*30*k],P3=rear?[fx+dx/dl*12*k,fy+dy/dl*12*k]:[fx+nx*sg*8*k,fy+ny*sg*8*k];
     const B=q=>{const m=1-q;return [m*m*m*P0[0]+3*m*m*q*P1[0]+3*m*q*q*P2[0]+q*q*q*P3[0],m*m*m*P0[1]+3*m*m*q*P1[1]+3*m*q*q*P2[1]+q*q*q*P3[1]]};
     c.save();c.strokeStyle=GFC.atk;c.fillStyle=GFC.atk;c.lineWidth=1.8+k*.6;c.lineCap='round';c.globalAlpha=1-Math.max(0,(now-F.t-600)/300);c.beginPath();for(let i=0;i<=24;i++){const q=B(p*i/24);i?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1])}c.stroke();
     const q1=B(p),q0=B(Math.max(0,p-.05));c.translate(q1[0],q1[1]);c.rotate(Math.atan2(q1[1]-q0[1],q1[0]-q0[0]));c.beginPath();c.moveTo(4.5*k,0);c.lineTo(-3.5*k,-3.5*k);c.lineTo(-3.5*k,3.5*k);c.closePath();c.fill();c.restore();
     if(p>=1){const h=(now-F.t-450)/300;if(h<1)flashX(c,P3[0],P3[1],(4+h*3)*k,1-h)}break}
   case 'strike':{const F=X.st,e=F.e,fx=sx(e),fy=sy(e)+4*k,p=(now-F.t)/1300;
     if(p<.25){const q=p/.25,x0=x+face*14*k,y0=y-60*k,xx=lerp(x0,fx,q*q),yy=lerp(y0,fy,q*q);c.save();c.strokeStyle=GFC.ac;c.lineWidth=2;c.beginPath();c.moveTo(lerp(x0,xx,.6),lerp(y0,yy,.6));c.lineTo(xx,yy);c.stroke();c.fillStyle=GFC.ac;c.beginPath();c.arc(xx,yy,2*k,0,7);c.fill();c.restore()}
     else{const q=(p-.25)/.75;flashX(c,fx,fy,(8+q*14)*k,1-q);gspRing(c,fx,fy,q*52*k,1-q,2.4,GFC.atk);gspRing(c,fx,fy,q*32*k,.8-q,1.6)}break}}}
