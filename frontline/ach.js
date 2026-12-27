/* ───── 도전과제 ─────
   달성 기록은 이 기기(localStorage)와 Supabase(fl_ach)에 함께 남는다. 로그인했으면 계정에, 아니면 기기 번호에 묶인다.
   한 판 안에서 세는 값(격추 수·모집 수 등)은 WD.ach에 두어 저장 파일과 함께 간다. 함께 하기에서는 세지 않는다. */
const ACH=[
 ['pol_alive','폴란드는 아직 죽지 않았다','1945년 8월 15일까지 폴란드로 생존하기'],
 ['ger_million','독일의 기술력은 세계제일','독일로 물자 누적 100만 개 생산'],
 ['fra_alpine','무솔리니의 공격은 프랑스 산악사단에 막힙니다','프랑스 산악병 군단으로 이탈리아 군단 무찌르기'],
 ['ger_ten','하나의 국가, 하나의 총통, 매우 많은 민족','독일로 10개의 민족 다스리기'],
 ['usa_two','조선 해방','한 판에 미국으로 일본 본토에 원자폭탄 두 발 쏘기'],
 ['hundred_nukes','북쪽의 돼지','한 판에 핵무기 100개 보유하기'],
 ['fin_ski','스키의 달인','한 판에서 핀란드 산악병 군단으로 러시아 기갑군단 10개 무찌르기'],
 ['ukg_peace','평화를 우리 시대에','영국으로 독일과 평화 이루기'],
 ['paris_six','파리는 6주 뒤에','개전 6주 안에 독일로 파리 점령하기'],
 ['ita_twenty','스무 개 사단이 필요할 거야','이탈리아로 시작한 후 30일 안에 독일과 동맹 맺기'],
 ['ukg_pilot','항공기는 떨어져도 파일럿은 돌아온다','영국 본토에서 항공기로 독일 항공기 10대 격추하기'],
 ['jap_pilot','항공기는 떨어져도 파일럿은 폭사한다','한 판에서 일본으로 항공기 10대 모집하기'],
 ['sov_militia','사람 한 명에 소총 한 정, 탄약은 알아서 주우세요','소련으로 한 판에 민병 50개 모집하기'],
 ['swi_europe','중립국 맞니?','스위스로 유럽 대륙 정복하기'],
 ['one_hp','해치웠나?','전력이 바닥난 군단 하나로 도시 3곳 점령하기'],
 ['lv100_militia','근육질의 농민 박봉팔 씨','레벨 100짜리 민병 만들기'],
 ['ger_fire','파인겔라인! 파인겔라인! 파인겔라인!','독일로 한 판에 장군 50번 해임']];
