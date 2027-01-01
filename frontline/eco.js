/* 전선 — 경제·도시·시설·모집·연구 (index.html의 전역 값을 부를 때 쓴다) */
let SBOX=false;const sbOn=()=>!!(ECO&&ECO.sb)&&!(typeof MP!=='undefined'&&MP.on); // 샌드박스: 재화 무한, 중점·연구 즉시, 외교 관계 직접 조절
let cityLock=new Uint8Array(1), roadPath=null, cities=[], ECO=null, selCity=null, ecoPanel='', ecoKey='', trenches=[], ecoAcc=0, recTab='inf';
const KD=u=>KIND[u.kd]||KIND.rifle;
for(const k in KIND){const K=KIND[k];if(K.rng===undefined)K.rng=1;if(K.cls==='inf')K.rng*=.3;else if(K.cls==='mech')K.rng*=.3;else if(K.cls==='art')K.rng*=.75} // 보병·전차는 군단 그림이 겹칠 만큼 바짝 붙어(약 0.25도) 싸운다. 포병은 그보다 멀리서 쏜다
const defKind=(type,nat)=>type==='arm'?(['GER','SOV','FRA','UKG','USA'].includes(nat)?'mtank':'ltank'):type==='air'?(nat==='GER'?'dive':'fighter'):type==='nav'?(['UKG','USA','JAP','FRA','ITA'].includes(nat)?'bb':'ca'):'rifle';
const unitTitle=u=>{const K=KD(u);return K.n+(K.cls==='nav'?' 함대':K.cls==='air'?' 비행단':' 군단')};
const natTech=(n,t)=>n===PID?!!(ECO&&ECO.tech[t]):!!(typeof AIE!=='undefined'&&AIE[n]&&AIE[n].tech&&AIE[n].tech[t]); // 교리는 봇에게도 똑같이 적용된다
const blitzF=(a,b)=>KD(a).cls==='mech'&&(b.flk||0)>=2&&natTech(a.nat,'blitz')?1.25:1;
// 전투 보정 ─ 주둔(방어시설)·산악·참호·총기
const fortB=u=>u.gar&&u.gar.fort?1.1:1;
const mtnB=u=>{const K=KD(u);return cellTF[cellAt(u.x,u.y)]<.6?(K.mtn||(K.cls==='mech'?.55:K.cls==='inf'?.8:1)):1}; // 산지: 산악병은 강해지고, 기계 병종은 크게, 다른 보병·기병은 조금 약해진다
// 특수병종의 능력
const homeIsle=u=>{const lo=LON(u.x),la=LAT(u.y);return lo>-8.6&&lo<2&&la>49.8&&la<59.5&&own[cellAt(u.x,u.y)]===u.nat};
const landed=u=>!u.sea&&u.landT!==undefined&&tDays-u.landT<7*TSC;
function spA(u){const id=KD(u).id;return id==='ss'?(u.str<=30?1.45:1):id==='homeguard'?(homeIsle(u)?2:1):id==='commando'?(u.sea?1.15:1)*(landed(u)?1.25:1):1}
function spD(u){const id=KD(u).id;return id==='ss'?(u.str<=30?1.45:1):id==='homeguard'?(homeIsle(u)?2:1):id==='commando'?(landed(u)?1.25:1):1}
const civilFoe=n=>NAT[n-1].c==='REB'||!!(GOV&&GOV.reb===n);
function kAtk(u){const K=KD(u);return spA(u)*(K.cls==='art'&&natTech(u.nat,'firepower')?1.2:1)*K.atk*(u.gm||1)*fortB(u)*mtnB(u)*(K.cls==='mech'&&shortOf(u.nat,'oil')?.7:1)*((K.cls==='air')&&shortOf(u.nat,'rubber')?.85:1)}
function kDef(u){const K=KD(u);return (K.cls==='inf'&&natTech(u.nat,'deepdef')?.8:1)/(K.def*spD(u)*fortB(u)*mtnB(u)*(u.trench?1.25:1))} // 받는 피해 배수
function kMob(u){const K=KD(u);return (K.cls==='mech'&&natTech(u.nat,'blitz')?1.2:1)*K.mob*(cellTF[cellAt(u.x,u.y)]<.6?(K.mtn?1.6:K.cls==='mech'?.75:1):1)*((K.cls==='mech')&&shortOf(u.nat,'oil')?.4:1)*(K.cls==='mech'&&shortOf(u.nat,'rubber')?.75:1)}
const kVs=(a,b)=>(KD(a).id==='ss'&&civilFoe(b.nat)?1.25:1)*(KD(a).vsMech&&KD(b).cls==='mech'?KD(a).vsMech:1)*(a.gmod&&GMOF[a.gmod]&&GMOF[a.gmod].vs[KD(b).cls]||1); // 총기 모델의 상대별 추가 데미지
// 무장: 총 모델이 없는 부대(봇 부대, 시작 부대)에 그 나라가 실제로 쓰던 모델을 준다. 자국 모델이 없으면 주로 들여오던 나라의 것
const GSRC={POL:'FRA',FIN:'SOV',HUN:'GER',ROM:'FRA',BUL:'GER',SLO:'GER',YUG:'FRA',GRE:'FRA',TUR:'GER',SPA:'GER',POR:'UKG',CHI:'GER',MAN:'JAP',SIA:'JAP',MON:'SOV',TIB:'UKG',NEP:'UKG',BHU:'UKG',CAN:'UKG',AUS:'UKG',NZL:'UKG',SAF:'UKG',IRE:'UKG',EGY:'UKG',IRQ:'UKG',ICE:'UKG',OMA:'UKG',
 NET:'GER',BEL:'FRA',LUX:'FRA',DEN:'GER',NOR:'GER',SWE:'GER',SWI:'GER',EST:'UKG',LAT:'UKG',LIT:'FRA',IRN:'GER',AFG:'UKG',SAU:'UKG',YEM:'ITA',ARG:'GER',BRA:'GER',CHL:'GER',BOL:'GER',PAR:'GER',URU:'GER',PER:'GER',COL:'GER',VEN:'GER',ECU:'GER',MEX:'GER',CUB:'USA',PAN:'USA',GUA:'USA',HON:'USA',ELS:'USA',NIC:'USA',COS:'USA',DOM:'USA',HAI:'USA',LIB:'USA',REB:'GER'};
function armU(u){u.armed=1;if(u.gmod)return;const K=KD(u);if(!K.gun||!NAT[u.nat-1])return;const c=K.gun[0],code=NAT[u.nat-1].c,G=GUNC[c].g;
  const T=(c==='rifle'&&code==='USA'?['semi']:[]).concat(G.map(g=>g[0])).filter(t=>GMODEL[t]),has=(t,n)=>GMODEL[t].find(x=>x[2]===n); // 자국 모델이 있는 총 종류를 먼저, 없으면 들여오던 나라의 것
  const t=T.find(t=>has(t,code))||T.find(t=>has(t,GSRC[code]))||T[0];if(!t)return;const L=GMODEL[t],m=has(t,code)||has(t,GSRC[code])||has(t,'GER')||L[0];u.gmod=m[0];u.gm=(u.gm||1)*GUNOF[t].m*GMOF[m[0]].m}
const kTF=u=>{const k=cellAt(u.x,u.y),t=cellTF[k],f=typeof cellFor!=='undefined'?cellFor[k]:0;return KD(u).mtn?Math.max(t,.9):KD(u).cls==='inf'?(.8+.2*t)*(1-.08*f):(.45+.55*t)*(1-.3*f)} // 숲: 보병은 조금, 기병·기계·포병은 크게 느려진다; // 산악·고원에서도 기어가듯 멈춰 보이지 않게 하한을 둔다

/* ───── 재화 그림 ───── */
const IS='stroke="#14181c" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"',ingot=f=>'<path d="M3 17l3.5-8h11l3.5 8z" fill="'+f+'" '+IS+'/><path d="M8 11.5h8" stroke="rgba(255,255,255,.45)" stroke-width="1.2" stroke-linecap="round"/>';
const gunI=(len,o)=>{o=o||{};const w=o.w||2.2,x1=3+len;return '<path d="M2 15l4.5-3.5h4v2.4L7 16.8l-1 2.2H2.6z" fill="'+(o.metal?'#3b4046':'#8a5f3a')+'" '+IS+'/><path d="M9.5 '+(12.6-w/2)+'h'+(x1-9.5)+'v'+w+'H9.5z" fill="'+(o.c||'#5d646b')+'" '+IS+'/>'+
  (o.mag?'<path d="M11 13.6h2.6l'+(o.mag>1?'1.6 5.4':'0 3.8')+'h-2.6z" fill="#2b2f34" '+IS+'/>':'')+(o.bipod?'<path d="M'+(x1-4)+' 13.6l-2 6M'+(x1-4)+' 13.6l2 6" fill="none" '+IS+'/>':'')+(o.tri?'<path d="M12 14l-5 7M12 14l1 7M12 14l6 7" fill="none" '+IS+'/>':'')+(o.brake?'<path d="M'+(x1-.6)+' 9.8h2.4v5.6h-2.4z" fill="#2b2f34" '+IS+'/>':'')};
