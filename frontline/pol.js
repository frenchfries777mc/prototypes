/* ───── 승점 · 속국 · 민족 ───── */
/* ── 승점: 가진 도시의 크기만큼(처음부터 가진 것도 센다). 나라 목표를 이루면 50점. 1945년 8월 15일에 가장 높은 나라가 이긴다 ── */
const SCPT=[0,1,2,4,7,12],SC_END=3879,SC_BONUS=50;
const SCGOAL={GER:[8],SOV:[6],JAP:[9,['CHI']],USA:[6,['JAP','GER','ITA']],UKG:[6,['ITA']],ITA:[5],FRA:[4,['GER','ITA']],CHI:[3,['JAP','MAN','MON']],POL:[2,null,2557],SPA:[0,['NSP']],NSP:[0,['SPA']]}; // [빼앗을 도시 수, 항복시킬 나라, 이날까지 살아남으면 달성]
const scOut=n=>!natCnt[n]||!!(WD&&WD.out&&WD.out[n]);
function scGoal(n){const g=SCGOAL[NAT[n-1].c]||[NAT[n-1].r>=3?1:2];let cap=0;for(const c of cities)if(c.nat===n&&cellNat[c.k]!==n&&c.lvl>=2)cap++;
  const outs=(g[1]||[]).map(x=>NID[x]).filter(Boolean),od=outs.filter(scOut).length;let done=!!(WD&&WD.scd&&WD.scd[n]);
  if(!done&&natCnt[n]&&((cap>=g[0]&&od===outs.length)||(g[2]&&tDays>=g[2]))){done=true;if(WD)(WD.scd||(WD.scd={}))[n]=1}
  return {need:g[0],cap,outs,od,done,live:g[2]||0}}
function scAll(){const S=new Float64Array(RN);for(const c of cities)if(c.nat)S[c.nat]+=SCPT[c.lvl]||0;const L=[];for(let n=1;n<RN;n++){if(NAT[n-1].c==='REB'||(!natCnt[n]&&!S[n]))continue;const g=scGoal(n);L.push({n,s:S[n]+(g.done?SC_BONUS:0),g})}
  return L.sort((a,b)=>b.s-a.s)}
function scHTML(fin){const L=scAll(),V=WD&&WD.vas||{};let h='<div class="sct">';L.forEach((x,i)=>{if(i>=14&&x.n!==PID&&!MP.hum[x.n])return;const N=NAT[x.n-1],g=x.g;
    h+='<div class="scr'+(x.n===PID?' me':'')+'"><em>'+(i+1)+'</em><i style="background:rgb('+N.col+')"></i><b>'+N.n+(MP.hum[x.n]?' ●':'')+(V[x.n]?' <small>'+NAT[V[x.n].o-1].n+' 속국</small>':'')+'</b><span>'+(g.done?'목표 달성':(g.need?'도시 '+Math.min(g.cap,g.need)+'/'+g.need:'')+(g.outs.length?' 항복 '+g.od+'/'+g.outs.length:''))+'</span><u>'+Math.round(x.s)+'</u></div>'});
  return h+'</div>'+(fin?'<div class="mpr"><button data-go="lobby" class="go">처음으로</button></div>':'')}
let scT=0;
function scTick(){const now=performance.now();if(now-scT<2000||pickMode||!WD)return;scT=now;const L=scAll(),i=L.findIndex(x=>x.n===PID),b=document.getElementById('score');if(b)b.textContent=i>=0?Math.round(L[i].s)+'점 '+(i+1)+'위':'승점';
  if(tDays>=SC_END&&!WD.fin){WD.fin=1;if(!MP.on||MP.host){MP.net=true;setSpeed(0);MP.net=false}if(!MP.on)gameEnd=true;newsQ=[];document.getElementById('news').className='';winOpen('종전 — 1945년 8월 15일 · '+NAT[L[0].n-1].n+' 승리',scHTML(true),'sc')}}
setInterval(scTick,1000);
document.getElementById('score').addEventListener('click',()=>{if(WD)winOpen('승점',scHTML(false),'sc')});

/* ── 속국: 종주국과 늘 한편이고 종주국의 전쟁에 따라 들어간다. 종주국은 수입의 25%까지 공물로 받고, 더 뜯어낼 수도 있지만 불만이 차면 봉기한다 ── */
const vasOf=n=>WD&&WD.vas&&WD.vas[n]||null;
function vasInc(n){let s=0;for(const c of cities)if(c.nat===n)s+=c.lvl*.25+(c.fac.some(f=>f.t==='market')?.5+.25*c.lvl:0);return s}
function vasMake(v,o){if(!WD||v===o||!natCnt[v]||!natCnt[o])return;const V=WD.vas||(WD.vas={});
  for(const k in V)if(V[k].o===v)delete V[k]; // 속국의 속국은 풀려난다
  for(let m=1;m<RN;m++){if(m===v||m===o)continue;const rv=rel(v,m),ro=rel(o,m);if(rv<0&&ro>=0)setRel(v,m,0);else if(rv>0&&ro<=0)setRel(v,m,0)}
  setRel(o,v,1);for(let m=1;m<RN;m++){if(m===v||m===o)continue;const ro=rel(o,m);if(ro<0)setRel(v,m,-1);else if(ro>0)setRel(v,m,1)}
  V[v]={o,tr:.1,gr:0};for(const [a,b] of [[o,v],[v,o]]){const G=gvOf(a);if(G&&G.dip[b]){G.dip[b].rel=Math.max(G.dip[b].rel,75);G.dip[b].prop=null}}
  govSync();const s=MP.as;MP.as=0;try{log(jo(natName(v),'이','가')+' '+natName(o)+'의 속국이 됨',0,2)}finally{MP.as=s}}
function vasFree(v,war){const X=vasOf(v);if(!X)return;const o=X.o;delete WD.vas[v];setRel(o,v,war?-1:0);if(war)for(let m=1;m<RN;m++)if(m!==v&&m!==o&&rel(o,m)>0&&rel(v,m)>=0)setRel(v,m,-1);govSync();for(const [a,b] of [[o,v],[v,o]]){const G=gvOf(a);if(G&&G.dip[b])G.dip[b].rel=war?-100:Math.min(100,G.dip[b].rel+20)}}
function vasAct(kind,n,val){const D=GOV.dip[n],nm=natName(n);if(!WD)return;
  if(kind==='vassal'){if(rel(PID,n)>=0)return;const w=govWhy('vassal',n);if(w){D.msg={t:'요구를 거절했습니다.',ok:false,d:Math.floor(tDays)};return}vasMake(n,PID);return}
  const X=vasOf(n);if(!X||X.o!==PID)return;
  if(kind==='vtr'){X.tr=clamp(+val||0,0,.25);return}
  if(kind==='vfree'){vasFree(n,false);log(nm+'을(를) 속국에서 풀어 줌',0,2);return}
  const cd=k=>{if(tDays-(X[k]===undefined?-99:X[k])<30){toast('한 달에 한 번만 할 수 있습니다',1);return true}X[k]=tDays;return false},EB=mpEcoOf(n);
  if(kind==='vext'){if(cd('x'))return;const a=Math.round(vasInc(n)*20);ECO.res.money+=a;if(EB&&n!==PID)EB.res.money=Math.max(0,EB.res.money-a);X.gr+=18;log(nm+'에서 자금 '+a+'을(를) 거둠',0,1)}
  else if(kind==='vlevy'){if(cd('l'))return;const a=Math.round(vasInc(n)*.6*10)/10;ECO.res.pop=(ECO.res.pop||0)+a;if(EB&&n!==PID)EB.res.pop=Math.max(0,(EB.res.pop||0)-a);X.gr+=14;log(nm+'에서 인력 '+a+'을(를) 징발',0,1)}
  else if(kind==='vcorps'){if(cd('c'))return;const u=units.filter(u=>!u.dead&&u.nat===n&&isG(u)&&!u.sea).sort((a,b)=>b.str-a.str)[0];if(!u){toast('데려올 군단이 없습니다',1);return}if(u.gen)assign(u.gen,null);u.nat=PID;u.path=[];u.arm=0;X.gr+=22;refreshRel();MP.full=0;if(!MP.as)buildList();log(nm+'의 '+u.name+'을(를) 징발',0,1)}
  mpDirty(n)}
function vasTick(dd){const V=WD&&WD.vas;if(!V)return;let ch=false;for(const k in V){const v=+k,X=V[k],o=X.o;if(!natCnt[v]||!natCnt[o]){delete V[k];continue}
    if(rel(o,v)<=0){setRel(o,v,1);ch=true}for(let m=1;m<RN;m++){if(m===v||m===o)continue;const ro=rel(o,m),rv=rel(v,m);if(ro<0&&rv>=0){setRel(v,m,-1);ch=true}else if(ro>=0&&rv<0){setRel(v,m,0);ch=true}}
    const a=vasInc(v)*X.tr*dd,EO=mpEcoOf(o),EV=mpEcoOf(v);if(EO)EO.res.money+=a;if(EV)EV.res.money=Math.max(0,EV.res.money-a);X.pay=vasInc(v)*X.tr;
    X.gr=clamp(X.gr+((X.tr-.1)*8-.15)*dd,0,200);
    if(X.gr>=100){vasFree(v,true);ch=false;log(natName(v)+' 봉기 — '+natName(o)+'의 지배에서 벗어나려 함',1,2)}}
  if(ch)govSync()}
function vasHTML(n){const X=vasOf(n);if(!X||X.o!==PID)return '';
  return '<div class="cap gcap">속국</div><label class="gs sm"><span class="gl"><b>공물</b><em>'+Math.round(X.tr*100)+'%</em></span><input type="range" min="0" max="0.25" step="0.01" value="'+X.tr+'" data-g="vtr:'+n+'"></label>'+
   '<div class="vg"><span>불만</span><i><s style="width:'+Math.min(100,X.gr).toFixed(0)+'%"></s></i><em>하루 +'+(X.pay||0).toFixed(1)+'</em></div>'+
   '<div class="ops"><button class="op" data-e="dip:vext:'+n+'"><b>돈을 뜯는다</b><span>자금 +'+Math.round(vasInc(n)*20)+'</span></button><button class="op" data-e="dip:vlevy:'+n+'"><b>인력을 징발한다</b><span>인구 +'+(Math.round(vasInc(n)*6)/10)+'</span></button><button class="op" data-e="dip:vcorps:'+n+'"><b>군단을 징발한다</b><span>가장 강한 군단 하나</span></button><button class="op" data-e="dip:vfree:'+n+'"><b>풀어 준다</b><span></span></button></div>'}

/* ── 사람끼리 주고받기 (멀티플레이) ── */
let polSecret=false;
function giveHTML(n){if(!natCnt[n]||rel(PID,n)<0)return '';const R=ECO.res,ks=Object.keys(R).filter(k=>RNAME[k]&&k!=='pop'),op=ks.map(k=>'<option value="'+k+'">'+RNAME[k]+'</option>').join(''),hum=MP.on&&MP.hum[n];
  return '<div class="cap gcap">보내기</div><div class="gv"><select id="gvK">'+op+'</select><input id="gvA" type="number" min="1" value="50"><button data-give="'+n+'">보낸다</button></div>'+
   (hum?'<div class="gv"><span>받을 것</span><select id="gvK2">'+op+'</select><input id="gvA2" type="number" min="1" value="50"><button data-deal="'+n+'">맞바꾸자고 한다</button></div><div class="gv"><button data-sec aria-pressed="'+polSecret+'">비밀 조약</button></div>':'')}
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-give],[data-deal],[data-sec],[data-eth]');if(!t)return;const v=id=>(document.getElementById(id)||{}).value;
  if(t.dataset.sec!==undefined){polSecret=!polSecret;t.setAttribute('aria-pressed',polSecret);return}
  if(t.dataset.give){mpGive(+t.dataset.give,v('gvK'),+v('gvA'))}else if(t.dataset.deal){mpDeal(+t.dataset.deal,v('gvK'),+v('gvA'),v('gvK2'),+v('gvA2'))}
  else if(t.dataset.eth)ethPol(t.dataset.eth)
  govV++;ecoKey='';cardKey2='';if(typeof ecoRender==='function')ecoRender()});
