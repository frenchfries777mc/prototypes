/* ───── 사관학교 ─────
   정치력을 들여 생도를 받으면 과정(병과)을 마친 뒤 장군으로 임관한다. 이름은 그 나라 말의 성과 이름을 무작위로 잇는다.
   능력은 대개 10~50의 평범한 수준이고, 드물게 명장이 나온다. 특수능력은 ACAD_POOL에서 1~3개를 무작위로 받는다(풀이 비어 있으면 없음). */
const ACAD_PC=20, ACAD_DAYS=150, ACAD_MAX=3, ACAD_ACE=.07;
/* 특수능력 풀: 임관할 때 여섯 갈래 가운데 1~3갈래를 뽑고, 갈래마다 조건과 수치를 무작위로 정한다.
   ter 지형에서 능력 증가 · sit 상황에서 능력 증가 · vs 병과에게 주는 피해 · sc 무엇에 비례해 느는 피해 · ig 피해 무시 · rd 받는 피해 감소 */
const AB_ST={def:'방어력',mob:'기동력',atk:'공격력',lead:'통솔력'};
const abCell=u=>cellAt(u.x,u.y),abMt=u=>!u.sea&&cellTF[abCell(u)]<.6;
const AB_TER={mt:['산지에서',abMt],fo:['숲에서',u=>!u.sea&&gspFor(u)],de:['사막에서',u=>!u.sea&&gspDes(u)],pl:['평지에서',u=>!u.sea&&!abMt(u)&&!gspFor(u)&&!gspDes(u)]};
const AB_SIT={gar:['도시에 주둔하면',u=>!!u.gar],sea:['수송선에 탄 동안',u=>!!u.sea],halt:['멈춰 있는 동안',u=>!u.path.length],cut:['보급이 끊기면',u=>!!u.cut||u.stock<.05]};
const AB_CLS={inf:'보병',mech:'기계',nav:'함대',art:'포병',air:'항공기'};
const AB_SC={str:['병력이 많을수록',u=>u.str/100],lv:['레벨이 높을수록',u=>(u.lv||0)/LVMAX],sup:['보급이 넉넉할수록',u=>u.stock],
 rof:['총의 연사력이 높을수록',u=>{const m=u.gmod&&GMOF[u.gmod];return m?Math.min(1,Math.log(1+m.rof)/Math.log(10)):.3}],
 move:['움직이는 동안 쌓여',u=>Math.min(1,(u.acMv||0)/5)],hit:['피해를 받을수록 쌓여',u=>Math.min(1,(u.acHt||0)/5)]};
const abR=(a,b)=>Math.round(a+Math.random()*(b-a)),abK=o=>acadPick(Object.keys(o));
const AB_ROLL={ter:()=>({t:'ter',c:abK(AB_TER),st:abK(AB_ST),v:abR(10,45)}),sit:()=>{const c=abK(AB_SIT);return {t:'sit',c,st:c==='halt'||c==='gar'?acadPick(['def','atk','lead']):abK(AB_ST),v:abR(15,30)}}, // 멈춰 있거나 주둔한 동안의 기동력은 뜻이 없어 뽑지 않는다
 
 vs:()=>({t:'vs',c:acadPick(['inf','mech','nav','art']),v:abR(10,40)}),sc:()=>({t:'sc',c:abK(AB_SC),v:abR(15,40)}),ig:()=>({t:'ig',v:abR(5,20)}),
 rd:()=>({t:'rd',c:acadPick(['sup','inf','mech','art','nav','air']),v:abR(10,40)})};
function abRoll(){const T=Object.keys(AB_ROLL),n=1+Math.floor(Math.random()*3),o=[];while(o.length<n)o.push(AB_ROLL[T.splice(Math.floor(Math.random()*T.length),1)[0]]());return o}
function abText(s){switch(s.t){
  case 'ter':return AB_TER[s.c][0]+' '+AB_ST[s.st]+' +'+s.v+'%';
  case 'sit':return AB_SIT[s.c][0]+' '+AB_ST[s.st]+' +'+s.v+'%';
  case 'vs':return AB_CLS[s.c]+'에게 주는 피해 +'+s.v+'%';
  case 'sc':return AB_SC[s.c][0]+' 주는 피해 증가 (최대 +'+s.v+'%)'+(s.c==='move'?' · 멈추면 사라짐':s.c==='hit'?' · 전투가 끝나면 사라짐':'');
  case 'ig':return '받는 피해를 '+s.v+'% 확률로 무시';
  case 'rd':return (s.c==='sup'?'보급 부족으로':AB_CLS[s.c]+'에게')+' 받는 피해 −'+s.v+'%'}return ''}