const ICO={
 money:'<circle cx="12" cy="12" r="8.5" fill="#e2b93b" '+IS+'/><circle cx="12" cy="12" r="4.8" fill="none" stroke="#8a6a12" stroke-width="1.4"/>',
 pop:'<circle cx="12" cy="7.5" r="4" fill="#e6bd9a" '+IS+'/><path d="M4 21c0-5 3.5-8 8-8s8 3 8 8z" fill="#7c8a9a" '+IS+'/>',
 wheat:'<path d="M12 22V8" fill="none" '+IS+'/><g fill="#e3c35a" '+IS+'><ellipse cx="12" cy="5" rx="2.2" ry="3.2"/><ellipse cx="8.2" cy="9" rx="2" ry="3" transform="rotate(-32 8.2 9)"/><ellipse cx="15.8" cy="9" rx="2" ry="3" transform="rotate(32 15.8 9)"/><ellipse cx="8.2" cy="14" rx="2" ry="3" transform="rotate(-32 8.2 14)"/><ellipse cx="15.8" cy="14" rx="2" ry="3" transform="rotate(32 15.8 14)"/></g>',
 meat:'<path d="M15.5 14.5l4 4" fill="none" stroke="#14181c" stroke-width="4.6" stroke-linecap="round"/><path d="M15.5 14.5l4 4" fill="none" stroke="#efe6d2" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="10" cy="10" rx="7" ry="5.6" transform="rotate(40 10 10)" fill="#b5483b" '+IS+'/><path d="M7 8.5c1.5-1.6 3.4-2 5-1.4" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="1.3" stroke-linecap="round"/>',
 wood:'<g fill="#8a5f3a" '+IS+'><rect x="3" y="5" width="16" height="6" rx="3"/><rect x="5" y="13" width="16" height="6" rx="3"/></g><g fill="#d9b98a" '+IS+'><ellipse cx="18" cy="8" rx="2" ry="3"/><ellipse cx="20" cy="16" rx="2" ry="3"/></g>',
 coal:'<path d="M3 17l2.5-6 4.5-4 5.5 1.5 5 5-2 6H6z" fill="#2a2d31" '+IS+'/><path d="M8 11l3-2.4 3 .8" fill="none" stroke="#7c848c" stroke-width="1.3" stroke-linecap="round"/>',
 iron:ingot('#8f979e'),copper:ingot('#c97b4a'),alu:ingot('#dbe3e8'),
 oil:'<path d="M12 2.5c4.5 6.5 6.5 9 6.5 12.5a6.5 6.5 0 0 1-13 0C5.500 11.5 7.5 9 12 2.5z" fill="#23262b" '+IS+'/><path d="M9 14.5c0 2 1.2 3.2 2.8 3.6" fill="none" stroke="#8d949b" stroke-width="1.3" stroke-linecap="round"/>',
 rubber:'<circle cx="12" cy="12" r="8.5" fill="#2b2e33" '+IS+'/><circle cx="12" cy="12" r="3.6" fill="#9aa0a6" '+IS+'/><path d="M12 3.5v3M12 17.500v3M3.500 12h3M17.500 12h3" stroke="#555a61" stroke-width="1.2"/>',
 powder:'<path d="M6 8c0-2 2.5-3 6-3s6 1 6 3v10c0 2-2.5 3-6 3s-6-1-6-3z" fill="#6b4a30" '+IS+'/><path d="M6 10.5c2 1.200 10 1.200 12 0M6 16c2 1.200 10 1.200 12 0" fill="none" stroke="#14181c" stroke-width="1.200"/><path d="M12 5c0-2 1.500-2.500 3-3.500" fill="none" stroke="#e0913a" stroke-width="1.400" stroke-linecap="round"/>',
 parts:'<g stroke="#14181c" stroke-width="5" stroke-linecap="butt"><path d="M12 2.500v19M2.500 12h19M5.300 5.300l13.400 13.400M18.700 5.300L5.300 18.700"/></g><g stroke="#aab2b8" stroke-width="2.600"><path d="M12 3.300v17.400M3.300 12h17.400M5.900 5.900l12.200 12.200M18.100 5.900L5.900 18.100"/></g><circle cx="12" cy="12" r="6.200" fill="#aab2b8" '+IS+'/><circle cx="12" cy="12" r="2.400" fill="#22272d"/>',
 barrel:'<path d="M4 19L19 6" fill="none" stroke="#14181c" stroke-width="6" stroke-linecap="round"/><path d="M4 19L19 6" fill="none" stroke="#7a8078" stroke-width="3.400" stroke-linecap="round"/><circle cx="19" cy="6" r="1.300" fill="#14181c"/>',
 helmet:'<path d="M4 15c0-6.500 3.500-10 8-10s8 3.500 8 10l2 2H2z" fill="#5f6b63" '+IS+'/><path d="M7.500 11c.600-2.200 2-3.400 4-3.800" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="1.300" stroke-linecap="round"/>',
 uniform:'<path d="M8 3.500l4 2.200 4-2.200 5.500 4.300-2.700 3.400-1.800-1.200V21H7V10l-1.800 1.200L2.500 7.800z" fill="#7c8a6a" '+IS+'/><path d="M12 5.700V21" stroke="#14181c" stroke-width="1.100"/><circle cx="13.800" cy="10" r=".8" fill="#e2b93b"/><circle cx="13.800" cy="14" r=".8" fill="#e2b93b"/>',
 steel:'<path d="M4 4h16v3.600h-5.600v8.800H20V20H4v-3.600h5.600V7.600H4z" fill="#6f8296" '+IS+'/>',
 armor:'<path d="M4 5h16v14H4z" fill="#5d6770" '+IS+'/><g fill="#c3cad0"><circle cx="7" cy="8" r="1"/><circle cx="17" cy="8" r="1"/><circle cx="7" cy="16" r="1"/><circle cx="17" cy="16" r="1"/></g><path d="M7 12h10" stroke="rgba(255,255,255,.3)" stroke-width="1.300"/>',
 turbine:'<circle cx="12" cy="12" r="9" fill="#9aa6b0" '+IS+'/><g fill="#55606c" '+IS+'><path d="M12 12c-1-4 0-6.500 2-8 1 3 .5 6-2 8z"/><path d="M12 12c4-1 6.500 0 8 2-3 1-6 .5-8-2z"/><path d="M12 12c1 4 0 6.500-2 8-1-3-.5-6 2-8z"/><path d="M12 12c-4 1-6.500 0-8-2 3-1 6-.5 8 2z"/></g><circle cx="12" cy="12" r="1.800" fill="#22272d"/>',
 engine:'<path d="M4 10h13v9H4z" fill="#70767c" '+IS+'/><g fill="#3b4046" '+IS+'><path d="M6 5.500h3V10H6zM11.500 5.500h3V10h-3z"/></g><path d="M17 13h4v3h-4" fill="#9aa0a6" '+IS+'/><path d="M7 14.500h7" stroke="rgba(255,255,255,.35)" stroke-width="1.300"/>',
 spade:'<path d="M12 3v10" fill="none" stroke="#14181c" stroke-width="3.600" stroke-linecap="round"/><path d="M12 3v10" fill="none" stroke="#8a5f3a" stroke-width="1.800" stroke-linecap="round"/><path d="M7.500 12.500h9v4c0 3-2 4.500-4.500 5.500-2.500-1-4.500-2.500-4.500-5.500z" fill="#aab2b8" '+IS+'/>',
 blade:'<path d="M5 19L19 4l1 0 0 1L6.500 20.500z" fill="#e3e7ea" '+IS+'/><path d="M4 15l5 5" fill="none" stroke="#14181c" stroke-width="3.400" stroke-linecap="round"/><path d="M4 15l5 5" fill="none" stroke="#c9b46a" stroke-width="1.800" stroke-linecap="round"/>',
 cannon:'<path d="M5 13.500L21 7" fill="none" stroke="#14181c" stroke-width="6" stroke-linecap="round"/><path d="M5 13.500L21 7" fill="none" stroke="#7a8078" stroke-width="3.600" stroke-linecap="round"/><circle cx="9" cy="16" r="4.600" fill="#2a2d31" '+IS+'/><circle cx="9" cy="16" r="1.300" fill="#8b8f88"/>',
 shell:'<path d="M8.500 21v-10c0-3.500 1.800-6 3.500-8 1.700 2 3.500 4.500 3.500 8v10z" fill="#c9a24a" '+IS+'/><path d="M8.500 11c0-3.500 1.800-6 3.500-8 1.700 2 3.500 4.500 3.500 8z" fill="#5a6068" '+IS+'/><path d="M8.500 17.500h7" stroke="#14181c" stroke-width="1.200"/>',
 nuke:'<g transform="rotate(38 12 12)"><path d="M9.300 3.200h5.400l1.100 4.300h-7.600z" fill="#5a6068" '+IS+'/><path d="M10.800 3.200v4.300M13.200 3.200v4.300" stroke="#14181c" stroke-width=".8"/><path d="M12 7.300c3.600 0 5.600 3 5.600 6.700 0 4-2.500 7.300-5.600 7.300s-5.600-3.300-5.600-7.300c0-3.700 2-6.700 5.600-6.700z" fill="#4c5448" '+IS+'/><path d="M6.700 11.600h10.600v2.500H6.700z" fill="#d9c53c"/><circle cx="12" cy="17" r=".9" fill="#d9c53c"/><path d="M12 17l-1.700-2.300h3.400zM12 17l2.700 .5-1.500 2.300zM12 17l-2.700 .5 1.500 2.300z" fill="#d9c53c"/></g>',
 boots:'<path d="M8 3.500h5.500v9l6 3v4.500H8z" fill="#3a2c22" '+IS+'/><path d="M8 17.500h11.500" stroke="#14181c" stroke-width="1.200"/>',
 mboots:'<path d="M8 3h5.500v8.500l6 3v4H8z" fill="#6a5238" '+IS+'/><path d="M9 18.500l1 3 1.200-3M13 18.500l1 3 1.200-3M17 18.500l1 3 1.200-3" fill="#c3cad0" stroke="#14181c" stroke-width=".9" stroke-linejoin="round"/>',
 rifle:gunI(19),semi:gunI(19,{mag:1}),carbine:gunI(15),lsemi:gunI(15,{mag:1}),smg:gunI(13,{mag:1,metal:1}),lmg:gunI(18,{mag:1,bipod:1}),ar:gunI(17,{mag:2}),
 hmg:gunI(18,{tri:1,w:4.4,c:'#7a8078',metal:1}),hmg2:gunI(19,{tri:1,w:2.6,metal:1}),atr:gunI(19.500,{bipod:1,brake:1}),atr2:gunI(19.500,{bipod:1,brake:1,w:3.400}),
 rp:'<path d="M9.500 3h5M10.500 3v6L5 19c-.600 1.200.200 2 1.300 2h11.400c1.100 0 1.900-.8 1.300-2l-5.500-10V3" fill="#d6e6ea" '+IS+'/><path d="M7.400 15.500h9.200L18.500 19c.4.800 0 1.200-.8 1.200H6.300c-.8 0-1.200-.4-.8-1.200z" fill="#4fa3c7"/>',
 gear:'<g fill="#c9a24a" '+IS+'><path d="M10 2h4v4h-4zM10 18h4v4h-4zM2 10h4v4H2zM18 10h4v4h-4z"/><path d="M10 2h4v4h-4z" transform="rotate(45 12 12)"/><path d="M10 2h4v4h-4z" transform="rotate(135 12 12)"/><path d="M10 2h4v4h-4z" transform="rotate(225 12 12)"/><path d="M10 2h4v4h-4z" transform="rotate(315 12 12)"/><circle cx="12" cy="12" r="7"/></g><circle cx="12" cy="12" r="3.200" fill="#22272d" '+IS+'/>',
 fineuni:'<path d="M8 3.500l4 2.200 4-2.200 5.500 4.300-2.700 3.400-1.800-1.200V21H7V10l-1.800 1.200L2.500 7.800z" fill="#26292e" '+IS+'/><path d="M12 5.700V21" stroke="#8d949b" stroke-width="1.100"/><path d="M7 15.500h10" stroke="#14181c" stroke-width="2.200"/><rect x="10.800" y="14.300" width="2.400" height="2.400" fill="#d5dade"/><circle cx="14" cy="9.500" r=".8" fill="#d5dade"/><circle cx="14" cy="12.300" r=".8" fill="#d5dade"/>',
 finecap:'<path d="M4 12c0-5 3.500-7.500 8-7.500s8 2.500 8 7.500z" fill="#26292e" '+IS+'/><path d="M4 12h16v3.200H4z" fill="#3a3e45" '+IS+'/><path d="M5 15.200h14l2.500 3.300H7.500z" fill="#14181c" '+IS+'/><circle cx="12" cy="8.600" r="1.500" fill="#d5dade"/>',
 rocketl:'<g fill="none" stroke="#14181c" stroke-width="4.600" stroke-linecap="round"><path d="M3 15L17 5M5.500 18.500l14-10M8 22l14-10"/></g><g fill="none" stroke="#7a8078" stroke-width="2.400" stroke-linecap="round"><path d="M3 15L17 5M5.500 18.500l14-10M8 22l14-10"/></g><g fill="#c0503c"><circle cx="17" cy="5" r="1.500"/><circle cx="19.500" cy="8.500" r="1.500"/><circle cx="22" cy="12" r="1.500"/></g>'};
const ic=(k,n)=>'<span class="ib" title="'+(RNAME[k]||k)+'"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true">'+(ICO[k]||ICO.parts)+'</svg>'+(n!=null?'<b>'+n+'</b>':'')+'</span>';

/* ───── 생산 사슬: 주문이 생기면 공장이 스스로 1차 → 2차 → 3차로 가공한다 ───── */
const REC={},MAKER={};for(const g of GOODS)if(g[3])REC[g[0]]={in:g[3],n:g[4],t:g[5]||1};for(const t of ['factory','arms'])for(const k of FAC[t].prod){MAKER[k]=t;if(!REC[k])REC[k]={in:null,n:1}}
const tierOf=k=>{const r=REC[k];if(!r||!r.in)return 1;let t=1;for(const i in r.in)t=Math.max(t,tierOf(i));return t+1};
const TIERS=[[],[],[],[]];for(const k in MAKER)TIERS[Math.min(3,tierOf(k))].push(k);
// 늘 쌓아 두려는 양(비축 목표): 이보다 적으면 공장이 채운다
const BUF={iron:40,copper:16,parts:30,barrel:20,helmet:16,uniform:16,steel:12,spade:3,blade:4,armor:6,engine:3,turbine:2,cannon:6,shell:8,boots:10,rifle:10,carbine:5,smg:3,lmg:2,hmg:3};
const gSee=k=>!GNAT[k]||GNAT[k]===myC(),glutF=g=>Math.max(.5,1/(1+Math.max(0,((ECO.res[g]||0)-100))/600)),lockWhy=k=>k==='nuke'?(!ECO.tech.nuke4?'연구 필요: 핵무기 완성':'원자연구소 필요'):GUNOF[k]&&GUNOF[k].t&&!ECO.tech[GUNOF[k].t]?'연구 필요: '+TECH[GUNOF[k].t].n:'',techOK=k=>gSee(k)&&(!GUNOF[k]||!GUNOF[k].t||ECO.tech[GUNOF[k].t])&&(k!=='nuke'||(!!ECO.tech.nuke4&&cities.some(c=>c.nat===PID&&c.fac.some(f=>f.t==='atomlab'))));
const DEF_LINE={factory:['steel','parts','iron','engine','copper'],arms:['rifle','shell','uniform','helmet','cannon','barrel','boots','armor','lmg']},defCnt={factory:0,arms:0};
const myFacs=()=>{const F=[];for(const c of cities)if(c.nat===PID&&!(c.nk>tDays))for(const f of c.fac)if(f.t==='factory'||f.t==='arms')F.push([c,f]);return F};
function planTick(d){const R=ECO.res,need={},mine=cities.filter(c=>c.nat===PID),want=(k,n)=>{need[k]=(need[k]||0)+n};
  // ① 모집 대기열이 기다리는 재료를 창고에서 받는다. 다 모이면 편성이 시작된다
  for(const c of mine)for(const q of c.q){if(!q.wait)continue;let left=0;
    for(const k in q.wait){if(k==='gun'&&q.pick){const n=q.wait.gun[1];if((R[q.pick]||0)>=n){R[q.pick]-=n;q.gm=GUNOF[q.pick].m;delete q.wait.gun}else{want(q.pick,n);left++}}
      else if(k==='gun'){const g=pickGun(q.wait.gun[0],q.wait.gun[1]);if(g){R[g[0]]-=q.wait.gun[1];q.gm=g[1];delete q.wait.gun}else{const G=GUNC[q.wait.gun[0]].g,P=ECO.pref[q.wait.gun[0]],gk=(G.find(x=>x[0]===P&&techOK(x[0]))||G.filter(x=>techOK(x[0])).pop())[0];want(gk,q.wait.gun[1]);left++}}
      else if((R[k]||0)>=q.wait[k]){R[k]-=q.wait[k];delete q.wait[k]}else{want(k,q.wait[k]);left++}}
    if(!left){q.wait=null;ecoKey='';cardKey2=''}}
  // ② 생산 라인: 공장은 플레이어가 정한 물건만 만든다. 같은 물건을 오래 만들수록 효율이 오르고, 바꾸면 절반을 잃는다
  const mp=ECO.tech.massprod?1.25:1;
  for(const [c,f] of myFacs()){
    if(f.line===undefined){const L=DEF_LINE[f.t].filter(techOK);f.line=L[defCnt[f.t]++%L.length];f.eff=.5} // 처음부터 있던 공장은 기본 라인을 받고 시작한다
    if(f.job){const SF=(GOV&&GOV.stF)||{};f.job.left-=(occCity(c)?.5:1)*d*TSC*(.35+.65*f.eff)*glutF(f.job.g)*(ECO.govF||1)*(f.t==='arms'?1+(SF.armsp||0)/100:1)*(['barrel','cannon','armor'].includes(f.job.g)?1+(SF.gunp||0)/100:1);f.eff=Math.min(1,f.eff+.012*d*(1+((GOV&&GOV.stF&&GOV.stF.eff)||0)/100));if(f.job.left<=0){R[f.job.g]=(R[f.job.g]||0)+f.job.n;ECO.made[f.job.g]=(ECO.made[f.job.g]||0)+f.job.n;if(pops.length<40)pops.push({c,g:f.job.g,n:f.job.n,t:performance.now()});f.job=null;ecoKey=''}}
    if(!f.job){f.idle='';const k=f.line;if(!k||!techOK(k))continue;const r=REC[k];let lack='';if(r.in)for(const i in r.in)if((R[i]||0)<r.in[i]){lack=i;break}
      if(lack){f.idle=lack;continue}
      if(r.in)for(const i in r.in)R[i]-=r.in[i];const T=2*TSC*(r.t||1)*speedF();f.job={g:k,n:(c.lvl>=4?2:1)*mp*r.n,left:T,t0:T}}}
  ECO.def={};ECO.need=need;ECO.urgent=need}
function setLine(f,k){if(f.line===k||(k&&!gSee(k)))return;f.line=k;f.eff=Math.max(.1,(f.eff||.5)*.5);f.idle='';ecoKey='';cardKey2=''}
let lineSel=-1,recSel='',recGun='',recMod='';
// 처음에는 제 나라 총만 쓸 수 있다(제 나라 총이 없는 종류는 첫 모델 하나). 동맹이나 무역 협정을 맺으면 그 나라 총을 들여온다
const modList=g=>{const L=GMODEL[g]||[],c=NAT[PID-1].c,own=L.filter(m=>m[2]===c),ok=m=>{const n=NID[m[2]];return n&&n!==PID&&(rel(PID,n)>0||GOV&&GOV.dip[n]&&GOV.dip[n].trade)};return (own.length?own:L.slice(0,1)).concat(L.filter(m=>m[2]!==c&&ok(m)&&!(own.length?0:m===L[0])))};
const modDef=g=>{const L=modList(g);return L.length?L[0][0]:''};
let pops=[];

