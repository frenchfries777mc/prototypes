/* ───── 내정과 외교 ─────
   내정: 세율·복지·치안을 손잡이로 정하고, 그 결과로 정권 지지율과 안정도가 움직인다.
         지지율이 바닥에 오래 머물면 정권이 무너지고 나라가 둘로 갈라져 내전이 난다.
   외교: 나라마다 관계 수치가 있고, 외교 노력을 들이면 오른다. 관계가 되면 무역·불가침·동맹을 맺을 수 있다. */
let GOV=null,govDrag=false,govV=0,govSel=0;
const G_IMPORT=['oil','rubber','iron','coal','alu','wheat','meat','copper','wood','steel','parts','powder'],G_AMT=[1.2,.7,.4,.2];
const TP={wheat:1,meat:1.5,wood:1,coal:1.4,iron:1.8,copper:2.4,oil:2.5,rubber:3,alu:3.4,powder:2.8,parts:3.8,steel:5.5}; // 무역 기준값(한 단위당 돈)
const PROD={oil:'USA SOV ROM VEN IRN IRQ MEX SAU',rubber:'UKG NET FRA SIA BRA LIB',iron:'SWE FRA SOV USA SPA NOR',coal:'UKG GER POL USA SOV BEL',alu:'FRA HUN YUG USA CAN ITA',wheat:'ARG USA CAN AUS ROM SOV HUN',
 meat:'ARG URU BRA AUS NZL USA',copper:'CHL USA CAN YUG SAF PER',wood:'SWE FIN CAN SOV NOR',steel:'USA GER UKG SOV FRA',parts:'USA GER UKG SWE SWI',powder:'USA UKG GER FRA SWE'}; // 주산지: 들이는 양 1.5배
const isProd=(k,n)=>!!PROD[k]&&PROD[k].split(' ').includes(NAT[n-1].c);
const tAmt=(n,k)=>G_AMT[NAT[n-1].r||0]*(isProd(k,n)?1.5:1),xAmt=n=>G_AMT[NAT[n-1].r||0];
/* ───── 1939년 9월의 국제 관계 ─────
   진영 비중 [추축, 연합, 소련, 미주]과 진영끼리의 호오로 기본값을 내고, 국경 분쟁·전통적 우호는 짝마다 따로 정한다 */
const BLOC={GER:[1],ITA:[1],JAP:[1],SLO:[.8],MAN:[.9],HUN:[.5],BUL:[.3],SPA:[.5],
 UKG:[0,1],FRA:[0,1],POL:[0,1],CAN:[0,.9,0,.3],AUS:[0,.9],NZL:[0,.9],SAF:[0,.8],NET:[0,.3],BEL:[0,.3],LUX:[0,.3],ROM:[0,.2],GRE:[0,.2],TUR:[0,.2],POR:[0,.3],EGY:[0,.4],IRQ:[0,.4],YUG:[0,.15],NOR:[0,.15],DEN:[0,.1],
 SOV:[0,0,1],MON:[0,0,.9],
 USA:[0,0,0,1],MEX:[0,0,0,.5],CUB:[0,0,0,.7],PAN:[0,0,0,.7],GUA:[0,0,0,.6],HON:[0,0,0,.6],ELS:[0,0,0,.6],NIC:[0,0,0,.6],COS:[0,0,0,.6],DOM:[0,0,0,.6],HAI:[0,0,0,.6],BRA:[0,0,0,.6],ARG:[0,0,0,.3],CHL:[0,0,0,.5],PER:[0,0,0,.5],COL:[0,0,0,.6],VEN:[0,0,0,.6],ECU:[0,0,0,.5],BOL:[0,0,0,.5],PAR:[0,0,0,.5],URU:[0,0,0,.6],LIB:[0,0,0,.4],
 CHI:[0,.3,.2,.3],SWE:[0,.1],FIN:[0,.1],EST:[0,.1],LAT:[0,.1],LIT:[0,.1],ICE:[0,.15],SWI:[0,.1],IRE:[0,0,0,.2],SIA:[.15],IRN:[.1],SAU:[0,.15],OMA:[0,.3],NEP:[0,.3],BHU:[0,.15],AFG:[0,.05],YEM:[.1]};
const BH=[[45,-35,-30,-15],[-35,50,-15,15],[-30,-15,60,-10],[-15,15,-10,30]];
const RPAIR={};('GER ITA 82,GER JAP 45,GER HUN 38,GER BUL 28,GER ROM 22,GER FIN 22,GER SPA 32,GER SOV 32,GER USA -30,GER TUR 8,GER SWE 10,GER YUG -5,GER GRE -8,GER NET -10,GER BEL -12,GER DEN 5,GER NOR -8,GER SWI 0,GER SLO 80,GER MAN 30,GER LIT -20,GER EST 12,GER LAT 12,GER POR 10,GER IRN 15,GER AFG 12,GER IRQ -10,GER ARG 15,GER CHI 5,GER SIA 10,GER UKG -60,GER FRA -60,GER POL -90,GER CAN -40,GER AUS -40,GER NZL -40,GER SAF -30,GER LUX -20,'+
 'ITA JAP 35,ITA SPA 45,ITA HUN 40,ITA GRE -25,ITA YUG 5,ITA TUR -20,ITA FRA -35,ITA UKG -25,ITA SOV -30,ITA BUL 20,ITA ROM 10,ITA EGY -20,ITA USA -10,ITA POR 20,ITA ARG 25,ITA SLO 30,ITA POL 10,'+
 'JAP USA -35,JAP UKG -30,JAP SOV -45,JAP CHI -90,JAP MAN 85,JAP SIA 25,JAP MON -40,JAP NET -15,JAP FRA -15,JAP AUS -25,JAP NZL -20,JAP SPA 20,JAP CAN -15,'+
 'SOV FIN -35,SOV POL -50,SOV EST -25,SOV LAT -25,SOV LIT -10,SOV ROM -30,SOV MON 85,SOV CHI 25,SOV TUR 10,SOV IRN -5,SOV AFG 5,SOV UKG -15,SOV FRA -15,SOV USA -5,SOV SPA -60,SOV HUN -30,SOV BUL 10,SOV YUG -10,SOV SWI -30,SOV POR -40,SOV TIB -10,SOV MAN -45,SOV SWE -5,SOV NOR -5,SOV SLO -20,'+
 'UKG FRA 85,UKG POL 80,UKG USA 45,UKG POR 70,UKG CAN 85,UKG AUS 85,UKG NZL 85,UKG SAF 75,UKG IRE -15,UKG EGY 30,UKG IRQ 30,UKG SAU 25,UKG IRN 0,UKG AFG 10,UKG NEP 40,UKG BHU 20,UKG TIB 15,UKG OMA 40,UKG YEM -10,UKG TUR 35,UKG GRE 30,UKG ROM 20,UKG YUG 15,UKG NET 40,UKG BEL 40,UKG LUX 30,UKG NOR 35,UKG DEN 25,UKG SWE 20,UKG ICE 25,UKG SIA 10,UKG CHI 20,UKG ARG 25,UKG BRA 15,UKG SPA -10,UKG HUN -10,UKG BUL -5,UKG FIN 25,UKG EST 15,UKG LAT 15,UKG LIT 10,UKG SWI 20,UKG LIB 15,'+
 'FRA POL 80,FRA ROM 30,FRA YUG 25,FRA BEL 40,FRA NET 30,FRA LUX 40,FRA SPA -15,FRA TUR 30,FRA SIA -25,FRA CHI 15,FRA USA 30,FRA SWI 25,FRA GRE 20,FRA CAN 50,FRA AUS 40,FRA NZL 40,FRA SAF 30,'+
 'USA CAN 60,USA MEX 25,USA CUB 50,USA PAN 50,USA LIB 40,USA BRA 40,USA ARG -5,USA CHI 30,USA IRE 30,USA GUA 35,USA HON 35,USA ELS 35,USA NIC 35,USA COS 35,USA DOM 35,USA HAI 35,USA VEN 30,USA COL 30,USA ECU 20,USA PER 20,USA CHL 20,USA BOL 10,USA PAR 15,USA URU 25,USA SAU 15,USA NET 20,USA NOR 30,USA SWE 25,USA AUS 30,USA NZL 30,USA POL 20,USA FIN 30,'+
 'EST LAT 45,LAT LIT 40,EST LIT 35,LIT POL -40,FIN EST 40,FIN SWE 50,SWE NOR 45,NOR DEN 40,DEN SWE 45,DEN ICE 50,ICE NOR 30,FIN NOR 30,FIN DEN 30,POL EST 15,POL LAT 20,'+
 'HUN ROM -50,HUN YUG -20,HUN SLO -30,HUN POL 40,BUL ROM -30,BUL GRE -25,BUL YUG -10,BUL TUR -5,ROM POL 40,ROM YUG 35,ROM GRE 30,ROM TUR 30,YUG GRE 35,YUG TUR 25,GRE TUR 35,SLO POL -60,SPA POR 40,NET BEL 40,NET LUX 40,BEL LUX 50,'+
 'TUR IRN 30,TUR IRQ 25,TUR AFG 30,IRN IRQ 20,IRN AFG 25,IRQ AFG 20,SAU IRQ 10,SAU YEM -20,SAU EGY 15,EGY IRQ 20,OMA SAU -10,IRN SAU 5,CHI MAN -60,CHI TIB -30,CHI MON -30,NEP TIB 10,NEP BHU 15,'+
 'BOL PAR -35,PER ECU -35,PER COL -10,CHL PER -10,CHL BOL -15,ARG BRA 10,ARG CHL 20,ARG URU 30,BRA URU 25,ARG PAR 25,BRA PAR 15,HAI DOM -45,NIC HON -15,GUA HON 10,ELS HON -10,COS NIC -10,VEN COL 15,MEX GUA -10,CUB DOM 10,'+
 'CAN AUS 70,CAN NZL 70,AUS NZL 80,SAF CAN 60,SAF AUS 60,SAF NZL 60,IRE CAN 10,IRE AUS 10').split(',').forEach(s=>{const [a,b,v]=s.split(' ');RPAIR[a+b]=RPAIR[b+a]=+v});
/* 1935년 1월의 사정: 독일과 이탈리아는 아직 서먹하고(오스트리아 문제), 서방은 독일에 덜 적대적이다 */
const R35={};('GER ITA 5,GER SOV -40,GER UKG -15,GER FRA -40,GER POL 10,GER AUT -25,GER CZE -45,GER JAP 20,GER USA -10,ITA AUT 45,ITA ALB 50,ITA ETH -70,ITA FRA 5,ITA UKG 5,ITA HUN 40,FRA CZE 75,FRA SOV 20,SOV CZE 30,UKG FRA 60,UKG POL 25,UKG ETH 20,FRA POL 55,CZE POL -25,CZE HUN -50,CZE ROM 60,CZE YUG 60,AUT HUN 40,AUT CZE -10,JAP CHI -70,SPA NSP -100,GER NSP 60,ITA NSP 65,SOV NSP -70,SOV SPA 20,GER SPA -10,ITA SPA -10').split(',').forEach(t=>{const [a,b,v]=t.split(' ');R35[a+b]=R35[b+a]=+v});
function relB(a,b){if(R35[a+b]!==undefined)return R35[a+b];const k=RPAIR[a+b];if(k!==undefined)return k;const A=BLOC[a],B=BLOC[b];if(!A||!B)return 0;let v=0;for(let i=0;i<A.length;i++)for(let j=0;j<B.length;j++)v+=(A[i]||0)*(B[j]||0)*BH[i][j];return Math.round(clamp(v,-90,90))}
// 시작할 때 맺어져 있는 조약: [나라, 나라, 이름, 표시] 표시: 1 불가침, 4 통행, 8 우방(아직 참전하지 않은 동맹)
const PACT39=[['GER','ITA','강철 조약',13],['GER','SOV','독소 불가침 조약',1],['GER','DEN','독일-덴마크 불가침 조약',1],['GER','EST','독일-에스토니아 불가침 조약',1],['GER','LAT','독일-라트비아 불가침 조약',1],
 ['SOV','MON','소몽 상호원조 의정서',13],['SOV','CHI','중소 불가침 조약',1],['UKG','POR','영국-포르투갈 동맹',9],['SPA','POR','이베리아 조약',1],['ITA','YUG','베오그라드 협정',1],['POL','ROM','폴란드-루마니아 동맹',9]];
for(const [a,b] of [['YUG','GRE'],['YUG','ROM'],['YUG','TUR'],['GRE','ROM'],['GRE','TUR'],['ROM','TUR']])PACT39.push([a,b,'발칸 협상',1]);
for(const [a,b] of [['TUR','IRN'],['TUR','IRQ'],['TUR','AFG'],['IRN','IRQ'],['IRN','AFG'],['IRQ','AFG']])PACT39.push([a,b,'사드아바드 조약',1]);
for(const [a,b] of [['EST','LAT'],['EST','LIT'],['LAT','LIT']])PACT39.push([a,b,'발트 협상',1]);
/* ───── 봇 나라끼리의 외교 ─────
   WD.rel: 두 나라 사이 관계(−100~100), WD.f: 조약 표시(1 불가침, 2 무역, 4 통행, 8 우방), WD.war: 봇이 시작한 전쟁의 시작일, WD.mk: 국제 시장 시세 */
const jo=(w,a,b)=>{const c=w.charCodeAt(w.length-1)-0xAC00;return w+(c<0||c>11171?a+'('+b+')':c%28?a:b)}; // 받침에 맞는 조사
// 자원 부족: 봇 나라도 석유·고무를 도시와 무역으로 얻고 부대가 써 버린다. 바닥나면 기계화·항공 부대가 약해진다
let BST={},BSH={};const shortOf=(n,k)=>n===PID?!!(ECO&&ECO.short[k]):!!(BSH[n]&&BSH[n][k]);
function botRes(t){const P={};const g=(n)=>P[n]||(P[n]={po:0,pr:0,uo:0,ur:0});
  for(const c of cities){if(!c.nat||c.nat===PID)continue;const M=NRES[c.on?NAT[c.on-1].c:'_']||NRES._,m=k=>M[k]===undefined?1:M[k],q=g(c.nat);q.po+=c.lvl*.02*m('oil')+(c.sp&&c.sp.oil||0)*.1;q.pr+=c.lvl*.006*m('rubber')+(c.sp&&c.sp.rubber||0)*.1}
  for(const u of units){if(u.dead||u.nat===PID)continue;const K=KD(u),s=u.size||1,q=g(u.nat);if(K.cls==='mech'){q.uo+=.05*s;q.ur+=.008*s}else if(K.cls==='air'){q.uo+=.07*s;q.ur+=.008*s}else if(K.cls==='nav')q.uo+=.07*s}
  for(const k in P){const n=+k;if(!NAT[n-1])continue;const q=P[n];for(let m=1;m<RN;m++)if(m!==n&&wF(n,m)&2){q.po+=isProd('oil',m)?.6:.1;q.pr+=isProd('rubber',m)?.4:.05}
    const M=NRES[NAT[n-1].c]||NRES._,S=BST[n]||(BST[n]={oil:Math.round(60*clamp(.4+.6*(M.oil===undefined?1:M.oil),.4,1.8)),rubber:8});
    S.oil=clamp(S.oil+(q.po-q.uo)*t,0,400);S.rubber=clamp(S.rubber+(q.pr-q.ur)*t,0,200);const was=BSH[n]||{};BSH[n]={oil:S.oil<=0,rubber:S.rubber<=0};
    if(BSH[n].oil&&!was.oil&&MAJ.includes(NAT[n-1].c))wNews(jo(natName(n),'이','가')+' 석유 부족에 시달림',0)}}
// 해상 봉쇄: 바다 건너 상대와의 무역은 적 함대가 많을수록 줄어든다
function blockade(n){if(!warN[PID])return 0;const a=KEY[PID]&&KEY[PID][0],b=KEY[n]&&KEY[n][0];if(!a||!b||!landComp||landComp[a.k]===landComp[b.k])return 0;
  let e=0;for(const u of units)if(!u.dead&&u.type==='nav'&&rel(PID,u.nat)<0)e+=u.size||1;return Math.min(.6,e*.08)}