// 작은 나라 장군의 능력: 풀에서 2~3개를 한 번 뽑아 정해 둔 것
const AB_FIX={
 '칼 구스타프 에밀 만네르헤임':[{t:'rd',c:'mech',v:27},{t:'vs',c:'inf',v:13}],
 '얄마르 실라스부오':[{t:'rd',c:'mech',v:15},{t:'sit',c:'halt',st:'def',v:17}],
 '칼 렌나르트 외슈':[{t:'sit',c:'sea',st:'def',v:24},{t:'vs',c:'inf',v:21}],
 '이온 안토네스쿠':[{t:'ig',v:19},{t:'rd',c:'air',v:13},{t:'sit',c:'cut',st:'def',v:26}],
 '페트레 두미트레스쿠':[{t:'vs',c:'mech',v:32},{t:'sc',c:'lv',v:30}],
 '야니 구스타브':[{t:'ter',c:'pl',st:'atk',v:12},{t:'rd',c:'sup',v:33}],
 '러커토시 게저':[{t:'rd',c:'mech',v:27},{t:'ter',c:'pl',st:'lead',v:36},{t:'sc',c:'move',v:20}],
 '알렉산드로스 파파고스':[{t:'rd',c:'inf',v:17},{t:'vs',c:'nav',v:30},{t:'ter',c:'mt',st:'lead',v:45}],
 '두샨 시모비치':[{t:'ter',c:'mt',st:'lead',v:34},{t:'sit',c:'cut',st:'atk',v:17},{t:'rd',c:'mech',v:38}],
 '드라자 미하일로비치':[{t:'ter',c:'fo',st:'lead',v:34},{t:'sit',c:'cut',st:'atk',v:22},{t:'rd',c:'art',v:11}],
 '이스메트 이뇌뉘':[{t:'ig',v:15},{t:'ter',c:'pl',st:'atk',v:21}],
 '페브지 차크마크':[{t:'ter',c:'mt',st:'def',v:11},{t:'sc',c:'rof',v:31}],
 '해리 크레러':[{t:'ter',c:'fo',st:'lead',v:41},{t:'sit',c:'sea',st:'def',v:21},{t:'vs',c:'mech',v:39}],
 '앤드루 맥노턴':[{t:'ig',v:12},{t:'rd',c:'air',v:38}],
 '토머스 블레이미':[{t:'vs',c:'mech',v:16},{t:'ter',c:'mt',st:'lead',v:27},{t:'rd',c:'art',v:29}],
 '레슬리 모스헤드':[{t:'sit',c:'halt',st:'atk',v:27},{t:'vs',c:'mech',v:29},{t:'rd',c:'air',v:35}],
 '버나드 프라이버그':[{t:'ter',c:'mt',st:'mob',v:10},{t:'sit',c:'sea',st:'mob',v:25},{t:'rd',c:'sup',v:26}],
 '얀 스뮈츠':[{t:'sc',c:'move',v:25},{t:'rd',c:'inf',v:39},{t:'ig',v:20}],
 '헨리 빙켈만':[{t:'rd',c:'nav',v:31},{t:'ter',c:'pl',st:'mob',v:16},{t:'sit',c:'gar',st:'atk',v:29}],
 '루드비크 스보보다':[{t:'vs',c:'mech',v:38},{t:'sc',c:'rof',v:36},{t:'ter',c:'fo',st:'lead',v:15}],
 '얀 시로비':[{t:'ter',c:'pl',st:'lead',v:38},{t:'sit',c:'gar',st:'lead',v:15},{t:'sc',c:'rof',v:19}],
 '오토 루게':[{t:'ig',v:13},{t:'sit',c:'halt',st:'atk',v:30},{t:'sc',c:'lv',v:24}],
 '올로프 퇴르넬':[{t:'ig',v:18},{t:'vs',c:'inf',v:38}],
 '앙리 기장':[{t:'ter',c:'mt',st:'lead',v:19},{t:'sc',c:'sup',v:37},{t:'sit',c:'halt',st:'def',v:26}],
 '허를러깅 처이발상':[{t:'sc',c:'move',v:36},{t:'ter',c:'mt',st:'atk',v:29}],
 '쁠랙 피분송크람':[{t:'sc',c:'lv',v:22},{t:'sit',c:'sea',st:'mob',v:18},{t:'rd',c:'nav',v:22}],
 '주앙 바티스타 마스카레냐스 지 모라이스':[{t:'sc',c:'sup',v:25},{t:'rd',c:'inf',v:22},{t:'ter',c:'mt',st:'def',v:43}],
 '페르디난트 차틀로시':[{t:'rd',c:'mech',v:22},{t:'vs',c:'inf',v:23},{t:'sit',c:'gar',st:'lead',v:27}]};