const ACH_N={usa_two:2,fin_ski:10,ukg_pilot:10,jap_pilot:10,sov_militia:50,one_hp:3,ger_fire:50};
const achLS=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){}return null};
let achGot={};try{achGot=JSON.parse(achLS('fl_ach')||'{}')||{}}catch(e){achGot={}}
let achDev=achLS('fl_dev');if(!/^[0-9a-f-]{36}$/.test(achDev||'')){achDev='xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return (c==='x'?r:r&3|8).toString(16)});achLS('fl_dev',achDev)}
let achStat=null; // 서버 집계: {stats:{id:명수},players:명수}
const achNet=()=>typeof mpRpc==='function'&&!navigator.webdriver;
const achOn=()=>(typeof MP==='undefined'||!MP.on)&&!(typeof sbOn==='function'&&sbOn()); // 샌드박스에서는 도전과제를 주지 않는다
const achS=()=>WD?(WD.ach||(WD.ach={t0:tDays,n:{}})):{t0:0,n:{}};
function achUnlock(id){if(achGot[id]||!achOn())return;achGot[id]=Date.now();achLS('fl_ach',JSON.stringify(achGot));const A=ACH.find(a=>a[0]===id);
  if(A){const t=document.createElement('div');t.className='toast ach';t.innerHTML='<small>도전과제 달성</small><b></b>';t.lastChild.textContent=A[1];const box=document.getElementById('toasts');if(box){box.appendChild(t);setTimeout(()=>t.remove(),9000)}if(typeof log==='function')log('도전과제 달성 — '+A[1],0)}
  if(achNet())mpRpc('fl_ach_unlock',{p_dev:achDev,p_ach:id}).catch(()=>{})}
function achCount(id,by){if(achGot[id]||!achOn())return;const S=achS();S.n[id]=(S.n[id]||0)+(by||1);if(S.n[id]>=ACH_N[id])achUnlock(id)}
const achDayOf=(y,m,d)=>Math.round((new Date(y,m-1,d)-new Date(1935,0,1))/864e5);
// 하루에 한 번 살피는 조건
function achDay(){if(!achOn()||!PID||!WD||!GOV||!natCnt)return;const c=myC(),S=achS(),G=NID.GER,alive=natCnt[PID]>0;if(!alive)return;
  if(c==='POL'&&tDays>=achDayOf(1945,8,15))achUnlock('pol_alive');
  if((ECO.res.nuke||0)>=100)achUnlock('hundred_nukes');
  for(const u of units)if(!u.dead&&u.nat===PID&&u.kd==='militia'&&(u.lv||0)>=100){achUnlock('lv100_militia');break}
  if(c==='GER'){if(!achGot.ger_million){let t=0;for(const k in ECO.made)t+=ECO.made[k];if(t>=1e6)achUnlock('ger_million')}
    if(GOV.eth&&GOV.eth.sum&&Object.keys(GOV.eth.sum).length>=10)achUnlock('ger_ten');
    const F=NID.FRA;if(F&&rel(PID,F)<0&&S.wf===undefined)S.wf=tDays;if(S.wf!==undefined&&tDays-S.wf<=42){const p=cities.find(x=>x.name==='파리');if(p&&p.nat===PID)achUnlock('paris_six')}}
  if(c==='UKG'&&G){if(rel(PID,G)<0)S.wg=1;else if(S.wg&&natCnt[G]>0)achUnlock('ukg_peace')}
  if(c==='ITA'&&G&&rel(PID,G)>0&&tDays-S.t0<=30)achUnlock('ita_twenty');
  if(c==='SWI'&&!achGot.swi_europe){let all=true,n=0;for(const x of cities){const lo=LON(x.x),la=LAT(x.y);if(lo<-11||lo>45||la<35||la>72)continue;n++;if(x.nat!==PID){all=false;break}}if(all&&n>20)achUnlock('swi_europe')}}
// 군단이 무너졌을 때: 마지막으로 때린 군단이 내 것이면 센다
function achKill(v){if(!achOn()||v.hb===undefined)return;const k=units[v.hb];if(!k||k.nat!==PID||v.nat===PID)return;const c=myC(),vc=NAT[v.nat-1].c;
  if(c==='FRA'&&k.kd==='mountain'&&vc==='ITA'&&v.type!=='air'&&v.type!=='nav')achUnlock('fra_alpine');
  if(c==='FIN'&&k.kd==='mountain'&&vc==='SOV'&&v.type==='arm')achCount('fin_ski');
  if(c==='UKG'&&k.type==='air'&&v.type==='air'&&vc==='GER'){const lo=LON(v.x),la=LAT(v.y);if(lo>-8.5&&lo<2.2&&la>49.7&&la<59.5)achCount('ukg_pilot')}}
function achSpawn(u){if(!achOn()||!u||u.nat!==PID)return;const c=myC();if(c==='JAP'&&u.type==='air')achCount('jap_pilot');if(c==='SOV'&&u.kd==='militia')achCount('sov_militia')}
function achNuke(ct){if(!achOn()||myC()!=='USA'||!NID.JAP)return;if(cellNat[ct.k]===NID.JAP&&LON(ct.x)>128.5&&LAT(ct.y)>30)achCount('usa_two')}
function achFire(){if(achOn()&&myC()==='GER')achCount('ger_fire')}
// 도시를 차지했을 때: 그 자리에 선 내 군단의 전력이 바닥(10 미만)이면 그 군단 몫으로 센다
function achCity(ct){if(!achOn()||achGot.one_hp)return;let b=null,bd=1.2*DEG;for(const u of units){if(u.dead||u.nat!==PID||u.type==='air'||u.type==='nav')continue;const d=Math.hypot(u.x-ct.x,u.y-ct.y);if(d<bd){bd=d;b=u}}
  if(b&&b.str<10){b.ac=(b.ac||0)+1;if(b.ac>=3)achUnlock('one_hp')}}
// 서버와 맞추기: 서버에만 있는 달성은 받아 오고, 이 기기에만 있는 달성은 올린다
function achSync(done){if(!achNet()){if(done)done();return}mpRpc('fl_ach_get',{p_dev:achDev}).then(r=>{if(!r)return;achStat={stats:r.stats||{},players:r.players||0};const mine=r.mine||[];let ch=0;for(const id of mine)if(!achGot[id]&&ACH.some(a=>a[0]===id)){achGot[id]=Date.now();ch=1}if(ch)achLS('fl_ach',JSON.stringify(achGot));
    for(const id in achGot)if(!mine.includes(id))mpRpc('fl_ach_unlock',{p_dev:achDev,p_ach:id}).catch(()=>{})}).catch(()=>{}).then(()=>{if(done)done()})}
function achHTML(){const got=ACH.filter(a=>achGot[a[0]]).length,S=WD&&WD.ach&&achOn()&&!document.body.classList.contains('lobby')?WD.ach.n:{};
  return '<div class="acs"><b>'+got+'</b><span>/ '+ACH.length+'</span></div><div class="acl">'+ACH.map(a=>{const on=!!achGot[a[0]],n=ACH_N[a[0]],p=achStat&&achStat.players?Math.round((achStat.stats[a[0]]||0)/achStat.players*100):null;
    return '<div class="'+(on?'on':'')+'"><i></i><b>'+a[1]+'</b><small>'+a[2]+(n&&!on&&S[a[0]]?' · '+S[a[0]]+'/'+n:'')+'</small><em>'+(p===null?'':p+'%')+'</em></div>'}).join('')+'</div>'}
function achOpen(){winOpen('도전과제',achHTML(),'ach');achSync(()=>{if(typeof winK!=='undefined'&&winK==='ach'&&document.getElementById('win').classList.contains('on'))document.getElementById('winc').innerHTML=achHTML()})}