document.addEventListener('keydown',e=>{if(e.target&&(e.target.id==='gvA'||e.target.id==='gvA2'))e.stopPropagation()},true);

/* ── 민족: 주마다 민족 비율이 있다. 내 민족이 절반에 못 미치는 주는 불만이 쌓여 떨어져 나가려 한다 ── */
const CUL1={GER:'독일인',AUT:'독일인',SOV:'러시아인',USA:'미국인',UKG:'영국인',AUS:'영국인',NZL:'영국인',CAN:'캐나다인',FRA:'프랑스인',ITA:'이탈리아인',JAP:'일본인',CHI:'중국인',MAN:'중국인',SPA:'스페인인',NSP:'스페인인',TUR:'튀르키예인',IRN:'페르시아인',EGY:'아랍인',SAU:'아랍인',IRQ:'아랍인',YEM:'아랍인',OMA:'아랍인',MON:'몽골인',TIB:'티베트인',SAF:'아프리카너',POL:'폴란드인',SIA:'타이인',NET:'네덜란드인',BEL:'벨기에인',SWI:'스위스인',CZE:'체코인',SLO:'슬로바키아인',YUG:'세르비아인',ROM:'루마니아인',HUN:'헝가리인',BUL:'불가리아인',GRE:'그리스인',ALB:'알바니아인',ETH:'에티오피아인',AFG:'아프간인'};
const ethCul=n=>{const N=NAT[n-1];return CUL1[N.c]||N.n.replace(/ .*$/,'')+'인'};
const ETHC={};const ethCol=c=>{if(ETHC[c])return ETHC[c];let h=0;for(let i=0;i<c.length;i++)h=(h*131+c.charCodeAt(i))%360;return ETHC[c]='hsl('+h+',46%,'+(42+h%3*8)+'%)'};
// 본국과 민족이 다른 곳 (나라 코드, 경도·위도 → [[민족, 비율], …])
function ethRule(c,lo,la){const B=(a,b,x,y)=>lo>=a&&lo<=b&&la>=x&&la<=y,af=la<17&&lo>-18&&lo<52&&la>-36;
  if(c==='UKG'){if(B(61,97.5,6,37)&&!(lo>92&&la<28))return [['인도인',1]];if(B(92,101.5,9,28.5))return [['버마인',1]];if(B(99,120,-1,7.5))return [['말레이인',.6],['중국인',.4]];if(B(24,37,3,32)&&la>10)return [['아랍인',1]];if(B(33,48,12,34))return [['아랍인',1]];if(af)return [['아프리카 여러 민족',1]];if(B(-8.3,-5.3,54,55.4))return [['영국인',.65],['아일랜드인',.35]];if(lo<-50&&la>40)return [['캐나다인',1]];if(lo>110&&la<0)return [['파푸아인',1]];if(la<40&&lo<-55)return [['카리브 여러 민족',1]]}
  if(c==='FRA'){if(B(-18,13,18,38)&&la>27||B(-13,-1,27,36))return [['아랍인',.9],['프랑스인',.1]];if(B(34,43,32,38))return [['아랍인',1]];if(B(100,110.5,8,23.5))return [['베트남인',1]];if(lo>42&&la<-10)return [['마다가스카르인',1]];if(la<28&&lo>-18&&lo<30)return [['아프리카 여러 민족',1]];if(B(6.8,8.3,47.4,49.1))return [['프랑스인',.55],['독일인',.45]];if(B(8.4,9.7,41.3,43.1))return [['프랑스인',.6],['이탈리아인',.4]];if(lo<-40)return [['카리브 여러 민족',1]]}
  if(c==='ITA'){if(B(9,25.5,19,33.5))return [['아랍인',.9],['이탈리아인',.1]];if(af||la<19)return [['아프리카 여러 민족',1]];if(B(10.4,12.5,46.2,47.1))return [['독일인',.65],['이탈리아인',.35]];if(lo>13.4&&la>45.4)return [['이탈리아인',.55],['슬로베니아인',.45]]}
  if(c==='JAP'){if(B(124,131,33,43.2))return [['한국인',1]];if(B(119.5,122.5,21.5,25.5))return [['중국인',1]];if(lo>141.5&&la>45.5)return [['일본인',.9],['러시아인',.1]]}
  if(c==='NET'){if(la<12&&lo>90)return [['인도네시아인',1]];if(lo<-50)return [['카리브 여러 민족',1]]}
  if(c==='BEL'){if(af)return [['아프리카 여러 민족',1]];return la>50.7?[['플란데런인',1]]:[['왈롱인',1]]}
  if(c==='POR'&&(af||la<17))return [['아프리카 여러 민족',1]];if(c==='SPA'||c==='NSP'){if(la<36&&lo<0)return [['아랍인',1]];if(B(0.1,3.4,40.5,42.9))return [['카탈루냐인',.7],['스페인인',.3]];if(B(-3.5,-1.6,42.3,43.5))return [['바스크인',.6],['스페인인',.4]]}
  if(c==='USA'){if(B(116,127,4,21))return [['필리핀인',1]];if(lo<-150&&la<30)return [['하와이인',.4],['일본인',.35],['미국인',.25]]}
  if(c==='DEN'){if(lo<-30)return [['그린란드인',1]];if(lo<-12)return [['아이슬란드인',1]]}
  if(c==='SOV'){if(B(22,40.3,44.3,52.4))return [['우크라이나인',.75],['러시아인',.25]];if(B(23,32.8,52.4,56.2))return [['벨라루스인',.8],['러시아인',.2]];if(B(38,50.5,38.3,43.6))return [['캅카스 여러 민족',.85],['러시아인',.15]];if(B(46,88,35,51)&&lo>50)return [['튀르크계 민족',.7],['러시아인',.3]]}
  if(c==='POL'){if(lo>23.6)return la<51?[['우크라이나인',.62],['폴란드인',.38]]:[['벨라루스인',.55],['폴란드인',.45]];if(lo<19.2&&la>53.3)return [['폴란드인',.7],['독일인',.3]]}
  if(c==='CZE'){if(lo>21.5)return [['우크라이나인',.7],['헝가리인',.3]];if(lo>17.2)return [['슬로바키아인',.75],['헝가리인',.25]];if(lo<13.3||la>50.45&&lo<16.4||la<48.95&&lo<17)return [['독일인',.7],['체코인',.3]]}
  if(c==='ROM'){if(B(21,26,45.6,48))return [['루마니아인',.58],['헝가리인',.32],['독일인',.1]];if(lo>26.6&&la>45.4)return [['루마니아인',.56],['우크라이나인',.24],['러시아인',.2]];if(lo>27&&la<44.3)return [['루마니아인',.4],['불가리아인',.6]]}
  if(c==='YUG'){if(lo<16&&la>45.4)return [['슬로베니아인',1]];if(lo<18.7&&la>42.4)return [['크로아티아인',.75],['세르비아인',.25]];if(la<42.2)return [['마케도니아인',.6],['알바니아인',.25],['세르비아인',.15]]}
  if(c==='TUR'&&lo>38.5&&la<40)return [['쿠르드인',.55],['튀르키예인',.45]];if(c==='IRQ'&&la>35)return [['쿠르드인',.6],['아랍인',.4]];if(c==='IRN'&&lo<48&&la>36)return [['아제르바이잔인',.7],['페르시아인',.3]];
  if(c==='CHI'){if(lo<98&&la>35)return [['위구르인',.7],['중국인',.3]];if(la>41&&lo>105&&lo<120)return [['몽골인',.4],['중국인',.6]]}if(c==='MAN')return [['중국인',.85],['만주인',.15]];
  if(c==='SAF'){return lo<20&&la>-29?[['아프리카 여러 민족',1]]:[['아프리카 여러 민족',.7],['아프리카너',.3]]}if(c==='CAN'&&B(-80,-57,45,53))return [['프랑스인',.8],['캐나다인',.2]];if(c==='SWI')return lo<7.2?[['프랑스인',.8],['스위스인',.2]]:[['스위스인',1]];
  if(c==='AUT')return [['독일인',1]];return null}
let ETHP=null;
function ethInit(){const n=PV.P.length,cnt=new Int32Array(n),sx=new Float64Array(n),sy=new Float64Array(n),by=[];for(let k=0;k<NC;k++){const p=PROV[k];if(p<0)continue;cnt[p]++;sx[p]+=k%GW;sy[p]+=(k/GW)|0;const o=cellNat[k];if(o){const m=by[p]||(by[p]={});m[o]=(m[o]||0)+1}}
  ETHP=[];for(let p=0;p<n;p++){let o=0,b=0;for(const k in by[p]||{})if(by[p][k]>b){b=by[p][k];o=+k}const lo=cnt[p]?LON(GX0+(sx[p]/cnt[p]+.5)*CW):0,la=cnt[p]?LAT(GY0+(sy[p]/cnt[p]+.5)*CH):0;
    ETHP.push({n:cnt[p],o,r:o?(ethRule(NAT[o-1].c,lo,la)||[[ethCul(o),1]]):null})}}
const ethR=p=>(WD&&WD.ethM&&WD.ethM[p])||ETHP[p].r||[];
function ethShift(p,my,d){const R=ethR(p).map(x=>[x[0],x[1]]);let o=0;for(const x of R)if(x[0]!==my)o+=x[1];if(o<=0)return;d=Math.min(d,o);for(const x of R)if(x[0]!==my)x[1]-=d*x[1]/o;const m=R.find(x=>x[0]===my);if(m)m[1]+=d;else R.push([my,d]);(WD.ethM||(WD.ethM={}))[p]=R}
function ethHome(c,not,p){let dead=0,best=0,bd=9*DEG;const P=p>=0&&PV?PV.P[p]:null,px=P?(P.x0+P.x1)/2:0,py=P?(P.y0+P.y1)/2:0;for(let n=1;n<RN;n++){if(n===not||NAT[n-1].c==='REB'||ethCul(n)!==c)continue;
    if(P){if(!natCnt[n])continue;for(const ct of cities)if(ct.nat===n){const d=Math.hypot(ct.x-px,ct.y-py);if(d<bd){bd=d;best=n}}continue} // 주가 넘어갈 나라는 가까이 있는 같은 민족의 나라만 (먼 나라로는 붙지 않는다)
    if(natCnt[n])return n;if(!dead)dead=n}return P?best:dead}
// 민족 정책은 동화 하나뿐: 누르면 석 달 동안 돈을 써서 그 민족이 사는 주들의 안정도를 올린다
const ETHD=90*TSC,ETHK=.12;
function ethWhy(c){const E=GOV&&GOV.eth;if(!E)return 'x';return E.as&&E.as[c]>0?'동화 중':ECO.res.money<20?'자금 부족':''}
function ethPol(c){if(!GOV)return;const E=GOV.eth||(GOV.eth={pol:{},un:{},t:0,sum:{},fc:{},res:{}});if(ethWhy(c))return;(E.as||(E.as={}))[c]=ETHD;govV++;ecoKey=''}
function ethTick(dd){const G=GOV;if(!G||!WD)return;if(!PV||!PROV){provLoad();return}if(!ETHP)ethInit();const E=G.eth||(G.eth={pol:{},un:{},t:0,sum:{},fc:{},res:{}});E.t+=dd;if(E.t<5)return;const t=E.t;E.t=0;
  const mine=new Int32Array(PV.P.length);for(let k=0;k<NC;k++)if(own[k]===PID&&PROV[k]>=0)mine[PROV[k]]++;
  const AS=E.as||(E.as={});if(ECO.res.money<=0)for(const c in AS)AS[c]=0;const my=ethCul(PID),war=warN[PID]?1.5:1,st=1+Math.max(0,50-G.stab)/100,losing=!!warN[PID]&&(G.cnt[PID]<G.cells0*.85||rlWill(PID)<70),ssF=Math.max(0,1-.025*units.filter(u=>!u.dead&&u.nat===PID&&u.kd==='ss').length),sum={},rise=[];let cost=0,supd=0;E.fc={};
  for(let p=0;p<mine.length;p++){if(!ETHP[p].n||mine[p]*2<=ETHP[p].n){if(E.un[p]!==undefined)delete E.un[p];continue}
    const R=ethR(p);let ms=0,fc='',ff=0;for(const [c,f] of R){if(c===my)ms+=f;else if(f>ff){ff=f;fc=c}}if(ms>=.5||!fc){if(E.un[p]!==undefined)delete E.un[p];continue}
    const on=AS[fc]>0,f=1-ms;let u=E.un[p]||0;E.fc[p]=fc;
    if(on){u-=.6*t;cost+=ETHK*t}else u+=losing?.12*f*war*st*ssF*t:-.1*t; // 슈츠슈타펠 군단 하나마다 독립 움직임이 2.5%씩 느려진다
    u=clamp(u,0,100);E.un[p]=u;const S=sum[fc]||(sum[fc]={n:0,u:0,mx:0});S.n++;S.u+=u;S.mx=Math.max(S.mx,u);if(u>=100)rise.push([p,fc])}
  ECO.res.money=Math.max(0,ECO.res.money-cost);G.sup=clamp(G.sup-supd,0,100);E.sum=sum;E.cost=cost/t;
  for(const c in AS)if(AS[c]>0){AS[c]-=t*TSC;if(AS[c]<=0||!sum[c]){AS[c]=0;govV++}}
  if(rise.length)ethRise(rise[0][0],rise[0][1])}