const abGen=g=>g?(g.sp&&g.sp.length?g.sp:AB_FIX[g.name]||null):null;
const abOf=u=>abGen(u.gen);
const abOn=(s,u,st)=>s.st===st&&(s.t==='ter'?AB_TER[s.c][1](u):s.t==='sit'?AB_SIT[s.c][1](u):false);
// a가 b를 칠 때의 피해 배수: 때리는 쪽의 능력과 맞는 쪽의 능력을 함께 본다
function acadHit(a,b){let m=1;const A=abOf(a),B=abOf(b);
  if(A)for(const s of A){if(s.t==='vs'){if(KD(b).cls===s.c)m*=1+s.v/100}else if(s.t==='sc')m*=1+s.v/100*clamp(AB_SC[s.c][1](a),0,1);else if(abOn(s,a,'atk'))m*=1+s.v/100}
  if(B)for(const s of B){if(s.t==='ig'){if(Math.random()<s.v/100)return 0}else if(s.t==='rd'){if(KD(a).cls===s.c)m*=1-s.v/100}else if(abOn(s,b,'def'))m/=1+s.v/100}
  return m}
function acadMob(u){let m=1;const S=abOf(u);if(S)for(const s of S)if(abOn(s,u,'mob'))m*=1+s.v/100;return m}
const acadSupR=u=>{let m=1;const S=abOf(u);if(S)for(const s of S)if(s.t==='rd'&&s.c==='sup')m*=1-s.v/100;return m};
// 걸음마다: 쌓이는 능력의 누적과 통솔력 가산
function acadStep(u,dt){const S=abOf(u);if(!S)return;const d=dt*TSC;u.acMv=u.path.length?(u.acMv||0)+d:0;u.acHt=u.combat?(u.acHt||0)+d:0;
  let ld=0;for(const s of S)if(abOn(s,u,'lead'))ld+=s.v/100;u.gen.bon=ld?{lead:u.gen.lead*ld}:null}