let WD=null;const MAJ='GER ITA JAP UKG FRA SOV USA CHI';
function wdInit(){BST={};BSH={};WD={rel:new Float32Array(RN*RN),base:new Float32Array(RN*RN),f:new Uint8Array(RN*RN),pn:{},acc:0,war:{},mk:{},news:[]};
  for(let a=1;a<RN;a++)for(let b=a+1;b<RN;b++){const v=relB(NAT[a-1].c,NAT[b-1].c),r=rel(a,b);WD.base[a*RN+b]=WD.base[b*RN+a]=v;WD.rel[a*RN+b]=WD.rel[b*RN+a]=r<0?-100:r>0?Math.max(v,75):v}
  for(const [x,y,nm,fl] of PACT39){const a=NID[x],b=NID[y];if(!a||!b||/강철|독소|독일-|사드아바드/.test(nm))continue; // 1935년에는 아직 없는 조약
   WD.f[a*RN+b]=WD.f[b*RN+a]=fl;WD.pn[a*RN+b]=WD.pn[b*RN+a]=nm}
  for(let a=1;a<RN;a++)for(let b=a+1;b<RN;b++)if(WD.rel[a*RN+b]>=25&&rel(a,b)===0&&(a+b)%3===0)WD.f[a*RN+b]=WD.f[b*RN+a]=WD.f[a*RN+b]|2} // 사이가 좋은 나라끼리는 일부 무역 중으로 시작
const gvOf=n=>n===PID?GOV:(MP.ctx[n]&&MP.ctx[n].GOV)||null; // 그 나라를 사람이 맡고 있으면 그 사람의 정부 장부
const wRel=(a,b)=>{const A=gvOf(a),B=gvOf(b);return A&&A.dip[b]?A.dip[b].rel:B&&B.dip[a]?B.dip[a].rel:WD?WD.rel[a*RN+b]:0};
const wF=(a,b)=>{const A=gvOf(a),B=gvOf(b);if(A||B){const D=A?A.dip[b]:B.dip[a];return D?(D.nap?1:0)|(D.trade?2:0)|(D.acc?4:0)|(D.pact?8:0):0}return WD?WD.f[a*RN+b]:0};
function wTrades(n){if(!WD)return 0;let c=0;for(let m=1;m<RN;m++)if(m!==n&&wF(n,m)&2)c++;return c}
function wNews(t,big,bad){WD.news.unshift({d:Math.floor(tDays),t});if(WD.news.length>30)WD.news.length=30;if(big)log(t,bad,big>1)}
function natBorder(a,b){for(let k=GW;k<NC-GW;k++){if(own[k]!==a)continue;if(own[k-1]===b||own[k+1]===b||own[k-GW]===b||own[k+GW]===b)return true}return false}
// 교전국 지원: 장비(받는 나라 전투력 +20%, 한 번에 30일·최대 180일)와 의용군(받는 나라의 군단 하나, 나라마다 셋까지)
// 의용군: 내 군단 하나를 싸우고 있는 나라에 넘긴다(나라마다 셋까지). 그 나라의 가장 가까운 도시로 옮겨 가 그 나라 군단이 된다
function volTo(u){if(!u||u.nat!==PID||u.dead)return [];const L=[];for(let n=1;n<RN;n++)if(n!==PID&&warN[n]&&natCnt[n]&&rel(PID,n)>=0&&((WD.vol||{})[PID*RN+n]||0)<3&&cities.some(c=>c.nat===n))L.push(n);
  const d=n=>{let b=1e9;for(const c of cities)if(c.nat===n){const q=Math.hypot(c.x-u.x,c.y-u.y);if(q<b)b=q}return b};return L.sort((a,b)=>d(a)-d(b)).slice(0,6)}
function volSend(id,n){const u=units[id];if(!u||!isG(u)||u.sea||!volTo(u).includes(n))return;let c=null,bd=1e9;for(const ct of cities)if(ct.nat===n){const q=Math.hypot(ct.x-u.x,ct.y-u.y);if(q<bd){bd=q;c=ct}}if(!c)return;
  if(!WD.vol)WD.vol={};WD.vol[PID*RN+n]=(WD.vol[PID*RN+n]||0)+1;if(u.gen)assign(u.gen,null);const me=PID;
  u.name=NAT[me-1].n+' 의용군 '+u.name;u.nat=n;u.x=u.bx=c.x;u.y=u.by=c.y;u.path=[];u.route=null;u.gar=null;u.auto=false;u.combat=false;u.side=rel(me,n)>0?1:0;
  const D=GOV.dip[n];if(D)D.rel=clamp(D.rel+10,-100,100);for(const m of aidFoes(n))if(GOV.dip[m])GOV.dip[m].rel=clamp(GOV.dip[m].rel-10,-100,100);
  log(u.name+', '+natName(n)+'(으)로 떠남',0,1);wNews(jo(natName(me),'이','가')+' '+natName(n)+'에 의용군 파견',1);govV++;if(typeof updateList==='function')updateList()}
function aidFoes(n){const L=[];for(let m=1;m<RN;m++)if(m!==n&&rel(n,m)<0&&GOV.cnt[m]>0)L.push(m);return L}
function aidDo(a,b,kind,cap){const W=WD;if(!W.aid)W.aid={};if(!W.vol)W.vol={};
  if(kind==='vol'){const key=a*RN+b;if((W.vol[key]||0)>=(cap||3))return false;let c=null,bd=1e9;const A=NAT[a-1];for(const ct of cities)if(ct.nat===b){const d=Math.hypot(ct.x-X(A.lon),ct.y-Y(A.lat));if(d<bd){bd=d;c=ct}}if(!c)return false;
    W.vol[key]=(W.vol[key]||0)+1;const u=addUnit([NAT[b-1].c,'inf',NAT[a-1].n+' 의용군 제'+W.vol[key]+'군',LON(c.x),LAT(c.y),null]);u.x=u.bx=c.x;u.y=u.by=c.y;u.side=b===PID?1:rel(PID,b)<0?-1:0;u.org=70}
  else W.aid[b]=Math.min(180,(W.aid[b]||0)+30);return true}
function botAid(t){const W=WD;if(W.aid)for(const k in W.aid){W.aid[k]-=t*TSC;if(W.aid[k]<=0)delete W.aid[k]}
  for(const ac of MAJ.split(' ')){const a=NID[ac],ia=IDEO0[ac];if(!a||a===PID||MP.hum[a]||!GOV.cnt[a]||!ia||ia==='dem')continue; // 민주주의 나라의 봇은 남의 전쟁에 끼어들지 않는다
    for(let b=1;b<RN;b++){if(b===a||!warN[b]||!GOV.cnt[b]||rel(a,b)<0||NAT[b-1].c==='REB')continue;const ib=IDEO0[NAT[b-1].c],F=aidFoes(b);if(!F.length||F.some(m=>rel(a,m)>0))continue;
      const same=ib===ia,anti=F.some(m=>{const im=IDEO0[NAT[m-1].c];return (ia==='fas'&&im==='com')||(ia==='com'&&im==='fas')});if(!(same||anti)||F.some(m=>IDEO0[NAT[m-1].c]===ia)&&!same)continue;
      const nsp=NAT[b-1].c==='NSP'&&(ac==='GER'||ac==='ITA'); // 독일과 이탈리아는 스페인 국민파를 크게 돕는다
      if(Math.random()<(nsp?.4:.06)*t/5){const v=Math.random()<(nsp?.6:.35)&&aidDo(a,b,'vol',nsp?6:3);if(!v)aidDo(a,b,'eq');wNews(jo(natName(a),'이','가')+' '+natName(b)+'에 '+(v?'의용군 파견':'장비 지원'),b===PID||rel(PID,b)!==0?2:1,rel(PID,b)<0)}}}}
function botWar(a,t){if(MP.hum[a]&&!MP.cmd)return;{const T=RL().truce;if(T&&T[Math.min(a,t)*RN+Math.max(a,t)]>tDays)return}if(vasOf(a))return;if(!MP.cmd&&rlDem(a)&&rlTens()<TENS_WAR)return;if(!rlAggr(t))rlAggOn(a); // 사람이 맡은 나라는 봇이 대신 선전포고하지 않는다. 긴장도 문턱은 봇 민주주의에만 건다
  const al=[a],en=[t];for(let m=1;m<RN;m++){if(m===a||m===t)continue;if(rel(a,m)>0&&rel(t,m)===0){if(!rlStay(m))al.push(m)}else if(rel(t,m)>0&&rel(a,m)===0&&(!rlStay(m,1)||rlBound(m,t)))en.push(m)}
  for(const x of al)for(const y of en)if(rel(x,y)===0)setRel(x,y,-1);tensAdd((rlMaj(a)||rlMaj(t)?12:5));
  WD.war[Math.min(a,t)*RN+Math.max(a,t)]=tDays;govSync();
  const me=al.includes(PID)||en.includes(PID);wNews(jo(natName(a),'이','가')+' '+natName(t)+'에 선전포고'+(en.length>1?' — '+en.slice(1).map(natName).join('·')+' 참전':''),me||MAJ.includes(NAT[a-1].c)||MAJ.includes(NAT[t-1].c)?2:1,me&&en.includes(PID))}
function botJoin(b,a){if(rlDem(b)&&rlTens()<TENS_JOIN)return;tensAdd(4);const en=[];for(let m=1;m<RN;m++)if(m!==b&&rel(a,m)<0&&rel(b,m)===0){setRel(b,m,-1);en.push(m)}setRel(a,b,1);govSync();
  const me=en.includes(PID);wNews(jo(natName(b),'이','가')+' '+natName(a)+' 편으로 참전 — '+en.map(natName).join('·')+'에 선전포고',me||MAJ.includes(NAT[b-1].c)?2:1,me)}
function botPeace(w,l){const sa=[w],sb=[l];for(let m=1;m<RN;m++){if(m===w||m===l)continue;if(rel(w,m)>0&&rel(l,m)<0)sa.push(m);else if(rel(l,m)>0&&rel(w,m)<0)sb.push(m)}
  let g=0;if(typeof PROV!=='undefined'&&PROV&&PRE&&PRE.length===NC){const taken=new Uint8Array(NC),tot=GOV.cnt[l]; // 봇끼리의 강화도 승점만큼 주 단위로 가져간다
    for(const x of sa)if(x!==PID)g+=provTake(x,l,clamp(terrPts(x,sb,sa),x===w?Math.round(tot*.06):0,Math.round(tot*.45)),taken);
    for(let k=0;k<NC;k++){if(taken[k])continue;const o=own[k],pr=PRE[k];if(o&&pr&&o!==pr&&o!==PID&&pr!==PID&&((sa.includes(o)&&sb.includes(pr))||(sb.includes(o)&&sa.includes(pr)))){own[k]=pr;ctl[k]=Math.max(ctl[k],.6)}}
    terrTidy(l,taken);g=0;for(let k=0;k<NC;k++)if(taken[k])g++;for(const x of sa)CAS[x]=0;for(const x of sb)CAS[x]=0;dirtyAll()}
  else g=govShift(l,w,Math.round(GOV.cnt[l]*.15));for(const x of sa)for(const y of sb)if(x!==PID&&y!==PID&&rel(x,y)<0)setRel(x,y,0);
  delete WD.war[Math.min(w,l)*RN+Math.max(w,l)];WD.rel[w*RN+l]=WD.rel[l*RN+w]=-40;govCount();govSync();
  wNews(jo(natName(l),'이','가')+' '+jo(natName(w),'과','와')+' 강화 — 영토 일부를 넘김',MAJ.includes(NAT[w-1].c)||MAJ.includes(NAT[l-1].c)||rel(PID,w)!==0||rel(PID,l)!==0?2:1,0)}
function worldTick(dd){const W=WD;if(!W)return;const sub=MP.as,isP=n=>n===PID||!!MP.hum[n];let t; // sub: 방장 화면에서 다른 사람 나라의 몫만 돌리는 중
  if(sub){GOV.wacc=(GOV.wacc||0)+dd;if(GOV.wacc<5)return;t=GOV.wacc;GOV.wacc=0}else{W.acc+=dd;for(const k in W.mk)W.mk[k]+=(1-W.mk[k])*Math.min(1,.03*dd);if(W.acc<5)return;t=W.acc;W.acc=0}const p=x=>Math.random()<x*t/5;if(!sub){botRes(t);botAid(t);if(typeof botFocus==='function')botFocus(t)}
  const S=new Float64Array(RN);for(const u of units)if(!u.dead&&isG(u))S[u.nat]+=u.size*(u.str/100)*(.5+.5*u.org/100);
  const live=n=>(GOV.cnt[n]>0||natOut[n])&&n!==GOV.reb&&NAT[n-1].c!=='REB';
  for(let a=1;a<RN;a++){if(sub)break;if(isP(a)||!live(a))continue;for(let b=a+1;b<RN;b++){if(isP(b)||!live(b))continue;const i=a*RN+b,j=b*RN+a,r=rel(a,b);let f=W.f[i];
    if(r<0){W.rel[i]=W.rel[j]=-100;W.f[i]=W.f[j]=f&~7;continue}
    let tg=W.base[i],ce=0,fe=0;if(r>0)tg=Math.max(tg,75);
    if(warN[a]||warN[b])for(let m=1;m<RN;m++){const x=rel(a,m),y=rel(b,m);if(x<0&&y<0)ce=1;else if((x<0&&y>0)||(y<0&&x>0))fe=1}
    tg+=(ce?25:0)-(fe?30:0)+(f&2?8:0)+(f&1?5:0);for(const k of ['oil','rubber'])if((BSH[a]&&BSH[a][k]&&isProd(k,b))||(BSH[b]&&BSH[b][k]&&isProd(k,a)))tg+=10; // 모자란 자원의 산지와 가까워지려 한다
    let v=W.rel[i];v=clamp(v+(tg-v)*Math.min(1,.02*t)+(Math.random()-.5)*t*.8,-100,100);W.rel[i]=W.rel[j]=v;
    const big=MAJ.includes(NAT[a-1].c)||MAJ.includes(NAT[b-1].c),nm=jo(natName(a),'과','와')+' '+natName(b);
    if(!(f&2)&&v>=15&&p((BSH[a]&&(BSH[a].oil||BSH[a].rubber))||(BSH[b]&&(BSH[b].oil||BSH[b].rubber))?.1:.05)){f|=2;wNews(nm+' 무역 협정',0)}else if(f&2&&v<-5){f&=~2;wNews(nm+' 무역 중단',0)}
    if(!(f&1)&&r===0&&v>=40&&p(.03)&&natBorder(a,b)){f|=1;W.pn[i]=W.pn[j]='불가침 조약';wNews(nm+' 불가침 조약 체결',big?1:0)}else if(f&1&&v<-10){f&=~13;wNews(nm+' 조약 파기',big?1:0)}
    W.f[i]=W.f[j]=f}}
  // 국경의 병력 집결: 평시에 중립국 국경 2도 안에 내 군단을 셋 넘게 두면 그 나라도 제 군단을 국경으로 옮겨 수를 맞춘다
  {const R=Math.round(2*DEG/CW),thr={},cx={},cy={};for(const u of units){if(u.dead||u.nat!==PID||!isG(u)||u.sea)continue;const k=cellAt(u.x,u.y),ci=k%GW,cj=(k/GW)|0,seen={};
      for(let dj=-R;dj<=R;dj+=2){const j=cj+dj;if(j<0||j>=GH)continue;for(let di=-R;di<=R;di+=2){const i=ci+di;if(i<0||i>=GW||di*di+dj*dj>R*R)continue;const o=own[j*GW+i];if(o&&o!==PID&&!seen[o]&&rel(PID,o)===0){seen[o]=1;thr[o]=(thr[o]||0)+1;cx[o]=(cx[o]||0)+u.x;cy[o]=(cy[o]||0)+u.y}}}}
    for(const k in GOV.dip){const n=+k,D=GOV.dip[n];if(D.thr0===undefined)D.thr0=thr[n]||0;const T=(thr[n]||0)-Math.max(3,D.thr0);if(typeof AIE!=='undefined'&&AIE[n])AIE[n].thr=T>0?1:0;if(T<=0){D.thr=0;continue}
      // 관계가 깎이거나 항의를 받지는 않는다. 그 나라가 제 군단을 국경으로 옮겨 수를 맞출 뿐이다
      const mx=cx[n]/thr[n],my=cy[n]/thr[n];let c=0;for(const u of units){if(c>=T+2)break;if(u.dead||u.nat!==n||!isG(u)||u.sea||u.path.length||Math.hypot(u.x-mx,u.y-my)<2.5*DEG)continue;
        let bx=0,by=0,bd=1e9;for(let a=0;a<24;a++){const r=(1+a%4)*.8*DEG,th=a*.9,x=mx+Math.cos(th)*r,y=my+Math.sin(th)*r,kk=cellAt(x,y);if(own[kk]===n&&!blocked[kk]){const d=Math.hypot(x-u.x,y-u.y);if(d<bd){bd=d;bx=x;by=y}}}
        if(bd<25*DEG&&order(u,bx,by,false,true))c++}}}
  // 봇이 나에게 거는 외교: 관계가 좋으면 조약을 제안하고, 아주 나쁘고 훨씬 강하면 선전포고한다
  for(let n=1;n<RN;n++){if(isP(n)||!live(n))continue;const D=GOV.dip[n];if(!D)continue;const r=rel(PID,n);if(D.prop&&tDays-D.prop.d>40*TSC)D.prop=null;if(D.prop)continue;if(r<0){govPT(n).land=0;const B=govBal(n);if(B.want+rlWear(n)*40>70&&p(.2)){D.prop={k:'peace',d:Math.floor(tDays)};const t=jo(natName(n),'이','가')+' 휴전을 제안했습니다';log(t,0,1);propWin(n)}continue}
    let k='';const dq=q=>dipScore(q,n).s>=DIP_TH[q]+6; // 내가 청해도 넉넉히 받아 줄 조약만 먼저 내민다. 내가 거절하면 한동안 다시 꺼내지 않는다
    if(D.pno!==undefined&&tDays-D.pno<DIP_MEM);else if(!D.trade&&p(.1)&&dq('trade'))k='trade';else if(!D.nap&&r===0&&p(.07)&&dq('nap'))k='nap';else if(r===0&&!natOut[n]&&p(.06)&&dq('ally'))k='ally';
    if(k){D.prop={k,d:Math.floor(tDays)};const t=jo(natName(n),'이','가')+' '+PROPN[k]+'을 제안했습니다';log(t,0,1);propWin(n)}
    else if(r===0&&D.rel<=-85&&!D.nap&&!natOut[n]&&!warN[PID]&&S[n]>2*S[PID]+1&&natBorder(n,PID)&&p(.015))botWar(n,PID)} // 봇이 먼저 치는 것은 관계가 바닥이고 두 배 넘게 강하며, 내가 다른 전쟁을 치르고 있지 않을 때뿐
  // 참전: 전쟁 중인 나라와 아주 가깝고, 그 나라의 적을 모두 싫어하는 중립국은 편을 들어 참전한다
  if(sub)return;
  for(let b=1;b<RN;b++){if(isP(b)||!live(b)||warN[b]||natOut[b]||S[b]<1)continue;
    for(let a=1;a<RN;a++){if(a===b||!warN[a]||rel(a,b)!==0||wRel(a,b)<85)continue;let ok=true,any=false;for(let m=1;m<RN;m++)if(rel(a,m)<0){any=true;if(rel(b,m)!==0||wRel(b,m)>-30||wF(b,m)&1){ok=false;break}}
      if(ok&&any&&p(.02)){botJoin(b,a);break}}}
  // 침공: 관계가 바닥이고 조약이 없고, 국경을 맞댄 상대와 그 동맹보다 훨씬 강하면 선전포고한다
  for(let a=1;a<RN;a++){if(isP(a)||!live(a)||natOut[a]||S[a]<2)continue;let wars=0;for(let m=1;m<RN;m++)if(rel(a,m)<0)wars++;if(wars>1)continue;
    for(let b=1;b<RN;b++){if(b===a||!live(b)||natOut[b]||rel(a,b)!==0||wRel(a,b)>-60||wF(a,b)&1)continue;let sb=S[b];for(let m=1;m<RN;m++)if(m!==b&&rel(b,m)>0)sb+=S[m];
      if(S[a]>2.5*sb+1&&p(.01)&&natBorder(a,b)){botWar(a,b);break}}}
  // 강화: 봇이 시작한 전쟁이 석 달을 넘기고 한쪽이 땅을 많이 잃었으면 접경 지대를 넘기고 끝낸다
  for(const k in W.war){const a=(k/RN)|0,b=k%RN;if(rel(a,b)>=0){delete W.war[k];continue}if(isP(a)||isP(b)||tDays-W.war[k]<90*TSC)continue;
    const ha=GOV.cnt[a]/Math.max(1,GOV.cnt0[a]),hb=GOV.cnt[b]/Math.max(1,GOV.cnt0[b]),l=ha<hb?a:b,w=l===a?b:a;if((Math.min(ha,hb)<.6||rlWear(l)>.75)&&GOV.cnt[l]>0&&p(.15))botPeace(w,l)}}