// 봉기: 그 민족의 나라가 있으면 그 나라로 넘어가고(망한 나라면 되살아나 나와 싸운다), 없으면 독립 정부를 세운다
function ethRise(p,fc){const G=GOV,E=G.eth,home=ethHome(fc,PID,p),reb=G.reb;let to=0,war=false;
  if(home){to=home;war=!natCnt[home]}else if(reb&&!natCnt[reb]&&!G.fallen){to=reb;war=true;NAT[reb-1].n=fc.replace(/ 여러 민족$|인$/,'')+' 독립 정부'}
  if(to&&war&&!cities.some(c=>PROV[c.k]===p&&c.nat===PID))to=0; // 도시가 없는 주는 나라를 세우지 못한다: 세워도 군단도 도시도 없어 곧바로 항복하기 때문
  delete E.un[p];if(!to||rel(PID,to)>0){G.stab=Math.max(0,G.stab-5);G.sup=Math.max(0,G.sup-3);E.un[p]=60;for(let k=0;k<NC;k++)if(PROV[k]===p&&own[k]===PID)ctl[k]=Math.min(ctl[k],.3);dirtyAll();log(PV.n[p]+'에서 '+fc+' 봉기 — 진압 중',1,1);return}
  if(war&&!natCnt[to]){for(let a=1;a<RN;a++)REL[a*RN+to]=REL[to*RN+a]=0;if(WD.out)delete WD.out[to]}
  for(let k=0;k<NC;k++)if(PROV[k]===p&&own[k]===PID){own[k]=to;ctl[k]=.7}natCnt.fill(0);for(let k=0;k<NC;k++)natCnt[own[k]]++;
  if(war)setRel(to,PID,-1);else if(G.dip[to])G.dip[to].rel=clamp(G.dip[to].rel-20,-100,100);
  if(to===reb&&!G.dip[reb])G.dip[reb]={rel:-100,base:-40,eff:0,trade:false,res:'oil',xres:'',nap:false,gua:false,acc:false,ceded:false,msg:null};
  for(const c of cities)if(PROV[c.k]===p&&war){c.nat=to;spawnUnit(c,'rifle',1,to);spawnUnit(c,'militia',1,to)}
  govCount();govSync();dirtyAll();if(typeof keyInit==='function')keyInit(1);G.sup=Math.max(0,G.sup-4);log(PV.n[p]+' 분리 — '+fc+'이(가) '+(to===reb?'독립을 선언':natName(to)+'에 붙음'),1,2)}
function ethHTML(){const E=GOV&&GOV.eth;if(!E||!E.sum)return '';const ks=Object.keys(E.sum);if(!ks.length)return '';
  return '<div class="cap gcap">민족</div><div class="eth">'+ks.sort((a,b)=>E.sum[b].n-E.sum[a].n).map(c=>{const S=E.sum[c],d=E.as&&E.as[c]>0?Math.ceil(E.as[c]):0,w=ethWhy(c);return '<div class="er"><b><i style="background:'+ethCol(c)+'"></i>'+c+'</b><small>'+S.n+'개 주</small><span class="eb"><s style="width:'+(100-S.u/S.n).toFixed(0)+'%"></s><u style="left:'+(100-S.mx).toFixed(0)+'%"></u></span><span class="ep">'+(d?'<em>동화 중 · '+d+'일</em>':'<button data-eth="'+c+'"'+(w?' class="no"':'')+'>동화</button>')+'</span></div>'}).join('')+'</div>'}
// 지도 방식 '민족': 주마다 가장 많은 민족의 색으로 칠하고, 내 땅의 불만이 큰 주는 테두리를 친다
function ethDraw(s){if(!PV||!PROV){provLoad();return}if(!ETHP)ethInit();const E=GOV&&GOV.eth,w=cv.width/DPR,h=cv.height/DPR,x0=-view.x/s,y0=-view.y/s,x1=x0+w/s,y1=y0+h/s;g.save();g.translate(view.x,view.y);g.scale(s,s);
  for(let p=0;p<PV.P.length;p++){const P=PV.P[p];if(P.x1<x0||P.x0>x1||P.y1<y0||P.y0>y1||!ETHP[p].n)continue;const R=ethR(p);if(!R.length)continue;let b=R[0];for(const x of R)if(x[1]>b[1])b=x;
    g.globalAlpha=.3+.45*b[1];g.fillStyle=ethCol(b[0]);g.fill(P.path);const u=E&&E.un[p];if(u>50){g.globalAlpha=1;g.lineWidth=2/s;g.strokeStyle=u>80?'#fff':'rgba(255,255,255,.55)';g.stroke(P.path)}}
  g.restore();g.globalAlpha=1}

/* ── 강화 회의 (멀티플레이): 전쟁의 양쪽에 사람이 있으면 회의가 열린다. 저마다 제 승점만큼 주를 고르고, 사람 모두가 서명해야 맺어진다.
      누가 고른 것을 바꾸면 서명은 모두 지워진다. 봇은 제 승점만큼 알아서 가져간다 ── */
let CF=null,CFon=false,CFp=null,CFk='';
function confSides(x,n){const A=[],B=[];for(let m=1;m<RN;m++){if(!natCnt[m])continue;if(m===x||(rel(x,m)>0&&rel(m,n)<0))A.push(m);else if(m===n||(rel(n,m)>0&&rel(m,x)<0))B.push(m)}return [A,B]}
const confSide=(C,m)=>C.A.includes(m)?[C.A,C.B]:C.B.includes(m)?[C.B,C.A]:null;
const confOk=(C,m,k)=>{const s=confSide(C,m);return !!s&&!!cellLand[k]&&(s[1].includes(own[k])||(s[1].includes(PRE[k])&&s[0].includes(own[k])))};
const confPts=(C,m)=>{const s=confSide(C,m);return s?terrPts(m,s[1],s[0]):0};
const confUsed=(C,m)=>{let u=0;const P=C.picks[m]||{};for(const p in P)u+=P[p];return u};
const confHum=C=>C.A.concat(C.B).filter(m=>MP.hum[m]);
function mpToast(n,t,bad){if(n===PID&&!MP.as){toast(t,bad);return}const p=mpRuler(n);if(p)mpSend({t:'toast',m:t,b:!!bad},p.id)}
function confOpen(x,n){if(!MP.on||!MP.host||rel(x,n)>=0)return;if(MP.conf){mpToast(x,'이미 열린 강화 회의가 있습니다',1);return}if(!PV||!PROV){provLoad().then(()=>{if(PV)confOpen(x,n)});return}if(!PRE)casTick([]);
  const [A,B]=confSides(x,n);MP.conf={A,B,picks:{},sign:{},by:x};confSend();mpSys(natName(x)+' — '+natName(n)+'에 강화 회의를 엶')}
function confAct(m,a,p){const C=MP.conf;if(!C||!confSide(C,m)||!MP.hum[m])return;
  if(a==='quit'){MP.conf=null;confSend(C);mpSys('강화 회의 결렬 — '+natName(m));return}
  if(a==='sign'){C.sign[m]=1;if(confHum(C).every(h=>C.sign[h]))confApply();else confSend();return}
  if(a==='unsign'){delete C.sign[m];confSend();return}
  if(a!=='pick')return;p|=0;const P=C.picks[m]||(C.picks[m]={});
  if(P[p])delete P[p];else{for(const o in C.picks)if(+o!==m&&C.picks[o][p]){mpToast(m,'이미 다른 나라가 고른 주입니다',1);return}
    let c=0;for(let k=0;k<NC;k++)if(PROV[k]===p&&confOk(C,m,k))c++;if(!c)return;c=provCost(c);if(confUsed(C,m)+c>confPts(C,m)){mpToast(m,'승점이 모자랍니다 — '+provName(p)+': '+c+' 필요',1);return}P[p]=c}
  C.sign={};confSend()}
function confApply(){const C=MP.conf;MP.conf=null;const taken=new Uint8Array(NC),to=new Int16Array(NC),all=C.A.concat(C.B);
  for(const m of confHum(C)){const S=C.picks[m]||{};for(let k=0;k<NC;k++)if(S[PROV[k]]&&!to[k]&&confOk(C,m,k))to[k]=m}
  for(let k=0;k<NC;k++)if(to[k]){own[k]=to[k];taken[k]=1;ctl[k]=Math.max(ctl[k],.6);hadSup[k]=1}
  for(const [S,F] of [[C.A,C.B],[C.B,C.A]])for(const a of S){if(MP.hum[a])continue;let left=terrPts(a,F,S);for(const f of F){if(left<=0)break;left-=provTake(a,f,left,taken)}}
  for(let k=0;k<NC;k++){if(taken[k])continue;const o=own[k],pr=PRE[k];if(o&&pr&&o!==pr&&((C.A.includes(o)&&C.B.includes(pr))||(C.B.includes(o)&&C.A.includes(pr)))){own[k]=pr;ctl[k]=Math.max(ctl[k],.6)}} // 긋지 않은 점령지는 돌려준다
  for(const n of all)terrTidy(n,taken);
  for(const a of C.A)for(const b of C.B){if(rel(a,b)<0)setRel(a,b,0);for(const [x,y] of [[a,b],[b,a]]){const G=gvOf(x);if(G&&G.dip[y]){G.dip[y].rel=-45;G.dip[y].prop=null;G.dip[y].trade=G.dip[y].nap=G.dip[y].acc=false}}}
  for(const m of all)CAS[m]=0;natCnt.fill(0);for(let k=0;k<NC;k++)natCnt[own[k]]++;if(GOV)govCount();govSync();dirtyAll();for(const k in MP.ctx)MP.ctx[k].dirty=1;confSend(C);
  log('강화 — '+C.A.map(natName).join('·')+' / '+C.B.map(natName).join('·'),0,2)}
function confSend(old){const C=MP.conf,L=C||old;if(!L)return;const c=C?{A:C.A,B:C.B,picks:C.picks,sign:C.sign,pts:Object.fromEntries(confHum(C).map(m=>[m,confPts(C,m)]))}:null;
  for(const p of MP.players)if(p.id!==MP.id&&p.nat&&!p.out&&confSide(L,p.nat))mpSend({t:'conf',c},p.id);setTimeout(()=>confView(c&&confSide(c,PID)?c:null),0)} // 내 화면은 다른 나라 자리에서 돌던 일이 끝난 뒤에 고친다