/* ───── 시작 ───── */
// 도시 내구도: 다 깎이기 전에는 도시 둘레가 넘어가지 않고, 그 도시를 떨어뜨려야 도시 뒤쪽으로 전선이 넘어간다. 포병·폭격기·함포가 잘 깎고, 지키는 쪽 전투기는 폭격기를 막는다
const cityHpMax=c=>(60+c.lvl*40)*(c.fort?1.5:1);
let sgReg=null,sgLock=null,sgDirty=1,sgT=-1e9,sgArr=null;const sgSet=[];
const SG_K=26,SG_AIR={strat:5,dive:2.5,luft:2.5},SG_FTR={fighter:1,luft:.5};
function lockCity(c,v){sgDirty=1}
function sgBuild(){ // 주: 땅으로 이어진 가장 가까운 도시. 이웃한 주, 도시 둘레 칸, 도시를 빨리 찾는 바둑판
  const reg=new Int16Array(NC).fill(-1),q=new Int32Array(NC);let qh=0,qt=0;
  cities.forEach((c,i)=>{if(reg[c.k]<0){reg[c.k]=i;q[qt++]=c.k}});
  while(qh<qt){const k=q[qh++],x=k%GW,r=reg[k];for(const m of [x>0?k-1:-1,x<GW-1?k+1:-1,k-GW,k+GW]){if(m<0||m>=NC||!cellLand[m]||reg[m]>=0)continue;reg[m]=r;q[qt++]=m}}
  const cells=cities.map(()=>[]),adj=cities.map(()=>new Set()),core=cities.map(()=>[]),B={};
  for(let k=0;k<NC;k++){const r=reg[k];if(r<0)continue;cells[r].push(k);const a=(k+1)%GW?reg[k+1]:-1,b=k+GW<NC?reg[k+GW]:-1;if(a>=0&&a!==r){adj[r].add(a);adj[a].add(r)}if(b>=0&&b!==r){adj[r].add(b);adj[b].add(r)}}
  cities.forEach((c,i)=>{const nx=Math.ceil((.45*DEG)/CW),ny=Math.ceil((.45*DEG)/CH),x0=c.k%GW,y0=(c.k/GW)|0;for(let dy=-ny;dy<=ny;dy++)for(let dx=-nx;dx<=nx;dx++){const x=x0+dx,y=y0+dy;if(x<0||y<0||x>=GW||y>=GH||Math.hypot(dx*CW,dy*CH)>(.45*DEG))continue;const m=y*GW+x;if(cellLand[m])core[i].push(m)}
    const key=Math.floor(c.x/(2*DEG))+','+Math.floor(c.y/(2*DEG));(B[key]||(B[key]=[])).push(i)});
  sgReg={reg,cells,adj:adj.map(s=>[...s]),core,B,n:cities.length}}
const sgNear=(x,y,f)=>{const bx=Math.floor(x/(2*DEG)),by=Math.floor(y/(2*DEG));for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const L=sgReg.B[(bx+i)+','+(by+j)];if(L)for(const q of L)f(q)}};
const sgUp=c=>c.nat&&warN[c.nat]&&own[c.k]===c.nat; // 제 주인이 쥐고 싸우는 도시
function sgLocks(){ // 잠금: 3 도시가 선 칸(내구도가 남은 동안), 2 도시의 뒤쪽(적이 오는 반대편으로 뻗는 띠. 서 있는 군단 발밑만 넘어간다). 도시에서 떨어진 옆쪽 땅은 그대로 밀린다
  if(!sgReg||sgReg.n!==cities.length)sgBuild();if(!sgLock||sgLock.length!==NC)sgLock=new Uint8Array(NC);
  if(sgArr===cityLock)for(const k of sgSet){sgLock[k]=0;if(cityLock[k]!==1)cityLock[k]=0}sgSet.length=0;sgArr=cityLock;sgDirty=0;sgT=tDays;
  const S=sgReg,put=(k,v)=>{if(sgLock[k]<v){if(!sgLock[k])sgSet.push(k);sgLock[k]=v;if(cityLock[k]!==1)cityLock[k]=v}},G=units.filter(u=>!u.dead&&isG(u)&&!u.sea&&warN[u.nat]),R=1.7*DEG,nx=Math.ceil(R/CW),ny=Math.ceil(R/CH);
  cities.forEach((c,i)=>{if(!(sgUp(c)&&c.hp>0))return;const mine=o=>o===c.nat||o&&rel(c.nat,o)>0;
    for(const k of S.core[i])if(mine(own[k])&&Math.hypot((k%GW-c.k%GW)*CW,(((k/GW)|0)-((c.k/GW)|0))*CH)<=.16*DEG)put(k,3);
    let e=null,ed=6*DEG;for(const u of G)if(rel(u.nat,c.nat)<0){const d=Math.hypot(u.x-c.x,u.y-c.y);if(d<ed){ed=d;e=u}}if(!e||ed<1)return;
    const ax=(c.x-e.x)/ed,ay=(c.y-e.y)/ed,x0=c.k%GW,y0=(c.k/GW)|0; // 적에게서 도시로 가는 방향: 그 너머가 뒤쪽
    for(let dy=-ny;dy<=ny;dy++)for(let dx=-nx;dx<=nx;dx++){const x=x0+dx,y=y0+dy;if(x<0||y<0||x>=GW||y>=GH)continue;const px=dx*CW,py=dy*CH,t=px*ax+py*ay,w=Math.abs(px*ay-py*ax);if(t<.1*DEG||t>1.5*DEG||w>.3*DEG+.3*t)continue;const m=y*GW+x;if(cellLand[m]&&mine(own[m]))put(m,2)}})} // 띠: 도시에서 적 반대편으로 뻗고 뒤로 갈수록 조금 넓어진다. 도시를 둘러싼 원이 아니다
function siegeTick(d){if(!cities.length||typeof units==='undefined')return;if(sgDirty||cityLock!==sgArr||tDays-sgT>=1||tDays<sgT)sgLocks();
  const S=sgReg,n=cities.length,gd=new Float32Array(n),ad=new Float32Array(n),ab=new Float32Array(n),nd=new Float32Array(n),near=new Uint8Array(n),df=new Float32Array(n),by={},A=[],F=[],N=[];
  for(const c of cities){const m=cityHpMax(c);if(c.hp===undefined||!c.hpMax){c.hp=c.hpMax=m}else if(c.hpMax!==m){c.hp=c.hp/c.hpMax*m;c.hpMax=m}}
  for(const u of units){if(u.dead||!warN[u.nat])continue;const K=KD(u);
    if(u.type==='air'){if(SG_AIR[K.id])A.push(u);if(SG_FTR[K.id])F.push(u);continue}
    if(u.type==='nav'){if(!K.sub)N.push(u);continue}
    if(u.sea||(u.rout&&!u.cut&&u.stock>.05))continue;const pw=Math.min(1.5,power(u)),p=(.35+.65*pw)*(K.cls==='art'?3:K.cls==='mech'?1.3:1)*SG_K*d;
    sgNear(u.x,u.y,i=>{const c=cities[i];if(!sgUp(c))return;const dd=Math.hypot(c.x-u.x,c.y-u.y);if(rel(u.nat,c.nat)<0){if(dd<2*DEG)near[i]=1}else if(dd<DEG&&(u.nat===c.nat||rel(u.nat,c.nat)>0))df[i]+=.5*pw*SG_K*d}); // 지키는 군단의 힘만큼은 깎이지 않는다
    {let b=-1,bd=(u.path.length?.9:.3)*DEG;const L=u.path.length?u.path[u.path.length-1]:u;sgNear(u.x,u.y,i=>{const c=cities[i];if(!sgUp(c)||rel(u.nat,c.nat)>=0||Math.hypot(c.x-L.x,c.y-L.y)>.3*DEG)return;const dd=Math.hypot(c.x-u.x,c.y-u.y);if(dd<bd){bd=dd;b=i}});if(b>=0){gd[b]+=p;const M=by[b]||(by[b]={});M[u.nat]=(M[u.nat]||0)+p;u.sgE=tDays;u.sgX=cities[b].x;u.sgY=cities[b].y-6}}} // 적 도시를 목적지로 삼고 그 앞까지 온 군단이 깎는다: 수비대와 맞붙어 문 앞에 멈춰 서도 깎고, 보급이 끊겨도 힘의 3분의 1은 낸다
  for(const u of N){let b=-1,bd=1.6*DEG;for(const i in by){const c=cities[i];if(!c.coast)continue;let ok=0;for(const m in by[i])if(+m===u.nat||rel(u.nat,+m)>0)ok=1;if(!ok)continue;const dd=Math.hypot(c.x-u.x,c.y-u.y);if(dd<bd){bd=dd;b=+i}}if(b>=0)nd[b]+=KD(u).atk*(u.str/100)*u.q*(u.size||1)*2*SG_K*d} // 함포: 아군 지상군이 치고 있는 해안 도시만
  for(const u of A){const K=KD(u);let b=-1,bd=1e9; // 폭격기: 떠 있으면 발밑의 적 도시, 기지에 있으면 작전 반경 안에서 아군이 치고 있는 가장 가까운 도시
    if(!u.atBase){const L=u.path.length?u.path[u.path.length-1]:u;bd=.6*DEG;sgNear(L.x,L.y,i=>{const c=cities[i];if(!sgUp(c)||rel(u.nat,c.nat)>=0||Math.hypot(c.x-u.x,c.y-u.y)>1.2*DEG)return;const dd=Math.hypot(c.x-L.x,c.y-L.y);if(dd<bd){bd=dd;b=i}})}
    else if(u.stock>.5){bd=AIR_RANGE*K.range;for(const i in by){const c=cities[i];let ok=0;for(const m in by[i])if(+m===u.nat||rel(u.nat,+m)>0)ok=1;if(!ok)continue;const dd=Math.hypot(c.x-u.bx,c.y-u.by);if(dd<bd){bd=dd;b=+i}}}
    if(b>=0){const w=(u.str/100)*(u.size||1);ad[b]+=w*u.q*SG_AIR[K.id]*(1+.6*gS(u,'atk'))*SG_K*d;ab[b]+=w;u.sgC=tDays}}
  for(let i=0;i<n;i++){const c=cities[i];if(!sgUp(c)){continue}
    if(ad[i]>0){let f=0;for(const u of F)if((u.nat===c.nat||rel(u.nat,c.nat)>0)&&Math.hypot(u.x-c.x,u.y-c.y)<2.5*DEG)f+=(u.str/100)*(u.size||1)*SG_FTR[KD(u).id];ad[i]*=clamp(1-f/ab[i],0,1);if(c.fac.length&&Math.random()<ad[i]/(SG_K*5)*.008){const q=Math.floor(Math.random()*c.fac.length),ft=c.fac.splice(q,1)[0];c.fort=c.fac.some(x=>x.t==='fort');c.hpMax=cityHpMax(c);c.hp=Math.min(c.hp,c.hpMax);ecoKey='';if(typeof log==='function'&&(c.nat===PID||rel(PID,c.nat)!==0))log(c.name+' 폭격 — '+FAC[ft.t].n+' 파괴',c.nat===PID||rel(PID,c.nat)>0,1)}} // 폭격: 전략폭격기 한 군단이 반년에 한 번꼴로 그 도시 시설 하나를 부순다
    const t=Math.max(0,gd[i]-df[i])+ad[i]+nd[i];
    if(t<=0){if(c.hp<c.hpMax&&!near[i])c.hp=Math.min(c.hpMax,c.hp+c.hpMax*.02*d);continue} // 적이 물러나야 다시 찬다
    c.hp=Math.max(0,c.hp-t);c.sg=tDays;if(ad[i]+nd[i]>0&&Math.random()<d*3&&typeof fx!=='undefined'){const j=()=>(Math.random()-.5)*16;fx.push({k:'f',x:c.x+j(),y:c.y+j(),t:0,life:.3+Math.random()*.3})}
    if(c.hp>0||!by[i])continue; // 내구도가 다해도 지상군이 닿아 있어야 함락된다. 지키던 군단은 무너져 물러난다
    let w=0,wv=0;for(const m in by[i])if(by[i][m]>wv){wv=by[i][m];w=+m}const old=c.nat;
    for(const u of units)if(!u.dead&&u.type!=='air'&&u.type!=='nav'&&!u.sea&&rel(u.nat,w)<0&&Math.hypot(u.x-c.x,u.y-c.y)<.45*DEG){u.org=Math.min(u.org,8);u.gar=null}
    for(const k of S.core[i]){const o=own[k];if(S.reg[k]!==i||!o||!(o===old||rel(w,o)<0))continue;own[k]=freed(w,k);ctl[k]=.6;hadSup[k]=1;sgLock[k]=0;cityLock[k]=0;dirtyCell(k%GW,(k/GW)|0)}
    sgDirty=1;if(old===PID||w===PID||rel(PID,w)>0&&rel(PID,old)<0)log(c.name+' 함락',old===PID,c.lvl>=4)}}
// 주(州) 경계: 도시마다 가까운 도시들과의 수직이등분선으로 칸을 잘라, 선 둘레가 서서히 옅어지는 그림을 만들어 지형 그리개에 넘긴다
let statePath=null;
const near1=(k,nt)=>cellNat[k-1]===nt&&cellNat[k+1]===nt&&cellNat[k-GW]===nt&&cellNat[k+GW]===nt; // 국경 바로 옆 칸에서는 멈춘다
function stateTex(){const f=1;
  const B=5*DEG,segs=[];
  for(const a of cities){let P=[[a.x-B,a.y-B,0],[a.x+B,a.y-B,0],[a.x+B,a.y+B,0],[a.x-B,a.y+B,0]];
    const N=cities.filter(b=>b!==a&&Math.abs(b.x-a.x)<2*B&&Math.abs(b.y-a.y)<2*B).map(b=>[(b.x-a.x)**2+(b.y-a.y)**2,b]).sort((p,q)=>p[0]-q[0]).slice(0,18);
    for(const [d2,b] of N){const mx=(a.x+b.x)/2,my=(a.y+b.y)/2,nx=b.x-a.x,ny=b.y-a.y,ins=p=>(p[0]-mx)*nx+(p[1]-my)*ny<=0,Q=[];
      for(let i=0;i<P.length;i++){const A=P[i],C=P[(i+1)%P.length],ia=ins(A),ib=ins(C);if(ia!==ib){const da=(A[0]-mx)*nx+(A[1]-my)*ny,db=(C[0]-mx)*nx+(C[1]-my)*ny,t=da/(da-db),I=[A[0]+(C[0]-A[0])*t,A[1]+(C[1]-A[1])*t];if(ia){Q.push(A);Q.push([I[0],I[1],b])}else Q.push([I[0],I[1],A[2]])}else if(ia)Q.push(A)}
      P=Q;if(P.length<3)break}
    for(let i=0;i<P.length;i++)if(P[i][2]){const C=P[(i+1)%P.length];if(P[i][2].on===a.on)segs.push(P[i][0],P[i][1],C[0],C[1],a.on)}}   // 다른 나라와 맞닿는 쪽은 국경선이 따로 있으니 긋지 않는다
  // 땅 위에 놓인 부분만 남긴다(바다를 건너는 선은 그리지 않는다)
  statePath=new Path2D();const st=CW*.5;
  for(let i=0;i<segs.length;i+=5){const x0=segs[i],y0=segs[i+1],dx=segs[i+2]-x0,dy=segs[i+3]-y0,nt=segs[i+4],L=Math.hypot(dx,dy),n=Math.max(1,Math.ceil(L/st));let on=false;
    for(let q=0;q<=n;q++){const x=x0+dx*q/n,y=y0+dy*q/n,kk=x>GX0&&y>GY0&&x<GX0+GWW&&y<GY0+GHH?cellAt(x,y):-1,ok=kk>=0&&cellLand[kk]&&cellNat[kk]===nt&&near1(kk,nt);if(ok){if(!on){statePath.moveTo(x,y);on=true}else if(q===n)statePath.lineTo(x,y)}else if(on){statePath.lineTo(x0+dx*(q-1)/n,y0+dy*(q-1)/n);on=false}}}}