// 이름 풀: [성, 이름, 성을 앞에 쓰는가]
const ANAME={
 de:['뮐러 슈미트 슈나이더 피셔 베버 마이어 바그너 베커 호프만 셰퍼 코흐 리히터 클라인 볼프 노이만 슈바르츠 브라운 크뤼거 하르트만 랑게 베르너 크라우제 레만 쾰러 헤르만 발터 쾨니히 후버 카이저 푹스 폰 아르님 폰 베르크','한스 카를 프리드리히 빌헬름 오토 하인리히 에른스트 발터 헤르만 쿠르트 루트비히 게오르크 요하네스 파울 리하르트 막스 알프레트 에리히 프란츠 귄터 헬무트 베르너 요아힘 디트리히'],
 fr:['마르탱 베르나르 뒤부아 토마 로베르 리샤르 프티 뒤랑 르루아 모로 시몽 로랑 르페브르 미셸 가르시아 다비드 베르트랑 루 뱅상 푸르니에 모렐 지라르 앙드레 메르시에 뒤퐁 랑베르 보네 프랑수아 드 라 투르 드 몽포르','장 피에르 루이 앙리 조르주 마르셀 앙드레 폴 르네 샤를 모리스 에밀 가스통 레옹 알베르 뤼시앵 레몽 로제 페르낭 에두아르 쥘 클로드 자크 기'],
 en:['스미스 존스 테일러 브라운 윌리엄스 윌슨 존슨 데이비스 로빈슨 라이트 톰슨 에번스 워커 화이트 로버츠 그린 홀 우드 잭슨 클라크 해리스 쿠퍼 워드 터너 캠벨 스튜어트 모리스 베이커 파커 콜린스 하워드 피어스','존 윌리엄 조지 토머스 제임스 헨리 찰스 아서 에드워드 로버트 프레더릭 앨버트 해럴드 월터 리처드 프랜시스 휴 랠프 스탠리 시드니 허버트 도널드 더글러스 케네스'],
 it:['로시 루소 페라리 에스포지토 비앙키 로마노 콜롬보 리치 마리노 그레코 브루노 갈로 콘티 데 루카 코스타 조르다노 만치니 리초 롬바르디 모레티 바르비에리 폰타나 산토로 마리아니 리날디 카루소 페라라 갈리 마르티니 레오네','주세페 조반니 안토니오 마리오 루이지 프란체스코 안젤로 비토리오 피에트로 살바토레 카를로 움베르토 엔리코 알도 귀도 에토레 우고 체사레 알베르토 도메니코 파올로 로렌초'],
 ja:['사토 스즈키 다카하시 다나카 와타나베 이토 나카무라 고바야시 야마모토 가토 요시다 야마다 사사키 야마구치 마쓰모토 이노우에 기무라 하야시 시미즈 야마자키 모리 이케다 하시모토 아베 이시카와 오가와 후지타 오카다 고토 하세가와','이치로 지로 사부로 다케시 기요시 마사오 히로시 다다시 미노루 시게루 이사무 겐지 다카시 마사루 노보루 스스무 가즈오 요시오 도시오 히데오 고이치 세이이치 에이지 신이치',1],
 zh:['왕 리 장 류 천 양 황 자오 우 저우 쉬 쑨 마 주 후 궈 허 가오 린 뤄 정 량 셰 쑹 탕 한 펑 덩 차오 쩡','궈창 더성 즈위안 원빈 밍더 스제 융푸 전화 톈유 쯔청 훙타오 리췬 하이펑 젠궈 사오화 광야오 푸린 쉐량 중이 창칭 위린 싱방 한칭 지셴',1],
 ru:['이바노프 스미르노프 쿠즈네초프 포포프 바실리예프 페트로프 소콜로프 미하일로프 노비코프 표도로프 모로조프 볼코프 알렉세예프 레베데프 세묘노프 예고로프 파블로프 코즐로프 스테파노프 니콜라예프 오를로프 안드레예프 마카로프 니키틴 자하로프 자이체프 솔로비요프 보리소프 야코블레프 그리고리예프','이반 알렉산드르 니콜라이 미하일 바실리 표트르 세르게이 드미트리 블라디미르 파벨 알렉세이 안드레이 표도르 그리고리 빅토르 보리스 콘스탄틴 예브게니 스테판 이고리 레오니트 게오르기'],
 pl:['노바크 코발스키 비시니에프스키 부이치크 코발치크 카민스키 레반도프스키 지엘린스키 시만스키 보지니아크 동브로프스키 코즐로프스키 야블론스키 마주르 크라프치크 피오트로프스키 그라보프스키 파블로프스키 미할스키 자욘츠 크루프 비에초레크 야보르스키 말리노프스키','얀 스타니스와프 안제이 유제프 타데우시 예지 즈비그니에프 카지미에시 헨리크 리샤르트 마리안 브와디스와프 프란치셰크 스테판 볼레스와프 로만 에드바르트 비톨트 체스와프 미에치스와프'],
 es:['가르시아 로드리게스 곤살레스 페르난데스 로페스 마르티네스 산체스 페레스 고메스 마르틴 히메네스 루이스 에르난데스 디아스 모레노 알바레스 무뇨스 로메로 알론소 구티에레스 나바로 토레스 도밍게스 바스케스 라모스 힐 라미레스 세라노 블랑코 몰리나','호세 안토니오 마누엘 프란시스코 후안 페드로 헤수스 앙헬 미겔 라파엘 호아킨 페르난도 루이스 카를로스 라몬 비센테 에밀리오 훌리오 엔리케 토마스 파블로 디에고'],
 pt:['실바 산투스 페레이라 올리베이라 코스타 로드리게스 마르틴스 소자 페르난데스 곤살베스 고메스 로페스 마르케스 알메이다 히베이루 핀투 카르발류 테이셰이라 모레이라 코헤이아 멘데스 누네스 소아레스 비에이라','주앙 조제 안토니우 마누엘 프란시스쿠 카를루스 루이스 페드루 파울루 조아킹 엔히크 아르투르 페르난두 마리우 알베르투 에두아르두 아우구스투 세바스티앙 하울 빅토르'],
 nl:['더 용 얀선 더 프리스 판 덴 베르흐 판 데이크 바커르 얀선스 피서르 스밋 메이여르 더 보어 뮐더르 더 흐로트 보스 폰크 페터르스 헨드릭스 판 레이우언 데커르 브라우어르 더 빗 데이크스트라 스미츠 더 흐라프','얀 피터르 헨드릭 코르넬리스 빌럼 요하너스 헤릿 야코뷔스 디르크 아드리안 안톤 프레데릭 테오도르 헤르만 클라스 마르턴 바스티안 라우런스 휘호 야프'],
 no:['요한손 안데르손 칼손 닐손 에릭손 라르손 올손 페르손 스벤손 구스타프손 한센 옌센 닐센 페데르센 크리스텐센 올센 라르센 쇠렌센 베리 린드 룬드 홀름 달 스트란드','에리크 칼 구스타브 악셀 올로프 닐스 스벤 라르스 요한 안데르스 군나르 하랄 올라브 크누트 에이나르 시구르 비에른 토르 레이프 망누스 헨리크 페르'],
 fi:['코르호넨 비르타넨 메케넨 니에미넨 메켈레 헤멜레이넨 라이네 헤이키넨 코스키넨 예르비넨 레흐토넨 살미넨 헤이노넨 니에미 투오미넨 살로넨 투루넨 라흐티넨 카르얄라이넨 요키넨 사비올라이넨 미에티넨 아홀라 란타넨','에이노 베이코 토이보 바이뇌 아르네 올라비 타우노 마르티 페카 칼레 유호 안티 요한네스 에르키 레이노 일마리 오니 우르호 아르보 라우리'],
 hu:['너지 코바치 토트 서보 호르바트 버르거 키시 몰나르 네메트 퍼르커시 벌로그 퍼프 터카치 유하스 러커토시 메사로시 올라 시몬 라츠 페케테 실라지 퇴뢰크 페헤르 벌라주','이슈트반 요제프 라슬로 야노시 페렌츠 줄러 샨도르 벨러 임레 미클로시 카로이 러요시 졸탄 티보르 엔드레 팔 게저 데죄 아르파드 엘레메르',1],
 ro:['포페스쿠 이오네스쿠 포파 두미트루 스탄 스토이카 게오르게 루수 문테아누 마테이 콘스탄틴 셰르반 모라루 미하이 디누 토마 라두 마린 바실레 네아구 플로레아 드라고미르 이오니처 앙겔','이온 게오르게 바실레 콘스탄틴 니콜라에 미하이 알렉산드루 페트레 두미트루 스테판 라두 빅토르 에밀 코르넬리우 트라이안 아우렐 발레리우 그리고레 테오도르 다니엘'],
 sb:['요바노비치 페트로비치 니콜리치 마르코비치 조르제비치 스토야노비치 일리치 스탄코비치 파블로비치 밀로셰비치 포포비치 코바체비치 디미트로프 이바노프 게오르기예프 토도로프 페트로프 호르바트 노바크 바비치 마리치 유리치 코스티치 라도바노비치','밀란 드라간 조란 두샨 블라디미르 니콜라 페타르 요반 스테반 보그단 밀로시 라도미르 이반 게오르기 디미터르 토도르 보리스 흐리스토 안테 요시프 스티에판 브란코'],
 cz:['노바크 스보보다 노보트니 드보르자크 체르니 프로하스카 쿠체라 베셀리 호라크 네메츠 포코르니 마레크 포스피실 하예크 이라세크 크랄 루지치카 베네시 피알라 세들라체크 콜라르시 나브라틸 차페크 블라제크','얀 요세프 프란티셰크 카렐 바츨라프 이르지 안토닌 야로슬라프 보후밀 루돌프 블라디미르 즈데네크 스타니슬라프 밀로슬라프 오타카르 루드비크 알로이스 보이테흐 올드르지흐 에마누엘'],
 el:['파파도풀로스 블라호스 안겔로풀로스 니콜라이디스 게오르기우 디미트리우 파파요아누 콘스탄티니디스 마크리스 이코노무 바실리우 카라얀니스 파블리디스 크리스토둘루 스타브로풀로스 알렉시우 테오도라키스 판타지스 자피리스 사라피스 메탁사스 콘딜리스 파파고스 촐라코글루','게오르기오스 콘스탄티노스 이오아니스 디미트리오스 니콜라오스 판텔리스 바실리오스 알렉산드로스 테오도로스 스타브로스 아나스타시오스 크리스토스 파나요티스 미하일 스피리돈 소크라티스 아리스티디스 안드레아스 페트로스 에마누일'],
 tr:['이을마즈 카야 데미르 셀리크 샤힌 이을드즈 이을드름 외즈튀르크 아이든 외즈데미르 아르슬란 도안 클르치 아슬란 체틴 카라 코치 쿠르트 외즈칸 심셰크 폴라트 에르도안 악소이 귀네시','메흐메트 무스타파 아흐메트 알리 휘세인 하산 이브라힘 이스마일 오스만 유수프 케말 제말 네즈데트 페브지 카즘 레피크 누리 살리흐 셰브케트 할릴 뤼슈튀 젤랄'],
 ar:['알사이드 알하심 알마스리 알바그다디 알타미미 알우마리 알나자르 알하킴 알카디 알샤리프 알자비르 알후세이니 알칼릴 알아스카리 알다후리 알마흐디 알사드르 알와지르 알파루크 알라시드 압둘라 이븐 사우드 빈 술탄 빈 압둘아지즈','무함마드 아흐마드 알리 하산 후세인 압둘라 이브라힘 유수프 칼리드 오마르 사이드 무스타파 마흐무드 파이살 누리 자파르 타하 살림 아지즈 파흐드 살레 나세르'],
 fa:['아흐마디 호세이니 모하마디 레자이 카리미 무사비 자파리 사데기 라히미 에브라히미 카제미 하셰미 잔드 바흐티아리 자헤디 야즈단파나 샤바흐티 아미라흐마디 두라니 바라크자이 누르자이 포팔자이 길자이 와르다크','알리 모하마드 레자 호세인 하산 아흐마드 마흐무드 압둘라 골람 모르테자 파즐롤라 하비볼라 아마눌라 나디르 다우드 자히르 셰르 굴 아크바르 카림'],
 th:['시수완 분미 통디 짠타라 사이통 깨우마니 풍차이 락타이 수완나품 위라꾼 프롬요팃 피차이 손클람 송크람 파혼 아디렉 차런 타나랏 끼띠카쩐 짜루사티엔 시야논 분야껫 쁘라못 카몬','솜차이 솜삭 쁘라윳 위라 차이 분 프라 아난 마눗 타놈 사릿 프라팟 끄리앙삭 피찟 수찟 찰럼 위찟 프린 폿 몽꼰',0],
 mn:['바트바야르 간볼드 볼드바타르 오치르바트 도르지 체렌도르지 담딘수렌 르하그바수렌 잠스란 남스라이 다시제베그 수흐바타르 뎀베렐 자미양 곰보 초이질 단잔 체벡 사인비얼 뭉흐','바트 볼드 간 뭉흐 테무르 오치르 수흐 체렌 다시 잠양 담바 곰보 나츠크 롭상 욤자브 페렌레이 도르지 잠츠 사인 엥흐',2],
 ba:['칼닌슈 오졸린슈 베르진슈 얀손스 리에핀슈 크루민슈 발로디스 탐 사르 메기 시르크 카스크 레바네 일베스 카즐라우스카스 얀카우스카스 페트라우스카스 스탄케비추스 바실리아우스카스 주카우스카스 부트쿠스 파울라우스카스 우르보나스 킬리스','야니스 페테리스 카를리스 안드레이스 마르티뉴시 유한 얀 요한 아우구스트 카를 에두아르트 요나스 안타나스 유오자스 페트라스 카지스 스타시스 포빌라스 비타우타스 블라다스'],
 et:['테세마 하일레 게브레 메코넨 아베베 베켈레 데스타 월데 케베데 타데세 망가샤 아라야 세윰 굿사 카사 임루 물루게타 아옐레 비루 나시부','하일레 테페리 메코넨 아베베 월데 게브레 타데세 케베데 데스타 임루 세윰 카사 물루게타 망가샤 아옐레 비루 레타 아스파우 메스핀 요하네스',2],
 hi:['타파 라나 구룽 샤흐 판데 바스냐트 쿤와르 카르키 체트리 라이 림부 셰르파 도르지 왕축 체링 남걀 텐진 노르부 푼촉 걀첸 롭상 다와 페마 소남','바하두르 찬드라 주다 모한 파드마 비르 케사르 루드라 툴 칸차 텐진 롭상 체링 도르지 왕디 소남 페마 직메 우겐 남걀',2],
 al:['호자 셰후 발라 프라셰리 줄리 베를라치 토프타니 블로라 리보호바 코트타 디네 크루야 무카 카포 미르디타 쿠피 말레쇼바 페자 스피루 제마','아흐메트 제말 메흐메트 하산 무스타파 이브라힘 셰브케트 무하렘 스피로 엔베르 코초 미슬림 제프 아바즈 프렝 가니 베드리 하지 뤼프 은드레']};