// 국제 시장: 10단위씩 사고판다. 사면 시세가 오르고 팔면 내리며, 시세는 서서히 제자리로 돌아온다
const mkP=(k,buy)=>Math.round(10*TP[k]*(WD&&WD.mk[k]||1)*(buy?1.2*(warN[PID]?1.25:1):.8));
function govMarket(a,k){const R=ECO.res;if(!TP[k]||!WD)return;
  if(a==='buy'){const c=mkP(k,1);if((R.money||0)<c){toast('자금이 모자랍니다',1);return}R.money-=c;R[k]=(R[k]||0)+10;WD.mk[k]=(WD.mk[k]||1)*1.05}
  else if(a==='sell'){if((R[k]||0)<10){toast(RNAME[k]+'이(가) 모자랍니다',1);return}const c=mkP(k,0);R[k]-=10;R.money=(R.money||0)+c;WD.mk[k]=(WD.mk[k]||1)*.95}
  govV++;ecoKey='';if(typeof ecoBar==='function')ecoBar()}
/* ── 거래: 무역 협정을 맺은 나라와 돈·물건을 맞바꾼다. 상대는 값어치를 따져 받거나 물리친다. 장기 거래는 열흘마다 되풀이 ── */
let trN=0,trGk='oil',trGa=20,trPk='money',trPa=0;const TRK=['money'].concat(G_IMPORT),TRD=10*TSC;
function trStock(n,k,buy){const T=WD.ts||(WD.ts={}),id=n+(buy?'<':'')+k,r=tAmt(n,k)*2,cap=r*50;let e=T[id];if(!e)e=T[id]={v:cap,d:tDays};e.v=Math.min(cap,e.v+Math.max(0,tDays-e.d)/TSC*r);e.d=tDays;return e} // 그 나라가 내놓을(사들일) 수 있는 물량: 날마다 차오른다
const trV=(n,k,give)=>k==='money'?1:TP[k]*(WD.mk[k]||1)*(give?(isProd(k,n)?.9:1.25):(BSH[n]&&BSH[n][k]?1.6:isProd(k,n)?.6:.85)); // 상대가 매기는 값: 제 산물은 싸게 내놓고, 모자란 것은 비싸게 사 준다
const trAsk=(n,gk,ga,pk)=>Math.max(1,Math.ceil(trV(n,gk,1)*ga*(1.1-clamp(GOV.dip[n].rel,0,100)/500)/trV(n,pk,0)));
function govTrade(n,gk,ga,pk,pa,lt,quiet){const G=GOV,D=G.dip[n],R=ECO.res,nm=natName(n),no=m=>{if(!quiet)toast(nm+': '+m,1);return false};ga=Math.round(+ga);pa=Math.round(+pa);
  if(!D||!D.trade||rel(PID,n)<0||(MP.on&&MP.hum[n]))return no('무역 협정이 없습니다');if(gk===pk||!(ga>0)||!(pa>0)||!TRK.includes(gk)||!TRK.includes(pk))return false;
  if((R[pk]||0)<pa)return no(RNAME[pk]+' 부족');
  if(gk!=='money'){if(BSH[n]&&BSH[n][gk])return no(RNAME[gk]+' 거절');if(trStock(n,gk).v<ga)return no(RNAME[gk]+' 물량 '+Math.floor(trStock(n,gk).v))}
  if(pk!=='money'&&trStock(n,pk,1).v<pa)return no(RNAME[pk]+' 물량 '+Math.floor(trStock(n,pk,1).v));
  if(pa<trAsk(n,gk,ga,pk))return no('거절');
  R[pk]-=pa;R[gk]=(R[gk]||0)+(gk==='money'?ga:ga*(1-blockade(n)));if(gk!=='money')trStock(n,gk).v-=ga;if(pk!=='money'){trStock(n,pk,1).v-=pa;if(BSH[n]&&BSH[n][pk])D.rel=clamp(D.rel+2,-100,100)} // 모자란 것을 대 주면 고마워한다
  if(lt){(G.lt||(G.lt=[])).push({n,gk,ga,pk,pa,next:tDays+TRD})}
  if(!quiet)log(nm+' — '+RNAME[gk]+' '+ga+' ← '+RNAME[pk]+' '+pa+(lt?' · 장기 거래':''),0);govV++;ecoKey='';return true}
function govTradeCut(i){const G=GOV;if(G.lt&&G.lt[i]){G.lt.splice(i,1);govV++;ecoKey=''}}
function trLong(){const G=GOV;if(!G.lt)return;for(let i=G.lt.length-1;i>=0;i--){const e=G.lt[i],D=G.dip[e.n];
    if(!D||!D.trade||rel(PID,e.n)<0){G.lt.splice(i,1);log(natName(e.n)+'과(와)의 장기 거래가 끊겼습니다',1);govV++;continue}
    if(tDays>=e.next){e.next=tDays+TRD;const a=trAsk(e.n,e.gk,e.ga,e.pk),ok=a<=e.pa*1.25&&govTrade(e.n,e.gk,e.ga,e.pk,a,0,1);if(!ok&&!e.f)log('장기 거래 불발 — '+natName(e.n)+' · '+RNAME[e.gk],1);e.f=!ok;govV++}}} // 값은 그때 시세를 따르되, 처음 값보다 25% 넘게 오르면 건너뛴다
function trSet(k,v){if(k==='pa'){trPa=Math.max(0,Math.round(+v)||0);return}if(k==='gk'){trGk=v;if(trPk===v)trPk=v==='money'?'oil':'money'}else if(k==='pk'){trPk=v;if(trGk===v)trGk=v==='money'?'oil':'money'}else if(k==='ga')trGa=+v;trPa=0;govV++;ecoKey='';if(typeof ecoRender==='function')ecoRender()}
function tradeHTML(){const G=GOV,R=ECO.res;
  const L=Object.keys(G.dip).map(Number).filter(n=>(G.cnt[n]||natOut[n])&&rel(PID,n)>=0&&n!==G.reb&&NAT[n-1].c!=='REB');L.sort((a,b)=>(G.dip[b].trade-G.dip[a].trade)||G.dip[b].rel-G.dip[a].rel);
  const bl=L.map(blockade).reduce((a,b)=>Math.max(a,b),0),sh=Object.keys(ECO.short).filter(k=>ECO.short[k]&&TP[k]),lt=G.lt||[];
  if(trN&&!(G.dip[trN]&&G.dip[trN].trade&&rel(PID,trN)>=0))trN=0;
  const row=n=>{const D=G.dip[n],N=NAT[n-1],w=govWhy('trade',n),ok=D.trade||!w,hu=MP.on&&MP.hum[n];
    return '<div class="tr'+(D.trade?' on':'')+(ok?'':' no')+(trN===n?' sel':'')+'" style="--nc:rgb('+N.col+')"><b>'+N.n+'</b><em>'+(D.rel>0?'+':'')+Math.round(D.rel)+'</em>'+
     '<button data-e="trd:ag:'+n+'"'+(ok?'':' class="no"')+'>'+(D.trade?'끊기':'협정')+'</button><button data-e="trd:sel:'+n+'"'+(D.trade&&!hu?(trN===n?' class="on"':''):' class="no"')+'>거래</button></div>'};
  const sel=(k,cur)=>'<select data-t="'+k+'">'+TRK.map(x=>'<option value="'+x+'"'+(cur===x?' selected':'')+'>'+RNAME[x]+(x!=='money'&&isProd(x,trN)?' ★':'')+'</option>').join('')+'</select>';
  const deal=trN?'<div class="cap">거래 · '+natName(trN)+'</div><div class="td"><label><span>받음</span>'+sel('gk',trGk)+'<select data-t="ga">'+[10,20,50,100].map(v=>'<option'+(trGa===v?' selected':'')+'>'+v+'</option>').join('')+'</select></label>'+
     '<label><span>줌</span>'+sel('pk',trPk)+'<input type="number" data-t="pa" min="1" value="'+(trPa||trAsk(trN,trGk,trGa,trPk))+'"></label><button data-e="trd:go:0">거래</button><button data-e="trd:lt:0">장기 거래</button></div>':'';
  const lts=lt.length?'<div class="cap gcap">장기 거래 <small>'+TRD+'일마다</small></div><div class="tl">'+lt.map((e,i)=>'<div class="tr lt on'+(e.f?' no':'')+'" style="--nc:rgb('+NAT[e.n-1].col+')"><b>'+NAT[e.n-1].n+'</b><span>'+ic(e.gk)+e.ga+' ← '+ic(e.pk)+e.pa+'</span><button data-e="trd:cut:'+i+'">끊기</button></div>').join('')+'</div>':'';
  return '<div class="head gh"><div><h2>무역</h2><div class="sub">협정 '+L.filter(n=>G.dip[n].trade).length+'곳 · 장기 거래 '+lt.length+'건'+(bl>0?' · 해상 봉쇄 최대 −'+Math.round(bl*100)+'%':'')+'</div></div><button class="x" data-e="close">×</button></div>'+(sh.length?'<div class="wn">부족: '+sh.map(k=>ic(k)+RNAME[k]).join(' ')+'</div>':'')+
   '<div class="gcols tg"><section>'+deal+lts+'<div class="cap'+(deal||lts?' gcap':'')+'">협정</div><div class="tl">'+L.map(row).join('')+'</div></section>'+
   '<section><div class="cap">국제 시장 <small>10단위</small></div><div class="mkt">'+G_IMPORT.map(k=>{const m=WD&&WD.mk[k]||1;return '<div class="mi'+(ECO.short[k]?' lo':'')+'">'+ic(k)+'<b>'+RNAME[k]+'</b><i>'+num(Math.max(0,R[k]||0))+'</i><button data-e="trd:buy:'+k+'"'+((R.money||0)<mkP(k,1)?' class="no"':'')+'>사기 '+mkP(k,1)+'</button><button data-e="trd:sell:'+k+'"'+((R[k]||0)<10?' class="no"':'')+'>팔기 '+mkP(k,0)+'</button><u class="'+(m>1.02?'up':m<.98?'dn':'')+'">'+(m>1.02?'▲':m<.98?'▼':'')+'</u></div>'}).join('')+'</div>'+
   '<div class="cap gcap">세계 소식</div><div class="wnews">'+(WD&&WD.news.length?WD.news.slice(0,12).map(x=>'<p><time>D+'+x.d+'</time>'+x.t+'</p>').join(''):'<p>—</p>')+'</div></section></div>'}
function wTies(n){if(!WD)return '';const L=[];for(let m=1;m<RN;m++){if(m===n||m===PID||!(GOV.cnt[m]||natOut[m])||NAT[m-1].c==='REB')continue;L.push([m,rel(n,m)<0?-100:wRel(n,m),wF(n,m)])}
  const fr=L.filter(x=>x[1]>=20).sort((a,b)=>b[1]-a[1]).slice(0,4),fo=L.filter(x=>x[1]<=-20).sort((a,b)=>a[1]-b[1]).slice(0,4),tr=L.filter(x=>x[2]&2).length,
   c=x=>'<span>'+natName(x[0])+(x[2]&1?' ·불':'')+' <em>'+(x[1]>0?'+':'')+Math.round(x[1])+'</em></span>';
  return '<div class="wt">'+(fr.length?'<div><i>우호</i>'+fr.map(c).join('')+'</div>':'')+(fo.length?'<div class="ng"><i>적대</i>'+fo.map(c).join('')+'</div>':'')+'<div><i>무역</i><span>'+tr+'곳</span>'+(n!==PID&&BSH[n]?(BSH[n].oil?'<span class="rd">석유 부족</span>':'')+(BSH[n].rubber?'<span class="rd">고무 부족</span>':''):'')+'</div></div>'}