// 한 나라의 살림 장부를 새로 만든다 (PID 나라 기준)
function ecoNew(){
  const code=NAT[PID-1].c;
  const ECO={res:{money:600,pop:40,wheat:80,meat:50,wood:60,coal:80,iron:60,copper:20,oil:60,rubber:8,alu:16,powder:40,parts:36,barrel:24,helmet:20,uniform:20,
        steel:14,armor:8,turbine:2,engine:4,cannon:8,shell:6,boots:10,mboots:0,spade:4,blade:6,rifle:10,semi:0,carbine:6,lsemi:0,smg:3,lmg:3,ar:0,hmg:4,hmg2:0,atr:0,atr2:0},
       rp:3,tech:{},cur:null,pref:{},inc:{},use:{},short:{},n:{},aiT:15,def:{},need:{},urgent:{},made:{}};
  {const M=NRES[code]||NRES._,R=ECO.res;for(const k of ['oil','coal','iron','copper','alu','wheat','meat']){const m=M[k]===undefined?1:M[k];R[k]=Math.round(R[k]*clamp(.4+.6*m,.4,1.8))}if(['UKG','FRA','NET','USA'].includes(code))R.rubber*=2;for(const k in R)if(k!=='money'&&k!=='pop')R[k]=Math.round(R[k]*.9)} // 나라마다 비축이 다르다: 독일·영국·이탈리아는 석유가 적다
  {const g=t=>{if(ECO.tech[t])return;ECO.tech[t]=1;for(const r of TECH[t].req||[])g(r)};for(const t of startTech(code))g(t);ECO.tv=1} // 처음부터 가진 연구는 그 선행 연구도 함께 가진다
  return ECO}
function ecoInit(){
  cities=[];trenches=[];selCity=null;ecoPanel='';ecoAcc=0;
  for(const n in CITY){const c=CITY[n];let x=X(c[0]),y=Y(c[1]);if(!(x>GX0+CW*2&&y>GY0+CH*2&&x<GX0+GWW-CW*2&&y<GY0+GHH-CH*2))continue;
    let k=cellAt(x,y),coast=false;
    if(!cellLand[k]){let best=-1,bd=9;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const m=k+dy*GW+dx;if(cellLand[m]&&!blocked[m]){const d=dx*dx+dy*dy;if(d<bd){bd=d;best=m}}}if(best<0)continue;k=best}
    for(let dy=-3;dy<=3&&!coast;dy++)for(let dx=-3;dx<=3;dx++)if(!cellLand[k+dy*GW+dx]){coast=true;break}
    if(PORTC.includes(n))coast=true;
    const lvl=clamp(5-c[2],1,5),h=(n.charCodeAt(0)*7+n.length*13+Math.round(c[0]*3))%4;
    const ct={id:cities.length,name:n,x,y,k,lvl,coast,sp:c[4]||null,on:cellNat[k],nat:own[k],fac:[],q:[],build:null,fort:false};
    const add=t=>{if(ct.fac.length<SLOTS[lvl])ct.fac.push({t,job:null,p:0,idle:''})};
    // 처음부터 있는 시설: 칸을 한두 개는 비워 둔다
    if(lvl>=3)add('market');if(coast&&lvl>=3)add('port');
    if(lvl>=4){add('factory',['parts','iron','copper','steel'][h]);add('arms',['barrel','helmet','uniform','rifle'][h])}
    else if(lvl===3&&!coast)h%2?add('factory',h>2?'iron':'parts'):add('arms',h?'barrel':'uniform');
    if(lvl===5){add('academy');add('lab');if(!coast)add('airfield')}
    if(lvl===4&&h<2&&!coast)add('academy');
    if(lvl===2&&h<2)add(coast?'port':'market');
    if(own[k]&&NAT[own[k]-1].c==='GER'&&!ct.fac.some(f=>f.t==='arms')){if(ct.fac.length>=SLOTS[lvl]){const i=ct.fac.findIndex(f=>f.t==='market');if(i>=0)ct.fac.splice(i,1)}add('arms')} // 독일은 재군비 중: 도시마다 군수공장이 있다
    ct.fort=ct.fac.some(f=>f.t==='fort');ct.hp=ct.hpMax=cityHpMax(ct);cities.push(ct)}
  cityLock=new Uint8Array(NC);
  // 길: 도시마다 같은 땅덩이의 가까운 도시 둘과 잇는다
  roadPath=new Path2D();{const seen={};for(const a of cities){const L=cities.filter(b=>b!==a&&Math.abs(b.x-a.x)<7*DEG&&(!landComp||landComp[b.k]===landComp[a.k])).map(b=>[Math.hypot(b.x-a.x,b.y-a.y),b]).sort((p,q)=>p[0]-q[0]).slice(0,2);
    for(const [d,b] of L){const key=Math.min(a.id,b.id)+'-'+Math.max(a.id,b.id);if(seen[key]||d>7*DEG)continue;seen[key]=1;wavyLine(roadPath,a.x,a.y,b.x,b.y,(a.id*13+b.id*7)%97,-d*.06*(((a.id+b.id)%3)-1),true)}}} // 길: 크게 한 번 휘고 잘게 굽이친다
  ECO=ecoNew();ECO.sb=SBOX?1:0;pops=[];
  for(const u of units){u.gar=null;u.trench=false}
  ecoTick(0);ecoBar()}
const myC=()=>NAT[PID-1]?NAT[PID-1].c:'';
const hasKind=k=>{const K=KIND[k];if(K.nat&&K.nat!==myC())return false;if(K.foc)return !!(GOV&&GOV.foc&&GOV.foc.done[K.foc]);return START_KINDS.includes(k)||!!(K.tech&&ECO.tech[K.tech])};
const focName=K=>{const T=typeof FOCUS!=='undefined'&&FOCUS[K.nat],N=T&&T.tree.find(x=>x.id===K.foc);return N?N.n:''};
const eraNow=()=>{let e=0;for(let i=0;i<ERAS.length;i++)if(tDays>=ERAS[i][1])e=i;return e};
const speedF=()=>ECO.tech.logistics?.75:1;

/* ───── 하루 흐름 ───── */
/* ───── 봇 나라의 경제: 공장을 짓고, 공장 수만큼 징집한다 ───── */
// 봇 나라의 연구: 시작 연구에서 출발해 시설 수에 비례해 하나씩 익힌다
const AI_ORD=['std','manuf','tank','howitzer','fieldart','engine','mtank'];
function aiTech(n,A){if(!A.tech){A.tech={};const g=t=>{if(A.tech[t])return;A.tech[t]=1;for(const r of TECH[t].req||[])g(r)};for(const t of startTech(NAT[n-1].c))g(t);if(MAJ.includes(NAT[n-1].c)&&A.tech.std)g('howitzer')}return A.tech}
const aiKd=(n,A,kd)=>{const T=aiTech(n,A),ok=k=>!KIND[k].tech||T[KIND[k].tech];return NAT[n-1].c==='ETH'?'native':NAT[n-1].c==='FIN'?'mountain':NAT[n-1].c==='SOV'&&rlBigWar(n)&&Math.random()<.65?'militia':ok(kd)?kd:ok('rifle')?'rifle':'militia'};
const AIE={},AI_KD=['rifle','rifle','rifle','light','rifle','field','ltank','rifle','mtank','howitzer'];let aiAcc=0;
function aiEco(d){aiAcc+=d;if(aiAcc<1)return;const dd=aiAcc;aiAcc=0;const by={},cnt={};
  for(const c of cities){if(c.nat&&c.nat!==PID&&!MP.hum[c.nat]&&!(c.nk>tDays))(by[c.nat]||(by[c.nat]=[])).push(c)}
  for(const u of units)if(!u.dead&&isG(u))cnt[u.nat]=(cnt[u.nat]||0)+1;
  for(const k in by){const n=+k,C=by[k],A=AIE[n]||(AIE[n]={bp:0,rp:0,n:0,cap:Math.max(3,Math.round((cnt[n]||0)*1.5)+2)}),war=!!warN[n];
    let fac=0,lvs=0;for(const c of C){fac+=c.fac.length*(occCity(c)?.5:1);lvs+=c.lvl}const capC=rlCap(n),armF=1-clamp(((cnt[n]||0)/capC-1)*.5,0,.35); // 도시가 받쳐 주는 군단 수와, 그것을 넘겼을 때의 생산 불이익
    // 건설: 빈 칸이 있는 가장 큰 도시에 공장·군수공장을 번갈아 짓는다
    const sb=(A.sab&&A.sab>tDays?.5:1)*(fearOn(n)?.5:1); // 파업 선동을 당한 나라는 건설·징집이 더디다
    A.bp+=armF*sb*dd*(.012+fac*.0016)*(war?1.4:1)*(1+.05*Math.min(6,wTrades(n))); // 무역 상대가 많을수록 빨리 짓는다
    if(A.bp>=1){let best=null;for(const c of C)if(c.fac.length<SLOTS[c.lvl]&&(!best||c.lvl>best.lvl))best=c;if(best){A.bp-=1;const has=t=>best.fac.some(f=>f.t===t),seq=['factory','arms','fort','factory','market','arms','academy','airfield','lab','port'];let t=seq[A.n++%seq.length];if((t==='port'&&!best.coast)||(['fort','academy','airfield','lab','port','market'].includes(t)&&has(t)))t=(A.n%2)?'arms':'factory';best.fac.push({t,job:null,p:0,idle:'',line:null,eff:.1});if(MAJ.includes(NAT[n-1].c)&&typeof wNews==='function'&&Math.random()<.25)wNews(natName(n)+': '+best.name+'에 '+FAC[t].n+' 건설',0)}else A.bp=1}
    // 징집: 전쟁 중이면 공장 수에 비례해 새 군단을 뽑는다(상한은 처음 병력의 1.8배+2)
    const arm=NAT[n-1].c==='GER'&&WD&&WD.bf&&WD.bf[n]&&WD.bf[n].done.a?1:0; // 재군비를 선언한 독일은 평시에도 전시처럼 군을 늘린다
    if(arm&&!A.arm){A.arm=1;rlMp(n);RL().mp0[n]=Math.max(RL().mp0[n],30)}
    A.rp+=(war&&typeof rlLow==='function'?rlLow(n,rlCap(n)):1)*(NAT[n-1].c==='SOV'&&rlBigWar(n)?3.5:NAT[n-1].c==='CHI'&&war?1.6:1)*armF*sb*dd*(war?.02+Math.min(fac,40)*.003:(.003+Math.min(fac,40)*.0004)*(A.thr?2.2:1)*(arm?3:1)); // 시설이 많아도(식민지 도시 포함) 징집 속도는 40곳분까지만
    if(A.rp>=1&&rlMp(n)>=1&&(cnt[n]||0)<(war||arm?capC:Math.min(capC,Math.round((A.cap-2)/1.5*1.15)+1))){let best=null,bs=-1e9;const foe=war?units.filter(e=>!e.dead&&!e.sea&&isG(e)&&rel(n,e.nat)<0):[];for(const c of C)if(ctl[c.k]>=.5&&!occCity(c)&&cityGar(c,n)<(war?4:2)){let nd=foe.length?80:9;for(const e of foe){const q=Math.hypot(e.x-c.x,e.y-c.y)/DEG;if(q<nd)nd=q}const sc=c.lvl+c.fac.length*.3-(nd<3?100-nd*10:foe.length?nd*.25:0);if(sc>bs){bs=sc;best=c}} /* 적이 3도 안에 와 있는 도시에서는 뽑지 않는다(다른 도시가 없을 때만 가장 먼 곳에서): 갓 뽑은 군단이 전선에서 바로 죽지 않게 */
      if(best){A.rp-=1;let kd=AI_KD[(A.n+(cnt[n]||0))%AI_KD.length];if(!KIND[kd]||KIND[kd].cls==='nav'||KIND[kd].cls==='air'||fac<4&&kd!=='rifle'&&kd!=='light')kd='rifle';kd=aiKd(n,A,kd);{A.rn=(A.rn||0)+1;const af=A.rn%6===5&&MAJ.includes(NAT[n-1].c)&&C.find(c=>ctl[c.k]>=.5&&c.fac.some(f=>f.t==='airfield'));if(af&&units.reduce((s,e)=>s+(!e.dead&&e.nat===n&&e.type==='air'),0)<6){const T=aiTech(n,A),an=(A.an=(A.an||0)+1),b=T.stratbomb&&an%3===0?'strat':T.divebomb?'dive':'fighter';kd=an%2?'fighter':b;best=af}}rlMpUse(n);const u=spawnUnit(best,kd,1,n);if(!war&&MAJ.includes(NAT[n-1].c)&&typeof wNews==='function')wNews(natName(n)+': '+best.name+'에서 '+KIND[kd].n+' 군단 창설',0);if(war&&rel(PID,n)<0)log(natName(n)+': '+best.name+'에서 '+KIND[kd].n+' 군단 징집',rel(PID,n)<0)}}
    else if(A.rp>3)A.rp=3;
    aiTech(n,A);A.tp=(A.tp||0)+dd*(.001+Math.min(fac,40)*.00015)/3;if(A.tp>=1){A.tp=0;const t=AI_ORD.find(t=>!A.tech[t]&&(TECH[t].req||[]).every(r=>A.tech[r]||!AI_ORD.includes(r)));if(t){A.tech[t]=1;for(const r of TECH[t].req||[])A.tech[r]=1;if(MAJ.includes(NAT[n-1].c)&&typeof wNews==='function')wNews(natName(n)+': '+TECH[t].n+' 연구 완료',0)}}}}