const ALANG={GER:'de',AUT:'de',SWI:'de',FRA:'fr',VIC:'fr',BEL:'fr',LUX:'fr',HAI:'fr',UKG:'en',USA:'en',CAN:'en',AUS:'en',NZL:'en',SAF:'en',IRE:'en',LIB:'en',ITA:'it',JAP:'ja',CHI:'zh',MAN:'zh',SOV:'ru',POL:'pl',
 SPA:'es',NSP:'es',MEX:'es',ARG:'es',PER:'es',COL:'es',VEN:'es',BOL:'es',CHL:'es',ECU:'es',PAR:'es',URU:'es',CUB:'es',DOM:'es',GUA:'es',HON:'es',ELS:'es',NIC:'es',COS:'es',PAN:'es',POR:'pt',BRA:'pt',NET:'nl',
 SWE:'no',NOR:'no',DEN:'no',ICE:'no',FIN:'fi',HUN:'hu',ROM:'ro',YUG:'sb',BUL:'sb',CZE:'cz',SLO:'cz',GRE:'el',TUR:'tr',SAU:'ar',EGY:'ar',IRQ:'ar',YEM:'ar',OMA:'ar',IRN:'fa',AFG:'fa',SIA:'th',MON:'mn',
 EST:'ba',LAT:'ba',LIT:'ba',ETH:'et',NEP:'hi',BHU:'hi',TIB:'hi',ALB:'al',REB:'en'};