/* ───── 법안 ─────
   분야마다 하나를 고른다. 바꾸려면 정치력 25가 든다(정치력은 지지율이 높을수록 빨리 쌓인다). */
// 효과: sup 지지율/일, stab 안정도, prod 생산 배수, pop 인구 배수, rp 연구/일, money 세수 배수, mor 군 사기/일
const LAWS={
 con:{n:'병역',o:[['지원병제',{sup:.1,pop:.8}],['선별 징병',{}],['국민 개병',{sup:-.15,pop:1.35}],['총동원령',{sup:-.4,pop:1.8,prod:.92}]]},
 eco:{n:'경제 체제',o:[['평시 경제',{sup:.1,prod:.95}],['부분 동원',{prod:1.08}],['전시 경제',{sup:-.2,prod:1.2,money:.92}]]},
 lab:{n:'노동',o:[['8시간 노동',{sup:.12,prod:.95}],['연장 근로',{prod:1.06}],['강제 동원',{sup:-.3,stab:-6,prod:1.15}]]},
 press:{n:'언론',o:[['언론 자유',{sup:.05,stab:-4}],['검열',{stab:5}],['국가 선전',{sup:.18,stab:8,rp:-.03}]]},
 edu:{n:'교육',o:[['기초 교육',{money:1.04}],['의무 교육',{rp:.04}],['대학 진흥',{rp:.1,money:.95}]]},
 agr:{n:'농업',o:[['자영농',{}],['농업 보조금',{sup:.08,money:.94,food:1.15}],['집단화',{sup:-.25,stab:-5,food:.9,pop:1.1}]]},
 trade:{n:'통상',o:[['자유 무역',{money:1.06}],['보호 관세',{}],['자급자족',{money:.92,prod:1.04,stab:3}]]}};
const LAW0={GER:{con:2,eco:1,lab:1,press:2,edu:1,agr:0,trade:2},SOV:{con:2,eco:1,lab:1,press:2,edu:1,agr:2,trade:2},ITA:{con:2,eco:0,lab:1,press:2,edu:0,agr:1,trade:2},JAP:{con:2,eco:1,lab:1,press:1,edu:1,agr:0,trade:1},
 UKG:{con:0,eco:0,lab:0,press:0,edu:1,agr:0,trade:1},FRA:{con:1,eco:0,lab:0,press:0,edu:1,agr:1,trade:1},USA:{con:0,eco:0,lab:0,press:0,edu:1,agr:1,trade:1}};
// 나라 상태: 조건이 풀리거나 기한이 지나면 사라진다. 외교 수치는 상태가 생길 때 한 번만 깎인다
const STD={ // 이름, 아이콘, 유리한가, 효과(sup 민심, prod 생산력, pow 전투력, atk 공격력, def 방어력, dip 외교)
 short:['물자 부족','sup',0,{pow:-5,def:-5,sup:-5}],win:['승전','win',1,{sup:10,prod:5}],milit:['군국주의','war',0,{sup:-3,prod:-10}],
 aggr:['침략자','aggr',0,{sup:-7,pow:-3,dip:-20}],jobs:['일자리 부족','jobs',0,{sup:-3,prod:-10}],split:['내부 분열','stab',0,{atk:-10,def:-5}],
 lib:['해방','lib',1,{sup:15,prod:5,dip:-2.5}],conq:['정복자','conq',1,{sup:10,prod:5,dip:-10}],stale:['교착','stale',0,{sup:-3,prod:-3,atk:-3}],betray:['배신','betray',0,{sup:-5,dip:-30,atk:-2.5}],fear:['공포','stab',0,{atk:-15,rec:100}]};
const STN={sup:'민심',prod:'생산력',pow:'전투력',atk:'공격력',def:'방어력',dip:'외교',eff:'생산 효율 증가 속도',supd:'민심 하락 완화',supu:'민심 증가율',rec:'모집 시간',con:'군단 수 한도',armsp:'군수공장 생산력',gunp:'총신·포신·장갑 생산 속도',rsch:'연구 시간 단축',lv0:'새로 모집한 군단의 레벨',xp:'얻는 경험치'},STF0={sup:0,prod:0,pow:0,atk:0,def:0,eff:0,supd:0,supu:0,rec:0,xp:0,con:0,armsp:0,gunp:0,rsch:0,lv0:0};
function stS(){const G=GOV;return G.st||(G.st={t:{},brk:{},fr:null,foe:{}})}
function stOn(k,days){const G=GOV,S=stS(),was=S.t[k]>tDays;S.t[k]=tDays+days*TSC;const d=STD[k][3].dip*(S.jf||1);if(d&&!was)for(const n in G.dip)G.dip[n].rel=clamp(G.dip[n].rel+d,-100,100);if(!was)log(STD[k][0],!STD[k][2],1);govV++}
function stWar(t){const S=stS(),D=GOV.dip[t];S.jf=D&&D.cb>tDays?.5:1;if(!warN[t])stOn('aggr',180);if((D&&(D.nap||D.pact))||(S.brk[t]!==undefined&&tDays-S.brk[t]<=120*TSC))stOn('betray',365);S.jf=1} // 선전포고 직전에 부른다
// 선전포고의 값: 민주주의 정부는 명분 없는 전쟁일수록(k) 지지율·안정도를 잃고 야당이 큰다. 방어전·높은 긴장도·침략국 상대면 0에 가깝다. 관계가 바뀌기 전에 계산한다
function warCost(t,def){const G=GOV,D=G.dip[t]||{},S=stS(),jf=D.cb>tDays?.5:1,nap=!!D.nap,fresh=!warN[t],ag=fresh&&!(S.t.aggr>tDays),bt=(nap||!!D.pact||(S.brk[t]!==undefined&&tDays-S.brk[t]<=120*TSC))&&!(S.t.betray>tDays);
  if(!def)for(let m=1;m<RN;m++)if(m!==PID&&m!==t&&rel(t,m)<0&&(rel(PID,m)>0||(G.dip[m]&&G.dip[m].gua))){def=1;break}
  const k=G.ideo==='dem'&&!def?jf*clamp(1-rlTens()/75,0,1)*(rlAggr(t)?.25:1)*(rlDem(t)?1.5:1):0,s=Math.round(12*k);
  return {k,def:!!def,fresh,s,sup:s+(nap?8:0),stab:Math.round(8*k),opp:Math.round(14*k),rul:Math.round(8*k),r:Math.round(6*k),rep:(nap?30:4)+Math.round(6*k),dip:(nap?25:10)+(ag?20*jf:0)+(bt?30*jf:0),tens:Math.round(10*jf+(rlMaj(t)?8:0))}}
function warPay(C){const G=GOV;if(!(C.k>0))return;let opp='';for(const p in G.pty)if(p!==G.rul&&(!opp||G.pty[p]>G.pty[opp]))opp=p;
  G.sup=clamp(G.sup-C.s,0,100);G.stab=clamp(G.stab-C.stab,0,100);if(opp)G.pb[opp]=(G.pb[opp]||0)+C.opp;G.pb[G.rul]=(G.pb[G.rul]||0)-C.rul;repHit(C.r);
  log('명분 없는 전쟁 — 지지율 −'+C.s+' · 안정도 −'+C.stab,1,1)}
function warTxt(n){const C=warCost(n),a=[];if(C.sup)a.push('지지율 −'+C.sup);if(C.stab)a.push('안정도 −'+C.stab);if(C.opp)a.push('야당 +'+C.opp);a.push('평판 −'+C.rep,'관계 −'+C.dip,'긴장 +'+C.tens);return a.join(' · ')}
function stTick(){const G=GOV,S=stS(),A=[],war=!!warN[PID];let my=0;for(const u of units)if(!u.dead&&u.nat===PID&&isG(u))my++;
  let nc=0,fc=0;for(const c of cities)if(c.nat===PID){nc++;fc+=c.fac.length}nc=Math.max(1,nc);if(S.m0===undefined){S.m0=my/nc;S.f0=fc/nc}
  if(Object.keys(ECO.short||{}).length)A.push('short');
  if(war&&typeof PRE!=='undefined'&&PRE&&PRE.length===NC){let got=0,lost=0;for(let k=0;k<NC;k++){const o=own[k],p=PRE[k];if(o===p||!o||!p)continue;if(o===PID&&rel(PID,p)<0)got++;else if(p===PID&&rel(PID,o)<0)lost++}if(got>lost+Math.max(30,G.cnt[PID]*.05))A.push('win')}
  if(my/nc>Math.max(S.m0*1.5,1))A.push('milit');
  if(fc/nc<S.f0*.7)A.push('jobs');
  if(G.sup<35)A.push('split');
  if(!war)S.fr=null;else{if(!S.fr||Math.abs(G.cnt[PID]-S.fr.c)>Math.max(8,S.fr.c*.005))S.fr={d:tDays,c:G.cnt[PID]};if(tDays-S.fr.d>=60*TSC)A.push('stale')}
  for(const n in S.foe)if(!G.cnt[n]){let mine=0,tot=0;for(let k=0;k<NC;k++)if(cellNat[k]===+n){tot++;if(own[k]===PID)mine++}
    if(tot&&mine>=tot*.5){const c=ethCul(+n);let more=false;for(let m=1;m<RN;m++)if(m!==PID&&m!==+n&&G.cnt[m]>0&&NAT[m-1].c!=='REB'&&ethCul(m)===c)more=true;stOn(c===ethCul(PID)&&!more?'lib':'conq',365)}}
  S.foe={};for(let n=1;n<RN;n++)if(n!==PID&&rel(PID,n)<0&&G.cnt[n]>0)S.foe[n]=1;
  for(const k of ['aggr','lib','conq','betray','fear'])if(S.t[k]>tDays)A.push(k);
  const F=Object.assign({},STF0);for(const k of A){const e=STD[k][3];for(const x in F)if(e[x])F[x]+=e[x]}if(typeof focFx==='function')focFx(F);
  if(A.join()!==(G.stA||[]).join())govV++;G.stA=A;G.stF=F}
const stF=n=>{const G=gvOf(n);return G&&G.stF||(!G&&WD&&WD.bf&&WD.bf[n]&&WD.bf[n].F)||STF0};
const stPow=u=>{const F=stF(u.nat);return (u.nat!==PID&&typeof fearOn==='function'&&fearOn(u.nat)?.85:1)*(F===STF0?1:(1+F.pow/100)*(u.path.length?1+F.atk/100:1))},stDef=n=>{const F=stF(n);return F.def?1/(1+F.def/100):1};
function stList(){const G=GOV,S=G&&G.st;if(!G||!G.stA)return [];return G.stA.map(k=>{const D=STD[k],left=S.t[k]>tDays?Math.ceil(S.t[k]-tDays):0;
  return [D[1],D[2]?'u':'d',D[0],Object.keys(D[3]).map(x=>STN[x]+' '+(D[3][x]>0?'+':'−')+Math.abs(D[3][x])+'%').join(' · '),left||undefined,left?left+'일 남음':'']})}
// 봇 지휘: 봇에게 맡긴 군단의 성향과 권한
function botHTML(){const B=botCfg(),sel=(k,O)=>'<select data-b="'+k+'">'+Object.keys(O).map(x=>'<option value="'+x+'"'+(B[k]===x?' selected':'')+'>'+O[x][0]+'</option>').join('')+'</select>';
  return '<div class="cap gcap">봇 지휘</div><div class="botc"><label><b>성향</b>'+sel('st',BOTST)+'<span>'+BOTST[B.st][1]+'</span></label><label><b>권한</b>'+sel('pm',BOTPM)+'<span>'+BOTPM[B.pm][1]+'</span></label></div>'}
function botSet(k,v){const B=botCfg();if((k==='st'&&BOTST[v])||(k==='pm'&&BOTPM[v])){B[k]=v;for(const u of units)if(!u.dead&&u.nat===PID&&u.auto)u.path=[];govV++;ecoKey=''}}
function lawFx(){const G=GOV,F={sup:0,stab:0,prod:1,pop:1,rp:0,money:1,mor:0,food:1};
  for(const k in LAWS){const e=LAWS[k].o[G.law[k]||0][1];for(const x in e){if(x==='prod'||x==='pop'||x==='money'||x==='food')F[x]*=e[x];else F[x]+=e[x]}}
  {const e=IDEO[G.ideo].fx;for(const x in e){if(x==='prod'||x==='pop'||x==='money'||x==='food')F[x]*=e[x];else F[x]+=e[x]}}
  if(G.stF&&G.stF.prod)F.prod*=1+G.stF.prod/100;if(typeof cabFx==='function')cabFx(F);
  return F}
function lawTick(dd,C,war){const G=GOV,F=lawFx();G.pc=Math.min(100,(G.pc||0)+dd*(.08+G.sup*.002));
  F.sup*=.35;if(Math.abs(F.sup)>.004)C.push(['법안·이념',F.sup]);
  {const gap=ptyTick(dd,C);if(G.ideo!=='dem'&&gap>20)F.stab-=8}
  if(F.mor)for(const u of units)if(!u.dead&&u.nat===PID&&isG(u))u.mor=clamp(u.mor+F.mor*dd,1,100);
  ECO.rp=Math.max(0,ECO.rp+F.rp*dd);
  return F}
function govLaw(k,i){const G=GOV;i=+i;if(!LAWS[k]||G.law[k]===i)return;if((G.pc||0)<25){toast('정치력이 모자랍니다 (25 필요)',1);return}G.pc-=25;G.law[k]=i;log('법 개정 — '+LAWS[k].n+': '+LAWS[k].o[i][0],0,1);govV++;ecoKey=''}
const fxTxt=e=>{const P=[];if(e.sup)P.push('민심 '+(e.sup>0?'↑':'↓'));if(e.stab)P.push('안정 '+(e.stab>0?'+':'')+e.stab);if(e.prod)P.push('생산 ×'+e.prod);if(e.pop)P.push('징병 ×'+e.pop);if(e.money)P.push('세수 ×'+e.money);if(e.food)P.push('식량 ×'+e.food);if(e.rp)P.push('연구 '+(e.rp>0?'+':'')+e.rp+'/일'); return P.join(' · ')||'—'};
function lawHTML(){const G=GOV,F=lawFx();
  return '<div class="gcols">'+
   '<section><div class="cap">법안 <small>정치력 '+Math.floor(G.pc||0)+' · 개정 25</small></div><div class="lws">'+Object.keys(LAWS).map(k=>'<div class="lw"><i>'+LAWS[k].n+'</i>'+LAWS[k].o.map((o,i)=>'<button data-e="dip:law:'+k+'.'+i+'" aria-pressed="'+((G.law[k]||0)===i)+'"><b>'+o[0]+'</b><span>'+fxTxt(o[1])+'</span></button>').join('')+'</div>').join('')+'</div></section></div>'}

// 이념과 정당: 집권 이념이 나라 전체에 효과를 주고, 정당 지지율은 민심에 따라 움직인다. 통치자는 바뀌지 않고 정부의 색만 바뀐다
const IDEO={dem:{n:'민주주의',p:'lib',fx:{sup:.05,prod:.97}},fas:{n:'파시즘',p:'fas',fx:{prod:1.05,stab:4}},com:{n:'공산주의',p:'com',fx:{prod:1.04}},auth:{n:'권위주의',p:'con',fx:{stab:5}}};
const PARTY={com:['공산당','com'],soc:['사회민주당','dem'],lib:['자유당','dem'],con:['보수당','auth'],fas:['국민당','fas']};
const IDEO0={GER:'fas',ITA:'fas',SOV:'com',JAP:'auth',UKG:'dem',FRA:'dem',USA:'dem',CZE:'dem',SWE:'dem',NOR:'dem',DEN:'dem',NET:'dem',BEL:'dem',SWI:'dem',FIN:'dem',CAN:'dem',AUS:'dem',NZL:'dem',IRE:'dem',SPA:'dem',MON:'com',NSP:'fas',VIC:'auth'};
function ptyInit(){const G=GOV,id=IDEO0[NAT[PID-1].c]||'auth';G.ideo=id;G.rul=IDEO[id].p;G.pty={};G.pb={};const dem=id==='dem';for(const k in PARTY)G.pty[k]=k===G.rul?(dem?40:62):(dem?15:9.5);G.elect=dem?730:0}
function ptyTick(dd,C){const G=GOV,m=x=>Math.max(0,x),w={com:10,soc:14+(G.ideo==='dem'?6:0),lib:16,con:16,fas:8+Math.min(G.warDays,300)*.02+m(55-G.sup)*.3};
  w[G.rul]+=m(G.sup-40)*.6+[0,7,15][G.law.press||0]+(G.ideo==='dem'?0:22);let t=0;for(const k in w){w[k]=Math.max(2,w[k]+(G.pb[k]||0));G.pb[k]=(G.pb[k]||0)*Math.pow(.985,dd);t+=w[k]}
  for(const k in w)G.pty[k]+=(w[k]/t*100-G.pty[k])*Math.min(1,.02*dd);
  let top=G.rul,opp='';for(const k in G.pty){if(G.pty[k]>G.pty[top])top=k;if(k!==G.rul&&(!opp||G.pty[k]>G.pty[opp]))opp=k}
  const gap=G.pty[opp]-G.pty[G.rul];if(gap>10)C.push(['야당 '+PARTY[opp][0]+'의 기세',-.15]);
  if(G.ideo==='dem'){G.elect-=dd*TSC;if(G.elect<=0){G.elect=1460;if(top!==G.rul){G.rul=top;G.ideo=PARTY[top][1];G.sup=clamp(G.sup+8,0,100);log('총선 — '+PARTY[top][0]+'이 집권했습니다. 정부의 이념: '+IDEO[G.ideo].n,0,2)}else{G.sup=clamp(G.sup+3,0,100);log('총선 — 집권 '+PARTY[top][0]+'이 다시 이겼습니다',0,1)}}}
  return gap}