function ecoStep(dt){aiEco(dt);ecoAcc+=dt;if(ecoAcc>=.25){const d=ecoAcc;ecoAcc=0;ecoTick(d);mpEco(d)}}
function ecoTick(d){
  const R=ECO.res,inc={},use={},add=(k,v)=>{inc[k]=(inc[k]||0)+v},mp=ECO.tech.massprod?1.25:1,ag=ECO.tech.agri?1.25:1;
  const sub=MP.as; // 방장 화면에서 다른 사람의 나라 살림을 돌리는 중이면 세계 전체에 한 번만 할 일은 건너뛴다
  if(sbOn()){for(const k in R)if(!(R[k]>=9999))R[k]=9999;ECO.rp=Math.max(ECO.rp,999);if(GOV)GOV.pc=Math.max(GOV.pc||0,999);ECO.short={}}
  if(d>0&&!sub)siegeTick(d);
  for(const c of cities){const o=own[c.k];if(o&&ctl[c.k]>=.25&&o!==c.nat){c.nat=o;if(o===PID&&typeof achCity==='function')achCity(c);if(typeof gspCity==='function')gspCity(c,o);c.hpMax=cityHpMax(c);c.hp=Math.max(c.hp,c.hpMax*.35);lockCity(c,1)}
    if(c.nat!==PID)continue;const M=NRES[c.on?NAT[c.on-1].c:'_']||NRES._,m=k=>M[k]===undefined?1:M[k],L=c.lvl;
    add('money',L*.25*m('money'));add('pop',L*.008);add('wheat',L*.07*m('wheat')*ag);add('meat',L*.03*m('meat')*ag);add('wood',L*.05*m('wood'));add('coal',L*.04*m('coal'));
    add('iron',L*.03*m('iron'));add('copper',L*.01*m('copper'));add('oil',L*.02*m('oil'));add('rubber',L*.006*m('rubber'));add('alu',L*.01*m('alu'));add('powder',L*.02);
    if(c.sp)for(const k in c.sp)add(k,c.sp[k]*.1);
    for(const f of c.fac){ // 시설
      if(f.t==='market')add('money',.5+.25*L);
      else if(f.t==='lab'){f.p+=d;if(f.p>=5){f.p-=5;ECO.rp++}}
    }
    if(c.build){c.build.left-=d*TSC;if(c.build.left<=0){c.fac.push({t:c.build.t,job:null,p:0,idle:'',line:null,eff:.1});c.fort=c.fac.some(f=>f.t==='fort');c.hpMax=cityHpMax(c);log(c.name+'에 '+FAC[c.build.t].n+' 완공',0,1);c.build=null;ecoKey=''}}
    if(c.q.length){const q=c.q[0];if(!q.wait){q.left-=d*TSC;if(q.left<=0){c.q.shift();const nu=spawnUnit(c,q.kd,q.gm*(q.mod&&GMOF[q.mod]?GMOF[q.mod].m:1),PID);if(nu&&q.mod)nu.gmod=q.mod;if(nu)nu.armed=1;if(nu&&q.bot&&canAuto(nu))nu.auto=true;ecoKey=''}}}}
  for(const k in inc)R[k]=(R[k]||0)+inc[k]*d;
  planTick(d);
  // 유지: 식량·연료·돈
  let food=0,fuel=0,pay=0,rub=0;for(const u of units){if(u.dead||u.nat!==PID)continue;const K=KD(u),s=u.size||1;pay+=(warN[PID]?.7:.4)*s;if(K.cls==='mech'||K.cls==='air')rub+=s*.008;if(K.cls!=='nav'&&K.cls!=='air')food+=s;if(K.cls==='mech'||K.cls==='nav'||K.cls==='air')fuel+=s*(K.cls==='mech'?.05:.07)}
  use.wheat=food*.1;use.meat=food*.04;use.oil=fuel;use.rubber=rub;use.money=pay;
  for(const k in use){R[k]-=use[k]*d}
  if(ECO.tech.synth&&R.oil<5&&R.coal>8){R.coal-=4*d;R.oil+=1*d;use.coal=(use.coal||0)+4;inc.oil=(inc.oil||0)+1}
  if(ECO.tech.synth&&R.rubber<3&&R.coal>8){R.coal-=2*d;R.rubber+=.15*d;use.coal=(use.coal||0)+2;inc.rubber=(inc.rubber||0)+.15} // 합성고무(부나)
  const sh={};for(const k of ['wheat','meat','oil','rubber','money'])if(R[k]<=0){R[k]=0;sh[k]=1}
  if(d>0){for(const k in sh)if(!ECO.short[k])log(RNAME[k]+'이(가) 바닥났습니다 — '+(k==='oil'?'기계·항공·함대의 힘이 떨어집니다':k==='rubber'?'기계화 부대가 느려지고 항공기 힘이 떨어집니다':k==='money'?'건설과 모집이 멈춥니다':'군의 사기가 떨어집니다'),1,1)}
  ECO.short=sh;ECO.inc=inc;ECO.use=use;
  if(sh.wheat||sh.meat)for(const u of units)if(!u.dead&&u.nat===PID&&isG(u))u.mor=Math.max(1,u.mor-4*d);
  // 연구
  if(ECO.cur){ECO.cur.left-=d*TSC/(1-Math.min(.6,((GOV&&GOV.stF&&GOV.stF.rsch)||0)/100));if(ECO.cur.left<=0){ECO.tech[ECO.cur.id]=1;if(ECO.cur.id==='nuke4')nukeNews();log('연구 완료: '+TECH[ECO.cur.id].n,0,1);toast('연구 완료: '+TECH[ECO.cur.id].n);ECO.cur=null;ecoKey=''}}
  // 주둔: 도시 가까이 머무는 부대는 시설에 따라 회복하고 방어시설의 덕을 본다
  for(const u of units){if(sub)break;if(u.dead)continue;let g=null,bd=.45*DEG;const air=u.type==='air',px=air?u.bx:u.x,py=air?u.by:u.y;
    for(const c of cities){const dx=c.x-px;if(dx>bd||dx<-bd)continue;const dd=Math.hypot(dx,c.y-py);if(dd<bd&&rel(u.nat,c.nat)>0&&(air||u.type==='nav'||landComp[cellAt(px,py)]===landComp[c.k])){bd=dd;g=c}}
    if(!g&&u.type==='nav')for(const c of cities){if(!c.coast)continue;const dd=Math.hypot(c.x-u.x,c.y-u.y);if(dd<1.1*DEG&&rel(u.nat,c.nat)>0&&c.fac.some(f=>f.t==='port')){g=c;break}}
    u.gar=g;if(g&&!u.combat&&d>0&&(!air||u.atBase)){const K=KD(u),need={inf:'academy',art:'academy',mech:'arms',nav:'port',air:'airfield'}[K.cls];if(g.fac.some(f=>f.t===need))u.str=Math.min(100,u.str+5*d)}
    if(u.nat!==PID&&!MP.hum[u.nat]&&isG(u)&&!u.sea&&!u.combat&&!u.cut&&d>0&&u.str<100&&!u.path.length){const o=own[cellAt(u.x,u.y)];if(o===u.nat||rel(u.nat,o)>0)u.str=Math.min(100,u.str+1.2*d)} // 봇 군단은 제 편 땅에서 싸우지 않고 쉬면 병력을 조금씩 되채운다
    // 공병: 하루 넘게 머물면 참호를 판다
    if(KD(u).dig&&isG(u)&&!u.sea){if(u.path.length){u.digT=0}else{u.digT=(u.digT||0)+d;if(u.digT>1&&!trenches.some(t=>Math.hypot(t.x-u.x,t.y-u.y)<.3*DEG)){trenches.push({x:u.x,y:u.y,nat:u.nat});if(trenches.length>80)trenches.shift();if(u.nat===PID)log(u.name+'이(가) 참호를 구축',0)}}}
    if(isG(u))u.trench=!u.path.length&&trenches.some(t=>rel(u.nat,t.nat)>0&&Math.hypot(t.x-u.x,t.y-u.y)<.5*DEG)}
  if(d>0)govTick(d);
  // 다른 나라: 전쟁 중이면 수도권 도시에서 소총병을 조금씩 보충한다
  if(d>0&&!sub){ECO.aiT-=d;if(ECO.aiT<=0){ECO.aiT=15;const cnt={};for(const u of units)if(!u.dead)cnt[u.nat]=(cnt[u.nat]||0)+1;
    for(let n=1;n<RN;n++){if(n===PID||MP.hum[n]||!warN[n]||natOut[n])continue;const cs=cities.filter(c=>c.nat===n&&c.on===n&&c.lvl>=3&&!occCity(c));if(!cs.length||(cnt[n]||0)>=cs.length*2+2||rlMp(n)<1)continue;rlMpUse(n);
      spawnUnit(cs.sort((a,b)=>b.lvl-a.lvl)[Math.floor(Math.random()*Math.min(3,cs.length))],aiKd(n,AIE[n]||(AIE[n]={bp:0,rp:0,n:0,cap:3}),'rifle'),1,n)}}}
}
function spawnUnit(c,kd,gm,nat){const K=KIND[kd],code=NAT[nat-1].c;ECO.n[kd+nat]=(ECO.n[kd+nat]||0)+1;
  let x=c.x+(Math.random()-.5)*14,y=c.y+(Math.random()-.5)*14;
  if(K.type==='nav'){let best=null,bd=1e9;for(let dy=-7;dy<=7;dy++)for(let dx=-7;dx<=7;dx++){const m=c.k+dy*GW+dx;if(m>0&&m<NC&&!cellLand[m]){const d=dx*dx+dy*dy;if(d<bd){bd=d;best=m}}}if(best===null)return;x=GX0+(best%GW+.5)*CW;y=GY0+(((best/GW)|0)+.5)*CH}
  else if(K.type!=='air'){const ok=()=>{const k=cellAt(x,y);return cellLand[k]&&own[k]&&rel(nat,own[k])>0};for(let i=0;i<12&&!ok();i++){x=c.x+(Math.random()-.5)*14;y=c.y+(Math.random()-.5)*14}if(!ok()){x=GX0+(c.k%GW+.5)*CW;y=GY0+(((c.k/GW)|0)+.5)*CH}} // 국경 도시에서도 제 땅 안에 선다(남의 땅에 걸치면 움직이지 못한다)
  const name=(nat===PID?'':natName(nat)+' ')+'제'+ECO.n[kd+nat]+' '+K.n+(K.cls==='nav'?' 전대':K.cls==='air'?' 비행단':' 군단');
  const u=addUnit([code,K.type,name,LON(x),LAT(y),null]);u.x=u.bx=x;u.y=u.by=y;u.kd=kd;u.gm=gm||1;u.org=45;u.lv=Math.max(0,Math.round((typeof stF==='function'&&stF(nat).lv0)||0));u.xp=0;u.side=nat===PID?1:rel(PID,nat)<0?-1:0;u.gar=null;{const L=ECO.rcl||(ECO.rcl={}),A=(L[nat]||(L[nat]=[])).filter(d=>tDays-d<60*TSC);A.push(tDays);L[nat]=A;u.tr=Math.max(20,40+(c.fac&&c.fac.some(f=>f.t==='academy')?15:0)-5*(A.length-1));u.of=Math.max(15,u.of-10);u.q=qOf(u)} // 새로 뽑은 군단은 훈련이 모자라고, 짧은 기간에 많이 뽑을수록 더 떨어진다
  
  if(nat===PID){log(c.name+'에서 '+name+' 편성 완료',0,1);toast(name+' 편성 완료');if(typeof achSpawn==='function')achSpawn(u)}buildList();return u}

/* ───── 건설·모집·연구 ───── */
const fmtCost=(cost,gun)=>Object.keys(cost).map(k=>RNAME[k]+' '+cost[k]).concat(gun?[GUNC[gun[0]].n+' '+gun[1]]:[]).join(' · ');
function pickGun(cls,n){const P=ECO.pref[cls],L=GUNC[cls].g.slice().sort((a,b)=>(b[0]===P)-(a[0]===P)||b[1]-a[1]);for(const g of L)if((ECO.res[g[0]]||0)>=n)return g;return null}
function canPay(cost){if(sbOn())return '';for(const k in cost)if((ECO.res[k]||0)<cost[k])return k;return ''}
function pay(cost){if(sbOn())return;for(const k in cost)ECO.res[k]-=cost[k]}
const recF=()=>Math.max(.2,1+((GOV&&GOV.stF&&GOV.stF.rec)||0)/100); // 중점으로 줄어든 모집 시간
// 도시에 서 있는 그 나라 지상 군단 수: 둘이 넘게 쌓이지 않도록 모집을 막는 데 쓴다
const cityGar=(c,n)=>{let g=0;for(const u of units)if(!u.dead&&u.nat===n&&isG(u)&&!u.sea&&Math.hypot(u.x-c.x,u.y-c.y)<.3*DEG)g++;return g};
function recruitWhy(c,kd){const K=KIND[kd];if(c.nk>tDays)return '핵 공격으로 마비됨';if(occCity(c))return '점령지에서는 모집할 수 없음';if(K.afr&&!cityAfr(c))return '아프리카 도시에서만 모집';if(!hasKind(kd))return K.foc?'중점 필요: '+focName(K):'연구 필요: '+TECH[K.tech].n;if(K.need&&!c.fac.some(f=>f.t===K.need))return FAC[K.need].n+' 필요';if(c.q.length>=3)return '대기열이 가득 참';if(K.cls!=='air'&&K.cls!=='nav'&&cityGar(c,PID)>=2)return '주둔군이 둘 이상';return ''}
const lacking=K=>{const L=Object.keys(K.cost).filter(k=>(ECO.res[k]||0)<K.cost[k]);if(K.gun&&!pickGun(K.gun[0],K.gun[1]))L.push('gun');return L};
// 도시에 주둔한 장군에 따른 모집 재료·기간 배수: 오자와(함대 기간 −50%, 재료 −25%), 시코르스키(속도 +30%, 재료 −10%), 마셜(부대를 맡으면 모든 도시 속도 +20%)
const recMul=(c,K)=>{let cm=1,tm=1;if(typeof gspOzawa==='function'){if(K.cls==='nav'&&gspOzawa(c)){cm*=.75;tm*=.5}if(gspSikorski(c)){cm*=.9;tm/=1.3}if(gspMarshall())tm/=1.2}return [cm,tm]};
const recCost=(c,K)=>{const m=recMul(c,K)[0];if(m===1)return K.cost;const o={};for(const k in K.cost)o[k]=+(K.cost[k]*m).toFixed(2);return o};
const recDays=(c,K)=>recMul(c,K)[1];
function recruit(c,kd,pick,mod){if(mod===undefined)mod=recMod;const w=recruitWhy(c,kd);if(w){toast(w,1);return}const K=KIND[kd],wait=Object.assign({},recCost(c,K)),tm=K.t*speedF()*recF()*recDays(c,K);if(K.gun)wait.gun=K.gun.slice();
  c.q.push({kd,pick:pick||null,mod:(pick&&GMOF[mod]&&GMOF[mod].g===pick?mod:'')||'',gm:1,left:tm,t:tm,wait});planTick(0);ecoKey=''}