function confDo(a,p){if(MP.host)confAct(PID,a,p);else mpSend({t:'cf',a,p})}
function confView(c){const was=!!CF;CF=c&&MP.hum[PID]?c:null;if(CF&&!was)CFon=true;if(!CF)CFon=false;CFk='';if(CF&&!PV)provLoad();document.body.classList.toggle('terr',CFon||!!TERR);confBar();if(typeof mpUI==='function')mpUI()}
function confBar(){const el=document.getElementById('terr');if(!el||TERR)return;if(!CF||!CFon){el.innerHTML='';return}const C=CF,me=PID,pts=C.pts[me]||0;
  el.innerHTML='<div class="th"><small>강화 회의</small><b>'+C.A.map(natName).join('·')+' / '+C.B.map(natName).join('·')+'</b></div><div class="tp"><b>'+(pts-confUsed(C,me))+'</b><small>남은 승점 / '+pts+'</small></div>'+
   '<div class="to">'+Object.keys(C.pts).map(m=>'<span><i style="background:rgb('+NAT[m-1].col+')"></i>'+NAT[m-1].n+' <b>'+confUsed(C,+m)+'/'+C.pts[m]+'</b>'+(C.sign[m]?' ✓':'')+'</span>').join('')+'</div>'+
   '<div class="tb"><button data-cf="hide">접기</button><button data-cf="quit">결렬</button><button data-cf="'+(C.sign[me]?'unsign':'sign')+'" class="go">'+(C.sign[me]?'서명 취소':'서명')+'</button></div>'}
document.getElementById('terr').addEventListener('click',e=>{const b=e.target.closest('[data-cf]');if(!b||!CF)return;const k=b.dataset.cf;if(k==='hide'){CFon=false;document.body.classList.toggle('terr',!!TERR);confBar();if(typeof mpUI==='function')mpUI()}else confDo(k)});
function confTap(sx,sy){if(!PROV)return;const [wx,wy]=toWorld(sx,sy),p=PROV[cellAt(wx,wy)];if(p>=0)confDo('pick',p)}
function confDraw(){if(!PV||!PROV)return;const C=CF,s=view.s,key=C.A.join()+'|'+C.B.join();if(CFk!==key){CFk=key;const S=new Set(C.A.concat(C.B));CFp=new Set();for(let k=0;k<NC;k++)if(PROV[k]>=0&&S.has(own[k]))CFp.add(PROV[k])}
  const who={};for(const m in C.picks)for(const p in C.picks[m])who[p]=+m;const x0=-view.x/s,y0=-view.y/s,x1=x0+VW/s,y1=y0+VH/s;g.save();g.translate(view.x,view.y);g.scale(s,s);g.lineJoin='round';
  for(const p of CFp){const P=PV.P[p];if(P.x1<x0||P.x0>x1||P.y1<y0||P.y0>y1)continue;if(who[p]){g.globalAlpha=.62;g.fillStyle='rgb('+NAT[who[p]-1].col+')';g.fill(P.path);g.globalAlpha=1;g.strokeStyle='#fff';g.lineWidth=2/s;g.stroke(P.path)}else{g.strokeStyle='rgba(240,236,224,.55)';g.lineWidth=1/s;g.stroke(P.path)}}
  g.restore()}

/* ── 참전 약속: "저 나라와 싸우게 되면 돕겠다". 조건이 차면 저절로 참전한다. 거두면 평판이 떨어진다 ── */
function mpPledge(n,z,off){if(!WD||!natCnt[n]||!natCnt[z]||n===PID||z===PID||n===z)return;const L=WD.pl||(WD.pl=[]),i=L.findIndex(x=>x.a===PID&&x.b===n&&x.z===z);
  if(off){if(i<0)return;L.splice(i,1);repHit(20);if(GOV.dip[n])GOV.dip[n].rel=clamp(GOV.dip[n].rel-15,-100,100);mpTell(n,natName(PID)+'이(가) '+natName(z)+'에 맞선 참전 약속을 거둠',1)}
  else{if(i>=0||rel(PID,n)<0||rel(PID,z)>0)return;L.push({a:PID,b:n,z});if(GOV.dip[n]&&!MP.hum[n])GOV.dip[n].rel=clamp(GOV.dip[n].rel+10,-100,100);mpTell(n,natName(PID)+'이(가) '+natName(z)+'와(과) 싸우게 되면 참전하겠다고 약속',0)}
  mpDirty(n);govV++;ecoKey=''}
function plTick(){const L=WD&&WD.pl;if(!L||!L.length)return;for(let i=L.length-1;i>=0;i--){const x=L[i];if(!natCnt[x.a]||!natCnt[x.b]||!natCnt[x.z]){L.splice(i,1);continue}
    if(rel(x.b,x.z)<0&&rel(x.a,x.z)===0&&!natOut[x.z]){L.splice(i,1);const go=()=>{log('약속 이행 — '+natName(x.b)+'을(를) 도와 '+natName(x.z)+'와(과) 전쟁에 들어갑니다',1,1);declareWar(x.z,1)};if(x.a===PID)go();else if(MP.ctx[x.a])mpAs(x.a,go)}}}
function plHTML(n){if(!WD||rel(PID,n)<0)return '';const L=WD.pl||[],mine=L.filter(x=>x.a===PID&&x.b===n),theirs=L.filter(x=>x.a===n&&x.b===PID),zs=[];for(let z=1;z<RN;z++)if(z!==PID&&z!==n&&natCnt[z]&&NAT[z-1].c!=='REB'&&rel(PID,z)<=0&&!mine.some(x=>x.z===z))zs.push(z);
  return '<div class="cap gcap">약속</div>'+theirs.map(x=>'<div class="gv"><span>'+NAT[n-1].n+': '+NAT[x.z-1].n+'와(과) 싸우게 되면 참전</span></div>').join('')+mine.map(x=>'<div class="gv"><span>'+NAT[x.z-1].n+'와(과) 싸우게 되면 참전</span><button data-plx="'+n+':'+x.z+'">거둔다</button></div>').join('')+
   (plOpen!==n?'<div class="gv"><span></span><button data-plo="'+n+'">추가</button></div>':'<div class="gv"><select id="plZ">'+zs.sort((a,b)=>(NAT[a-1].r||0)-(NAT[b-1].r||0)).map(z=>'<option value="'+z+'">'+NAT[z-1].n+'</option>').join('')+'</select><button data-pl="'+n+'">싸우게 되면 참전을 약속한다</button></div>')}
let plOpen=0;
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-pl],[data-plx],[data-plo]');if(!t)return;if(t.dataset.plo)plOpen=+t.dataset.plo;else if(t.dataset.pl){plOpen=0;mpPledge(+t.dataset.pl,+(document.getElementById('plZ')||{}).value)}else{const [n,z]=t.dataset.plx.split(':');mpPledge(+n,+z,true)}
  govV++;ecoKey='';cardKey2='';if(typeof ecoRender==='function')ecoRender()});

/* ── 중점: 나라마다 다른 나무. 한 번에 하나를 골라 기한이 차면 완료되고 효과를 받는다. ──
   FOCUS[나라 코드]={leader:초상 파일, tree:[{id,n:이름,ic:아이콘,t:일수,req:[선행 id(첫째가 나무에서의 부모)],ex:[함께 고를 수 없는 id],
     fx:{sup,prod,pow,atk,def(영구 %)}, now:{money,rp,sup,stab,res:{재화:양},tech:연구 id,rel:{나라 코드:변화},fac:[도시,시설],unit:[병과,이름]}}]} */
const FOCUS={};
const focOf=()=>FOCUS[NAT[PID-1].c]||FOCUS._||null,focS=()=>GOV.foc||(GOV.foc={done:{},cur:null,perm:{}});
function focWhy(id){const T=focOf(),S=focS(),N=T&&T.tree.find(x=>x.id===id);if(!N)return '없음';if(S.done[id])return '완료';for(const x of N.ex||[])if(S.done[x]||(S.cur&&S.cur.id===x))return '다른 길을 골랐음';for(const M of T.tree)if((M.ex||[]).includes(id)&&(S.done[M.id]||(S.cur&&S.cur.id===M.id)))return '다른 길을 골랐음';if(S.cur)return S.cur.id===id?'진행 중':'다른 중점 진행 중';const m=(N.req||[]).filter(r=>!S.done[r]);return m.length?'선행: '+m.map(r=>T.tree.find(x=>x.id===r).n).join(' · '):''}
function focPick(id){if(focWhy(id))return;const N=focOf().tree.find(x=>x.id===id);focS().cur={id,left:sbOn()?0:N.t||70};govV++;ecoKey=''}
function focDone(N){const S=focS(),G=GOV,w=N.now||{};S.done[N.id]=1;S.cur=null;if(w.ev&&typeof evFire==='function')evFire(w.ev);for(const k in N.fx||{})S.perm[k]=(S.perm[k]||0)+N.fx[k];
  if(w.money)ECO.res.money+=w.money;if(w.rp)ECO.rp+=w.rp;if(w.sup)G.sup=clamp(G.sup+w.sup,0,100);if(w.stab)G.stab=clamp(G.stab+w.stab,0,100);for(const k in w.res||{})ECO.res[k]=(ECO.res[k]||0)+w.res[k];if(w.tech&&TECH[w.tech]){const g=t=>{if(ECO.tech[t])return;ECO.tech[t]=1;for(const r of TECH[t].req||[])g(r)};g(w.tech)}
  for(const c in w.rel||{}){const D=G.dip[NID[c]];if(D)D.rel=clamp(D.rel+w.rel[c],-100,100)}
  if(w.fac){const c=cities.find(x=>x.name===w.fac[0]&&x.nat===PID)||cities.find(x=>x.nat===PID);if(c)c.fac.push({t:w.fac[1]})}
  if(w.unit){const c=cities.find(x=>x.nat===PID);if(c){const u=addUnit([NAT[PID-1].c,w.unit[0],w.unit[1],LON(c.x),LAT(c.y),null]);u.side=1;buildList()}}
  log('중점 완료 — '+N.n,0,1);govV++;ecoKey=''}
function ideoWhy(id){const G=GOV;if(!IDEO[id]||id===G.ideo)return '지금의 이념';if(G.idc)return '전환 중';if((G.pc||0)<30)return '정치력 30 필요';return ''}
function ideoPick(id){const G=GOV,w=ideoWhy(id);if(w){toast(w,1);return}G.pc-=30;G.idc={to:id,left:70*TSC};govV++;ecoKey=''}
function ideoTick(dd){const G=GOV,C=G.idc;if(!C)return;C.left-=dd*TSC;if(C.left>0)return;G.idc=null;G.ideo=C.to;G.rul=IDEO[C.to].p;G.elect=C.to==='dem'?730:0;G.pb[G.rul]=(G.pb[G.rul]||0)+25;G.stab=clamp(G.stab-8,0,100);log('정부의 이념이 바뀌었습니다 — '+IDEO[C.to].n,0,2);govV++;ecoKey=''}
function focTick(dd){ideoTick(dd);const T=focOf();if(!T)return;const S=focS();if(S.cur){S.cur.left-=dd*TSC;if(S.cur.left<=0){const N=T.tree.find(x=>x.id===S.cur.id);if(N)focDone(N);else S.cur=null}}}
function focFx(F){const T=focOf();if(!T)return;const S=focS();for(const k in F)F[k]+=S.perm[k]||0}
const focTxt=fx=>Object.keys(fx||{}).filter(k=>STN[k]).map(k=>k==='lv0'?STN[k]+' '+fx[k]:STN[k]+' '+(fx[k]>0?'+':'−')+Math.abs(fx[k])+'%').join(' · ');
function focNow(w){const o=[];if(!w)return '';if(w.open&&TECH[w.open])o.push("연구 '"+TECH[w.open].n+"' 해금");if(w.money)o.push('자금 '+(w.money>0?'+':'')+w.money);if(w.rp)o.push('연구 포인트 +'+w.rp);if(w.sup)o.push('지지율 '+(w.sup>0?'+':'')+w.sup);if(w.stab)o.push('안정도 '+(w.stab>0?'+':'')+w.stab);for(const k in w.res||{})o.push(RNAME[k]+' +'+w.res[k]);if(w.tech&&TECH[w.tech])o.push(TECH[w.tech].n+' 완료');for(const c in w.rel||{})if(NID[c])o.push(natName(NID[c])+' 관계 '+(w.rel[c]>0?'+':'')+w.rel[c]);if(w.fac)o.push(w.fac[0]+'에 '+(FAC[w.fac[1]]?FAC[w.fac[1]].n:w.fac[1]));if(w.unit)o.push(w.unit[1]);if(w.un&&KIND[w.un])o.push(KIND[w.un].n+' 모집 해금');return o.join(' · ')}
// 중점 창: 따로 뜨는 창. 위에서 아래로 갈라지는 나무. 칸은 모두 같은 크기(아이콘 위, 이름 아래)이고 끌어서 옮겨 보고 바퀴로 키운다
let focSel='',focKey='',focV=null;const FNW=124,FIC=46,FNH=74,FGY=44;
const FICO={def:'<path d="M12 3l9 9-9 9-9-9z"/>'};
function focLayout(T){const by={},kids={},dep={};for(const N of T.tree){by[N.id]=N;kids[N.id]=[]}for(const N of T.tree)if((N.req||[]).length)kids[N.req[0]].push(N.id);
  const dp=id=>dep[id]!==undefined?dep[id]:(dep[id]=(by[id].req||[]).length?1+Math.max(...by[id].req.map(dp)):0);let nx=0,md=0;const X={};
  const place=id=>{md=Math.max(md,dp(id));if(!kids[id].length){X[id]=nx++;return}for(const c of kids[id])place(c);X[id]=(X[kids[id][0]]+X[kids[id][kids[id].length-1]])/2};for(const N of T.tree)if(!(N.req||[]).length)place(N.id);
  const P={};for(const N of T.tree)P[N.id]=[X[N.id]*FNW,dep[N.id]*(FNH+FGY)];return {P,W:Math.max(1,nx)*FNW,H:(md+1)*(FNH+FGY)-FGY}}