function govPty(a,k){const G=GOV;if(a==='sup'){if(G.pc<10){toast('정치력이 모자랍니다 (10 필요)',1);return}G.pc-=10;G.pb[G.rul]=(G.pb[G.rul]||0)+10;log('집권당 선전 — '+PARTY[G.rul][0],0,0)}
  else if(a==='ban'&&PARTY[k]&&k!==G.rul){if(G.pc<15){toast('정치력이 모자랍니다 (15 필요)',1);return}G.pc-=15;G.pb[k]=(G.pb[k]||0)-14;G.stab=clamp(G.stab+2,0,100);if(G.ideo==='dem')G.sup=clamp(G.sup-3,0,100);log(PARTY[k][0]+' 탄압',1,0)}
  govV++;ecoKey=''}
function ptyHTML(){const G=GOV;return '<div class="gcols"><section><div class="cap">이념</div><div class="ido"><b>'+IDEO[G.ideo].n+'</b><small>집권 '+PARTY[G.rul][0]+(G.ideo==='dem'?' · 총선까지 '+Math.max(0,Math.ceil(G.elect))+'일':'')+'</small><span>'+fxTxt(IDEO[G.ideo].fx)+'</span></div></section>'+
  '<section><div class="cap">정당 <small>정치력 '+Math.floor(G.pc||0)+'</small></div><div class="pts">'+Object.keys(PARTY).sort((a,b)=>G.pty[b]-G.pty[a]).map(k=>'<div class="'+(k===G.rul?'on':'')+'"><b>'+PARTY[k][0]+'</b><i><s style="width:'+G.pty[k].toFixed(1)+'%"></s></i><em>'+Math.round(G.pty[k])+'%</em>'+(k===G.rul?'<button data-e="dip:pty:sup.'+k+'">선전 10</button>':'<button data-e="dip:pty:ban.'+k+'">탄압 15</button>')+'</div>').join('')+'</div></section></div>'}

/* ───── 첩보 ─────
   외교에서 나라마다 첩보원을 보낸다. 첩보원이 있는 나라는 군단이 모두 보이고 군의 규모와 질을 알 수 있으며, 공작을 벌일 수 있다.
   첩보원이 발각되면 관계가 나빠지고 신문에 난다. 내 치안 지출이 높을수록 적의 공작을 잘 막는다. */
const SPYOP={sp_strike:['파업을 선동한다',0,40,'120일 동안 그 나라의 건설·징집이 절반으로'],sp_tech:['기술을 빼낸다',0,50,'연구 포인트 +3'],sp_split:['동맹을 이간한다',0,40,'가장 가까운 나라와의 관계 −25'],sp_coup:['군을 흔든다',0,150,'그 나라 모든 군단의 조직력 −30, 사기 −15']};
const spyMax=()=>3+Math.floor((GOV.pol||0)*3),spyUsed=()=>{let c=0;for(const k in GOV.dip)c+=GOV.dip[k].sp?1:0;return c};
function spyCaught(n){const D=GOV.dip[n],nm=natName(n);D.sp=0;D.rel=clamp(D.rel-25,-100,100);D.msg={t:'첩보원이 발각됐습니다. 관계 −25',ok:false,d:Math.floor(tDays)};fogT=-1;
  log(nm+': 우리 첩보원 발각',1,1);news(nm+', '+natName(PID)+' 첩보원 적발',1,[nm+' 당국이 '+natName(PID)+'을(를) 위해 일하던 첩보원을 붙잡았다고 발표했다. '+nm+' 정부는 강하게 항의하고 나섰다.','두 나라 사이는 눈에 띄게 차가워졌다.'])}
function spyTick(dd){const G=GOV;for(const k in G.dip){const D=G.dip[k],n=+k;if(D.sp&&Math.random()<(MAJ.includes(NAT[n-1].c)?.006:.004)*dd)spyCaught(n);
    // 적대국의 공작
    if(D.rel<=-40&&GOV.cnt[n]>0&&Math.random()<.004*dd){if(Math.random()<.25+G.pol*.6){log(natName(n)+'의 첩자를 적발했습니다',0,1);D.rel=clamp(D.rel-4,-100,100)}
      else{const m=Math.min(40,Math.max(0,ECO.res.money||0)*.1);ECO.res.money-=m;G.stab=clamp(G.stab-2,0,100);log('공장에서 파괴 공작이 일어났습니다 — 배후는 밝혀지지 않았습니다',1,1)}}}}
function spyInfo(n){let c=0,q=0,a=0,v=0;for(const u of units)if(!u.dead&&u.nat===n){if(isG(u)){c++;q+=u.q}else if(u.type==='air')a++;else v++}let f=0;for(const ct of cities)if(ct.nat===n)f+=ct.fac.length;return {c,q:c?q/c:0,a,v,f}}
function spyAct(kind,n){const G=GOV,D=G.dip[n];if(kind==='sp_add'){if(D.sp)return;if(spyUsed()>=spyMax()){toast('보낼 첩보원이 없습니다',1);return}if((ECO.res.money||0)<30){toast('자금이 모자랍니다',1);return}ECO.res.money-=30;D.sp=1;fogT=-1;return}
  if(kind==='sp_sub'){D.sp=0;fogT=-1;return}
  const O=SPYOP[kind];if(!O||!D.sp)return;if((ECO.res.money||0)<O[2]){toast('자금이 모자랍니다',1);return}ECO.res.money-=O[2];
  const say=(t,ok)=>{D.msg={t,ok,d:Math.floor(tDays)};log(natName(n)+': '+t,!ok,1)};
  if(Math.random()>.55){spyCaught(n);return}
  if(kind==='sp_strike'){(AIE[n]||(AIE[n]={bp:0,rp:0,n:0,cap:3})).sab=tDays+60*TSC;say('파업 선동에 성공했습니다.',true)}
  else if(kind==='sp_tech'){ECO.rp+=3;say('설계도를 빼냈습니다. 연구 포인트 +3',true)}
  else if(kind==='sp_split'){let b=0,bv=-999;for(let m=1;m<RN;m++)if(m!==n&&m!==PID&&GOV.cnt[m]>0&&WD.rel[n*RN+m]>bv){bv=WD.rel[n*RN+m];b=m}if(b){WD.rel[n*RN+b]=WD.rel[b*RN+n]=bv-25;say(natName(b)+'와의 사이를 벌려 놓았습니다.',true)}}
  else if(kind==='sp_coup'){for(const u of units)if(!u.dead&&u.nat===n){u.org=Math.max(5,u.org-30);u.mor=Math.max(5,u.mor-15)}say('군 내부에 혼란을 일으켰습니다.',true)}}
function spyHTML(n){const G=GOV,D=G.dip[n],I=D.sp?spyInfo(n):null;
  return '<div class="cap gcap">첩보 <small>첩보원 '+spyUsed()+' / '+spyMax()+'</small></div><div class="spy"><div class="ops"><button class="op" data-e="dip:'+(D.sp?'sp_sub':'sp_add')+':'+n+'"><b>'+(D.sp?'첩보원을 불러들인다':'첩보원을 보낸다')+'</b>'+(D.sp?'':'<span>자금 30</span>')+'</button></div>'+
   (I?'<div class="si"><span>군단 <b>'+I.c+'</b></span><span>평균 질 <b>×'+I.q.toFixed(2)+'</b></span><span>항공 <b>'+I.a+'</b></span><span>함대 <b>'+I.v+'</b></span><span>시설 <b>'+I.f+'</b></span></div>':'')+'</div>'+
   (D.sp?'<div class="ops">'+Object.keys(SPYOP).map(k=>{const O=SPYOP[k];return '<button class="op" data-e="dip:'+k+':'+n+'"><b>'+O[0]+'</b><span>'+O[3]+' · 자금 '+O[2]+'</span><em>성공률 55%</em></button>'}).join('')+'</div>':'')}
function govBlank(){return {rep:60,tax:.25,wel:.3,pol:.3,con:.3,mob:.3,edu:.3,milb:.3,sup:62,stab:64,warDays:0,day:0,fallen:false,low:0,dip:{},cnt:null,cnt0:null,cells0:1,lastCells:0,dead:0,u0:{},causes:[],bud:{},reb:NID.REB||0}}
function govInit(){if(NID.REB)NAT[NID.REB-1].n='반정부 세력'; // 지난 판의 임시정부 이름을 지운다
  GOV=govBlank();
  wdInit();govNew()}
// 정부 장부의 나머지: 외교 관계·법 (PID 나라 기준, GOV가 이미 놓여 있어야 한다)
function govNew(){
  for(let n=1;n<RN;n++){if(n===PID||n===GOV.reb)continue;const r=rel(PID,n),i=PID*RN+n,b=WD.base[i],fl=WD.f[i];
    const D=GOV.dip[n]={rel:r>0?80:r<0?-100:WD.rel[i],base:b,eff:0,trade:false,res:'oil',xres:'',nap:!!(fl&1),gua:false,acc:!!(fl&4),ceded:false,msg:null};if(fl&8)D.pact=WD.pn[i];else if(fl&1)D.pn=WD.pn[i]}
  for(const u of units)if(!u.dead&&isG(u))GOV.u0[u.nat]=(GOV.u0[u.nat]||0)+1;
  govCount();GOV.cnt0=GOV.cnt.slice();GOV.cells0=Math.max(1,GOV.cnt[PID]);GOV.lastCells=GOV.cnt[PID];ECO.govF=1;GOV.law=Object.assign({con:1,eco:0,lab:1,press:1,edu:1,agr:0,trade:1},LAW0[NAT[PID-1].c]||{});GOV.pc=30;GOV.milb=.3;ptyInit();govV++}
function govCount(){const c=new Int32Array(RN);for(let k=0;k<NC;k++)c[own[k]]++;GOV.cnt=c}
function govTick(d){const G=GOV;if(!G||!ECO)return;G.day+=d;if(G.day<1)return;const dd=G.day,R=ECO.res;G.day=0;
  govCount();stTick();if(typeof botRecruit==='function')botRecruit();for(const k in G.dip){const D=G.dip[k];if(D.just>0){if(rel(PID,+k)!==0){D.just=0;continue}D.just-=dd*TSC;if(D.just<=0){D.just=0;D.cb=tDays+365*TSC;log(natName(+k)+'에 대한 선전포고 명분이 섰습니다',0,1);govV++}}}const war=!!warN[PID],C=[],add=(n,v)=>{if(Math.abs(v)>.004)C.push([n,v])};
  // 지지율: 하루에 얼마씩 오르내리는지 까닭별로 모은다
  add('세금',-(G.tax-.25)*14);add('징병 부담',-(G.con-.3)*5);add('전시 동원 부담',-(G.mob-.3)*(war?3:7));add('교육·연구 투자',(G.edu-.3)*1.5);add('복지 지출',(G.wel-.3)*6);add('치안 강화에 대한 반감',-(G.pol-.3)*2);
  if(ECO.short.wheat||ECO.short.meat)add('식량 부족',-1.1);if(ECO.short.money)add('국고 바닥',-.7);
  for(const k of G.stA||[])if(STD[k][3].sup)add(STD[k][0],STD[k][3].sup*.012);
  if(typeof focOf==='function'&&focOf()){focTick(dd);const X={sup:0};focFx(X);if(X.sup)add('중점',X.sup*.012)} // 민심 ±N%: 지지율이 머무는 자리가 그만큼 옮겨 간다
  if(war){G.warDays+=dd;add('전쟁 피로',-Math.min(G.warDays,300)/300*.9*(G.ideo==='dem'?1.5:1))}else G.warDays=Math.max(0,G.warDays-dd*2);
  {const t=clamp((G.cnt[PID]-G.lastCells)/G.cells0*300/dd,-3,3);add(t>0?'영토 확장':'영토 상실',t);G.lastCells=G.cnt[PID]}
  add('평상으로 돌아가려는 흐름',(55-G.sup)*.012);
  const LF=lawTick(dd,C,war);spyTick(dd);
  if(G.ideo==='fas'){let neg=0;for(const c of C)if(c[1]<0&&c[0]!=='평상으로 돌아가려는 흐름')neg+=c[1];if(neg<0)C.push(['선전과 통제',-neg*.5])} // 파시즘: 민심을 깎는 까닭들이 절반만 먹힌다
  {const F=G.stF||{};if(F.supd||F.supu){let neg=0,pos=0;for(const c of C)if(c[0]!=='평상으로 돌아가려는 흐름'){if(c[1]<0)neg+=c[1];else pos+=c[1]}if(F.supd&&neg<0)C.push(['선전: 하락 완화',-neg*F.supd/100]);if(F.supu&&pos>0)C.push(['선전: 상승 가속',pos*F.supu/100])}} // 중점으로 얻은 민심 하락 완화·상승 가속
  let s=0;for(const c of C)s+=c[1];G.sup+=s*dd;
  {let dn=0;for(const u of units)if(u.dead&&u.nat0===undefined&&u.wasMine)dn++;const lost=dn-G.dead;if(lost>0){const v=lost*(G.ideo==='fas'?1:2);G.sup-=v;C.push(['부대 상실 '+lost+'개(한 번에)',-v])}G.dead=dn;for(const u of units)if(!u.dead&&u.nat===PID)u.wasMine=1}
  G.sup=clamp(G.sup,0,100);G.causes=C;
  // 안정도: 치안과 지지율이 받친다. 생산 효율과 군의 사기에 영향
  G.stab=clamp(G.stab+((38+G.pol*75+(G.sup-50)*.5+LF.stab)-G.stab)*Math.min(1,.06*dd),0,100);
  ECO.govF=clamp(.55+G.stab/100*.6,.55,1.1)*(.85+.5*G.mob)*LF.prod*(G.armyF=rlArmyF());R.pop=(R.pop||0)+(ECO.inc.pop||0)*((.5+1.7*G.con)*LF.pop-1)*dd;if(LF.food!==1){R.wheat=Math.max(0,(R.wheat||0)+(ECO.inc.wheat||0)*(LF.food-1)*dd);R.meat=Math.max(0,(R.meat||0)+(ECO.inc.meat||0)*(LF.food-1)*dd)}ECO.rp+=(G.edu-.3)*.25*dd;
  if(G.sup<30)for(const u of units)if(!u.dead&&u.nat===PID&&isG(u))u.mor=Math.max(1,u.mor-(30-G.sup)*.03*dd);
  // 나라 살림
  const inc=ECO.inc.money||0,B={base:inc,tax:inc*((.4+2.4*G.tax)*LF.money-1),wel:-inc*G.wel*.5-inc*G.edu*.3,pol:-inc*G.pol*.35-inc*(G.milb-.3)*.6-inc*(G.mob-.3)*.4,dip:0,trade:0,exp:0};
  // 외교
  for(const k in G.dip){const n=+k,D=G.dip[k],r=rel(PID,n);
    if(r<0){D.rel=-100;D.trade=false;D.nap=false;D.gua=false;D.acc=false;continue}
    if(r>0)D.rel=Math.max(D.rel,70);
    let tg=D.base+((G.rep===undefined?60:G.rep)-60)*.3;if(warN[PID]||warN[n]){let ce=0,fe=0;for(let m=1;m<RN;m++){const x=rel(PID,m),y=rel(n,m);if(x<0&&y<0)ce=1;else if((x<0&&y>0)||(y<0&&x>0))fe=1}tg+=(ce?20:0)-(fe?25:0)} // 같은 적과 싸우면 가까워지고, 상대의 적 편이면 멀어진다
    D.rel=clamp(D.rel+(D.eff*.25*(typeof cabDip==='function'?cabDip():1)+(tg-D.rel)*.01+(D.trade?.08:0))*dd,-100,100);B.dip-=D.eff*1;
    if(D.trade&&D.rel<-10&&r===0){D.trade=false;log(natName(n)+'이(가) 무역 협정을 끊었습니다',1)}
    if(D.nap&&D.rel<5&&r===0){D.nap=false;log(natName(n)+'이(가) 불가침 조약을 파기했습니다',1,1)}
    if(D.gua&&r!==0)D.gua=false;if(D.gua&&D.rel<0){D.gua=false;log(natName(n)+'에 대한 독립 보장이 무효가 됐습니다',1)}
    if(D.acc&&r===0&&D.rel<20){D.acc=false;log(natName(n)+'이(가) 군사 통행권을 거둬들였습니다',1,1);accOut(n)}
    if(D.gua&&r===0)for(let m=1;m<RN;m++)if(m!==PID&&m!==n&&rel(n,m)<0&&rel(PID,m)===0&&!natOut[m]){log('독립 보장 이행 — '+natName(n)+'을(를) 침공한 '+natName(m)+'과(와) 전쟁에 들어갑니다',1,1);declareWar(m,1);break}
    }
  trLong();
  R.money+=(B.tax+B.wel+B.pol+B.dip+B.trade+B.exp)*dd;G.bud=B;G.rep=Math.min(100,(G.rep===undefined?60:G.rep)+.01*dd);worldTick(dd);ethTick(dd);if(!MP.as){vasTick(dd);plTick()}
  // 정권 붕괴 → 내전
  if(!G.fallen){G.low=G.sup<15?G.low+dd:Math.max(0,G.low-dd);if(G.low>=10||G.stab<8)govCivilWar()}
  else if(G.reb&&!G.cnt[G.reb]&&G.ended!==1&&rel(PID,G.reb)<0){G.ended=1;log('내전 종식 — '+NAT[G.reb-1].n+'가 모든 땅을 잃었습니다',0,1);G.sup=Math.max(G.sup,50)}
  govV++;ecoKey=''}