function buildWhy(c,t){const F=FAC[t];if(c.nk>tDays)return '핵 공격으로 마비됨';if(F.tech&&!ECO.tech[F.tech])return '연구 필요: '+TECH[F.tech].n;if(c.build)return '이미 건설 중';if(c.fac.length>=SLOTS[c.lvl])return '시설 칸이 없음 (도시 레벨 '+c.lvl+')';if(F.coast&&!c.coast)return '바다에 닿은 도시만';
  if(c.fac.some(f=>f.t===t))return '이미 있음';const m=canPay(F.cost);return m?RNAME[m]+' 부족':''}
function build(c,t){const w=buildWhy(c,t);if(w){toast(w,1);return}pay(FAC[t].cost);c.build={t,left:FAC[t].t*speedF(),t0:FAC[t].t*speedF()};ecoKey=''}
function techWhy(id){const T=TECH[id];if(T.nat&&T.nat!==myC())return '다른 나라의 연구';if(ECO.tech[id])return '완료';if(T.foc&&!(GOV&&GOV.foc&&GOV.foc.done[T.foc])){const N=(focOf()||{tree:[]}).tree.find(f=>f.id===T.foc);return '중점 필요: '+(N?N.n:'')}if(ECO.cur)return ECO.cur.id===id?'연구 중':'다른 연구 진행 중';
  if(T.ex)for(const k in TECH)if(k!==id&&TECH[k].ex===T.ex&&(ECO.tech[k]||ECO.cur&&ECO.cur.id===k))return '다른 교리를 골랐음: '+TECH[k].n;
  {const L=(T.req||[]).filter(r=>!ECO.tech[r]);if(L.length)return '선행: '+L.map(r=>TECH[r].n).join(' · ')}if(ECO.rp<T.rp)return '연구 포인트 부족';return ''}
function research(id){const w=techWhy(id);if(w){toast(w,1);return}ECO.rp-=TECH[id].rp;ECO.cur={id,left:sbOn()?0:TECH[id].t,t:TECH[id].t};ecoKey=''}
const portNear=(u,k)=>{const x=GX0+(k%GW+.5)*CW,y=GY0+(((k/GW)|0)+.5)*CH;for(const c of cities)if(c.coast&&rel(u.nat,c.nat)>0&&Math.abs(c.x-x)<1.3*DEG&&Math.hypot(c.x-x,c.y-y)<1.3*DEG&&c.fac.some(f=>f.t==='port'))return true;return false};

/* ───── 화면 ───── */
const num=v=>sbOn()?'∞':v>=1000?(v/1000).toFixed(1)+'천':v>=100?Math.round(v):v>=10?v.toFixed(0):v.toFixed(1);
function ecoBar(){if(MP.as)return;const el=$('res');if(!el||!ECO)return;const R=ECO.res;
  if(!el.firstChild)el.innerHTML='<div id="resw"><div id="resv"></div><div id="mods" hidden></div></div><button data-e="focw" id="focB" hidden><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"><circle cx="8" cy="8" r="6.3"/><circle cx="8" cy="8" r="2.4"/><path d="M8 .8v2.4M8 12.8v2.4M.8 8h2.4M12.8 8h2.4"/></svg>중점</button><button data-e="open:res"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"><path d="M1.5 14.5v-6l4 2.5V8.5l4 2.5V3.5h3l1 11z"/></svg>생산</button><button data-e="open:tech"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"><path d="M6 1.5h4M6.8 1.5v4.2L3 13a1 1 0 0 0 .9 1.5h8.2A1 1 0 0 0 13 13L9.2 5.7V1.5M5 10h6"/></svg>연구</button><button data-e="open:gov"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"><path d="M1.5 6L8 2l6.5 4zM3 6.5v6M6.3 6.5v6M9.7 6.5v6M13 6.5v6M1.5 14.5h13"/></svg>내정</button><button data-e="open:gen"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"><path d="M8 1.5l1.9 4 4.4.5-3.3 3 .9 4.3L8 11.2l-3.9 2.1.9-4.3-3.300-3 4.400-.5z"/></svg>장군</button><button data-e="open:dip"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"><circle cx="8" cy="8" r="6.3"/><path d="M1.7 8h12.6M8 1.7c2.4 2 2.4 10.600 0 12.600M8 1.7c-2.400 2-2.400 10.600 0 12.600"/></svg>외교</button><button data-e="open:trade"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"><path d="M1.5 5.5h11l-3-3M14.5 10.5h-11l3 3"/></svg>무역</button>';
  $('resv').innerHTML=RES.map(([k,n])=>{const net=(ECO.inc[k]||0)-(ECO.use[k]||0);return '<span class="'+(ECO.short[k]?'lo':'')+'" title="'+n+' · 하루 '+(net>=0?'+':'')+net.toFixed(1)+'"><svg class="ic" viewBox="0 0 24 24" aria-label="'+n+'">'+ICO[k]+'</svg>'+num(Math.max(0,R[k]||0))+'</span>'}).join('')+
   '<span class="rp" title="연구 포인트"><svg class="ic" viewBox="0 0 24 24" aria-label="연구 포인트">'+ICO.rp+'</svg>'+(sbOn()?'∞':Math.floor(ECO.rp))+(ECO.cur?' · '+TECH[ECO.cur.id].n+' '+Math.ceil(ECO.cur.left)+'일':'')+'</span>';
  {const fb=$('focB');if(fb)fb.hidden=!(typeof focOf==='function'&&focOf())}
  {const m=$('mods'),h=modsHTML();if(m._h!==h){m._h=h;m.innerHTML=h;m.hidden=!h}} // 내용이 바뀔 때만 다시 그린다(올려 둔 설명이 깜빡이지 않게)
  if(ecoPanel)ecoRender()}
// 나라에 걸린 상태: 불리한 것은 검은 칸, 유리한 것은 상아색 칸
const MODI={war:'<path d="M5 19 17 7M7 5l12 12M5 19l2.5-.5L7 16M19 19l-2.5-.5.5-2.5"/>',sup:'<path d="M4 8h16v11H4zM4 8l3-3h10l3 3M10 12h4"/><path d="M5 21 19 3" stroke-width="1.8"/>',money:'<circle cx="12" cy="12" r="7.5"/><path d="M12 8v8M9.5 10.2c0-1 1-1.6 2.5-1.6s2.5.6 2.5 1.6-1 1.4-2.5 1.8-2.5.8-2.5 1.8 1 1.6 2.5 1.6 2.5-.6 2.5-1.6"/>',
 frost:'<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M12 6l-2-2M12 6l2-2M12 18l-2 2M12 18l2 2"/>',stab:'<path d="M4 20h16M6 20V10M10 20V10M14 20V10M18 20V10M3 10l9-6 9 6z"/>',aid:'<path d="M4 9h11v9H4zM15 12h3l2 3v3h-5M7.5 20.2a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2zM17 20.2a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2z"/>',
 doc:'<path d="M4 17l5-5 4 3 7-8M15 7h5v5"/>',aggr:'<path d="M3 12h13M12 7l5 5-5 5M20 4v16"/>',jobs:'<path d="M3 20V10l5 3v-3l5 3V5h4l1 15zM3 20h18"/>',lib:'<path d="M9 8H7a4 4 0 0 0 0 8h2M15 8h2a4 4 0 0 1 0 8h-2M12 5v3M12 16v3"/>',conq:'<path d="M6 21V4M6 5h11l-2.5 3.5L17 12H6"/>',
 stale:'<path d="M3 12h7M7 9l3 3-3 3M21 12h-7M17 9l-3 3 3 3M12 5v14"/>',betray:'<path d="M12 3l2.5 9h-5zM8.5 12h7M12 12v6M10.5 21h3"/>',win:'<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',oil:'<path d="M12 3.5c3 4 5.5 6.6 5.5 10a5.5 5.5 0 0 1-11 0c0-3.4 2.5-6 5.5-10z"/>',food:'<path d="M12 21V8M12 8c-3-1-4-3-4-5 3 0 4 2 4 5zM12 8c3-1 4-3 4-5-3 0-4 2-4 5zM12 13c-3-1-4-3-4-5M12 13c3-1 4-3 4-5M12 18c-3-1-4-3-4-5M12 18c3-1 4-3 4-5"/>'};
function modsList(){return typeof stList==='function'?stList():[]}
function modsHTML(){const L=modsList();return L.map(m=>'<button class="mod '+m[1]+'"><svg viewBox="0 0 24 24">'+MODI[m[0]]+'</svg><i></i>'+(m[4]!==undefined?'<em>'+m[4]+'</em>':'')+'<span class="tip"><b>'+m[2]+'</b><span>'+m[3]+'</span>'+(m[5]?'<small>'+m[5]+'</small>':'')+'</span></button>').join('')}
// 공장 한 곳의 가공 줄: 재료 → 진행 → 제품
const costIc=(cost,gun)=>Object.keys(cost).map(k=>ic(k,cost[k])).join('')+(gun?ic(GUNC[gun[0]].g[0][0],gun[1]):'');
function lineH(f){const ef='<small>효율 '+Math.round((f.eff||0)*100)+'%</small>';
  if(f.job){const r=REC[f.job.g];return '<div class="ln">'+(r.in?Object.keys(r.in).map(k=>ic(k,r.in[k])).join('')+'<em>→</em>':'')+'<span class="pb"><i style="width:'+Math.round(100-f.job.left/f.job.t0*100)+'%"></i></span><em>→</em>'+ic(f.job.g,f.job.n)+'<small>'+RNAME[f.job.g]+'</small>'+ef+'</div>'}
  if(!f.line)return '<div class="ln off"><small class="rd">라인 미지정 — 생산 화면에서 만들 물건을 정하세요</small></div>';
  return '<div class="ln off">'+ic(f.line)+'<small>'+RNAME[f.line]+'</small>'+(f.idle?'<small class="rd">'+ic(f.idle)+RNAME[f.idle]+' 부족으로 멈춤</small>':'')+ef+'</div>'}
function cityAt(sx,sy){const s=view.s;let hit=null,bd=15;const nw=performance.now();for(const c of cities)if(c.lb&&nw-c.lb[4]<1500&&sx>=c.lb[0]-3&&sx<=c.lb[0]+c.lb[2]+3&&sy>=c.lb[1]-3&&sy<=c.lb[1]+c.lb[3]+8)return c; // 이름표를 눌러도 그 도시
  for(const c of cities){if(s<(c.lvl>=5?0:c.lvl>=4?.55:c.lvl>=3?1.1:1.6))continue;const d=Math.hypot(c.x*s+view.x-sx,c.y*s+view.y-sy);if(d<bd){bd=d;hit=c}}return hit}
