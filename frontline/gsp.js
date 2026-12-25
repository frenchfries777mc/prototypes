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
 '야마모토 이소로쿠':['yamamoto','교전 중 하루 15% 확률로 병력 10%를 바쳐 적에게 공격력의 500% 피해']};
const gsp=u=>u.gen&&GSP[u.gen.name]?GSP[u.gen.name][0]:'';
const gspDes=u=>{const lo=LON(u.x),la=LAT(u.y);let s=0;for(const b of DESERTS){const dx=(lo-b[0])/b[2],dy=(la-b[1])/b[3];s+=b[4]*Math.exp(-(dx*dx+dy*dy))}return s>.4},gspFor=u=>cellFor[cellAt(u.x,u.y)]>.3;
// b가 보는 방향을 기준으로 a가 어디서 치는가: 1 앞, 0 옆, -1 뒤
function gspSide(a,b){const dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy)||1,h=Math.hypot(b.hx,b.hy)||1,c=(dx*b.hx+dy*b.hy)/(d*h);return c>.5?1:c<-.5?-1:0}
// 공격력 배수(a가 b를 칠 때)와 방어력 배수(u가 맞을 때)
function gspAtk(a,b){switch(gsp(a)){
  case 'rommel':return (gspDes(a)?1.15:1)*(gspSide(a,b)<0?1.1:1);
  case 'manstein':return gspSide(a,b)===0?1.2:1;
  case 'guderian':return (gspFor(a)?1.15:1)*(a.cut?1.15:1);
  case 'petain':return 1+(a.pet||0);
  case 'patton':return a.patT>tDays?1.2:1;
  case 'monty':return 1+.2*a.str/100;
  case 'macarthur':return a.macT>tDays?1.15:1}return 1}
function gspDef(u){switch(gsp(u)){
  case 'rommel':return u.stock<.15?1.15:1;
  case 'guderian':return u.cut?1.15:1;
  case 'model':return u.gar?1.5:1;
  case 'petain':return 1+(u.pet||0);
  case 'macarthur':return u.sea?1.3:1}return 1}
const gspHit=(a,b)=>(a.gen||b.gen)?gspAtk(a,b)/gspDef(b):1;
function gspMob(u,back){switch(gsp(u)){
  case 'rommel':return gspDes(u)?1.15:1;
  case 'manstein':return back?1.15:1;
  case 'guderian':return gspFor(u)?1.15:1;
  case 'patton':return u.patT>tDays?1.2:1}return 1}
const gspTF=u=>{const t=kTF(u);return gsp(u)==='guderian'?(1+t)/2:t};
// 걸음마다: 회복·사기·제자리 누적·전투 직후 판정
function gspStep(u,dt){const g=gsp(u);if(!g)return;
  if(g==='model'){if(!u.combat)u.str=Math.min(100,u.str+.6*dt)}
  else if(g==='degaulle'){const o=own[cellAt(u.x,u.y)],F=NID.FRA,home=cellNat[cellAt(u.x,u.y)]===F,fr=home||(o&&(o===u.nat||rel(u.nat,o)>0));
    if(fr){if(u.dgM!==undefined&&u.mor<u.dgM)u.mor=u.dgM;u.dgM=u.mor}else u.dgM=undefined;if(home)u.str=Math.min(100,u.str+1.2*dt)}
  else if(g==='petain'){if(u.path.length){u.pet=0;u.petT=0}else{u.petT=(u.petT||0)+dt*TSC;u.pet=Math.min(.25,Math.floor(u.petT/3)*.025)}}
  else if(g==='patton'){if(u.combat0&&!u.combat)u.patT=tDays+5}}
// 아타튀르크: 곁(1.3도 안)에 아군 군단 둘이 있으면 셋 다 물러서지 않는다. 하나가 무너지면 둘만 남아 풀린다
function gspHold(live){for(const u of live){if(u.dead||gsp(u)!=='ataturk'||!isG(u)||u.sea)continue;const N=[];for(const e of live)if(e!==u&&!e.dead&&isG(e)&&!e.sea&&(e.nat===u.nat||rel(u.nat,e.nat)>0)&&Math.hypot(e.x-u.x,e.y-u.y)<1.3*DEG)N.push(e);
    if(N.length<2){u.atk3=null;continue}N.sort((p,q)=>Math.hypot(p.x-u.x,p.y-u.y)-Math.hypot(q.x-u.x,q.y-u.y));for(const e of [u,N[0],N[1]]){e.rout=false;if(e.org<16)e.org=16;if(e.mor<18)e.mor=18}}}
// 하루에 한 번: 아이젠하워의 능력치 가산, 이소로쿠의 결사 공격
function gspDay(){for(const u of units){if(u.dead||!u.gen)continue;const g=gsp(u);
    if(g==='ike'){const B={};for(const e of units){if(e.dead||e===u||!e.gen||!(e.nat===u.nat||rel(u.nat,e.nat)>0)||Math.hypot(e.x-u.x,e.y-u.y)>2*DEG)continue;for(const [k] of GSTATS)B[k]=Math.max(B[k]||0,e.gen[k]*.2)}u.gen.bon=B}
    else if(g==='yamamoto'&&(u.combat||u.combat0)&&u.str>25&&Math.random()<.15){let b=null,bd=2.2*DEG;for(const e of units){if(e.dead||rel(u.nat,e.nat)>=0)continue;const d=Math.hypot(e.x-u.x,e.y-u.y);if(d<bd){bd=d;b=e}}
      if(b){const hit=(1+.6*gS(u,'atk'))*(u.str/100)*u.q*KD(u).atk*(u.gm||1),dmg=Math.min(60,5*7*hit/b.size);u.str*=.9;b.str-=dmg;b.hb=u.id;if(typeof fx!=='undefined')fx.push({k:'f',x:b.x,y:b.y,t:0,life:.6});
        if(u.nat===PID||b.nat===PID)log(u.gen.name+'의 결사 공격 — '+b.name+' 큰 피해',b.nat===PID,1)}}}
  for(const g of generals)if(!g.unit&&g.bon)g.bon=null}
function gspCity(c,o){for(const u of units)if(!u.dead&&u.nat===o&&gsp(u)==='macarthur'&&Math.hypot(u.x-c.x,u.y-c.y)<1.3*DEG)u.macT=tDays+7}
const gspHTML=gn=>GSP[gn.name]?'<div class="gsp">'+GSP[gn.name].slice(1).map(t=>'<span>'+t+'</span>').join('')+'</div>':'';