function focApply(){const w=document.getElementById('focw'),t=w&&w.querySelector('.ft');if(t&&focV)t.style.transform='translate('+focV.x+'px,'+focV.y+'px) scale('+focV.s+')'}
function focOpen(){if(!focOf())return;let w=document.getElementById('focw');if(!w){w=document.createElement('div');w.id='focw';document.body.appendChild(w);let dr=null,mv=0;
    w.addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(!b||mv>5)return;const [a,x]=b.dataset.f.split(':');if(a==='x'){w.classList.remove('on');return}if(a==='sel')focSel=x;else if(a==='go')focPick(x);else if(a==='ideo')ideoPick(x);focKey='';focDraw()});
    w.addEventListener('pointerdown',e=>{mv=0;if(!e.target.closest('.fa'))return;dr=[e.clientX,e.clientY,focV.x,focV.y]});
    addEventListener('pointermove',e=>{if(!dr)return;mv=Math.max(mv,Math.hypot(e.clientX-dr[0],e.clientY-dr[1]));focV.x=dr[2]+e.clientX-dr[0];focV.y=dr[3]+e.clientY-dr[1];focApply()});addEventListener('pointerup',()=>{dr=null});
    w.addEventListener('wheel',e=>{const a=w.querySelector('.fa');if(!a||!e.target.closest('.fa'))return;e.preventDefault();const r=a.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top,s0=focV.s,s1=clamp(s0*(e.deltaY<0?1.12:1/1.12),.35,1.6);focV.x=mx-(mx-focV.x)*s1/s0;focV.y=my-(my-focV.y)*s1/s0;focV.s=s1;focApply()},{passive:false})}
  w.classList.add('on');focV=null;focKey='';focDraw()}
function focDraw(){const w=document.getElementById('focw');if(!w||!w.classList.contains('on'))return;if(typeof held==='function'&&held(w))return;const T=focOf();if(!T){w.classList.remove('on');return}const S=focS();
  const key=NAT[PID-1].c+focSel+(S.cur?S.cur.id+Math.ceil(S.cur.left):'')+Object.keys(S.done).join()+GOV.ideo+(GOV.idc?GOV.idc.to+Math.ceil(GOV.idc.left):'')+(GOV.pc>=30);if(key===focKey)return;focKey=key;
  const L=focLayout(T),ln=[],cx=id=>L.P[id][0]+FNW/2;
  for(const N of T.tree)for(const r of N.req||[]){const y1=L.P[r][1]+FNH,y2=L.P[N.id][1],m=y2-FGY/2;ln.push('<path class="'+(S.done[r]?'on':'')+'" d="M'+cx(r)+' '+y1+'V'+m+'H'+cx(N.id)+'V'+y2+'"/>')}
  for(const N of T.tree)for(const x of N.ex||[])if(L.P[x]&&N.id<x){const y=L.P[N.id][1]+FIC/2,a=Math.min(cx(N.id),cx(x))+FIC/2+4,b=Math.max(cx(N.id),cx(x))-FIC/2-4,m=(a+b)/2;ln.push('<path class="ex" d="M'+a+' '+y+'H'+b+'"/><path class="exm" d="M'+(m-5)+' '+(y-5)+'l10 10M'+(m+5)+' '+(y-5)+'l-10 10"/>')}
  const sel=T.tree.find(x=>x.id===focSel)||(S.cur&&T.tree.find(x=>x.id===S.cur.id))||null,sw=sel?focWhy(sel.id):'';
  w.innerHTML='<div class="fh"><canvas width="96" height="64"></canvas><div><h2>'+natName(PID)+'</h2></div>'+'<div class="fi"><small>이념</small><b>'+IDEO[GOV.ideo].n+'</b>'+(GOV.idc?'<span>'+IDEO[GOV.idc.to].n+' · '+Math.ceil(GOV.idc.left)+'일 남음</span>':'<span>'+Object.keys(IDEO).filter(k=>k!==GOV.ideo).map(k=>'<button data-f="ideo:'+k+'" title="정치력 30 · 70일"'+(ideoWhy(k)?' class="no"':'')+'>'+IDEO[k].n+'</button>').join('')+'</span>')+'</div>'+(T.leader?'<img src="'+T.leader+'" alt="">':'')+'<button data-f="x" class="fx">×</button></div>'+
   '<div class="fa"><div class="ft" style="width:'+L.W+'px;height:'+L.H+'px"><svg width="'+L.W+'" height="'+L.H+'">'+ln.join('')+'</svg>'+
   T.tree.map(N=>{const q=L.P[N.id],done=S.done[N.id],cur=S.cur&&S.cur.id===N.id,why=focWhy(N.id);return '<button data-f="sel:'+N.id+'" title="'+N.n+'" class="'+(done?'done':cur?'cur':why?'no':'')+(sel&&sel.id===N.id?' sel':'')+'" style="left:'+q[0]+'px;top:'+q[1]+'px"><span><svg viewBox="0 0 24 24">'+((typeof MODI!=='undefined'&&MODI[N.ic])||FICO[N.ic]||FICO.def)+'</svg>'+(cur?'<i style="height:'+((1-S.cur.left/(N.t||70))*100).toFixed(1)+'%"></i>':'')+'</span><b>'+N.n+'</b></button>'}).join('')+'</div></div>'+
   '<div class="fd">'+(sel?'<div><b>'+sel.n+'</b><p>'+([focTxt(sel.fx),focNow(sel.now)].filter(Boolean).join(' · ')||'')+'</p></div><div class="fg">'+(S.done[sel.id]?'<span>완료</span>':S.cur&&S.cur.id===sel.id?'<span>'+Math.ceil(S.cur.left)+'일 남음</span>':sw?'<span>'+sw+'</span>':'<button data-f="go:'+sel.id+'">시작 · '+(sel.t||70)+'일</button>')+'</div>':'')+'</div>';
  {const c=w.querySelector('canvas').getContext('2d');c.translate(48,32);try{drawFlag(c,NAT[PID-1].c,31)}catch(e){}}
  if(!focV){const a=w.querySelector('.fa').getBoundingClientRect(),s=clamp(Math.min(a.width/(L.W+60),a.height/(L.H+60)),.55,1);focV={s,x:(a.width-L.W*s)/2,y:L.H*s+60<a.height?(a.height-L.H*s)/2:30}}focApply()}
setInterval(focDraw,700);addEventListener('keydown',e=>{if(e.key==='Escape'){const w=document.getElementById('focw');if(w)w.classList.remove('on')}});

/* ── 나라별 중점 나무. 한 줄: [id, 이름, 선행('a,b'), 일수, 계속 걸리는 효과, 완료할 때 받는 것, 같이 못 고르는 id, 아이콘] ── */
function focDef(code,rows){FOCUS[code]={tree:rows.map(r=>({id:r[0],n:r[1],req:r[2]?r[2].split(','):[],t:r[3]||70,fx:r[4]||{},now:r[5]||{},ex:r[6]?r[6].split(','):[],ic:r[7]||'def'}))}}
focDef('GER',[
 ['a','재군비 선언','',50,{pow:3,con:30},{sup:3,rel:{FRA:-10,UKG:-5},ev:'rearm'},'','war'],
 ['b','4개년 계획','a',70,{prod:8},{},'','jobs'],['t1','세계 제일의 기술력','b',70,{prod:10,eff:50},{},'','doc'],
 ['i1','아우토반 건설','b',60,{},{money:150,stab:3},'','jobs'],['i2','헤르만 괴링 제철소','i1',70,{prod:4},{fac:['에센','factory'],res:{iron:40}},'','jobs'],['i3','합성 연료 공장','i1',70,{},{tech:'synth',res:{oil:40}},'','oil'],
 ['m1','국방군 확대','b',60,{con:20},{unit:['inf','신편 제1군단']},'','war'],['hj','히틀러 유겐트','m1',60,{rec:-10},{},'','lib'],['mb1','총동원령','m1',70,{con:40,rec:-15},{},'','war'],['mb2','훈련소','m1',60,{lv0:3},{},'','doc'],['ss1','무장친위대','m1',70,{},{un:'ss'},'','aggr'],['m2','기갑 부대 창설','m1',70,{atk:3},{unit:['arm','신편 제1기갑군단'],tech:'engine'},'','aggr'],['m3','공군 창설','m1',70,{},{unit:['air','신편 비행단'],fac:['베를린','airfield']},'','win'],['m4','기동전 연구','m2,m3',80,{atk:4},{tech:'radio',rp:4},'','stale'],
 ['d1','라인란트 재무장','a',40,{def:3},{sup:5,rel:{FRA:-15}},'','conq'],['d2','베를린-로마 추축','d1',50,{},{rel:{ITA:30}},'','lib'],
 ['d3','방공 협정','d2',50,{},{rel:{JAP:25,ITA:10,SOV:-20}},'d4','aid'],['d4','독소 접근','d2',50,{},{rel:{SOV:30,JAP:-10},res:{oil:30,wheat:40}},'d3','aid']]);
focDef('ITA',[
 ['a','제국의 길','',50,{sup:3},{rel:{UKG:-5,FRA:-5}},'','conq'],
 ['i1','자급자족 경제','a',70,{prod:5},{res:{wheat:40}},'','jobs'],['i2','폰티네 습지 개간','i1',60,{},{res:{wheat:60},stab:3},'','food'],['i3','북부 공업 지대','i1',70,{prod:4},{fac:['밀라노','factory']},'','jobs'],
 ['m1','육군 개편','a',60,{pow:3},{unit:['inf','신편 제1군단']},'','war'],['m2','산악 사단','m1',60,{def:3},{tech:'mountain'},'','frost'],['m3','쾌속 사단','m1',70,{atk:3},{unit:['arm','신편 쾌속군단']},'','aggr'],
 ['n1','우리의 바다','a',70,{},{fac:['타란토','port'],tech:'capital'},'','aid'],['n2','잠수함 함대','n1',60,{},{tech:'subwar'},'','oil'],
 ['d1','스트레사 전선','a',50,{},{rel:{UKG:20,FRA:20,GER:-15}},'d2','lib'],['d2','로마-베를린 추축','a',50,{},{rel:{GER:30,UKG:-10,FRA:-10}},'d1','lib'],['d3','강철 조약','d2',60,{pow:3},{rel:{GER:20}},'','war'],
 ['d4','에티오피아 침공','a',50,{},{ev:'ethiopia'},'','conq'],['d5','알바니아 침공','d4',50,{},{ev:'albania'},'','conq']]);