const acadPick=a=>a[Math.floor(Math.random()*a.length)];
// 성과 이름을 나눈다: '폰 아르님'처럼 낱말이 둘인 성은 풀에서 그대로 한 덩어리로 다뤄야 하므로 미리 묶어 둔다
const ACAD_JOIN=['폰','드','더','판','데','알','이븐','빈','덴','라'];
function acadSplit(s){const w=s.split(' '),o=[];for(let i=0;i<w.length;i++){let t=w[i];while(ACAD_JOIN.includes(w[i])&&i+1<w.length){i++;t+=' '+w[i]}o.push(t)}return o}
function acadName(code){const P=ANAME[ALANG[code]||'en'],S=acadSplit(P[0]),N=P[1].split(' ');for(let k=0;k<40;k++){const s=acadPick(S),n=acadPick(N),nm=P[2]===2?n+' '+s:P[2]?s+' '+n:n+' '+s;if(!generals.some(g=>g.name===nm))return nm}return acadPick(N)+' '+acadPick(S)+' '+(generals.length+1)+'세'}
function acadS(){const G=GOV;if(!G.ac)G.ac={q:[],n:0};return G.ac}
function acadRoll(br){const ace=Math.random()<ACAD_ACE,r=(a,b)=>Math.round(a+Math.random()*(b-a)),o={};
  for(const [k] of GSTATS)o[k]=ace?r(58,92):r(10,50);
  if(!ace&&Math.random()<.3)o[acadPick(GSTATS)[0]]=r(50,68); // 평범한 장군도 가끔 한 가지는 쓸 만하다
  const sp=abRoll();
  return Object.assign(o,{ace,sp,br})}