function cityCard(el){const c=selCity,mine=c.nat===PID,R=ECO.res;
  const key='C'+c.id+c.nat+Math.round(c.hp)+c.fac.map(f=>f.t+(f.line||'')+(f.job?f.job.g+Math.round(f.job.left*4):f.idle)).join()+(c.build?Math.ceil(c.build.left):'')+c.q.map(q=>q.kd+Math.ceil(q.left)+(q.wait?Object.keys(q.wait).join(''):'')).join()+recTab+recSel+recGun+(recSel?Math.floor(tDays*2):'')+Object.keys(ECO.tech).length+(c.nat===PID?Object.keys(FAC).map(t=>buildWhy(c,t)).join()+Object.values(KIND).filter(K=>K.cls===recTab&&(!K.nat||K.nat===myC())&&(!K.afr||cityAfr(c))).map(K=>recruitWhy(c,K.id)+lacking(K).join('')).join():'');
  if(key+(R.nuke||0)+(c.nk>tDays?'n':'')===cardKey2)return;cardKey2=key+(R.nuke||0)+(c.nk>tDays?'n':'');el.className='panel on';const r=rel(PID,c.nat);
  let h='<div class="head"><div><h2>'+c.name+'</h2><div class="sub">'+(c.nat?natName(c.nat):'주인 없음')+' · 레벨 '+c.lvl+(c.coast?' · 해안':'')+' · '+(mine?'내 도시':r>0?'동맹':r<0?'적':'중립')+' · 내구도 '+Math.round(c.hp)+' / '+Math.round(c.hpMax)+'</div></div><button class="x" data-a="close" aria-label="닫기">×</button></div>';
  if(c.nk>tDays)h+='<span class="tag">핵 공격으로 마비 · '+Math.ceil(c.nk-tDays)+'일 남음</span>';
  if(r<0&&(R.nuke||0)>=1){const w=nukeWhy(c);h+='<div class="blds"><button data-e="nuke"'+(w?' class="no"':'')+' title="'+(w||'이 도시에 핵폭탄을 떨어뜨린다')+'"><b>핵폭탄 투하</b><small>'+(w||'보유 '+Math.floor(R.nuke)+'발')+'</small></button></div>'}
  if(c.sp)h+='<span class="tag">특산: '+Object.keys(c.sp).map(k=>RNAME[k]+' +'+(c.sp[k]/TSC)+'/일').join(' · ')+'</span>';
  h+='<div class="cap gcap">시설 '+c.fac.length+' / '+SLOTS[c.lvl]+'</div><div class="facs">';
  c.fac.forEach((f,i)=>{const F=FAC[f.t],mk=f.t==='factory'||f.t==='arms';h+='<div class="fac"><b>'+F.n+'</b>'+(mk&&mine?lineH(f):'<small>'+(mk?'가공 시설':F.d.split(' · ')[0])+'</small>')+'</div>'});
  if(c.build)h+='<div class="fac bld"><b>'+FAC[c.build.t].n+'</b><small>건설 중 · '+Math.ceil(c.build.left)+'일 남음</small><span class="bar"><i style="width:'+Math.round(100-c.build.left/c.build.t0*100)+'%;background:var(--ok)"></i></span></div>';
  h+='</div>';
  if(mine){
    if(c.fac.length+(c.build?1:0)<SLOTS[c.lvl])h+='<div class="cap gcap">건설</div><div class="blds">'+Object.keys(FAC).map(t=>{const w=buildWhy(c,t);return '<button data-e="build:'+t+'"'+(w?' class="no"':'')+'><b>'+FAC[t].n+'</b><small>'+(w||costIc(FAC[t].cost))+'</small></button>'}).join('')+'</div>';
    h+='<div class="cap gcap">모집'+(c.q.length?' · 대기 '+c.q.length:'')+'</div>';
    if(c.q.length)h+=c.q.map((q,i)=>'<div class="fac bld"><b>'+KIND[q.kd].n+'</b><small>'+(q.wait?'재료를 기다리는 중 '+Object.keys(q.wait).map(k=>k==='gun'?ic(q.pick||GUNC[q.wait.gun[0]].g[0][0],q.wait.gun[1]):ic(k,q.wait[k])).join(''):i?'대기':'편성 중 · '+Math.ceil(q.left)+'일 남음')+'</small>'+(i||q.wait?'':'<span class="bar"><i style="width:'+Math.round(100-q.left/q.t*100)+'%;background:var(--ok)"></i></span>')+'</div>').join('');
    if(recSel&&KIND[recSel]){const K=KIND[recSel],G=K.gun?GUNC[K.gun[0]]:null,gn=K.gun?K.gun[1]:0,gm=(recGun&&GUNOF[recGun]?GUNOF[recGun].m:1)*(GMOF[recMod]&&GMOF[recMod].g===recGun?GMOF[recMod].m:1);let lack=0;
      const item=(k,n)=>{const hv=Math.floor(R[k]||0),ok=hv>=n;if(!ok)lack++;return '<div class="nd'+(ok?'':' no')+'">'+ic(k)+'<b>'+RNAME[k]+'</b><i>'+hv+' / '+n+'</i></div>'};
      h+='<div class="rf"><div class="rh"><b>'+K.n+' 편성</b><small>'+K.d+'</small><i>공격 '+(K.atk*gm).toFixed(2)+' · 방어 '+K.def+' · 기동 '+K.mob+' · 편성 '+Math.ceil(K.t*speedF()*recDays(c,K))+'일</i></div>'+
        (G?'<div class="cap">무장 고르기 — '+G.n+' '+gn+'정</div><div class="gmt">'+G.g.filter(g=>techOK(g[0])).map(g=>modList(g[0]).map(m=>{const VN={inf:'보병',mech:'기계',nav:'함대',air:'항공기'},bs=Object.keys(m[5]).map(k=>VN[k]+' +'+Math.round((m[5][k]-1)*100)+'%').join(' · '),hv=Math.floor(R[g[0]]||0);
          return '<button data-e="gmod:'+m[0]+'" aria-pressed="'+(recMod===m[0])+'"><span><b>'+m[1]+'</b><small>'+natName(NID[m[2]])+' · '+RNAME[g[0]]+'</small></span><i>데미지 '+m[3].toFixed(2)+' · 연사 ×'+m[4]+'</i><u>'+(bs?'추가 데미지: '+bs:'추가 데미지 없음')+' · 보유 '+hv+'</u></button>'}).join('')).join('')+'</div><p style="display:block">다른 나라의 총은 그 나라와 동맹이나 무역 협정을 맺으면 들여올 수 있고, 새 종류는 연구로 엽니다.</p>':'')+
        '<div class="cap">필요 물자 <small>보유 / 필요</small></div><div class="nds">'+(RC=>Object.keys(RC).map(k=>item(k,RC[k])).join(''))(recCost(c,K))+(G&&recGun?item(recGun,gn):'')+'</div>'+
        (lack?'<p class="rd" style="display:block">모자란 물자는 생산 화면에서 라인을 돌려 채워야 편성이 시작됩니다. 지금 주문하면 대기열에서 기다립니다.</p>':'')+
        '<div class="gob"><button data-e="go" class="pri">'+(lack?'주문하고 기다리기':'편성 시작')+'</button><button data-e="cancel">취소</button></div></div>'}
    else
    h+='<div class="tabs">'+Object.keys(CLSN).map(k=>'<button data-e="tab:'+k+'" aria-pressed="'+(recTab===k)+'">'+CLSN[k]+'</button>').join('')+'</div><div class="blds rec">'+
      Object.values(KIND).filter(K=>K.cls===recTab&&(!K.nat||K.nat===myC())&&(!K.afr||cityAfr(c))).map(K=>{const w=recruitWhy(c,K.id);const RC=recCost(c,K);return '<button data-e="rec:'+K.id+'"'+(w?' class="no"':'')+'><b>'+K.n+' <i>공'+K.atk+' 방'+K.def+' 기'+K.mob+'</i></b><small>'+(w?'<em>'+w+'</em> · ':'')+(+(K.t*recDays(c,K)).toFixed(1))+'일</small><span class="cs">'+Object.keys(RC).map(k=>'<span class="'+((ECO.res[k]||0)<RC[k]?'lk':'')+'">'+ic(k,RC[k])+'</span>').join('')+(K.gun?'<span class="'+(pickGun(K.gun[0],K.gun[1])?'':'lk')+'" title="'+GUNC[K.gun[0]].n+'">'+ic(GUNC[K.gun[0]].g[0][0],K.gun[1])+'</span>':'')+'</span></button>'}).join('')+'</div>'}
  else h+='<p style="display:block">'+(r<0?'이 도시를 점령하면 시설과 산출을 넘겨받습니다.':'내 도시에서만 건설하고 모집할 수 있습니다.')+'</p>';
  const st=el.scrollTop;el.innerHTML=h;el.scrollTop=st}
let ecoLastT=0;
function ecoRender(){if(MP.as)return;const el=$('eco');if(!el)return;if(typeof held==='function'&&held(el))return;{const nw=performance.now();if(ecoKey&&ecoPanel&&el.matches(':hover')){if(nw-ecoLastT<2500)return;ecoLastT=nw}}if(typeof selOpen==='function'&&selOpen(el))return;if(!ecoPanel){el.className='panel';ecoKey='';return}if(ecoPanel==='gov'||ecoPanel==='dip'||ecoPanel==='trade'||ecoPanel==='gen'){govRender(el);return}const R=ECO.res;let h='',key=ecoPanel;
  if(ecoPanel==='res'){key+=Math.floor(tDays*4)+JSON.stringify(ECO.pref)+lineSel;if(key===ecoKey)return;
    const F=myFacs(),busy=F.filter(x=>x[1].job).length,raw=RES.map(r=>r[0]).filter(k=>!MAKER[k]),nd=ECO.need||{},mk={};for(const [c,f] of F)if(f.line)mk[f.line]=(mk[f.line]||0)+1;
    const tile=k=>{const net=(ECO.inc[k]||0)-(ECO.use[k]||0),r=REC[k];
      return '<div class="gt '+(mk[k]?'on':'')+(ECO.short[k]||nd[k]?' lo':'')+(techOK(k)?'':' nt')+'">'+ic(k)+'<span><b>'+RNAME[k]+'</b><small>'+(r&&r.in?Object.keys(r.in).map(i=>ic(i,r.in[i])).join('')+'<em>→</em>'+r.n:Math.abs(net)>.008?(net>0?'+':'')+(net/TSC).toFixed(1)+'/일':'')+'</small></span><i>'+num(Math.max(0,R[k]||0))+'</i>'+(mk[k]?'<u>라인 '+mk[k]+'개</u>':'')+(nd[k]?'<u>모집이 '+Math.ceil(nd[k])+' 기다림</u>':'')+'</div>'};
    const row=([c,f],ix)=>{const open=lineSel===ix,r=f.line?REC[f.line]:null,pct=f.job?Math.round(100-f.job.left/f.job.t0*100):0;
      return '<div class="pl'+(open?' op':'')+(f.line?'':' un')+(f.idle?' st':'')+'"><button class="pm" data-e="line:'+ix+'">'+(f.line?ic(f.line):'<span class="ib q">?</span>')+'<span><b>'+(f.line?RNAME[f.line]:'라인 미지정')+' <em class="cg">'+(open?'닫기 ▴':'바꾸기 ▾')+'</em></b><small>'+c.name+' · '+FAC[f.t].n+'</small></span>'+
        '<span class="rc">'+(r&&r.in?Object.keys(r.in).map(i=>'<span class="'+((R[i]||0)<r.in[i]?'lk':'')+'">'+ic(i,r.in[i])+'</span>').join(''):'<small>'+(f.line?'원료 없이 생산':'')+'</small>')+'</span>'+
        '<span class="ef"><span class="pb"><i style="width:'+pct+'%"></i></span><small>'+(f.idle?'<em class="rd">'+RNAME[f.idle]+' 부족</em>':f.line?'효율 '+Math.round((f.eff||0)*100)+'%'+(glutF(f.line)<.995?' · 재고 과잉 −'+Math.round((1-glutF(f.line))*100)+'%':''):'쉬는 중')+'</small></span></button>'+
        (open?'<div class="pk">'+Object.keys(MAKER).filter(k=>MAKER[k]===f.t&&gSee(k)).map(k=>{const q=REC[k];return '<button data-e="set:'+ix+':'+k+'" aria-pressed="'+(f.line===k)+'"'+(techOK(k)?'':' class="no" disabled')+'>'+ic(k)+'<span><b>'+RNAME[k]+'</b><small>'+(techOK(k)?'':lockWhy(k)+' · ')+(q.in?Object.keys(q.in).map(i=>ic(i,q.in[i])).join(''):'원료 없음')+' <i>보유 '+num(Math.max(0,R[k]||0))+'</i></small></span></button>'}).join('')+'<button data-e="set:'+ix+':none"><span><b>멈춤</b><small>라인을 비운다</small></span></button></div>':'')+'</div>'};
    h='<div class="head"><div><h2>생산</h2><div class="sub">공장 '+F.length+'곳 가운데 '+busy+'곳 가동'+(GOV&&GOV.armyF<1?' · 병력 부담으로 생산 −'+Math.round((1-GOV.armyF)*100)+'%':'')+' · 공장마다 무엇을 만들지 직접 정합니다. 같은 물건을 오래 만들수록 효율이 오르고(최대 100%), 바꾸면 효율이 절반으로 떨어집니다</div></div><button class="x" data-e="close">×</button></div>'+
     (Object.keys(nd).length?'<div class="wn">모집이 기다리는 물자: '+Object.keys(nd).map(k=>ic(k,Math.ceil(nd[k]))).join('')+'</div>':'')+
     '<div class="cap gcap">생산 라인 <small>줄을 누르면 만들 물건을 바꿉니다</small></div><div class="pls">'+(F.length?F.map(row).join(''):'<p>공장이 없습니다. 도시를 눌러 공장이나 군수공장을 지으세요.</p>')+'</div>'+
     '<div class="cap gcap">비축고</div><div class="chain"><div><div class="cap">원료 <small>도시와 땅에서</small></div>'+raw.map(tile).join('')+'</div><div class="ar">›</div><div><div class="cap">1차 생산</div>'+TIERS[1].filter(gSee).map(tile).join('')+'</div><div class="ar">›</div><div><div class="cap">2차 가공</div>'+TIERS[2].filter(gSee).map(tile).join('')+'</div><div class="ar">›</div><div><div class="cap">3차 가공</div>'+TIERS[3].filter(gSee).map(tile).join('')+'</div></div>'+
     '<div class="cap gcap">총기 모델</div>'+Object.keys(GUNC).map(c=>'<div class="gc"><i>'+GUNC[c].n+'</i><div class="gml"><span class="hd"><b>모델</b><small>나라 · 종류</small><i>데미지</i><i>연사</i><i>화력</i><u>추가 데미지</u><i>보유</i></span>'+GUNC[c].g.map(g=>{const av=modList(g[0]).map(m=>m[0]),VN={inf:'보병',mech:'기계',nav:'함대',air:'항공기'},lock=g[2]&&!ECO.tech[g[2]];return (GMODEL[g[0]]||[]).map(m=>{const ok=av.includes(m[0])&&!lock,on=ECO.pmod&&ECO.pmod[c]===m[0];return '<span class="'+(ok?'':'no')+(on?' on':'')+'"'+(ok?' data-e="pmod:'+c+':'+m[0]+'"':'')+'><b>'+m[1]+'</b><small>'+(NID[m[2]]?natName(NID[m[2]]):m[2])+' · '+RNAME[g[0]]+'</small><i>'+m[3].toFixed(2)+'</i><i>×'+m[4]+'</i><i>×'+(GMOF[m[0]].m*g[1]).toFixed(2)+'</i><u>'+(Object.keys(m[5]).map(k=>VN[k]+' +'+Math.round((m[5][k]-1)*100)+'%').join(' · ')||'—')+'</u><i>'+Math.floor(R[g[0]]||0)+'</i></span>'}).join('')}).join('')+'</div></div>').join('')}
  else{key+=ECO.rp+Object.keys(ECO.tech).join()+(ECO.cur?ECO.cur.id+Math.ceil(ECO.cur.left):'')+eraNow();if(key===ecoKey)return;
    h='<div class="head"><div><h2>연구</h2><div class="sub">연구 포인트 '+Math.floor(ECO.rp)+' · 연구소 '+cities.reduce((t,c)=>t+(c.nat===PID?c.fac.filter(f=>f.t==='lab').length:0),0)+'곳('+5*TSC+'일마다 +1씩)'+(ECO.cur?' · 진행: '+TECH[ECO.cur.id].n+' '+Math.ceil(ECO.cur.left)+'일 남음':'')+'</div></div><button class="x" data-e="close">×</button></div><div class="tree">'+
     BRANCH.map(([b,n])=>'<div class="br"><div class="cap">'+n+'</div>'+Object.values(TECH).filter(T=>T.b===b&&(!T.nat||T.nat===myC())).map(T=>{const w=techWhy(T.id),done=ECO.tech[T.id],cur=ECO.cur&&ECO.cur.id===T.id;
       return '<button data-e="tech:'+T.id+'" title="'+T.n+' — '+T.d+(w&&!done&&!cur?' ('+w+')':'')+'" class="'+(done?'done':cur?'cur':w?'no':'')+'"><b>'+((T.req||[]).length?'└ ':'')+T.n+'</b><small>'+T.d+'</small><small>'+(done?'완료':cur?'연구 중 · '+Math.ceil(ECO.cur.left)+'일':'포인트 '+T.rp+' · '+T.t+'일'+(w?' · <em>'+w+'</em>':''))+'</small></button>'}).join('')+'</div>').join('')+'</div>'}
  ecoKey=key;el.className='panel on '+ecoPanel;setHTML(el,h)}