focDef('JAP',[
 ['a','국가 총동원','',60,{prod:5},{sup:-2},'','jobs'],
 ['i1','만주 산업 개발','a',70,{prod:5},{res:{coal:50,iron:40}},'','jobs'],['i2','재벌과의 협력','i1',60,{},{money:200,fac:['오사카','factory']},'','money'],['i3','남방 자원 조사','i1',60,{},{res:{oil:40,rubber:30}},'','oil'],
 ['m1','육군 확장','a',60,{},{unit:['inf','신편 제1군']},'m2','war'],['m2','해군 확장','a',60,{},{fac:['요코스카','port'],tech:'carrier'},'m1','aid'],
 ['m3','대륙 진출','m1',70,{atk:4},{rel:{CHI:-20,SOV:-10}},'','aggr'],['m4','함대 결전 사상','m2',70,{pow:3},{tech:'capital'},'','win'],['m5','항공대 육성','a',70,{},{unit:['air','신편 항공대'],tech:'divebomb'},'','win'],
 ['d1','방공 협정 가입','a',50,{},{rel:{GER:25,SOV:-15}},'','lib'],['d2','대동아 공영권','d1',70,{sup:5},{rel:{UKG:-15,USA:-15,SIA:20}},'','conq']]);
focDef('UKG',[
 ['a','제국 방위 검토','',50,{},{rp:3,stab:3},'','stab'],
 ['i1','그림자 공장 계획','a',70,{prod:6},{fac:['버밍엄','factory']},'','jobs'],['i2','제국 특혜 관세','i1',60,{},{money:200,rel:{CAN:10,AUS:10}},'','money'],['i3','레이더 개발','i1',70,{def:3},{tech:'radio',rp:4},'','stale'],
 ['m1','본국 함대 증강','a',70,{},{fac:['포츠머스','port'],tech:'carrier'},'','aid'],['m2','공군 재무장','a',70,{def:3},{unit:['air','신편 전투기 군단'],fac:['런던','airfield']},'','win'],['m3','폭격기 사령부','m2',70,{},{tech:'divebomb'},'','win'],['m4','원정군 편성','a',60,{},{unit:['inf','신편 원정군']},'','war'],
 ['d1','유화 정책','a',50,{sup:4},{rel:{GER:15,ITA:10}},'d2','lib'],['d2','재무장과 억지','a',50,{pow:3},{rel:{GER:-15,FRA:10}},'d1','war'],['d3','폴란드 독립 보장','d2',50,{},{rel:{POL:30,FRA:10,GER:-15}},'','conq'],['d4','미국과의 협력','d2',60,{},{rel:{USA:25},money:150},'','aid']]);
focDef('FRA',[
 ['a','국방 최고 회의','',50,{},{stab:3,rp:2},'','stab'],
 ['i1','마티뇽 협정','a',60,{sup:6,prod:-3},{},'i2','lib'],['i2','재정 긴축','a',60,{prod:4,sup:-3},{money:200},'i1','money'],['i3','군수 산업 국유화','a',70,{prod:4},{fac:['리옹','arms']},'','jobs'],
 ['m1','마지노선 연장','a',70,{def:5},{fac:['파리','fort']},'m2','stale'],['m2','기계화 군단','a',70,{atk:4},{unit:['arm','신편 기갑군단'],tech:'engine'},'m1','aggr'],['m3','공군 근대화','a',70,{},{unit:['air','신편 비행단']},'','win'],['m4','식민지 병력 동원','a',60,{},{unit:['inf','신편 식민지 군단']},'','war'],
 ['d1','소협상국 강화','a',50,{},{rel:{CZE:20,ROM:15,YUG:15}},'','aid'],['d2','불소 상호 원조','d1',50,{},{rel:{SOV:25,GER:-15}},'','lib'],['d3','영불 협조','a',50,{},{rel:{UKG:25}},'','lib']]);
focDef('SOV',[
 ['a','제2차 5개년 계획','',70,{prod:8},{},'','jobs'],
 ['i1','우랄 공업 지대','a',70,{prod:5},{fac:['스베르들롭스크','factory'],res:{iron:50}},'','jobs'],['i2','집단 농장 기계화','a',60,{},{tech:'agri',res:{wheat:60}},'','food'],['i3','스타하노프 운동','i1',60,{prod:4},{sup:2},'','win'],['i4','바쿠 유전 확장','i1',60,{},{res:{oil:60}},'','oil'],
 ['m1','붉은 군대 확장','a',60,{},{unit:['inf','신편 제1군'],sup:-1},'','war'],['m2','종심 전투 이론','m1',70,{atk:4},{rp:3},'m3','aggr'],['m3','군부 숙청','m1',50,{pow:-5,sup:8},{stab:8},'m2','betray'],['m4','기계화 군단','m1',70,{},{unit:['arm','신편 기계화군단'],tech:'engine'},'','aggr'],
 ['d1','집단 안보','a',50,{},{rel:{FRA:20,CZE:20,GER:-15}},'d2','lib'],['d2','독일과의 거래','a',50,{},{rel:{GER:30,UKG:-10,FRA:-10},money:150},'d1','aid'],['d3','스페인 공화국 지원','d1',50,{},{rel:{SPA:30}},'','aid']]);
focDef('USA',[
 ['a','뉴딜','',60,{sup:5},{stab:5},'','lib'],
 ['i1','공공사업 진흥국','a',60,{prod:5},{money:150},'','jobs'],['i2','테네시강 개발','i1',70,{prod:4},{res:{alu:40}},'','jobs'],['i3','민주주의의 병기창','i2',80,{prod:8},{fac:['디트로이트','arms']},'','war'],
 ['m1','양대양 해군법','a',70,{},{fac:['노퍽','port'],tech:'carrier'},'','aid'],['m2','육군 항공대 확장','a',70,{},{unit:['air','신편 항공군'],tech:'divebomb'},'','win'],['m3','선발 징병제','a',60,{},{unit:['inf','신편 제1군'],sup:-2},'','war'],['m4','기갑군 창설','m3',70,{atk:3},{unit:['arm','신편 기갑군단'],tech:'engine'},'','aggr'],
 ['d1','중립법','a',50,{sup:4,pow:-3},{},'d2','stab'],['d2','무기 대여법','a',60,{},{rel:{UKG:30,FRA:15,CHI:15,GER:-20,JAP:-15}},'d1','aid'],['d3','선린 외교','a',50,{},{rel:{MEX:20,BRA:20,ARG:15},money:100},'','lib']]);
focDef('CHI',[
 ['a','안내양외','',50,{stab:3},{stab:5},'a2','stab'],['a2','항일 통일 전선','',50,{sup:6},{rel:{SOV:20,JAP:-15}},'a','lib'],
 ['i1','법폐 개혁','',60,{},{money:200,stab:3},'','money'],['i2','자원 위원회','i1',70,{prod:6},{fac:['충칭','factory'],res:{iron:40}},'','jobs'],['i3','내륙으로의 공장 이전','i2',70,{prod:4,def:3},{},'','jobs'],
 ['m1','독일식 사단 편성','',70,{pow:5},{unit:['inf','신편 교도 군단']},'','war'],['m2','황푸 군관학교 확대','m1',60,{},{fac:['난징','academy'],rp:3},'','win'],['m3','지구전','m1',70,{def:6},{},'','stale'],['m4','유격전','m3',60,{def:3,sup:3},{},'','betray'],
 ['d1','소련의 원조','a2',50,{},{rel:{SOV:25},unit:['air','소련 지원 항공대']},'','aid'],['d2','미국의 차관','i1',50,{},{rel:{USA:25},money:250},'','aid']]);
focDef('POL',[
 ['a','4월 헌법','',50,{stab:3},{stab:6},'','stab'],
 ['i1','중앙 공업 지대','a',70,{prod:8},{fac:['루블린','arms']},'','jobs'],['i2','그디니아 항 확장','i1',60,{},{fac:['그디니아','port'],money:100},'','aid'],
 ['m1','군 근대화 계획','a',70,{pow:4},{unit:['inf','신편 예비군']},'','war'],['m2','기병의 기계화','m1',70,{atk:3},{unit:['arm','신편 기갑여단']},'','aggr'],['m3','국경 요새화','m1',60,{def:5},{fac:['카토비체','fort']},'','stale'],
 ['d1','두 적 사이의 균형','a',50,{},{rel:{GER:15,SOV:15}},'d2','lib'],['d2','서방과의 동맹','a',50,{},{rel:{FRA:25,UKG:20,GER:-15}},'d1','lib'],['d3','발트에서 흑해까지','a',60,{},{rel:{ROM:25,HUN:15,LIT:10}},'','conq']]);
focDef('SPA',[
 ['a','공화국 수호','',50,{sup:4},{stab:4},'','stab'],
 ['i1','토지 개혁','a',60,{sup:5},{res:{wheat:40}},'','food'],['i2','카탈루냐 군수 산업','a',70,{prod:6},{fac:['바르셀로나','arms']},'','jobs'],
 ['m1','인민군 편성','a',60,{pow:4},{unit:['inf','신편 인민군']},'','war'],['m2','국제 여단','m1',50,{},{unit:['inf','국제 여단']},'','aid'],['m3','마드리드 사수','m1',60,{def:6},{fac:['마드리드','fort']},'','stale'],
 ['d1','소련의 지원','a',50,{},{rel:{SOV:30},unit:['arm','소련 지원 전차대']},'','aid'],['d2','프랑스 국경 개방','a',50,{},{rel:{FRA:25},money:150},'','lib']]);
focDef('NSP',[
 ['a','봉기','',40,{pow:4},{sup:4},'','war'],
 ['m1','아프리카군 수송','a',40,{},{unit:['inf','아프리카군']},'','aid'],['m2','단일 지휘','a',50,{pow:4},{stab:6},'','stab'],['m3','북부 전역','m2',60,{atk:4},{},'','aggr'],
 ['d1','콘도르 군단','a',50,{},{rel:{GER:30},unit:['air','콘도르 군단']},'','win'],['d2','이탈리아 의용군','a',50,{},{rel:{ITA:30},unit:['inf','이탈리아 의용군단']},'','aid'],
 ['i1','점령지 재건','m2',60,{prod:5},{money:120},'','jobs']]);
// 그 밖의 나라: 같은 뼈대의 작은 나무
focDef('_',[
 ['a','국가 계획','',50,{},{stab:4,rp:2},'','stab'],
 ['i1','공업화','a',70,{prod:6},{},'','jobs'],['i2','농업 진흥','a',60,{},{res:{wheat:50}},'','food'],['i3','기간 시설','i1',70,{prod:4},{money:100},'','jobs'],
 ['m1','군 근대화','a',70,{pow:4},{},'','war'],['m2','예비군 편성','m1',60,{},{unit:['inf','신편 예비군']},'','war'],['m3','국경 방어선','m1',60,{def:5},{},'','stale'],
 ['d1','중립 선언','a',50,{sup:4,pow:-2},{},'d2','stab'],['d2','강대국과의 제휴','a',50,{pow:2},{money:100},'d1','lib']]);