function govCivilWar(){const G=GOV,rb=G.reb;if(!rb){G.fallen=true;return}
  const mine=cities.filter(c=>c.nat===PID);if(mine.length<2){G.fallen=true;return}
  const cap=mine.slice().sort((a,b)=>b.lvl-a.lvl)[0];let seed=null,bd=-1;for(const c of mine){if(c===cap||c.lvl<2)continue;const d=Math.hypot(c.x-cap.x,c.y-cap.y)*(c.lvl>=4?1.3:1);if(d>bd){bd=d;seed=c}}
  if(!seed){G.fallen=true;return}G.fallen=true;
  // 반정부 세력의 근거지에서 가까운 땅과 그 안의 부대 일부가 넘어간다
  const side=(x,y)=>Math.hypot(x-seed.x,y-seed.y)<Math.hypot(x-cap.x,y-cap.y)*.85;
  for(let k=0;k<NC;k++)if(own[k]===PID&&side(GX0+(k%GW+.5)*CW,GY0+(((k/GW)|0)+.5)*CH)){own[k]=rb;ctl[k]=Math.max(ctl[k],.6)}
  let nU=0;for(const u of units)if(!u.dead&&u.nat===PID&&isG(u)&&side(u.x,u.y)&&Math.random()<.7){u.nat=rb;u.path=[];u.wasMine=0;if(u.gen&&typeof assign==='function')assign(u.gen,null);nU++}
  NAT[rb-1].n=seed.name+' 임시정부';G.dip[rb]={rel:-100,base:-40,eff:0,trade:false,res:'oil',xres:'',nap:false,gua:false,acc:false,ceded:false,msg:null};G.cnt0=G.cnt0.slice();govCount();G.cnt0[rb]=Math.max(1,G.cnt[rb]);G.u0[rb]=Math.max(1,nU);
  setRel(rb,PID,-1);for(let m=1;m<RN;m++)if(m!==PID&&m!==rb&&rel(PID,m)>0)setRel(rb,m,-1);
  refreshRel();updateDepots(true);computeSupply();buildList();pruneSel&&pruneSel();
  G.sup=46;G.stab=32;G.low=0;
  log('정권 붕괴 — '+seed.name+'을(를) 근거지로 「'+NAT[rb-1].n+'」가 들어서 내전이 시작됐습니다 (이탈 부대 '+nU+'개)',1,2);toast('내전 발발: '+NAT[rb-1].n+'가 '+seed.name+' 일대를 차지했습니다',1);govV++;ecoKey='';cardKey2=''}
function repHit(v){if(GOV)GOV.rep=clamp((GOV.rep===undefined?60:GOV.rep)-v,0,100)}
function govOnWar(t){const G=GOV;if(!G)return;const broke=G.dip[t]&&G.dip[t].nap;repHit(broke?30:4);
  for(const k in G.dip){const D=G.dip[k];if(+k===t||rel(PID,+k)!==0||D.pact)continue;D.rel=clamp(D.rel-(broke?25:10),-100,100)}
  if(broke){G.sup=Math.max(0,G.sup-8);log('불가침 조약을 깨고 침공 — 다른 나라들의 신뢰가 크게 떨어졌습니다',1,1)}
  if(G.dip[t]){G.dip[t].rel=-100;G.dip[t].nap=false;G.dip[t].trade=false}govV++}
function govStr(n){let t=0;for(const u of units)if(!u.dead&&u.nat===n&&isG(u))t+=u.size*(u.str/100)*(.5+.5*u.org/100);return t}
function govHold(n){return GOV.cnt[n]/Math.max(1,GOV.cnt0[n])}
// 봇의 조약 판단: 관계·평판·이념·국력·전쟁 관계·기존 조약·위협·부담을 더해 문턱과 견준다. 난수는 없다
const DIP_TH={trade:8,gua:15,nap:30,acc:45,ally:55},DIP_WI={trade:.25,gua:.5,nap:.5,acc:1,ally:1.5},DIP_WS={trade:0,gua:6,nap:12,acc:8,ally:14},DIPN={trade:'무역 협정',gua:'독립 보장',nap:'불가침 조약',acc:'군사 통행권',ally:'동맹'},DIP_CD=30*TSC,DIP_MEM=90*TSC;
const DIP_ID={dem:{dem:12,fas:-14,com:-12,auth:-4},fas:{fas:12,com:-20,auth:4},com:{com:12,auth:-8},auth:{auth:4}},dipId=(a,b)=>{const x=DIP_ID[a]&&DIP_ID[a][b];return x!==undefined?x:(DIP_ID[b]&&DIP_ID[b][a])||0};
let dipSK='',dipSV=null;function dipStr(){const key=PID+':'+Math.floor(tDays*2)+':'+units.length;if(key!==dipSK){dipSK=key;dipSV=new Float64Array(RN);for(const u of units)if(!u.dead&&isG(u))dipSV[u.nat]+=u.size*(u.str/100)*(.5+.5*u.org/100)}return dipSV}
function dipScore(kind,n){const G=GOV,D=G.dip[n],L=[],add=(t,v)=>{if(Math.abs(v)>=.5)L.push([t,Math.round(v)])},k=kind==='trade'?.5:1,S=dipStr();
  add('관계',D.rel*.6);add('평판',((G.rep===undefined?60:G.rep)-60)*.25);add('이념',dipId(G.ideo,rlIdeo(n))*DIP_WI[kind]);
  let SA=S[PID],SB=S[n],ce=0,fe=0,ff=0,ee=0,burden=0;
  for(let m=1;m<RN;m++){if(m===PID||m===n)continue;const x=rel(PID,m),y=rel(n,m);if(x>0)SA+=S[m];if(y>0)SB+=S[m];if(!(G.cnt[m]>0))continue;
    if(x<0&&y<0)ce=1;else if((x<0&&y>0)||(x>0&&y<0))fe=1;else if(x<0&&y===0){const w=wRel(n,m);if(w>=50)ff=1;else if(w<=-40)ee=1;burden+=rlMaj(m)?8:2}}
  add('국력',(SA-SB)/(SA+SB+.1)*DIP_WS[kind]);add('공동의 적',ce?22*k:0);add('적의 동맹',fe?-40:0);add('우방과 교전',ff?-18*k:0);add('적의 적',ee&&!ce?10*k:0);
  add('기존 조약',(D.trade&&kind!=='trade'?4:0)+(D.nap&&kind!=='nap'?6:0)+(D.gua&&kind!=='gua'?8:0)+(D.acc&&kind!=='acc'?4:0));if(kind==='ally'&&D.pact)add('우방 조약',25);
  const T=stS().t;if(kind!=='nap'){if(D.thr>0)add('국경 집결',-12*k);if(T.aggr>tDays)add('침략자',-6*k)}if(T.betray>tDays)add('배신 전력',kind==='nap'?-25:-15*k);if(D.cb>tDays||D.just>0)add('전쟁 명분',-25);if(D.ceded||D.pleb)add('영토 강탈',-10);
  if(kind==='ally'){if(warN[PID]){add('참전 부담',-Math.min(20,burden));if(rlDem(n)&&rlTens()<TENS_JOIN)add('여론 반대',-40)}if(warN[n]&&!warN[PID])add('원군 필요',15)}
  if(kind==='acc'&&warN[PID]&&!warN[n])add('중립 훼손',-15);if(kind==='nap'&&warN[n])add('후방 안정',10);
  if(kind==='trade'&&BSH[n]&&((BSH[n].oil&&isProd('oil',PID))||(BSH[n].rubber&&isProd('rubber',PID))))add('자원 필요',10);
  const f=D.ref&&D.ref[kind];if(f!==undefined&&tDays-f<DIP_MEM)add('최근 거절',-15*(1-(tDays-f)/DIP_MEM));
  let s=0;for(const x of L)s+=x[1];return {s,th:DIP_TH[kind],ok:s>=DIP_TH[kind],L}}
function dipNeed(kind,n){const r=dipScore(kind,n);let o=0;for(const x of r.L)if(x[0]!=='관계')o+=x[1];return (r.th-o)/.6} // 이 조약이 받아들여지는 관계 값. 100을 넘으면 관계만으로는 닿지 않는다
function dipWhy(kind,n){const r=dipScore(kind,n),nm=x=>x[0]==='관계'?(x[1]>0?'관계 양호':'관계 악화'):x[0]==='평판'?(x[1]>0?'평판 높음':'평판 낮음'):x[0]==='이념'?(x[1]>0?'이념 일치':'이념 차이'):x[0]==='국력'?(x[1]>0?'국력 우위':'국력 열세'):x[0];
  if(r.ok)return r.L.filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]).slice(0,2).map(nm).join(' · ');const a=r.L.filter(x=>x[1]<0).sort((a,b)=>a[1]-b[1]).slice(0,2).map(nm);if(a.length<2)a.push('관계 부족');return a.join(' · ')}
function govWhy(kind,n){const D=GOV.dip[n],r=rel(PID,n);if(kind==='annex'||kind==='pleb')return rlWhy(kind,n);
  const sc=k=>{if(MP.on&&MP.hum[n])return '';const f=D.ref&&D.ref[k];if(f!==undefined&&tDays-f<DIP_CD)return '재론 '+Math.ceil(DIP_CD-(tDays-f))+'일';return dipScore(k,n).ok?'':'거절할 것 — '+dipWhy(k,n)};
  if(kind==='trade')return r<0?'교전 중':D.trade?'':sc('trade');
  if(kind==='gua')return r!==0?(r>0?'이미 동맹':'교전 중'):D.gua?'':sc('gua');
  if(kind==='nap')return r!==0?(r>0?'이미 동맹':'교전 중'):D.nap?'':sc('nap');
  if(kind==='acc')return r!==0?(r>0?'동맹국은 이미 통행 가능':'교전 중'):D.acc?'':sc('acc');
  if(kind==='ally')return r>0?'':r<0?'교전 중':natOut[n]?'작전 구역 밖 영토가 있어 불가':sc('ally');
  if(kind==='gift')return r<0?'교전 중':ECO.res.money<30?'자금 30 필요':D.gft!==undefined&&tDays-D.gft<DIP_CD?Math.ceil(DIP_CD-(tDays-D.gft))+'일 뒤':'';
  if(kind==='aideq'||kind==='aidvol'){if(r<0)return '교전 중';if(!warN[n])return '전쟁 중이 아님';if(aidFoes(n).some(m=>rel(PID,m)>0))return '동맹국과 싸우는 나라';if(kind==='aideq')return ECO.res.money<150?'자금 150 필요':WD.aid&&WD.aid[n]>=180?'이미 충분히 보냄':'';return ECO.res.money<100?'자금 100 필요':(ECO.res.pop||0)<2?'인력 2 필요':WD.vol&&WD.vol[PID*RN+n]>=3?'셋까지만 보낼 수 있음':''}
  if(kind==='denounce')return r!==0?(r>0?'동맹국':'교전 중'):'';
  if(kind==='demand'){if(r!==0)return r>0?'동맹국':'교전 중';if(natOut[n])return '작전 구역 밖';if(D.ceded)return '이미 한 번 받아냄';if(D.gua||D.nap)return '조약을 맺은 상대';return ''}
  if(kind==='just')return r!==0?(r>0?'동맹국':'이미 교전 중'):D.cb>tDays?'명분이 서 있음':D.just?'정당화 중 · '+Math.ceil(D.just)+'일 남음':natOut[n]?'작전 구역 밖':'';
  if(kind==='war')return r!==0?(r>0?'동맹국':'이미 교전 중'):natOut[n]?'작전 구역 밖':vasOf(PID)?'속국은 할 수 없음':'';
  if(kind==='unally')return r>0?'':'동맹이 아님';
  if(kind==='peace'||kind==='repar'||kind==='surrender'||kind==='vassal'){if(r>=0)return '교전 중이 아님';const c=govHold(n);let lv=0;for(const u of units)if(!u.dead&&u.nat===n&&isG(u))lv++;const weak=lv<(GOV.u0[n]||1)*.35,pc='영토 '+Math.round(c*100)+'% 유지';
    if(kind==='peace')return c<.6||weak?'':'거절할 것 — '+pc+' (60% 아래여야)';
    if(kind==='repar'||kind==='vassal')return c<.45||(weak&&c<.6)?'':'거절할 것 — '+pc+' (45% 아래여야)';
    return c<.3?'':'거절할 것 — '+pc+' (30% 아래여야)'}
  return ''}
function govCede(n,depth){let fr=[];const seen=new Uint8Array(NC),nb=k=>[k-1,k+1,k-GW,k+GW];
  for(let k=0;k<NC;k++)if(own[k]===n)for(const j of nb(k))if(j>=0&&j<NC&&own[j]===PID){fr.push(k);seen[k]=1;break}
  let got=0;for(let d=0;d<depth&&fr.length;d++){const nx=[];for(const k of fr){own[k]=PID;ctl[k]=Math.max(ctl[k],.6);got++;for(const j of nb(k))if(j>=0&&j<NC&&!seen[j]&&own[j]===n){seen[j]=1;nx.push(j)}}fr=nx}
  return got}