function setHTML(el,h){const m=[];if(el.scrollTop)m.push(['',el.scrollTop]);el.querySelectorAll('*').forEach(x=>{if(x.scrollTop>0&&typeof x.className==='string'&&x.className.trim())m.push(['.'+x.className.trim().split(/\s+/).join('.'),x.scrollTop])});el.innerHTML=h;for(const [q,t] of m){const x=q?el.querySelector(q):el;if(x)x.scrollTop=t}}
function ecoPref(x,y){ECO.pref[x]=ECO.pref[x]===y?null:y}
function ecoPmod(x,y){ECO.pmod=ECO.pmod||{};if(ECO.pmod[x]===y){ECO.pmod[x]=null;ECO.pref[x]=null}else{ECO.pmod[x]=y;ECO.pref[x]=GMOF[y].g}}
function ecoClick(b){const e=b.dataset.e;if(!e)return false;const [a,x,y]=e.split(':');
  if(a==='dip'||a==='dsel'||a==='trd'){govClick(a,x,y);return true}
  if(a==='open'){ecoPanel=ecoPanel===x?'':x;ecoKey='';ecoRender()}
  else if(a==='close'){ecoPanel='';ecoRender()}
  else if(a==='tech'){research(x);ecoRender()}
  else if(a==='nuke'){if(selCity&&!nukeWhy(selCity)){if(typeof achNuke==='function')achNuke(selCity);nukeDrop(selCity);selCity=null}cardKey2='';renderCard()}
  else if(a==='focw'){focOpen()}
  else if(a==='line'){lineSel=lineSel===+x?-1:+x;ecoKey='';ecoRender()}
  else if(a==='set'){const F=myFacs()[+x];if(F)setLine(F[1],y==='none'?null:y);lineSel=-1;ecoKey='';ecoRender()}
  else if(a==='pref'){ecoPref(x,y);ecoKey='';ecoRender()}
  else if(a==='pmod'){ecoPmod(x,y);ecoKey='';ecoRender()}
  else if(selCity&&selCity.nat===PID){const c=selCity;
    if(a==='build')build(c,x);else if(a==='tab'){recTab=x;recSel=''}
    else if(a==='rec'){const w=recruitWhy(c,x);if(w)toast(w,1);else{recSel=x;const K=KIND[x];recGun='';if(K.gun){const G=GUNC[K.gun[0]].g.filter(g=>techOK(g[0])),P=ECO.pref[K.gun[0]];recGun=(G.find(g=>g[0]===P)||G.slice().reverse().find(g=>(ECO.res[g[0]]||0)>=K.gun[1])||G[0])[0];recMod=modDef(recGun);const pm=ECO.pmod&&ECO.pmod[K.gun[0]];if(pm&&GMOF[pm]&&GMOF[pm].g===recGun&&modList(recGun).some(m=>m[0]===pm))recMod=pm}}} // 병종을 누르면 바로 뽑지 않고 편성 화면을 연다
    else if(a==='gun'){recGun=x;recMod=modDef(x)}else if(a==='gmod'){recMod=x;if(GMOF[x])recGun=GMOF[x].g}else if(a==='cancel')recSel='';
    else if(a==='go'&&recSel){recruit(c,recSel,recGun||null,recMod);recSel=''}
    cardKey2='';renderCard();ecoBar()}
  return true}

/* ───── 지도 위 도시 ───── */
function drawRoads(s){if(statePath&&mode!=='terrain'&&s>.2){g.setLineDash([]);g.lineCap='round';g.strokeStyle='rgba(6,8,10,'+(.5*clamp((s-.2)*4,0,1))+')';g.lineWidth=clamp(1.1/s,.22,4);g.stroke(statePath)} // 주 경계: 가는 어두운 선
  if(!roadPath||s<.75)return;const a=clamp((s-.75)*2,0,1);g.setLineDash([]);g.lineCap='round';g.strokeStyle='rgba(10,12,14,'+(.3*a)+')';g.lineWidth=2.4/s;g.stroke(roadPath);g.strokeStyle='rgba(214,204,176,'+(.26*a)+')';g.lineWidth=1.1/s;g.stroke(roadPath)}
// 시설 표지: 글꼴 기호는 기기에 따라 색 이모지로 바뀌므로 10×10 칸의 선 그림으로 직접 그린다. [길, 채움 여부]
const FICON={atomlab:['M3.8 5a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0M.8 5a4.2 1.8 0 1 0 8.4 0a4.2 1.8 0 1 0-8.4 0M5 .8a1.8 4.2 0 1 0 0 8.4a1.8 4.2 0 1 0 0-8.4',0],silo:['M1 2h8L5 9z',1],port:['M5 2.6v6M2 6c0 1.8 1.4 2.8 3 2.8s3-1 3-2.8M3.4 4.2h3.2M4 1.6a1 1 0 1 0 2 0a1 1 0 1 0-2 0',0],
 factory:['M1 9V5l2.7 1.6V5l2.6 1.6V1.5h2L9 9z',1],airfield:['M5 .8l.9 3 3.3 2v1l-3.3-.9-.3 2 1 .8v.7L5 9l-1.6.4v-.7l1-.8-.3-2-3.3.9v-1l3.3-2z',1],academy:['M'+[0,1,2,3,4,5,6,7,8,9].map(i=>{const a=-Math.PI/2+i*Math.PI/5,r=i%2?1.9:4.6;return (5+Math.cos(a)*r).toFixed(2)+' '+(5.3+Math.sin(a)*r).toFixed(2)}).join('L')+'z',1],
 fort:['M1 8.5h8L5 1.5z',1],market:['M1.2 5a3.8 3.8 0 1 0 7.6 0a3.8 3.8 0 1 0-7.6 0M5 2.9v4.2M3.6 5h2.8',0],arms:['M3.6 1h2.8v2.6H9v2.8H6.4V9H3.6V6.4H1V3.6h2.6z',1],lab:['M3.6 1h2.800M4.2 1v2.8L1.600 8.2a.6.6 0 0 0 .5.8h5.800a.6.6 0 0 0 .5-.8L5.800 3.800V1M3 6.600h4',0]};
function facIcon(g2,t,x,y){const d=FICON[t];if(!d)return;const p=d.p||(d.p=new Path2D(d[0]));g2.save();g2.translate(x,y);g2.lineJoin='round';g2.lineCap='round';g2.lineWidth=d[1]?2.4:3.2;g2.strokeStyle='rgba(8,12,14,.85)';g2.stroke(p);
  if(d[1]){g2.fillStyle='#ebe7dc';g2.fill(p)}else{g2.lineWidth=1.1;g2.strokeStyle='#ebe7dc';g2.stroke(p)}g2.restore()}
// 시가지: 도시 둘레에 흩어 놓은 작은 건물 네모(도시 번호로 정한 자리라 늘 같은 모양)
function cityBlocks(g2,c,x,y,k){const z=clamp(view.s/2.2,1,2.6),n=8+4*c.lvl,R=(5+2.2*c.lvl)*k*z,b=3.1*k*Math.sqrt(z);let h=(c.id*2654435761)>>>0;g2.fillStyle='rgba(14,17,20,.72)';g2.strokeStyle='rgba(235,231,220,.42)';g2.lineWidth=.8;
  for(let i=0;i<n;i++){h=(h*1664525+1013904223)>>>0;const a=h/4294967296*6.2832;h=(h*1664525+1013904223)>>>0;const d=(.12+.88*h/4294967296)*R,bx=Math.round(x+Math.cos(a)*d-b/2),by=Math.round(y+Math.sin(a)*d*.72-b/2),bw=b*(1+((h>>8)&1)*.6);g2.fillRect(bx,by,bw,b);g2.strokeRect(bx+.5,by+.5,bw,b)}}
function drawCities(s,sup,minX){const g2=g,vis=[];if(pops.length&&performance.now()-pops[0].t>1900)pops.shift();
  for(const t of trenches){const x=t.x*s+view.x,y=t.y*s+view.y;if(x<-30||y<-30||x>VW+30||y>VH+30||s<.9)continue;g2.strokeStyle='#1b1410';g2.lineWidth=3.2;g2.beginPath();for(let i=-3;i<=3;i++)g2[i===-3?'moveTo':'lineTo'](x+i*5,y+(i%2?3:-3));g2.stroke();g2.strokeStyle='#8a7350';g2.lineWidth=1.2;g2.stroke()}
  for(const c of cities){const L=c.lvl;if(s<(L>=5?0:L>=4?.55:L>=3?1.1:1.6)&&!(sup&&s>.3&&L>=3))continue;const x=c.x*s+view.x,y=c.y*s+view.y;if(x<-80||y<-30||x>VW+30||y>VH+30||x<minX)continue;vis.push(c)}
  vis.sort((a,b)=>(b===selCity)-(a===selCity)||b.lvl-a.lvl||(b.hp<b.hpMax-.5)-(a.hp<a.hpMax-.5)||a.id-b.id); // 고른 도시, 큰 도시부터 명판 자리를 잡는다. 자리를 못 잡은 도시는 점만 남는다
  if(s>1.6){const k=clamp(.62+s*.16,.78,1.25);for(const c of vis)cityBlocks(g2,c,c.x*s+view.x,c.y*s+view.y,k)}
  for(const c of vis){const L=c.lvl,x=c.x*s+view.x,y=c.y*s+view.y;
    const r=rel(PID,c.nat),ring=r>0?COL[1][0]:r<0?COL[-1][0]:'#8d8a80',sel=selCity===c;
    if(s<.4){g2.fillStyle='#f1ead6';g2.strokeStyle='#0c1114';g2.lineWidth=1;g2.beginPath();g2.arc(x,y,2.2,0,7);g2.fill();g2.stroke();if(s>.17)label(c.name,x+6,y+4,11,'#e4dec8',500);continue}
    const k=clamp(.62+s*.16,.78,1.25),cap=L>=5,fs=(10.5+L*.9)*k,RX=4; // 도시: 나라 색 띠와 등급 눈금이 달린 명판. 수도는 밝은 테
    g2.font=(L>=4?700:600)+' '+fs+'px "IBM Plex Sans KR",sans-serif';const tw=g2.measureText(c.name).width,w=tw+fs*1.5,hh=fs+9*k,px=x-w/2,py=y-7*k-hh;
    if(!sel&&occHit(px-1,py-1,w+2,hh+3*k+2)){g2.fillStyle='#ebe7dc';g2.strokeStyle='#0e1114';g2.lineWidth=1.2;g2.beginPath();g2.arc(x,y+1.5,2.4*k,0,7);g2.fill();g2.stroke();continue}
    OCC.push([px-1,py-1,w+2,hh+3*k+2]);c.lb=[px,py,w,hh,performance.now()];
    g2.fillStyle='#0e1114';g2.beginPath();g2.moveTo(x,y);g2.lineTo(x-4.5*k,y-7*k);g2.lineTo(x+4.5*k,y-7*k);g2.closePath();g2.fill();
    g2.fillStyle='rgba(0,0,0,.35)';g2.fillRect(px+1.5,py+2,w,hh);g2.fillStyle='#0e1114';g2.fillRect(px,py,w,hh);
    g2.strokeStyle=sel?'#f1d78a':r?ring:cap?'#ebe7dc':'#55585a';g2.lineWidth=sel?2:cap||r?1.5:1;if(sel)g2.setLineDash([5,4]);g2.strokeRect(px,py,w,hh);g2.setLineDash([]);
    g2.fillStyle=c.nat?'rgb('+NAT[c.nat-1].col+')':'#777';g2.fillRect(px,py,5*k,hh);
    for(let i=0;i<5;i++){g2.fillStyle=i<L?'#ebe7dc':'#3a3d40';g2.fillRect(px+9*k+i*5.2*k,py+hh-4.2*k,3.8*k,1.8*k)}
    g2.fillStyle='#f1ede2';g2.textAlign='left';g2.textBaseline='alphabetic';g2.fillText(c.name,px+9*k,py+fs*.98);
    g2.fillStyle='#ebe7dc';g2.strokeStyle='#0e1114';g2.lineWidth=1.2;g2.beginPath();g2.arc(x,y+1.5,2.4*k,0,7);g2.fill();g2.stroke();
    if(c.hp<c.hpMax-.5){g2.fillStyle='#0e1114';g2.fillRect(px,py+hh,w,3*k);g2.fillStyle=r<0?COL[-1][0]:'#ebe7dc';g2.fillRect(px,py+hh,w*clamp(c.hp/c.hpMax,0,1),3*k)}
    if(c.key)drawKeyMark(g2,c,px+w,py+4,2.5*k); // 주요 도시: 명판 모서리의 금빛 왕관
    if(s>1.2){const nw=performance.now();let j=0;for(const q of pops)if(q.c===c){const a=(nw-q.t)/1800;if(a<1){g2.globalAlpha=1-a*a;label('+'+RNAME[q.g]+' '+q.n,x-RX,y-RX-8-a*22-j*13,11,'#f1d78a',700);g2.globalAlpha=1;j++}}}
    if(s>2.1&&c.fac.length)c.fac.forEach((f,i)=>facIcon(g2,f.t,x+RX+7+i*13,y+7))}}

// 모집·건설 단추에 커서를 올리면 곧바로 필요한 재료를 네모 칸에 보여 준다
{let tipEl=null,tipKey='';const hide=()=>{if(tipEl&&tipKey){tipEl.style.display='none';tipKey=''}};
 addEventListener('mousemove',e=>{const b=e.target&&e.target.closest?e.target.closest('button[data-e^="rec:"],button[data-e^="build:"]'):null;if(!b||!ECO||!selCity){hide();return}
  const [a,id]=b.dataset.e.split(':'),K=a==='rec'?KIND[id]:null,F=a==='build'?FAC[id]:null;if(!K&&!F){hide();return}
  const cost=K?recCost(selCity,K):F.cost,days=K?+(K.t*recDays(selCity,K)).toFixed(1):F.t,key=b.dataset.e+JSON.stringify(cost)+Object.keys(cost).map(k=>Math.floor(ECO.res[k]||0)).join();
  if(!tipEl){tipEl=document.createElement('div');tipEl.id='tip';document.body.appendChild(tipEl)}
  if(key!==tipKey){tipKey=key;let h='<b>'+(K||F).n+'</b><small>'+days+'일</small>';for(const k in cost){const hv=Math.floor(ECO.res[k]||0);h+='<span class="'+(hv<cost[k]?'no':'')+'">'+ic(k)+'<i>'+RNAME[k]+'</i><em>'+hv+' / '+cost[k]+'</em></span>'}
   if(K&&K.gun){const g=pickGun(K.gun[0],K.gun[1]);h+='<span class="'+(g?'':'no')+'">'+ic(GUNC[K.gun[0]].g[0][0])+'<i>'+GUNC[K.gun[0]].n+'</i><em>'+K.gun[1]+'</em></span>'}tipEl.innerHTML=h;tipEl.style.display='grid'}
  const r=b.getBoundingClientRect(),w=tipEl.offsetWidth,hh=tipEl.offsetHeight;let x=r.left-w-8,y=r.top;if(x<4)x=Math.min(innerWidth-w-4,r.right+8);if(y+hh>innerHeight-4)y=innerHeight-hh-4;tipEl.style.left=x+'px';tipEl.style.top=Math.max(4,y)+'px'},{passive:true});
 addEventListener('mousedown',hide,true);addEventListener('wheel',hide,{passive:true,capture:true})}