// 가지와 열매를 더한다
function focAdd(code,rows){const T=FOCUS[code];for(const r of rows)T.tree.push({id:r[0],n:r[1],req:r[2]?r[2].split(','):[],t:r[3]||70,fx:r[4]||{},now:r[5]||{},ex:r[6]?r[6].split(','):[],ic:r[7]||'def'})}
focAdd('GER',[
 ['i4','제국 노동 봉사단','i1',50,{},{stab:3,money:80},'','jobs'],['i5','국민차 공장','i2',60,{prod:3},{fac:['베를린','factory']},'','jobs'],['i6','합성 고무','i3',70,{},{res:{rubber:50},rp:2},'','oil'],['i7','루르 광산 증산','i2',60,{},{res:{coal:80,iron:40}},'','jobs'],
 ['m5','참모 본부 재건','m1',60,{pow:2},{rp:3},'','stab'],['m6','돌격포 개발','m2',60,{atk:2},{tech:'fieldart'},'','aggr'],['m7','급강하 폭격대','m3',60,{},{tech:'divebomb',unit:['air','신편 급강하 폭격단']},'','win'],['lw','루프트바페','m7',70,{},{un:'luft'},'','win'],['m8','산악 부대','m5',60,{def:2},{tech:'mountain'},'','frost'],['m9','서부 방벽','m5',70,{def:5},{fac:['에센','fort']},'','stale'],
 ['n1','해군 재건','a',60,{},{fac:['함부르크','port']},'','aid'],['n2','유보트 함대','n1',70,{},{tech:'subwar'},'n3','oil'],['n3','Z 계획','n1',80,{},{tech:'capital'},'n2','aid'],
 ['s1','국민계몽선전부','a',50,{supd:5,prod:5},{},'','lib'],['s4','하나의 총통','s1',60,{supd:5,atk:2.5,def:2.5},{},'','doc'],['s5','총력전 연설','s1',60,{supu:5,prod:10,con:20},{},'','war'],['s2','베를린 올림픽','s1',40,{},{sup:4,rel:{UKG:5,USA:5,FRA:5}},'','win'],['s3','기쁨을 통한 힘','s1',50,{sup:4},{stab:3},'','lib'],
 ['d5','해군 협정','d1',50,{},{rel:{UKG:20}},'','aid'],['d6','남동 유럽 통상','d2',60,{},{rel:{ROM:20,HUN:20,BUL:15},res:{oil:40,wheat:30}},'','money'],['d7','삼국 동맹','d3',70,{pow:3},{rel:{JAP:20,ITA:20,USA:-15}},'','war'],
 ['d0','자르 주민투표','a',30,{},{sup:3,ev:'saar'},'','lib'],['d8','안슐루스','d1',70,{},{ev:'anschluss'},'','conq'],['d9','주데텐란트 병합','d8',70,{},{ev:'sudeten'},'','conq'],['d10','노르웨이 침공','d9',70,{},{ev:'norway'},'','conq']]);
focAdd('ITA',[
 ['i4','국가 재건 공사','i3',60,{prod:3},{money:120},'','money'],['i5','시칠리아 개발','i2',60,{},{res:{wheat:40},stab:2},'','food'],['i6','알바니아 유전','i1',60,{},{res:{oil:40}},'','oil'],['i7','조합 국가','a',60,{prod:3,sup:3},{},'','stab'],
 ['m4','검은 셔츠단','m1',50,{},{unit:['inf','검은 셔츠 군단'],sup:2},'','war'],['m5','식민지 군단','m1',60,{},{unit:['inf','식민지 군단']},'','conq'],['m6','포병 근대화','m2',60,{atk:2},{tech:'fieldart'},'','aggr'],['m7','공군의 독립','m1',70,{},{unit:['air','신편 비행단'],fac:['로마','airfield']},'','win'],['m8','뇌격기 부대','m7',60,{},{tech:'divebomb'},'','win'],
 ['n3','고속 전함','n1',70,{pow:2},{rp:3},'','aid'],['n4','특수 잠수 부대','n2',60,{atk:2},{},'','betray'],['n5','리비아 요새화','n1',60,{def:3},{},'','stale'],
 ['s1','로마 제국의 부활','a',50,{sup:5},{},'','conq'],['s2','라테라노 정신','s1',50,{},{stab:5},'','lib'],
 ['d7','발칸으로','d2',60,{},{rel:{ALB:-20,GRE:-15,HUN:15,BUL:15}},'','aggr'],['d8','스페인 개입','d2',50,{},{rel:{NSP:30,SPA:-30}},'','aid'],['d6','로잔의 약속','d1',50,{},{rel:{FRA:15,YUG:10},money:100},'','money']]);
focAdd('JAP',[
 ['i4','국가 총동원법','i2',60,{prod:5},{sup:-2},'','jobs'],['i5','인조 석유','i3',70,{},{tech:'synth',res:{oil:30}},'','oil'],['i6','제철 통합','i1',60,{prod:3},{res:{iron:50}},'','jobs'],['i7','쌀 증산 계획','a',50,{},{res:{wheat:60}},'','food'],
 ['m6','관동군 증강','m3',60,{},{unit:['inf','신편 관동 제1군']},'','war'],['m7','전차 연대','m3',60,{},{unit:['arm','신편 전차단'],tech:'engine'},'','aggr'],['m8','상륙전 연구','m1',60,{atk:2},{rp:3},'','aid'],['m9','산소 어뢰','m4',60,{atk:3},{},'','win'],['m10','기동 부대','m4,m5',80,{pow:3},{rp:4},'','win'],['m11','해군 항공대','m5',60,{},{unit:['air','신편 해군 항공대']},'','win'],
 ['s1','국체 명징','a',50,{sup:5},{},'','lib'],['s2','대정익찬회','s1',60,{sup:3},{stab:6},'','stab'],
 ['d3','삼국 동맹','d1',60,{pow:3},{rel:{GER:20,ITA:20,USA:-20}},'','war'],['d4','일소 중립 조약','d1',50,{},{rel:{SOV:30}},'','lib'],['d5','남진론','d2',60,{atk:3},{rel:{NET:-20,UKG:-10}},'d6','aggr'],['d6','북진론','d2',60,{atk:3},{rel:{SOV:-25}},'d5','aggr']]);
focAdd('UKG',[
 ['i4','석탄 증산','i1',50,{},{res:{coal:80}},'','jobs'],['i5','조선소 재가동','i1',60,{prod:3},{fac:['포츠머스','port']},'','aid'],['i6','식량 자급 운동','i2',50,{},{res:{wheat:60}},'','food'],['i7','과학 자문 위원회','i3',60,{},{rp:6},'','win'],['i8','암호 해독 학교','i7',60,{def:2,atk:2},{},'','betray'],
 ['m5','방공 사령부','m2',60,{def:3},{tech:'aadoc'},'','stale'],['m6','전투기 증산','m2',60,{},{unit:['air','신편 전투기 군단 2']},'','win'],['m7','호위 함대','m1',60,{def:2},{rp:2},'','aid'],['m8','기갑 사단','m4',70,{atk:3},{unit:['arm','신편 기갑군단'],tech:'engine'},'','aggr'],['m9','국토방위대','m4',50,{def:3},{un:'homeguard'},'','war'],['m10','지중해 함대','m1',60,{},{rel:{EGY:15,GRE:10}},'','aid'],
 ['s1','거국 내각','a',50,{sup:4},{stab:5},'','stab'],['s2','제국 회의','s1',50,{},{rel:{CAN:15,AUS:15,NZL:15,SAF:15}},'','lib'],['s3','인도 통치법','s2',60,{},{stab:3,money:120},'','money'],
 ['d5','터키와의 우호','d2',50,{},{rel:{TUR:25}},'','lib'],['d6','이탈리아 견제','d2',50,{},{rel:{ITA:-15,GRE:15,YUG:10}},'','war'],['d7','뮌헨의 평화','d1',50,{sup:5,pow:-2},{rel:{GER:15,CZE:-25}},'','betray']]);
focAdd('FRA',[
 ['i4','40시간 노동제','i1',50,{sup:3,prod:-2},{},'','lib'],['i5','프랑스 은행 개혁','i2',50,{},{money:180},'','money'],['i6','항공 산업 국유화','i3',60,{},{fac:['파리','factory'],rp:2},'','jobs'],['i7','북부 철강','i3',60,{prod:3},{res:{iron:50,coal:40}},'','jobs'],
 ['m5','알프스 방어선','m1',60,{def:3},{tech:'mountain'},'','frost'],['m6','요새 포병','m1',60,{def:2},{tech:'fieldart'},'','stale'],['m7','기병의 기계화','m2',60,{atk:2},{unit:['arm','신편 경기계화 군단']},'','aggr'],['m8','전차 집중 운용','m2',70,{atk:3},{rp:3},'','aggr'],['m9','전투기 구매','m3',50,{},{rel:{USA:10},unit:['air','신편 전투 비행단']},'','win'],['m10','외인부대 확대','m4',50,{},{unit:['inf','외인 군단']},'','war'],
 ['n1','해군 계획','a',60,{},{fac:['마르세유','port'],tech:'capital'},'','aid'],['n2','지중해 제해권','n1',60,{pow:2},{rel:{ITA:-10}},'','aid'],
 ['s1','인민 전선','a',50,{sup:5},{stab:-3},'s2','lib'],['s2','국민 연합','a',50,{},{stab:6},'s1','stab'],
 ['d4','벨기에와의 방위 협력','d3',50,{def:2},{rel:{BEL:25}},'','lib'],['d5','폴란드 보장','d3',50,{},{rel:{POL:25,GER:-15}},'','conq'],['d6','스페인 불개입','d1',50,{sup:2},{rel:{SPA:-10,UKG:10}},'','stab']]);
focAdd('SOV',[
 ['i5','마그니토고르스크','i1',60,{prod:3},{res:{iron:60}},'','jobs'],['i6','시베리아 철도 복선화','i1',60,{},{tech:'logistics'},'','aid'],['i7','트랙터 공장','i2',60,{},{fac:['스탈린그라드','factory']},'','jobs'],['i8','전력화 계획','a',60,{prod:4},{},'','win'],['i9','제3차 5개년 계획','i3',80,{prod:6},{fac:['모스크바','arms']},'','jobs'],
 ['m5','포병은 전쟁의 신','m1',60,{atk:3},{tech:'fieldart'},'','aggr'],['m6','공수 부대','m1',60,{atk:2},{rp:2},'','win'],['m7','붉은 공군','m1',70,{},{unit:['air','신편 항공군'],fac:['모스크바','airfield']},'','win'],['m8','신형 전차 설계','m4',70,{atk:3},{rp:4},'','aggr'],['t34','T-34','m8',70,{},{un:'t34'},'','aggr'],['m9','스탈린 선','m1',70,{def:5},{fac:['민스크','fort']},'','stale'],['m10','극동군 증강','m1',60,{},{unit:['inf','신편 극동군']},'','war'],
 ['n1','대양 함대 계획','a',70,{},{fac:['레닌그라드','port'],tech:'subwar'},'','aid'],
 ['s1','스탈린 헌법','a',50,{sup:5},{stab:4},'','lib'],['s2','내무 인민 위원부','s1',50,{sup:3},{stab:6},'','betray'],
 ['d4','몽골 상호 원조','d1',40,{},{rel:{MON:30,JAP:-10}},'','lib'],['d5','중국 지원','d1',50,{},{rel:{CHI:30,JAP:-15}},'','aid'],['d6','발트 요구','d2',60,{},{rel:{EST:-25,LAT:-25,LIT:-25}},'','aggr'],['d7','핀란드 요구','d2',60,{atk:2},{rel:{FIN:-30}},'','aggr']]);
focAdd('USA',[
 ['i4','농업 조정법','i1',50,{},{res:{wheat:80},sup:2},'','food'],['i5','사회 보장법','a',50,{sup:5},{},'','lib'],['i6','후버 댐','i2',60,{prod:3},{},'','jobs'],['i7','합성 고무 계획','i3',60,{},{res:{rubber:60}},'','oil'],['i8','리버티선','i3',60,{prod:3},{fac:['노퍽','port']},'','aid'],['i9','과학 연구 개발국','i2',70,{},{rp:8},'','win'],
 ['m5','항공모함 기동 부대','m1',70,{pow:3},{rp:3},'','aid'],['m6','해병대 확장','m1',60,{atk:2},{unit:['inf','신편 해병 군단']},'','war'],['m7','전략 폭격 교리','m2',70,{atk:3},{rp:3},'','win'],['m8','전투기 증산','m2',60,{},{unit:['air','신편 전투 항공군']},'','win'],['m9','루이지애나 기동 훈련','m3',60,{pow:3},{},'','stale'],['m10','제2군 편성','m3',60,{},{unit:['inf','신편 제2군']},'','war'],
 ['s1','노변 담화','a',40,{sup:4},{},'','lib'],['s2','네 가지 자유','s1',50,{sup:4},{rel:{UKG:10}},'','lib'],
 ['d4','대일 금수','d2',50,{},{rel:{JAP:-30,CHI:15}},'','betray'],['d5','구축함-기지 교환','d2',50,{},{rel:{UKG:20},money:100},'','aid'],['d6','범미 회의','d3',50,{},{rel:{CHL:15,COL:15,PER:15}},'','lib'],['d7','필리핀 자치','d3',50,{},{stab:3,money:80},'','conq']]);