// 강화 조건: 땅(−100 점령지 전부 반환 … 0 현 전선 … +100 무조건 항복), 배상금(−는 내가 냄), 휴전 기간
function govPT(n){const D=GOV.dip[n];return D.pt||(D.pt={land:0,money:0,truce:0})}
function govOcc(n){let c=0;for(let k=0;k<NC;k++)if(own[k]===PID&&cellNat[k]===n)c++;return c}
function govLandTxt(n){const v=govPT(n).land;return v>=100?'무조건 항복 — 남은 영토 전부':v>0?'남은 영토의 '+v+'%를 더 넘겨받음':v===0?'현 전선 그대로':v<=-100?'점령지를 모두 돌려줌 (원상회복)':'점령지의 '+(-v)+'%를 돌려줌'}
function govBal(n){const T=govPT(n),c=govHold(n);let lv=0;for(const u of units)if(!u.dead&&u.nat===n&&isG(u))lv++;
  const sm=govStr(PID),sn=govStr(n),sr=sm>sn?clamp((sm/Math.max(.1,sn)-1)*10,0,20):-clamp((sn/Math.max(.1,sm)-1)*18,0,30); // 내가 더 세면 상대가 강화를 더 바라고, 상대가 더 세면 덜 바란다
  const want=clamp((1-c)*120+(1-Math.min(1,lv/Math.max(1,GOV.u0[n]||1)))*60+Math.min(GOV.warDays,540)*.055+sr,0,200), // 전쟁이 길어질수록 지친다(1년 반이면 +30)
   ask=Math.max(0,24+(T.land>0?T.land*1.35:T.land*.6)+T.money*.15-T.truce/365*10);return {want,ask,ok:want>=ask,p:clamp((want-ask+20)/40,0,1)}} // p: 수락할 확률. 절박함이 요구의 무게와 같으면 반반, 20 넘게 앞서면 확실
function govBalH(n){const B=govBal(n),m=Math.max(B.want,B.ask,60);return '<div class="bl2"><b>상대의 절박함</b><span><i style="width:'+(B.want/m*100).toFixed(1)+'%"></i></span></div><div class="bl2 ak"><b>내 요구의 무게</b><span><i style="width:'+(B.ask/m*100).toFixed(1)+'%"></i></span></div>'}
function govShift(from,to,count,orig){if(count<=0)return 0;const seen=new Uint8Array(NC);let fr=[];for(let k=0;k<NC;k++)if(own[k]===to){seen[k]=1;fr.push(k)}
  let got=0;while(fr.length&&got<count){const nx=[];for(const k of fr)for(const j of [k-1,k+1,k-GW,k+GW]){if(j<0||j>=NC||seen[j])continue;seen[j]=1;if(own[j]===from&&(!orig||cellNat[j]===orig)){if(got<count){own[j]=to;ctl[j]=Math.max(ctl[j],.6);got++;nx.push(j)}}}fr=nx}return got}
function govOffer(n,sign){const D=GOV.dip[n],T=govPT(n),d=Math.floor(tDays);
  if(!sign){terrOpen(n,'peace');return}
  let t='휴전 협정에 서명했습니다. ';
  {const R=terrApply();t+='우리 몫 '+R.me+'칸'+R.oth.map(o=>', '+natName(o[0])+' '+o[1]+'칸').join('')+'. ';govPeace(n);GOV.sup=Math.min(100,GOV.sup+Math.min(6,R.me*.01))}
  if(T.money){ECO.res.money+=T.money;t+=T.money>0?'배상금 '+T.money+'을 냈습니다. ':'우리가 배상금 '+(-T.money)+'을 냈습니다. '}
  if(T.truce>0&&T.land<100){D.nap=true;t+=T.truce+'일 휴전(불가침)을 맺었습니다.'}
  govSync();D.rel=clamp(-45-T.money*.05,-95,-10);D.msg={t,ok:true,d};D.pt=null;log(natName(n)+': '+t,0,2);if(!natCnt[n]&&typeof checkDefeat==='function')checkDefeat()}
function govPeace(n){for(let a=1;a<RN;a++)if(a===PID||rel(PID,a)>0)setRel(a,n,0)}
function govSync(){refreshRel();evacuate();updateDepots(true);computeSupply();buildList()}
// 휴전 뒤 남의 땅에 남은 부대는 제 나라(또는 동맹)의 가장 가까운 도시로 철수한다. 그대로 두면 중립국 땅에 갇혀 움직이지 못한다
function evacuate(){for(const u of units){if(u.dead||!isG(u))continue;const k=cellAt(u.x,u.y);if(!cellLand[k])continue;const o=own[k];if(!o||o===u.nat||rel(u.nat,o)!==0)continue;if(u.nat===PID&&GOV&&GOV.dip[o]&&GOV.dip[o].acc)continue;
    let best=null,bd=1e18;for(const c of cities){if(c.nat!==u.nat&&rel(u.nat,c.nat)<=0)continue;if(own[c.k]!==c.nat)continue;const d=(c.x-u.x)*(c.x-u.x)+(c.y-u.y)*(c.y-u.y)+(c.nat===u.nat?0:4e4);if(d<bd){bd=d;best=c}}
    if(!best){for(let j=0;j<NC;j++)if(own[j]===u.nat&&cellLand[j]){best={x:GX0+(j%GW+.5)*CW,y:GY0+(((j/GW)|0)+.5)*CH};break}}
    if(best){u.x=best.x+((u.id%5)-2)*CW*.4;u.y=best.y+(((u.id/5|0)%3)-1)*CH*.4;if(!cellLand[cellAt(u.x,u.y)]){u.x=best.x;u.y=best.y}u.path=[];u.gar=null;u.combat=false;u.rout=false;u.cut=false}}}
const PROPN={trade:'무역 협정',nap:'불가침 조약',ally:'동맹',peace:'휴전 협정'};
function govAct(kind,n,val){const D=GOV.dip[n];if(!D)return;if(kind==='annex'||kind==='pleb'){if(!MP.as)rlAct(kind,n);return}const G=GOV,nm=natName(n),say=(t,ok)=>{D.msg={t,ok,d:Math.floor(tDays)};log(nm+': '+t,!ok,1)};
  if(kind.slice(0,3)==='sp_'){spyAct(kind,n);govV++;ecoKey='';cardKey2='';return}
  if(kind==='yes'||kind==='no'){const P=D.prop;D.prop=null;if(P&&P.h){mpHumAns(n,P,kind==='yes');govV++;ecoKey='';cardKey2='';return}if(P){if(kind==='no'){D.pno=tDays;if(P.k!=='peace')D.rel=clamp(D.rel-6,-100,100);say(PROPN[P.k]+' 제안을 거절했습니다.',false)}
    else if(P.k==='peace'){if(rel(PID,n)<0){if(MP.as){D.prop=P;return}terrOpen(n,'peace',true)}return}
    else{D.rel=clamp(D.rel+6,-100,100);if(P.k==='trade'){D.trade=true;if(!D.res&&!D.xres)D.res='oil';say('무역 협정을 맺었습니다.',true)}else if(P.k==='nap'){D.nap=true;say('불가침 조약을 맺었습니다.',true)}
      else if(rel(PID,n)===0){setRel(PID,n,1);for(let m=1;m<RN;m++){if(m===PID||m===n)continue;const r=rel(PID,m);if(r<0)setRel(n,m,-1);else if(rel(n,m)<0&&r===0)setRel(PID,m,-1)}govSync();D.rel=Math.max(D.rel,80);say('동맹을 맺었습니다.',true)}}}
    govV++;ecoKey='';cardKey2='';return}
  if(MP.on&&MP.hum[n]&&n!==PID&&mpHumAct(kind,n,val)){govV++;ecoKey='';cardKey2='';return}
  if(kind[0]==='v'&&['vassal','vtr','vext','vlevy','vcorps','vfree'].includes(kind)){vasAct(kind,n,val);govV++;ecoKey='';cardKey2='';return}
  if(kind==='eff'){D.eff=clamp(+val||0,0,3);return}
  if(kind==='res'){D.res=val;govV++;return}
  if(kind==='tres'||kind==='txres'){const k=kind.slice(1);if(val&&!D.trade){const w=govWhy('trade',n);if(w){toast(nm+': '+w,1);govV++;ecoKey='';return}D.trade=true;D.res=D.xres='';log(jo(nm,'과','와')+' 무역 협정 체결',0)}
    D[k]=val;if(D.trade&&!D.res&&!D.xres){D.trade=false;D.res='oil';log(jo(nm,'과','와')+' 무역 협정 종료',0)}govV++;ecoKey='';return}
  if(kind==='offer'){if(MP.as)return;if(rel(PID,n)<0)govOffer(n);govV++;ecoKey='';cardKey2='';return}
  const w=govWhy(kind,n);
  if(kind==='demand'&&!w&&!val){if(MP.as)return;terrOpen(n,'demand');return}
  if(w){if(/^거절/.test(w)){if(DIP_TH[kind]){D.rel=clamp(D.rel-3,-100,100);(D.ref||(D.ref={}))[kind]=tDays;say(DIPN[kind]+' 제안을 거절했습니다.',false)}else D.msg={t:'요구를 거절했습니다.',ok:false,d:Math.floor(tDays)};if(kind==='demand'){D.rel=clamp(D.rel-35,-100,100);G.sup=Math.max(0,G.sup-3);}}else toast(nm+': '+w,1);govV++;ecoKey='';cardKey2='';return}
  if(kind==='trade'){D.trade=!D.trade;log(nm+'과(와) 무역 협정 '+(D.trade?'체결':'종료'),0)}
  else if(kind==='nap'){D.nap=!D.nap;if(!D.nap){D.rel-=15;repHit(20);stS().brk[n]=tDays}log(nm+'과(와) 불가침 조약 '+(D.nap?'체결':'파기'),!D.nap,1)}
  else if(kind==='gua'){D.gua=!D.gua;if(D.gua)D.rel=clamp(D.rel+10,-100,100);else D.rel-=20;log(nm+'의 독립 보장 '+(D.gua?'선언 — 이 나라가 침공당하면 참전합니다':'철회'),!D.gua,1)}
  else if(kind==='acc'){D.acc=!D.acc;log(nm+' 군사 통행권 '+(D.acc?'획득 — 우리 부대가 이 나라 땅을 지나갈 수 있습니다':'반납'),0,1)}
  else if(kind==='ally'){if(rel(PID,n)>0)return;setRel(PID,n,1);for(let m=1;m<RN;m++){if(m===PID||m===n)continue;const r=rel(PID,m);if(r<0)setRel(n,m,-1);else if(r>0)setRel(n,m,1)}
    govSync();D.rel=Math.max(D.rel,80);say('동맹을 받아들였습니다. 우리 전쟁에 함께 참전합니다.',true)}
  else if(kind==='unally'){stS().brk[n]=tDays;setRel(PID,n,0);for(let m=1;m<RN;m++)if(m!==PID&&m!==n&&rel(PID,m)<0)setRel(n,m,0);govSync();D.rel=-20;repHit(15);G.sup=Math.max(0,G.sup-2);say('동맹이 깨졌습니다. 관계가 −20으로 식었습니다.',false)}
  else if(kind==='aideq'||kind==='aidvol'){const v=kind==='aidvol';if(!aidDo(PID,n,v?'vol':'eq')){govV++;return}ECO.res.money-=v?100:150;if(v)ECO.res.pop-=2;D.rel=clamp(D.rel+(v?10:8),-100,100);for(const m of aidFoes(n))if(G.dip[m])G.dip[m].rel=clamp(G.dip[m].rel-(v?10:6),-100,100);say(v?'의용군을 받아들였습니다.':'장비를 받았습니다.',true);wNews(jo(natName(PID),'이','가')+' '+nm+'에 '+(v?'의용군 파견':'장비 지원'),1)}
  else if(kind==='gift'){ECO.res.money-=30;D.gft=tDays;D.rel=clamp(D.rel+12,-100,100);say('원조에 감사를 표했습니다. 관계 +12',true)}
  else if(kind==='denounce'){D.rel=clamp(D.rel-20,-100,100);let c=0;for(const k in G.dip){const m=+k;if(m!==n&&rel(n,m)<0&&rel(PID,m)>=0){G.dip[k].rel=clamp(G.dip[k].rel+6,-100,100);c++}}G.sup=Math.min(100,G.sup+2);say('규탄 성명에 항의했습니다. 관계 −20'+(c?', 이 나라의 적국 '+c+'곳과 관계 +6':'')+', 지지율 +2',false)}
  else if(kind==='demand'){const got=terrApply().me;D.ceded=true;D.rel=clamp(D.rel-30,-100,100);for(const k in G.dip)if(+k!==n&&rel(PID,+k)===0&&!G.dip[k].pact)G.dip[k].rel=clamp(G.dip[k].rel-8,-100,100);G.sup=Math.min(100,G.sup+4);govSync();say('최후통첩에 굴복해 요구한 땅을 넘겼습니다.',true)}
  else if(kind==='just'){D.just=60*TSC;log(nm+'에 대한 선전포고 정당화를 시작',0,1)}
  else if(kind==='war'){declareWar(n);D.msg=null}
  else if(kind==='peace'){govPeace(n);govSync();D.rel=-45;say('강화에 서명했습니다. 지금 차지한 땅을 서로 인정합니다.',true)}
  else if(kind==='repar'){govPeace(n);govSync();D.rel=-60;ECO.res.money+=150;say('배상금 150을 내고 강화했습니다. 지금 차지한 땅은 그대로 인정합니다.',true)}
  else if(kind==='surrender'){for(let k=0;k<NC;k++)if(own[k]===n){own[k]=PID;ctl[k]=Math.max(ctl[k],.6)}defeat(n);govSync();G.sup=Math.min(100,G.sup+6);D.msg={t:'항복 문서에 서명했습니다. 남은 영토가 모두 넘어왔습니다. 지지율 +6',ok:true,d:Math.floor(tDays)}}
  govV++;ecoKey='';cardKey2=''}
function govClick(a,x,y){if(a==='dsel'){govSel=+x;govV++;ecoKey=''}else if(x==='law'){const q=y.split('.');govLaw(q[0],q[1])}else if(x==='cab'){cabOpen=cabOpen===y?'':y;govV++;ecoKey=''}else if(x==='acad'){acadStart(y)}else if(x==='gpg'){genPg=+y||0;govV++;ecoKey=''}else if(x==='cabset'){const i=y.indexOf('.');cabSet(y.slice(0,i),decodeURIComponent(y.slice(i+1)))}else if(x==='pty'){const q=y.split('.');govPty(q[0],q[1])}else if(a==='trd'){if(x==='open'){trN=+y;trPa=0;ecoPanel='trade';govV++;ecoKey=''}else if(x==='ag')govAct('trade',+y);else if(x==='sel'){trN=trN===+y?0:+y;trPa=0;govV++;ecoKey=''}else if(x==='go'||x==='lt'){if(trN)govTrade(trN,trGk,trGa,trPk,trPa||trAsk(trN,trGk,trGa,trPk),x==='lt'?1:0);trPa=0}else if(x==='cut')govTradeCut(+y);else govMarket(x,y)}else govAct(x,+y,MP.on&&polSecret&&MP.hum[+y]?'secret':undefined);if(typeof ecoRender==='function')ecoRender();if(typeof renderCard==='function')renderCard()}
/* ───── 화면 ───── */
const gPct=v=>Math.round(v*100)+'%',gF=v=>(v>=0?'+':'−')+Math.abs(v).toFixed(1);
// 큰 숫자와 가로 막대. 붕괴선은 막대 위 붉은 구간으로
function govDial(n,v,warn,sub){return '<div class="gd'+(warn&&v<warn+10?' lo':'')+'"><span><b>'+n+'</b><em>'+Math.round(v)+'</em></span><i class="gb">'+(warn?'<u style="width:'+warn+'%"></u>':'')+'<s style="width:'+v.toFixed(1)+'%"></s></i><small>'+sub+'</small></div>'}
function govSlide(k,n,v,max,lo,hi){return '<label class="gs"><span class="gl"><b>'+n+'</b><em>'+gPct(v)+'</em></span><input type="range" min="0" max="'+max+'" step="0.01" value="'+v+'" data-g="'+k+'"><span class="gx"><i>'+lo+'</i><i>'+hi+'</i></span></label>'}
function govSeal(k,n,t){const D=GOV.dip[n],r=rel(PID,n),w=govWhy(k,n),on=k==='ally'?r>0:k==='peace'?false:D[k],rf=/^거절/.test(w),st=on?'on':rf?'rj':w?'lk':'ok',hum=MP.on&&MP.hum[n],sc=!on&&!hum&&r>=0&&DIP_TH[k]?dipScore(k,n):null;
  return '<label class="tc '+st+'"><input type="checkbox" data-g="'+k+':'+n+'"'+(on?' checked':'')+(k==='ally'&&r>0?' disabled':'')+'><b>'+t+'<small>'+(sc?sc.s+' / '+sc.th+' · '+dipWhy(k,n):'&nbsp;')+'</small></b>'+
   '<em>'+(on?'체결됨':rf?'거절':st==='lk'?w:hum?'제안':'맺기')+'</em></label>'}