function acadGrad(c){const code=NAT[PID-1].c,o=acadRoll(c.br),gn={id:generals.length,side:MP.as?0:1,name:acadName(code),lead:o.lead,atk:o.atk,def:o.def,mob:o.mob,sup:o.sup,unit:null,nat:code,br:o.br,sp:o.sp,ac:1,ace:o.ace?1:0};
  generals.push(gn);acadS().n++;{const m='사관학교: '+gn.name+' 임관 ('+BR[gn.br]+')'+(o.ace?' — 교관들이 입을 모아 칭찬하는 인재':'');if(MP.as){if(typeof mpTell==='function')mpTell(MP.as,m,0)}else log(m,0,o.ace?1:0)}cardKey2='';govV++;ecoKey='';return gn}
function acadStart(br){const S=acadS();if(S.q.length>=ACAD_MAX||(GOV.pc||0)<ACAD_PC||!BR[br])return;GOV.pc-=ACAD_PC;S.q.push({br,t0:tDays,t1:tDays+ACAD_DAYS});govV++;ecoKey=''}
function acadRun(){const S=GOV&&GOV.ac;if(!S)return 0;let n=0;for(let i=S.q.length-1;i>=0;i--)if(tDays>=S.q[i].t1){acadGrad(S.q.splice(i,1)[0]);n++}return n}
// 하루에 한 번. 여럿이 하는 판에서는 방장이 참가자 나라의 사관학교도 함께 돌리고, 새 장군이 나오면 모두에게 알린다
function acadDay(){if(!GOV||(MP.on&&!MP.host))return;let n=acadRun();
  if(MP.on&&MP.host&&MP.ctx)for(const k in MP.ctx){const c=+k;if(c===PID)continue;const g=mpAs(c,acadRun);if(g){n+=g;MP.ctx[k].dirty=1}}
  if(n&&MP.on&&MP.host&&typeof mpFull==='function')mpFull()}