focAdd('CHI',[
 ['i4','철도 부설','i1',60,{prod:3},{money:80},'','jobs'],['i5','농촌 재건','i1',50,{},{res:{wheat:70},stab:3},'','food'],['i6','병공창 통합','i2',60,{},{fac:['충칭','arms']},'','jobs'],['i7','버마 로드','d2',70,{prod:3},{res:{oil:40,parts:30}},'','aid'],
 ['m5','중앙군 정비','m1',60,{pow:3},{unit:['inf','신편 중앙군']},'','war'],['m6','지방 군벌 편입','m1',60,{},{unit:['inf','편입 군벌군'],stab:-3},'','conq'],['m7','공군 창설','m2',70,{},{unit:['air','신편 항공대'],fac:['난징','airfield']},'','win'],['m8','초토 작전','m3',60,{def:4,prod:-3},{},'','betray'],['m9','적후 근거지','m4',60,{def:3},{sup:3},'','lib'],['m10','대도대','m3',50,{atk:3},{},'','aggr'],
 ['s1','신생활 운동','',50,{sup:4},{stab:4},'','lib'],['s2','삼민주의 청년단','s1',50,{sup:3},{rp:2},'','lib'],['s3','전시 수도','s1',60,{def:3},{stab:4},'','stale'],
 ['d3','독일 군사 고문단','m1',50,{pow:2},{rel:{GER:20}},'d1','aid'],['d4','영국의 차관','d2',50,{},{rel:{UKG:20},money:150},'','money'],['d5','비호대','d2',60,{},{unit:['air','미국 의용 비행대'],rel:{USA:10}},'','win']]);
focAdd('POL',[
 ['i3','국영 항공 공장','i1',60,{},{fac:['바르샤바','factory'],rp:2},'','jobs'],['i4','철도 간선','i1',50,{prod:3},{},'','aid'],['i5','농지 개혁','a',50,{sup:4},{res:{wheat:50}},'','food'],['i6','슐레지엔 탄광','i1',50,{},{res:{coal:70}},'','jobs'],
 ['m4','대전차 소총','m1',50,{def:3},{tech:'atweap'},'','stale'],['m5','공군 근대화','m1',60,{},{unit:['air','신편 폭격 여단']},'','win'],['m6','국민 방위대','m1',50,{},{unit:['inf','국민 방위군']},'','war'],['m7','장갑 열차','m3',50,{def:2},{},'','aid'],['m8','암호국','m1',60,{def:2,atk:2},{rp:3},'','betray'],
 ['s1','국민 통합 진영','a',50,{},{stab:6},'','stab'],['s2','해양 식민 연맹','s1',50,{sup:3},{money:60},'','conq'],
 ['d4','자올지에 요구','d1',50,{},{rel:{CZE:-25,GER:10}},'','aggr'],['d5','루마니아 동맹','d3',50,{},{rel:{ROM:20}},'','lib'],['d6','리투아니아 최후통첩','d3',50,{},{rel:{LIT:-20}},'','aggr']]);
focAdd('SPA',[
 ['i3','산업 집산화','i2',60,{prod:4,sup:-2},{},'','jobs'],['i4','금 준비 반출','a',40,{},{money:300,rel:{SOV:10}},'','money'],['i5','식량 배급','i1',50,{},{res:{wheat:40},stab:3},'','food'],
 ['m4','정치 위원','m1',50,{pow:3},{stab:3},'','stab'],['m5','공화국 공군','m1',60,{},{unit:['air','공화국 비행단']},'','win'],['m6','에브로 방어선','m3',60,{def:4},{},'','stale'],['m7','유격대','m1',50,{atk:2},{},'','betray'],['m8','북부군','m1',60,{},{unit:['inf','북부군']},'','war'],
 ['s1','자치 헌장','a',50,{sup:4},{stab:-2},'','lib'],['s2','무정부주의자와의 타협','s1',50,{sup:3},{stab:-3,unit:['inf','민병 종대']},'s3','lib'],['s3','중앙 집권','s1',50,{pow:3},{stab:5},'s2','stab'],
 ['d3','멕시코의 지원','a',40,{},{rel:{MEX:25},res:{barrel:20}},'','aid'],['d4','불개입 위원회 항의','d2',50,{},{rel:{UKG:10,FRA:10}},'','lib']]);
focAdd('NSP',[
 ['m4','톨레도 구출','a',40,{},{sup:5},'','win'],['m5','외인부대','m1',40,{atk:3},{unit:['inf','외인부대']},'','war'],['m6','나바라 여단','m2',50,{},{unit:['inf','나바라 군단']},'','war'],['m7','마드리드 포위','m3',60,{atk:3},{},'','aggr'],['m8','해상 봉쇄','m2',50,{},{rel:{UKG:-5}},'','aid'],
 ['i2','광산 수출','i1',50,{},{money:150,rel:{GER:10}},'','money'],['i3','밀 공출','i1',50,{},{res:{wheat:60}},'','food'],
 ['s1','통합 팔랑헤','a',50,{sup:4},{stab:5},'','stab'],['s2','교회의 지지','s1',40,{sup:4},{},'','lib'],
 ['d3','포르투갈의 협력','a',40,{},{rel:{POR:30}},'','lib'],['d4','독일 광산 협정','d1',50,{},{rel:{GER:15},res:{parts:30}},'','money']]);
focAdd('_',[
 ['i4','광산 개발','i1',60,{},{res:{iron:40,coal:40}},'','jobs'],['i5','철도 부설','i3',60,{prod:3},{},'','aid'],['i6','교육 확대','a',60,{},{rp:4},'','win'],['i7','국영 은행','i3',50,{},{money:150},'','money'],
 ['m4','사관학교','m1',60,{pow:2},{rp:2},'','stab'],['m5','포병 정비','m1',60,{atk:2},{tech:'howitzer'},'','aggr'],['m6','산악 수비대','m3',50,{def:2},{},'','frost'],['m7','공군 창설','m1',70,{},{unit:['air','신편 비행대']},'','win'],
 ['s1','국민 통합','a',50,{sup:4},{stab:3},'','lib'],['s2','토지 개혁','s1',50,{sup:3},{res:{wheat:40}},'','food'],
 ['d3','이웃과의 화해','d1',50,{},{stab:3,money:60},'','lib'],['d4','무기 도입','d2',50,{pow:2},{res:{barrel:20}},'','aid']]);

// 봇 나라도 중점을 밟는다: 고를 수 있는 것 가운데 하나를 골라 기한이 차면 효과를 받는다(전투 보정, 군단, 시설, 다른 나라와의 관계)
// 모든 나라: 군사 중점 아래에 '훈련 실시'
for(const c in FOCUS){const T=FOCUS[c].tree,m=T.find(f=>f.id==='m1')||T.find(f=>/^m\d/.test(f.id));if(m&&!T.some(f=>f.id==='trn'))T.push({id:'trn',n:'훈련 실시',req:[m.id],t:60,fx:{xp:10},now:{},ex:[],ic:'war'})}
// 모든 나라: 대전쟁에서 핵무기 생산까지 이어지는 줄기
for(const c in FOCUS){const T=FOCUS[c].tree;if(T.some(f=>f.id==='w1'))continue;const top=(T.find(f=>!f.req.length)||{}).id||'';[['w1','대전쟁',top,{atk:1,def:1,supd:3},{},'war'],['w2','무기제조업','w1',{eff:5,prod:3},{},'jobs'],['w3','전시체제','w2',{armsp:8},{},'war'],['w4','신무기','w3',{gunp:10},{},'aggr'],['w5','과학 발전','w4',{rsch:10},{},'doc'],['w6','원자지식','w5',{},{open:'nuke1'},'doc'],['w7','고급원자지식','w6',{},{open:'nuke2'},'doc'],['w8','핵실험','w7',{},{open:'nuke3'},'aggr'],['w9','핵무기 생산','w8',{},{open:'nuke4'},'war']].forEach(r=>T.push({id:r[0],n:r[1],req:r[2]?[r[2]]:[],t:70,fx:r[3],now:r[4],ex:[],ic:r[5]}))}
for(const c in FOCUS)for(const f of FOCUS[c].tree)f.t=(f.t||70)*TSC; // 중점 일수도 날짜 배율만큼
// 봇이 역사의 때에 맞춰 밟는 중점(시작하는 날). 그날 전에는 고르지 않고, 그날이 지나면 그것과 그 선행 중점을 먼저 고른다
const FAT={GER:{a:0,d0:0,d1:350,d8:1026,d9:1228,d10:1784,m1:300,s5:900,mb1:1500,mb2:420},ITA:{a:0,d4:175,d5:1457}};
function botFocus(t){const W=WD;if(!W.bf)W.bf={};for(let n=1;n<RN;n++){if(n===PID||MP.hum[n]||!GOV.cnt[n]||NAT[n-1].c==='REB')continue;const T=FOCUS[NAT[n-1].c]||FOCUS._;if(!T)continue;
    const S=W.bf[n]||(W.bf[n]={done:{},cur:null,F:{...STF0}});
    if(S.cur){S.cur.left-=t*TSC;if(S.cur.left>0)continue;const N=T.tree.find(x=>x.id===S.cur.id);S.cur=null;if(!N)continue;S.done[N.id]=1;for(const k in N.fx||{})if(k in S.F)S.F[k]+=N.fx[k];const w=N.now||{};
      for(const c in w.rel||{}){const m=NID[c];if(m&&m!==n){if(m===PID){const D=GOV.dip[n];if(D)D.rel=clamp(D.rel+w.rel[c],-100,100)}else W.rel[n*RN+m]=W.rel[m*RN+n]=clamp((W.rel[n*RN+m]||0)+w.rel[c],-100,100)}}
      if(w.ev&&typeof evFire==='function')evFire(w.ev);
      const ct=(w.fac&&cities.find(x=>x.name===w.fac[0]&&x.nat===n))||cities.find(x=>x.nat===n&&own[x.k]===n);
      if(w.fac&&ct&&ct.fac.length<SLOTS[ct.lvl])ct.fac.push({t:w.fac[1]});
      if(w.unit&&ct&&w.unit[0]!=='nav'){const u=addUnit([NAT[n-1].c,w.unit[0],natName(n)+' '+w.unit[1],LON(ct.x),LAT(ct.y),null]);u.x=u.bx=ct.x;u.y=u.by=ct.y;u.side=rel(PID,n)<0?-1:0}
      continue}
    const A=T.tree.filter(N=>!S.done[N.id]&&(N.req||[]).every(r=>S.done[r])&&!(N.ex||[]).some(x=>S.done[x])&&!T.tree.some(M=>(M.ex||[]).includes(N.id)&&S.done[M.id]));if(A.length){const D=FAT[NAT[n-1].c]||{};let N=null;const due=Object.keys(D).filter(k=>!S.done[k]&&tDays>=D[k]).sort((a,b)=>D[a]-D[b]);
      for(const k of due){const up=id=>{const M=T.tree.find(x=>x.id===id);if(!M||S.done[id])return null;if(A.includes(M))return M;for(const r of M.req||[]){const z=up(r);if(z)return z}return null};N=up(k);if(N)break}
      if(!N){const B=A.filter(M=>!(D[M.id]>tDays));if(B.length)N=B[Math.floor(Math.random()*B.length)]}if(N)S.cur={id:N.id,left:N.t||70}}}}