function govOp(k,n,t,d){const w=govWhy(k,n),no=w&&!/^거절/.test(w);return '<button class="op'+(no?' no':'')+(k==='war'||k==='demand'||k==='annex'||k==='surrender'||k==='unally'?' hot':'')+'" data-e="dip:'+k+':'+n+'"><b>'+t+'</b><span>'+d+'</span><em>'+(no?w:'')+'</em></button>'}
function govDipRow(n){const D=GOV.dip[n],N=NAT[n-1],r=rel(PID,n),st=(r>0?'동맹국':r<0?'교전국':D.pact?'우방 · '+D.pact+' (아직 참전 안 함)':D.nap?(D.pn||'불가침'):D.gua?'보장국':'중립국')+(r<0?' · 항전 의지 '+rlWill(n)+'%':''),x=v=>((v+100)/2).toFixed(1);
  return '<div class="dr'+(r<0?' en':r>0?' al':'')+'" style="--nc:rgb('+N.col+')"><div class="dh"><b>'+N.n+'</b><small>'+st+'</small><em>'+(D.rel>0?'+':'')+Math.round(D.rel)+'</em></div>'+
   '<div class="rt"><span class="rv" style="'+(D.rel>=0?'left:50%;width:'+(D.rel/2)+'%':'left:'+x(D.rel)+'%;width:'+(-D.rel/2)+'%')+'"></span>'+(r<0||(MP.on&&MP.hum[n])?'':(()=>{const T=[['trade','무역'],['nap','불가침'],['ally',D.pact?'참전':'동맹']].map(q=>[(q[0]==='ally'?r>0:D[q[0]])?NaN:dipNeed(q[0],n),q[1]]).filter(q=>q[0]>=-100&&q[0]<=100).sort((a,b)=>a[0]-b[0]);for(let i=T.length-1;i>0;i--)if(T[i][0]-T[i-1][0]<14){T[i-1][1]+=' · '+T[i][1];T[i][1]=''} // 눈금이 붙으면 이름을 한데 적는다
      return T.map(q=>'<i style="left:'+x(q[0])+'%"><u>'+q[1]+'</u></i>').join('')})())+'<span class="rk" style="left:'+x(D.rel)+'%"></span></div>'+(sbOn()?'<input class="sbr" type="range" min="-100" max="100" step="1" value="'+Math.round(D.rel)+'" data-sb="'+n+'" aria-label="'+N.n+'와의 관계">':'')+wTies(n)+
   (D.prop?'<div class="rp pr"><small>'+N.n+'의 제안 · '+D.prop.d+'일째</small>'+(D.prop.txt||PROPN[D.prop.k]+'을 맺자고 합니다')+'<span><button data-e="dip:yes:'+n+'">수락</button><button data-e="dip:no:'+n+'">거절</button></span></div>':'')+
   (D.msg?'<div class="rp'+(D.msg.ok?'':' ng')+'"><small>'+N.n+' 답신 · '+D.msg.d+'일째</small>'+D.msg.t+'</div>':'')+
   (r<0?(()=>{const T=govPT(n),oc=govOcc(n);return '<div class="cap gcap">휴전 조건</div>'+
     '<label class="gs"><span class="gl"><b>배상금</b><em>'+(T.money>0?'받음 '+T.money:T.money<0?'냄 '+(-T.money):'없음')+'</em></span><input type="range" min="-300" max="300" step="10" value="'+T.money+'" data-g="pmoney:'+n+'"><span class="gx"><i>내가 냄</i><i>상대가 냄</i></span></label>'+
     '<label class="gs"><span class="gl"><b>휴전 기간</b><em>'+(T.truce?T.truce+'일':'없음')+'</em></span><input type="range" min="0" max="365" step="5" value="'+T.truce+'" data-g="ptruce:'+n+'"><span class="gx"><i>없음</i><i>1년 불가침</i></span></label>'+
     '<div class="ops"><button class="op" data-e="dip:offer:'+n+'"><b>영토를 긋고 휴전한다</b><span>승점 '+(typeof terrPts==='function'&&PRE?terrPts(PID,[n],terrSide(n)):0)+'</span></button>'+(MP.on&&MP.hum[n]?'<button class="op" data-e="dip:peace:'+n+'"><b>강화를 제의한다</b><span></span></button><button class="op" data-e="dip:vassal:'+n+'"><b>속국이 되라고 요구한다</b><span></span></button><button class="op" data-e="dip:vself:'+n+'"><b>속국이 되겠다고 제의한다</b><span></span></button>':govOp('vassal',n,'속국으로 삼는다','땅은 그대로 두고 우리 편에 세웁니다'))+'</div>'})():
    '<div class="cap gcap">조약</div><div class="dt">'+govSeal('trade',n,'무역')+(r>0?'':govSeal('gua',n,'보장')+govSeal('nap',n,'불가침')+govSeal('acc',n,'통행'))+govSeal('ally',n,D.pact?'참전':'동맹')+'</div>'+
    '<div class="de"><label class="gs sm"><span class="gl"><b>외교 노력</b><em>'+['없음','조금','보통','전력'][D.eff]+'</em></span><input type="range" min="0" max="3" step="1" value="'+D.eff+'" data-g="eff:'+n+'"></label>'+
    '</div>'+(D.trade&&!(MP.on&&MP.hum[n])?'<div class="ops"><button class="op" data-e="trd:open:'+n+'"><b>거래한다</b><span>무역 창</span><em></em></button></div>':'')+
    vasHTML(n)+giveHTML(n)+(typeof lendHTML==='function'?lendHTML(n):'')+plHTML(n)+
    '<div class="cap gcap">전문 보내기</div><div class="ops">'+govOp('gift',n,'원조를 보낸다','자금 30 → 관계 +12')+(warN[n]&&r>=0?govOp('aideq',n,'장비를 지원한다','자금 150 → 30일 동안 전투력 +20%'):'')+
     (r>0?govOp('unally',n,'동맹을 파기한다','관계 −20, 지지율 −2. 이 나라는 우리 전쟁에서 빠집니다'):
      govOp('denounce',n,'규탄 성명을 낸다','관계 −20, 이 나라의 적국과 관계 +6, 지지율 +2')+govOp('just',n,'선전포고를 정당화한다','120일')+govOp('war',n,'선전포고',warTxt(n)))+'</div>')+spyHTML(n)+'</div>'}
function govRender(el){const G=GOV;if(!G)return;if(govDrag)return;if(selOpen(el))return;const key=ecoPanel+govV+Math.floor(tDays);if(key===ecoKey)return;ecoKey=key;let h='';
  if(ecoPanel==='gov'){const B=G.bud,mil=-(ECO.use.money||0),inc=Math.max(0,(B.base||0)+(B.tax||0)+(B.exp||0)),ex=[['복지·교육',-(B.wel||0)],['치안·국방',-(B.pol||0)],['외교',-(B.dip||0)],['군 유지',-mil]],exs=ex.reduce((t,e)=>t+e[1],0),net=inc-exs,mx=Math.max(inc,exs,1),cm=Math.max(.5,...G.causes.map(c=>Math.abs(c[1])));
    h='<div class="head gh"><div><h2>내정</h2><div class="sub">국가 운영 일지 · '+Math.floor(tDays)+'일째</div></div><button class="x" data-e="close">×</button></div>'+
     (G.fallen&&G.reb&&G.cnt&&G.cnt[G.reb]?'<div class="wn">내전 중 — '+NAT[G.reb-1].n+'가 영토 일부를 차지하고 있습니다. 모든 땅을 되찾거나 외교 화면에서 강화하면 끝납니다</div>':G.sup<25?'<div class="wn">정권이 흔들립니다'+(G.low>0?' — 붕괴까지 '+Math.max(0,Math.ceil(10-G.low))+'일':'')+'</div>':'')+
     '<div class="gcols"><section><div class="dials">'+govDial('정권 지지율',G.sup,15,'붉은 선 아래로 열흘 → 정권 붕괴')+govDial('안정도',G.stab,0,'공장 가동 ×'+ECO.govF.toFixed(2))+'</div>'+
      '<div class="cap gcap">민심의 흐름 <small>하루당 지지율 변화</small></div><div class="cz">'+(G.causes.length?G.causes.map(c=>'<div><span>'+c[0]+'</span><span class="cb"><i class="'+(c[1]<0?'ng':'ps')+'" style="width:'+(Math.abs(c[1])/cm*50).toFixed(1)+'%"></i></span><em class="'+(c[1]<0?'ng':'ps')+'">'+gF(c[1])+'</em></div>').join(''):'<p>하루가 지나면 나타납니다</p>')+'</div></section>'+
     '<section><div class="cap">정책</div>'+govSlide('tax','세율',G.tax,.6,'낮음 · 민심↑','높음 · 국고↑')+govSlide('pol','치안 지출',G.pol,1,'느슨','엄격 · 안정↑')+govSlide('con','징병 강도',G.con,1,'지원병만','총동원 · 인구↑ 민심↓')+bgHTML()+
      '<div class="cap gcap">나라 살림 <small>하루당</small></div><div class="bg"><div class="bl"><b>수입</b><span class="bb"><i style="width:'+(inc/mx*100).toFixed(1)+'%"></i></span><em>'+inc.toFixed(1)+'</em></div><div class="bl"><b>지출</b><span class="bb ex">'+ex.filter(e=>e[1]>.05).map((e,i)=>'<i style="width:'+(e[1]/mx*100).toFixed(1)+'%;opacity:'+(1-i*.16)+'" title="'+e[0]+' '+e[1].toFixed(1)+'"></i>').join('')+'</span><em>'+exs.toFixed(1)+'</em></div>'+
      '<div class="bk">'+ex.filter(e=>e[1]>.05).map((e,i)=>'<span><i style="opacity:'+(1-i*.16)+'"></i>'+e[0]+' '+e[1].toFixed(1)+'</span>').join('')+'</div><div class="bn'+(net<0?' ng':'')+'"><span>남는 돈</span><b>'+gF(net)+'</b></div></div></section></div>'+(typeof cabHTML==='function'?cabHTML():'')+ptyHTML()+lawHTML()+botHTML()+ethHTML()}
  else if(ecoPanel==='trade')h=tradeHTML();
  else if(ecoPanel==='gen')h=genHTML();
  else{const L=Object.keys(G.dip).map(Number).filter(n=>!(natOut[n]&&!GOV.cnt[n])&&(GOV.cnt[n]||rel(PID,n)!==0)),w=n=>{const r=rel(PID,n);return (r<0?0:r>0?1:2)*10+(NAT[n-1].r||0)};L.sort((a,b)=>w(a)-w(b)||GOV.dip[b].rel-GOV.dip[a].rel);
    if(!L.includes(govSel))govSel=L[0]||0;const sc=el.querySelector('.dl'),st=sc?sc.scrollTop:0;
    h='<div class="head gh"><div><h2>외교</h2><div class="sub">'+Math.floor(tDays)+'일째 · 평판 '+Math.round(G.rep===undefined?60:G.rep)+'</div></div><button class="x" data-e="close">×</button></div>'+rlTensH()+'<div class="dp"><div class="dl">'+
     L.map(n=>{const D=G.dip[n],r=rel(PID,n);return '<button class="dn'+(n===govSel?' on':'')+(r<0?' en':'')+'" data-e="dsel:'+n+'" style="--nc:rgb('+NAT[n-1].col+')"><b>'+NAT[n-1].n+'</b><small>'+(r>0?'동맹':r<0?'교전':D.pact?'우방':D.nap?'불가침':D.gua?'보장':'')+'</small><em>'+(D.rel>0?'+':'')+Math.round(D.rel)+'</em></button>'}).join('')+'</div><div class="dd">'+(govSel?govDipRow(govSel):'')+'</div></div>';
    el.className='panel on '+ecoPanel;el.innerHTML=h;const s2=el.querySelector('.dl');if(s2)s2.scrollTop=st;return}
  el.className='panel on '+ecoPanel;setHTML(el,h)}
function govSet(k,v){if(k.slice(0,3)==='bg_'){bgSet(k.slice(3),v);return}if(['tax','wel','pol','con','mob','edu','milb'].includes(k))GOV[k]=clamp(+v,0,1)}
function govPTs(n,k,v){if(GOV.dip[n])govPT(n)[k]=+v}
function govInput(e,fin){const t=e.target;if(t&&t.dataset&&t.dataset.b&&GOV){if(fin){t.blur();botSet(t.dataset.b,t.value);if(typeof ecoRender==='function')ecoRender()}return}if(t&&t.dataset&&t.dataset.t&&GOV){if(fin||t.dataset.t==='pa'){if(t.tagName==='SELECT')t.blur();trSet(t.dataset.t,t.value)}return}const g=t&&t.dataset&&t.dataset.g;if(!g||!GOV)return;const [k,n]=g.split(':');
  if(t.type==='range'&&k[0]==='p'&&n){const v=+t.value,T=govPT(+n);T[k.slice(1)]=v;govPTs(+n,k.slice(1),v);const em=t.closest('label').querySelector('em');if(em)em.textContent=k==='pland'?govLandTxt(+n):k==='pmoney'?(v>0?'받음 '+v:v<0?'냄 '+(-v):'없음'):(v?v+'일':'없음');
    const pv=t.closest('.dr').querySelector('.pv');if(pv)pv.innerHTML=govBalH(+n);if(fin){govDrag=false;govV++;ecoKey='';cardKey2='';if(typeof ecoRender==='function')ecoRender();if(typeof renderCard==='function')renderCard()}else govDrag=true;return}
  if(t.type==='range'){const v=+t.value;if(n)govAct(k==='vtr'?'vtr':'eff',+n,v);else govSet(k,v);const em=t.closest('label').querySelector('em');if(em)em.textContent=k==='vtr'?Math.round(v*100)+'%':n?['없음','조금','보통','전력'][v]:gPct(v);if(fin){govDrag=false;govV++;ecoKey='';cardKey2=''}else govDrag=true;return}
  if(!fin)return;if(t.tagName==='SELECT'){t.blur();govAct(k,+n,t.value)}else govAct(k,+n);ecoKey='';cardKey2='';if(typeof ecoRender==='function')ecoRender();if(typeof renderCard==='function')renderCard()}

// 펼침 목록이 열려 있는 동안에는 화면을 다시 그리지 않는다(다시 그리면 목록이 저절로 닫힌다)
function selOpen(el){const a=document.activeElement;return !!(a&&(a.tagName==='SELECT'||a.type==='number')&&el.contains(a))}

/* 외교 제안: 왼쪽 전투 서열 아래에 작은 칸으로 하나씩 뜬다. 시간을 멈추지 않고 화면도 가리지 않는다. 맺기 / 안 맺기 가운데 고른다 */
let propQ=[];
function propWin(n){if(n&&!propQ.includes(n))propQ.push(n);propRender()}
function propRender(){if(MP.as)return;const el=document.getElementById('prop');if(!el)return;if(typeof held==='function'&&held(el))return;if(GOV)for(const k in GOV.dip)if(GOV.dip[k].prop&&!propQ.includes(+k))propQ.push(+k);propQ=pickMode||!GOV?[]:propQ.filter(m=>GOV.dip[m]&&GOV.dip[m].prop);const m=propQ[0],key=m?m+':'+propQ.length:'';if(el.dataset.k===key)return;el.dataset.k=key;
  if(!m){el.innerHTML='';return}const N=NAT[m-1],P=GOV.dip[m].prop;
  el.innerHTML='<div class="pq"><small>제안'+(propQ.length>1?' · 외 '+(propQ.length-1)+'건':'')+'</small><b>'+N.n+'</b><span>'+(P.txt||PROPN[P.k])+'</span><div><button data-p="yes:'+m+'" class="go">맺기</button><button data-p="no:'+m+'">안 맺기</button></div></div>'}
document.getElementById('prop').addEventListener('click',e=>{const b=e.target.closest('button[data-p]');if(!b)return;const [k,n]=b.dataset.p.split(':');govAct(k,+n);govV++;ecoKey='';cardKey2='';renderCard();propRender()});
setInterval(propRender,2000);