let genPg=0;
const acadMine=()=>{const c=NAT[PID-1].c;return generals.filter(g=>g.nat===c)};
function acadHTML(){const S=acadS(),full=S.q.length>=ACAD_MAX,poor=(GOV.pc||0)<ACAD_PC;
  let h='<div class="cap">사관학교 <small>정치력 '+Math.floor(GOV.pc||0)+' · 생도 한 명에 '+ACAD_PC+' · '+ACAD_DAYS+'일 · '+S.q.length+'/'+ACAD_MAX+'</small></div><div class="acd">'+
    Object.keys(BR).map(b=>'<button data-e="dip:acad:'+b+'"'+(full||poor?' disabled':'')+'><b>'+BR[b]+' 과정</b><small>생도 받기</small></button>').join('')+'</div>';
  if(S.q.length)h+='<div class="acq">'+S.q.map(c=>{const p=clamp((tDays-c.t0)/(c.t1-c.t0),0,1);return '<span><b>'+BR[c.br]+' 생도</b><u><i style="width:'+(p*100).toFixed(1)+'%"></i></u><em>'+Math.max(0,Math.ceil(c.t1-tDays))+'일</em></span>'}).join('')+'</div>';
  return h}
// 장군 창: 사관학교와 우리 나라 장군 명단
function genHTML(){const L=acadMine().sort((a,b)=>(a.unit?0:1)-(b.unit?0:1)||(b.lead+b.atk+b.def+b.mob+b.sup)-(a.lead+a.atk+a.def+a.mob+a.sup)),idle=L.filter(g=>!g.unit).length;
  const PP=9,np=Math.max(1,Math.ceil(L.length/PP));genPg=Math.min(genPg,np-1);const V=L.slice(genPg*PP,genPg*PP+PP);
  return '<div class="head gh"><div><h2>장군</h2><div class="sub">'+L.length+'명 · 대기 '+idle+'명</div></div><button class="x" data-e="close">×</button></div>'+acadHTML()+
   '<div class="cap gcap">명단'+(np>1?'<span class="gpg">'+Array.from({length:np},(_,i)=>'<button data-e="dip:gpg:'+i+'" aria-pressed="'+(i===genPg)+'">'+(i+1)+'</button>').join('')+'</span>':'')+'</div>'+(L.length?'<div class="gnl">'+V.map(g=>{const sp=(GSP[g.name]?GSP[g.name].slice(1):[]).concat((abGen(g)||[]).filter(s=>s&&s.t).map(abText));
     return '<div class="gn'+(g.ace?' ace':'')+'">'+(PORTRAIT_FILES[g.name]?'<img src="'+PORTRAIT_FILES[g.name]+'" alt="">':'<i></i>')+'<b>'+g.name+'</b><small>'+BR[g.br]+' · '+(g.unit?g.unit.name:'대기')+'</small>'+
      '<em>'+GSTATS.map(([k,n])=>'<span>'+n[0]+'<u>'+g[k]+'</u></span>').join('')+'</em>'+(sp.length?'<p>'+sp.map(t=>'<span>'+t+'</span>').join('')+'</p>':'')+'</div>'}).join('')+'</div>':'<p class="gne">장군이 없습니다</p>')}
// 사관학교 출신 장군의 특수능력 설명 (부대 카드용)
function acadSpHTML(gn){const S=(abGen(gn)||[]).filter(s=>s&&s.t);return S.length?'<div class="gsp">'+S.map(s=>'<span>'+abText(s)+'</span>').join('')+'</div>':''}
