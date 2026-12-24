/* ───── 멀티플레이 ─────
   방장의 화면에서 게임이 돌아가고, 참가자는 명령을 보내고 결과를 받아 그린다. 연결은 PeerJS(WebRTC), 공개방 목록은 Supabase.
   방장 → 참가자: lob(대기실), start, full(전체 상태), units(부대 전체), k(초당 세 번의 변화), chat, log
   참가자 → 방장: hi, pick, ord(진격), act(정지·후퇴), war(선전포고), chat */
const MP={on:false,host:false,id:Math.random().toString(36).slice(2,10),nick:'',code:'',name:'',pub:false,epoch:0,players:[],hum:{},conns:{},conn:null,peer:null,draft:null,started:false,chat:[],net:false,cmd:false,secret:'',so:null,sc:null,scn:null,tk:0,full:0,ul:0,ctx:{},as:0,asId:'',rr:0,spec:false,share:false,pw:'',cs:{},rem:0};
const MPSB={url:'https://kebsbuvuutilitwlvxzv.supabase.co',key:'sb_publishable_4Egu0zm3p6cxWGvP_-GlIw_mlCpO1Nf'};
let MPPEER=null;try{MPPEER=JSON.parse(localStorage.getItem('fl_peer')||'null')}catch(e){}
const mpEsc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mpPid=(code,ep)=>'jeonseon-'+code+(ep?'-'+ep:'');
const mpEl=id=>document.getElementById(id);
const mpAB=x=>x instanceof ArrayBuffer?x:x&&x.buffer?x.buffer.slice(x.byteOffset,x.byteOffset+x.byteLength):new ArrayBuffer(0); // 받은 쪽에서 조각 배열로 올 수도 있다
let mpLib=null;
const mpLoad=()=>mpLib||(mpLib=new Promise((ok,no)=>{if(window.Peer)return ok();const s=document.createElement('script');s.src='peerjs.min.js';s.onload=()=>ok();s.onerror=()=>{mpLib=null;no()};document.head.appendChild(s)}));
const mpRpc=(fn,args)=>fetch(MPSB.url+'/rest/v1/rpc/'+fn,{method:'POST',headers:{apikey:MPSB.key,Authorization:'Bearer '+(MPAUTH&&MPAUTH.x>Date.now()?MPAUTH.t:MPSB.key),'Content-Type':'application/json'},body:JSON.stringify(args||{})}).then(r=>r.ok?r.json():Promise.reject(r.status));
const mpMe=()=>MP.players.find(p=>p.id===MP.id);
const mpNatFree=n=>n>0&&n<RN&&NAT[n-1].c!=='REB'&&cities.some(c=>c.nat===n)&&(MP.share||!MP.players.some(p=>p.nat===n)); // 나눠 맡기 방에서는 이미 고른 나라에 장군으로 들어갈 수 있다
const mpRuler=n=>MP.players.find(p=>p.nat===n&&p.role!=='g'&&!p.out);
const mpCan=(p,u)=>u.nat===p.nat&&!p.out&&(!MP.share||(p.role==='g'?u.cmd===p.id:!u.cmd));
const mpMineU=u=>{if(!MP.on||!MP.share)return true;const me=mpMe();return !me||(me.role==='g'?u.cmd===MP.id:!u.cmd)};

/* ── 보내기 ── */
function mpSend(m,to){if(!MP.on)return;if(MP.host){for(const id in MP.conns){if(to&&id!==to)continue;const c=MP.conns[id];if(c.open)try{c.send(m)}catch(e){}}}else if(MP.conn&&MP.conn.open)try{MP.conn.send(m)}catch(e){}}
function mpLob(){mpSend({t:'lob',code:MP.code,name:MP.name,pub:MP.pub,share:MP.share,started:MP.started,epoch:MP.epoch,players:MP.players,hum:MP.hum,draft:MP.draft?{order:MP.draft.order,turn:MP.draft.turn,left:Math.max(0,MP.draft.end-Date.now()),done:MP.draft.done}:null});mpUI();mpList()}
function mpSys(t){const m={t:'chat',from:'',to:'',m:t};MP.chat.push(m);mpSend(m);mpChatUI()}

/* ── 로비 창 ── */
/* ── 로그인: frenchfries777.com 공통 로그인(ff-auth.js)을 그대로 쓴다. 닉네임도 그 계정 것 ── */
let MPAUTH=null;
function mpAuthSync(){const F=window.FFAuth,sb=F&&F.client(),u=F&&F.user();if(!sb||!u){MPAUTH=null;mpLobAcct();return Promise.resolve(false)}
  return sb.auth.getSession().then(r=>{const s=r&&r.data&&r.data.session;MPAUTH=s?{t:s.access_token,x:(s.expires_at||0)*1000,nick:String(F.nickname()||'').slice(0,12),full:String(F.nickname()||'')}:null;if(MPAUTH&&!MP.on)MP.nick=MPAUTH.nick;mpLobAcct();
    if(MPAUTH&&MP.pend){const M=MP.pend;MP.pend=null;mpResumeGo(M)}return !!MPAUTH},()=>{MPAUTH=null;mpLobAcct();return false})}
(function(){const s=document.createElement('script');s.src='https://frenchfries777.com/games/ff-auth.js';s.onload=()=>{if(!window.FFAuth)return;FFAuth.onChange(()=>{mpAuthSync()});FFAuth.onNick(()=>{mpAuthSync()});FFAuth.ready.then(()=>mpAuthSync());setInterval(mpAuthSync,60000)};document.head.appendChild(s)})();
function mpLobAcct(){const L=document.getElementById('lobby');if(!L)return;const a=L.querySelector('[data-l="acct"]'),p=L.querySelector('[data-l="mp"]');if(a){a.querySelector('b').textContent=MPAUTH?(MPAUTH.full||MPAUTH.nick):'로그인'}if(p)p.classList.toggle('off',!MPAUTH)}
function mpAcctUI(){const F=window.FFAuth;if(!F)return;if(F.user())F.openProfile();else F.openLogin()}
function mpAuthFresh(){return mpAuthSync()}
function mpMenu(){if(!MPAUTH)return;mpAuthFresh().then(ok=>{if(ok)mpRoomsUI()})}
function mpRoomsUI(){winOpen('함께 하기','<div class="mpf">'+
  '<div class="mpr"><input id="mpName" maxlength="24" placeholder="방 이름"><div class="sg" id="mpPub"><button data-v="1" class="on">공개</button><button data-v="0">비공개</button></div><button data-mp="make" class="go">방 만들기</button></div>'+
  '<div class="mpr"><div class="sg" id="mpShare"><button data-v="0" class="on">한 나라씩</button><button data-v="1">나눠 맡기</button></div><input id="mpPw2" maxlength="16" placeholder="비공개방 암호"></div>'+
  '<div class="mpr"><input id="mpCode" maxlength="6" placeholder="방 코드"><input id="mpPwJ" maxlength="16" placeholder="암호"><button data-mp="join" class="go">들어가기</button></div>'+
  '<div class="cap">공개방</div><div id="mpRooms"></div></div>','mp');
  mpRpc('fl_room_list').then(L=>{const el=mpEl('mpRooms');if(!el)return;el.innerHTML='';for(const r of L){const b=document.createElement('button');b.className='mprow';b.dataset.mp='room';b.dataset.code=r.code;
      for(const [c,t] of [['b',r.name],['span',r.host],['small',(r.started?r.game_day:'대기 중')+' · '+r.players+'/'+r.max_players]]){const e=document.createElement(c);e.textContent=t;b.appendChild(e)}el.appendChild(b)}
    if(!L.length)el.textContent='—'}).catch(()=>{const el=mpEl('mpRooms');if(el)el.textContent='—'})}
function mpNickOk(){if(!MPAUTH)return false;MP.nick=MPAUTH.nick;return true}
document.getElementById('win').addEventListener('click',e=>{const s=e.target.closest('#mpPub button,#mpShare button');if(s){for(const b of s.parentNode.children)b.classList.toggle('on',b===s);return}
  const b=e.target.closest('[data-mp]');if(!b)return;const k=b.dataset.mp;
  if(k==='make'){if(!mpNickOk())return;const pub=mpEl('mpPub').querySelector('.on').dataset.v==='1',name=(mpEl('mpName').value||'').trim()||MP.nick+'의 방';const share=mpEl('mpShare').querySelector('.on').dataset.v==='1',pw=(mpEl('mpPw2').value||'').trim();winClose();mpHost(name,pub,share,pw)}
  else if(k==='join'){if(!mpNickOk())return;const c=(mpEl('mpCode').value||'').trim().toUpperCase();if(!/^[A-Z0-9]{6}$/.test(c)){toast('방 코드는 여섯 자입니다',1);return}const pw=(mpEl('mpPwJ').value||'').trim();winClose();mpJoin(c,pw)}
  else if(k==='room'){if(!mpNickOk())return;const c=b.dataset.code;winClose();mpJoin(c)}});

/* ── 방 만들기·들어가기 ── */
function mpReset(){try{MP.peer&&MP.peer.destroy()}catch(e){}if(MP.hb)clearInterval(MP.hb);if(MP.dt)clearInterval(MP.dt);if(MP.host&&MP.pub&&MP.code)mpRpc('fl_room_del',{p_code:MP.code,p_secret:MP.secret}).catch(()=>{});
  Object.assign(MP,{on:false,host:false,code:'',players:[],hum:{},ctx:{},spec:false,conf:null,keep:null,keepCtx:null,bk:null,ready:false,cc:null,share:false,pw:'',conns:{},conn:null,peer:null,draft:null,started:false,chat:[],epoch:0,so:null,sc:null,scn:null,hb:0,dt:0});document.body.classList.remove('mp','mph','mpc','mpg','mpspec');if(typeof confView==='function')confView(null);mpUI()}
function mpPeerErr(e){const t=e&&e.type;toast(t==='peer-unavailable'?'그 방을 찾지 못했습니다':t==='unavailable-id'?'방 코드가 겹쳤습니다. 다시 만들어 주십시오':'연결하지 못했습니다',1);if(!MP.started&&!(MP.host&&MP.peer&&MP.peer.open)){mpReset();enterLobby()}}
function mpHost(name,pub,share,pw){mpWrap();mpLoad().then(()=>{let code='';for(let i=0;i<6;i++)code+='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.random()*32|0];
    Object.assign(MP,{on:true,host:true,code,name,pub,share:!!share,pw:pub?'':String(pw||''),epoch:0,players:[{id:MP.id,nick:MP.nick,nat:0,role:'r'}],secret:Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2)+Date.now().toString(36)});
    mpOpenHost();mpRoom()},()=>toast('연결 도구를 불러오지 못했습니다',1))}
function mpOpenHost(){const p=MP.peer=new Peer(mpPid(MP.code,MP.epoch),MPPEER||undefined);p.on('error',mpPeerErr);
  p.on('connection',c=>{c.on('data',d=>mpHostMsg(c,d));c.on('close',()=>mpDrop(c));c.on('error',()=>mpDrop(c))});
  if(MP.hb)clearInterval(MP.hb);MP.hb=setInterval(()=>{mpAuthFresh();mpList()},30000);p.on('open',()=>{mpList();mpUI()})}
function mpList(){if(!MP.host||!MP.pub||!MP.code)return;mpRpc('fl_room_put',{p_code:MP.code,p_secret:MP.secret,p_name:MP.name,p_host:MP.nick,p_players:MP.players.length,p_max:8,p_day:MP.started?dateOf(tDays):'',p_started:MP.started}).catch(()=>{})}
function mpJoin(code,pw){mpWrap();mpLoad().then(()=>{Object.assign(MP,{on:true,host:false,code,pw:String(pw||''),epoch:0,players:[]});mpConnect();mpRoom()},()=>toast('연결 도구를 불러오지 못했습니다',1))}
function mpConnect(){try{MP.peer&&MP.peer.destroy()}catch(e){}const p=MP.peer=new Peer(undefined,MPPEER||undefined);p.on('error',mpPeerErr);
  p.on('open',()=>{const c=MP.conn=p.connect(mpPid(MP.code,MP.epoch),{reliable:true});c.on('open',()=>{MP.last=Date.now();c.send({t:'hi',id:MP.id,nick:MP.nick,pw:MP.pw})});c.on('data',mpCliMsg);c.on('close',()=>mpHostLost(c))})}
function mpLeave(){mpReset();SCEN.player=PLAYER;resetSim();enterLobby()}

/* ── 대기실 ── */
function mpRoom(){document.body.classList.add('mp');document.body.classList.toggle('mph',MP.host);document.body.classList.toggle('mpc',!MP.host);if(!MP.started){document.body.classList.remove('lobby');pickMode=true;pickNat=0;setSpeed(0);document.body.classList.add('pick');view.s=Math.max(minScale(),.42);focusW(X(15),Y(45));renderPick()}mpUI()}
function mpUI(){const el=mpEl('mpp');if(!el)return;if(!MP.on){el.innerHTML='';el.className='';return}el.className='on';const D=MP.draft,me=mpMe(),turn=D&&!D.done?D.order[D.turn]:'';
  let h='<div class="mph1"><b>'+mpEsc(MP.name||'')+'</b><span>'+MP.code+'</span><button data-mq="leave">나가기</button></div><div class="mpl">';
  const L=D?D.order.map(id=>MP.players.find(p=>p.id===id)).filter(Boolean).concat(MP.players.filter(p=>!D.order.includes(p.id))):MP.players;
  L.forEach((p,i)=>{h+='<div class="mpp1'+(p.id===turn?' turn':'')+'"><i style="background:'+(p.nat?'rgb('+NAT[p.nat-1].col+')':'#3a3934')+'"></i><b>'+mpEsc(p.nick)+(p.id===MP.id?' ·나':'')+'</b><span>'+(p.nat?mpEsc(NAT[p.nat-1].n)+(MP.share?(p.role==='g'?' · 장군':' · 통치'):'')+(p.out?' · 관전':''):D&&p.id===turn?'고르는 중 <em id="mpT"></em>':'')+'</span></div>'});
  h+='</div>';if(!MP.started&&!D&&MP.host)h+='<button data-mq="draft" class="go">나라 고르기 시작</button>';
  if(typeof CF!=='undefined'&&CF&&!CFon)h+='<button data-mq="conf">강화 회의</button>';
  if(MP.started&&MP.share&&me&&me.role==='g'&&GOV&&GOV.sup<30)h+='<button data-mq="coup">쿠데타</button>';
  h+='<div id="mpc"></div><div class="mpi"><select id="mpTo"><option value="">전체</option><option value="@">동맹</option>'+MP.players.filter(p=>p.id!==MP.id).map(p=>'<option value="'+p.id+'">'+mpEsc(p.nick)+'</option>').join('')+'</select><input id="mpIn" maxlength="200"></div>';
  const to=mpEl('mpTo'),inp=mpEl('mpIn'),tv=to?to.value:'',iv=inp?inp.value:'',foc=document.activeElement===inp;el.innerHTML=h;if(mpEl('mpTo'))mpEl('mpTo').value=tv;if(mpEl('mpIn')){mpEl('mpIn').value=iv;if(foc)mpEl('mpIn').focus()}mpChatUI();if(pickMode)renderPick()}
function mpChatUI(){const el=mpEl('mpc');if(!el)return;el.innerHTML='';for(const m of MP.chat.slice(-9)){const d=document.createElement('p'),p=MP.players.find(x=>x.id===m.from);if(!m.from)d.className='sys';else{const b=document.createElement('b');b.textContent=(m.nick||(p?p.nick:'?'))+(m.to==='@'?' (동맹)':m.to?' (귓)':'');if(p&&p.nat)b.style.color='rgb('+NAT[p.nat-1].col.map(v=>Math.min(255,v+70))+')';d.appendChild(b)}d.appendChild(document.createTextNode(m.m));el.appendChild(d)}el.scrollTop=1e6}
setInterval(()=>{const e=mpEl('mpT');if(e&&MP.draft)e.textContent=Math.max(0,Math.ceil((MP.draft.end-Date.now())/1000))},500);
document.addEventListener('click',e=>{const b=e.target.closest('[data-mq]');if(!b)return;const k=b.dataset.mq;if(k==='leave')mpLeave();else if(k==='draft')mpDraft();else if(k==='pick')mpPick(pickNat);else if(k==='conf'){CFon=true;document.body.classList.add('terr');confBar();mpUI()}else if(k==='coup'){if(MP.host)mpCoup(mpMe());else mpSend({t:'coup'})}});
document.addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)&&e.target.id!=='mpIn'){e.stopPropagation();return}if(!MP.on)return;const inp=mpEl('mpIn');if(e.target===inp){e.stopPropagation();if(e.key==='Enter'){const v=inp.value.trim();inp.value='';inp.blur();if(v)mpChat(mpEl('mpTo').value,v)}return}
  if(e.key==='Enter'&&inp&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){e.preventDefault();inp.focus()}},true);

/* ── 채팅 ── */
const mpAllied=(a,b)=>{const p=MP.players.find(x=>x.id===a),q=MP.players.find(x=>x.id===b);return !!(p&&q&&p.nat&&q.nat&&(p.nat===q.nat||rel(p.nat,q.nat)>0))};
function mpChat(to,m){const msg={t:'chat',from:MP.id,nick:MP.nick,to:to||'',m:String(m).slice(0,200)};if(MP.host)mpRelay(msg);else mpSend(msg)}
function mpRelay(msg){const see=id=>!msg.to||id===msg.from||(msg.to==='@'?mpAllied(msg.from,id):id===msg.to); // 귓속말은 보낸 사람과 받는 사람에게만 간다
  for(const p of MP.players){if(!see(p.id))continue;if(p.id===MP.id){MP.chat.push(msg);mpChatUI()}else mpSend(msg,p.id)}}

/* ── 나라 고르기: 순서를 무작위로 정해 한 사람씩, 45초 ── */
function mpDraft(){if(!MP.host||MP.draft)return;const o=MP.players.map(p=>p.id);for(let i=o.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[o[i],o[j]]=[o[j],o[i]]}
  MP.draft={order:o,turn:0,end:Date.now()+45000,done:false};if(MP.dt)clearInterval(MP.dt);MP.dt=setInterval(mpDraftTick,500);mpLob()}
function mpDraftTick(){const D=MP.draft;if(!D||D.done)return;while(D.turn<D.order.length&&!MP.players.some(p=>p.id===D.order[D.turn]))D.turn++; // 나간 사람의 차례는 건너뛴다
  if(D.turn>=D.order.length){mpDraftEnd();return}if(Date.now()<D.end)return;
  const maj=MAJ.split(' ').map(c=>NID[c]).filter(mpNatFree),all=[];for(let n=1;n<RN;n++)if(mpNatFree(n))all.push(n);const L=maj.length?maj:all;mpSetPick(D.order[D.turn],L[Math.random()*L.length|0])}
function mpSetPick(id,n){const D=MP.draft,p=MP.players.find(x=>x.id===id);if(!p||!mpNatFree(n))return false;
  p.role=MP.players.some(x=>x!==p&&x.nat===n&&x.role!=='g')?'g':'r';
  if(MP.started){p.nat=n;MP.hum[n]=1;if(p.role==='r'&&n!==PID&&!MP.ctx[n])mpCtxNew(n,id);mpLob();mpSend({t:'start',hum:MP.hum},id);mpFull(id);mpSys(p.nick+' — '+NAT[n-1].n);return true}
  if(!D||D.done||D.order[D.turn]!==id)return false;p.nat=n;D.turn++;D.end=Date.now()+45000;if(D.turn>=D.order.length)mpDraftEnd();else mpLob();return true}
function mpDraftEnd(){const D=MP.draft;if(D.done)return;D.done=true;D.end=Date.now()+5000;clearInterval(MP.dt);mpLob();setTimeout(mpStart,5000)}
function mpPick(n){if(!n)return;if(MP.host)mpSetPick(MP.id,n);else mpSend({t:'pick',n})}
function mpRenderPick(){const el=mpEl('pick'),D=MP.draft,me=mpMe(),my=MP.started?!(me&&me.nat):!!(D&&!D.done&&D.order[D.turn]===MP.id);
  if(!pickNat){el.innerHTML='';return}const n=pickNat,N=NAT[n-1],cnt=t=>units.filter(u=>!u.dead&&u.nat===n&&u.type===t).length,cs=cities.filter(c=>c.nat===n),fac=cs.reduce((t,c)=>t+c.fac.length,0),free=mpNatFree(n),who=MP.players.find(p=>p.nat===n);
  el.innerHTML='<div class="pk1" style="--nc:rgb('+N.col+')"><canvas id="pkf" width="120" height="120"></canvas><div class="pkn"><small>'+(who?mpEsc(who.nick):'')+'</small><b>'+N.n+'</b><span></span></div>'+
   '<div class="pks"><div><em>'+(cnt('inf')+cnt('arm'))+'</em><span>군단</span></div><div><em>'+cnt('air')+'</em><span>항공</span></div><div><em>'+cnt('nav')+'</em><span>함대</span></div><div><em>'+cs.length+'</em><span>도시</span></div><div><em>'+fac+'</em><span>시설</span></div></div>'+
   (my&&free?'<button id="pkgo" data-mq="pick"><b>이 나라로</b></button>':'')+'</div>';
  const g2=mpEl('pkf').getContext('2d');g2.save();g2.translate(60,60);g2.beginPath();g2.arc(0,0,54,0,7);g2.clip();if(!drawFlag(g2,N.c,56)){g2.fillStyle='rgb('+N.col+')';g2.fillRect(-60,-60,120,120)}g2.restore();g2.strokeStyle='#ebe7dc';g2.lineWidth=3;g2.beginPath();g2.arc(60,60,55,0,7);g2.stroke()}

/* ── 시작 ── */
function mpEnter(nat){SCEN.player=NAT[nat-1].c;resetSim();pickMode=false;pickNat=0;document.body.classList.remove('pick','lobby');mpEl('pick').innerHTML='';anthem('');view.s=Math.max(minScale(),1.1);
  const cp=cities.filter(x=>x.nat===PID).sort((p,q)=>q.lvl-p.lvl)[0];if(cp)focusW(cp.x,cp.y);dirtyAll()}
function mpStart(){if(!MP.host||MP.started)return;MP.started=true;MP.hum={};for(const p of MP.players)if(p.nat)MP.hum[p.nat]=1;const me=mpMe();mpEnter(me.nat);MP.ctx={};for(const p of MP.players)if(p.nat&&p.nat!==PID&&p.role!=='g')mpCtxNew(p.nat,p.id);mpShadow();mpLob();mpSend({t:'start',hum:MP.hum});mpFull();MP.net=true;setSpeed(1);MP.net=false;mpUI()}
function mpShadow(){MP.so=Uint8Array.from(own);MP.sc=new Uint8Array(NC);for(let k=0;k<NC;k++)MP.sc[k]=ctl[k]*15+.5|0;MP.scn=cities.map(c=>c.nat);MP.ul=units.length}

/* ── 방장: 받은 명령 ── */
function mpHostMsg(c,d){if(!d||typeof d!=='object')return;c.last=Date.now();if(d.t==='p')return;if(d.t==='bye'){mpDrop(c);return}
  if(d.t==='hi'){const old=MP.players.find(p=>p.id===d.id);if(old&&!(MP.conns[old.id]&&MP.conns[old.id].open)){c.pid=old.id;MP.conns[old.id]=c;mpLob();if(MP.started&&old.nat){mpSend({t:'start',hum:MP.hum},old.id);mpFull(old.id)}return} // 방장이 바뀐 뒤 다시 붙는 사람
    if(MP.players.length>=8||old||(MP.pw&&d.pw!==MP.pw)){try{c.send({t:'no'})}catch(e){}return}c.pid=String(d.id).slice(0,16);MP.conns[c.pid]=c;MP.players.push({id:c.pid,nick:String(d.nick||'?').slice(0,12),nat:0,role:'r'});mpLob();mpSys(String(d.nick||'?').slice(0,12)+' 들어옴');mpKeepBack(MP.players[MP.players.length-1]);return}
  const p=MP.players.find(x=>x.id===c.pid);if(!p)return;
  if(d.t==='pick')mpSetPick(p.id,d.n|0);
  else if(d.t==='chat')mpRelay({t:'chat',from:p.id,nick:p.nick,to:String(d.to||''),m:String(d.m||'').slice(0,200)});
  else if(!MP.started||!p.nat)return;
  else if(d.t==='ord'){const u=units[d.id|0];if(u&&!u.dead&&mpCan(p,u)&&isFinite(d.x)&&isFinite(d.y)){MP.rem=1;try{mpAs(p.nat,()=>order(u,+d.x,+d.y,!!d.c,true))}finally{MP.rem=0}}}
  else if(d.t==='act'&&Array.isArray(d.ids)){for(const id of d.ids.slice(0,200)){const u=units[id|0];if(!u||u.dead||!mpCan(p,u))continue;if(d.a==='halt'){u.path=[];u.route=null}else if(d.a==='back')retreat(u)}}
  else if(d.t==='coup')mpCoup(p)
  else if(d.t==='cf'){if(p.role!=='g'&&!p.out&&p.nat)confAct(p.nat,String(d.a),d.p)}
  else if(d.t==='do'){const fn=MPDO[d.f],X=p.nat===PID?{}:MP.ctx[p.nat];if(typeof fn!=='function'||!Array.isArray(d.a)||!X||p.out||p.role==='g')return;const A=d.a.slice(0,6).map(x=>mpDec(x,p.nat));if(A.some(x=>x===undefined))return;
    if(p.nat===PID){MP.as=PID;MP.asId=p.id;try{fn.apply(null,A)}catch(e){console.warn(e)}finally{MP.as=0;MP.asId='';refreshRel()}}else mpAs(p.nat,()=>{try{fn.apply(null,A)}catch(e){console.warn(e)}});X.dirty=1;(MP.cs[p.id]||(MP.cs[p.id]={})).dirty=1;if(d.f==='assign')MP.full=0}
  else if(d.t==='war'){const n=d.n|0;if(p.role!=='g'&&n>0&&n<RN&&n!==p.nat&&rel(p.nat,n)===0&&natCnt[n]){MP.cmd=true;botWar(p.nat,n);MP.cmd=false}}}
// 다른 사람의 명령은 그 사람 나라의 자리에서 처리한다(통행권 같은 판단이 방장 나라 기준이 되지 않게)
function mpAs(nat,fn){return fn()}
function mpDrop(c){const id=c.pid;if(!id||MP.conns[id]!==c)return;delete MP.conns[id];delete MP.cs[id];const p=MP.players.find(x=>x.id===id);MP.players=MP.players.filter(x=>x.id!==id);let bot=false;
  if(p&&p.nat&&!p.out){for(const u of units)if(u.cmd===id)u.cmd=undefined;const rest=MP.players.filter(x=>x.nat===p.nat&&!x.out);
    if(!rest.length){delete MP.hum[p.nat];delete MP.ctx[p.nat];bot=true}else if(p.role!=='g'){const q=rest[0];q.role='r';for(const u of units)if(u.cmd===q.id)u.cmd=undefined;if(MP.ctx[p.nat])MP.ctx[p.nat].id=q.id;mpSys(q.nick+' — '+NAT[p.nat-1].n+' 통치')}MP.full=0}
  if(MP.conf&&p&&p.nat&&bot){const C=MP.conf;if(confHum(C).every(h=>C.sign[h])&&confHum(C).length)confApply();else confSend()}
  mpLob();if(p)mpSys(p.nick+' 나감'+(bot&&MP.started?' — '+NAT[p.nat-1].n+'은(는) 봇이 맡음':''))}

/* ── 방장: 상태 보내기 ── */
function mpWorld(){const c8=new Uint8Array(NC);for(let k=0;k<NC;k++)c8[k]=Math.round(Math.max(0,Math.min(1,ctl[k]))*255);return {tDays,evI,own,c8,hadSup,REL,warN,natCnt,units,depots,generals,cities,names:NAT.map(n=>n.n),stance:Object.assign({},stance),speed,PRE:PRE||null,CAS:CAS||[]}}
function mpFull(to){let s;try{s=JSON.stringify(svPack(mpWorld()))}catch(e){return}svZip(s).then(r=>mpSend({t:'full',z:r.z,d:r.d},to));MP.full=performance.now();MP.ul=units.length;if(!to)mpBackup()}
function mpTick(){if(!MP.on||!MP.host||!MP.started)return;const now=performance.now();if(now-MP.tk<330)return;MP.tk=now;if(!Object.keys(MP.conns).length)return;
  if(now-MP.full>30000||units.length!==MP.ul){mpFull();mpShadow();return}
  const N=units.length,U=new Uint16Array(N*11);for(let i=0;i<N;i++){const u=units[i],o=i*11,p=u.path[0],w=p&&p.via&&p.via.length?p.via[0]:p;U[o]=u.x;U[o+1]=u.y;U[o+2]=u.str*100;U[o+3]=u.org*100;U[o+4]=u.mor*100;U[o+5]=u.stock*1000;
    U[o+6]=(u.dead?1:0)|(u.sea?2:0)|(u.rout?4:0)|(u.combat?8:0)|(u.cut?16:0)|(u.eng?32:0)|(p?64:0)|(u.atBase?128:0)|(u.nat<<8);U[o+7]=p?p.x:0;U[o+8]=p?p.y:0;U[o+9]=u.eng?u.ex:0;U[o+10]=u.eng?u.ey:0}
  const ok=[],ov=[],ck=[],cq=[],so=MP.so,sc=MP.sc;for(let k=0;k<NC;k++){const o=own[k];if(o!==so[k]){so[k]=o;ok.push(k);ov.push(o)}const q=ctl[k]*15+.5|0;if(q!==sc[k]){sc[k]=q;ck.push(k);cq.push(q)}}
  const cn=[];cities.forEach((c,i)=>{if(c.nat!==MP.scn[i]){MP.scn[i]=c.nat;cn.push(i,c.nat)}});
  mpCtxSend(now);
  mpSend({t:'k',d:tDays,s:speed,u:U.buffer,ok:new Uint32Array(ok).buffer,ov:new Uint8Array(ov).buffer,ck:new Uint32Array(ck).buffer,cq:new Uint8Array(cq).buffer,cn,rel:REL.buffer.slice(0)})}

/* ── 참가자: 받은 것 ── */
function mpCliMsg(d){if(!d||typeof d!=='object')return;MP.last=Date.now();if(d.t==='p')return;if(d.t==='bye'){mpHostLost(MP.conn);return}
  if(d.t==='no'){toast('들어갈 수 없는 방입니다',1);mpLeave()}
  else if(d.t==='lob'){MP.name=String(d.name||'');MP.pub=!!d.pub;MP.epoch=d.epoch|0;MP.share=!!d.share;MP.players=(d.players||[]).map(p=>({id:String(p.id),nick:String(p.nick),nat:p.nat|0,role:p.role==='g'?'g':'r',out:p.out?1:0}));{const me=mpMe();document.body.classList.toggle('mpg',!!(me&&me.role==='g'&&MP.share))}MP.hum=d.hum||{};MP.started=!!d.started;
    MP.draft=d.draft?{order:d.draft.order.map(String),turn:d.draft.turn|0,end:Date.now()+(+d.draft.left||0),done:!!d.draft.done}:null;mpUI()}
  else if(d.t==='start'){MP.started=true;MP.hum=d.hum||{};const me=mpMe();if(me&&me.nat&&(pickMode||PID!==me.nat))mpEnter(me.nat);mpUI()}
  else if(d.t==='chat'){MP.chat.push({from:String(d.from||''),nick:String(d.nick||''),to:String(d.to||''),m:String(d.m||'')});if(MP.chat.length>60)MP.chat.shift();mpChatUI()}
  else if(d.t==='log'){MP.net=true;try{log(String(d.m),!!d.b,d.g|0,d.body||undefined,d.img||undefined)}finally{MP.net=false}}
  else if(d.t==='full')svUnzip({z:d.z,d:d.d}).then(s=>mpApplyFull(svUnpack(JSON.parse(s)))).catch(()=>{})
  else if(d.t==='toast')toast(String(d.m),!!d.b)
  else if(d.t==='uf'){for(const [id,cmd,arm,auto,lend] of d.f||[]){const u=units[id|0];if(u){u.cmd=cmd||undefined;u.arm=arm|0;u.auto=!!auto;u.lend=lend|0}}cardKey2=''}
  else if(d.t==='ctx')svUnzip({z:d.z,d:d.d}).then(s=>mpApplyCtx(svUnpack(JSON.parse(s)))).catch(()=>{})
  else if(d.t==='over')mpSpectate()
  else if(d.t==='conf')confView(d.c||null)
  else if(d.t==='bk')MP.bk={z:d.z,d:d.d}
  else if(d.t==='k')mpApplyTick(d)}
function mpApplyFull(S){if(pickMode||S.own.length!==NC)return;MP.net=true;try{NAT.forEach((n,i)=>{if(S.names[i])n.n=S.names[i]});tDays=S.tDays;evI=S.evI;own.set(S.own);for(let k=0;k<NC;k++)ctl[k]=S.c8[k]/255;hadSup.set(S.hadSup);
    if(S.PRE)PRE=S.PRE;if(S.CAS)CAS=S.CAS;REL=S.REL;warN=S.warN;natCnt=S.natCnt;const sel=selected?selected.id:-1,grp=group.map(u=>u.id),sc=selCity?selCity.id:-1;units=S.units;depots=S.depots;generals=S.generals;cities=S.cities;for(const k in stance)delete stance[k];Object.assign(stance,S.stance);
    for(const u of units){u.tx=u.x;u.ty=u.y}selected=sel>=0&&units[sel]&&!units[sel].dead?units[sel]:null;group=grp.map(i=>units[i]).filter(u=>u&&!u.dead);selCity=sc>=0?cities[sc]||null:null;if(MP.cc)for(const c of MP.cc)if(cities[c.id]&&cities[c.id].nat===c.nat)Object.assign(cities[c.id],c);
    refreshRel();fogT=-1;fogTick(units.filter(u=>!u.dead));buildList();cardKey2='';renderCard();dirtyAll();setSpeed(S.speed)}finally{MP.net=false}MP.ready=true}
function mpApplyTick(d){if(!MP.ready||pickMode)return;const U=new Uint16Array(mpAB(d.u)),N=Math.min(units.length,U.length/11|0),dd=Math.max(1e-4,d.d-tDays),now=performance.now();tDays=d.d;MP.net=true;if(speed!==d.s)setSpeed(d.s);MP.net=false;
  let died=false;for(let i=0;i<N;i++){const u=units[i],o=i*11,f=U[o+6];if(u.dead)continue;if(f&1){u.dead=true;died=true;continue}
    u.mvA=Math.hypot(U[o]-(u.tx===undefined?u.x:u.tx),U[o+1]-(u.ty===undefined?u.y:u.ty))/dd;if(U[o]>u.x+1)u.hx=1;else if(U[o]<u.x-1)u.hx=-1;u.tx=U[o];u.ty=U[o+1];if(Math.hypot(u.tx-u.x,u.ty-u.y)>CW*6){u.x=u.tx;u.y=u.ty}
    u.str=U[o+2]/100;u.org=U[o+3]/100;u.mor=U[o+4]/100;u.stock=U[o+5]/1000;u.sea=!!(f&2);u.rout=!!(f&4);u.combat=!!(f&8);u.cut=!!(f&16);u.eng=!!(f&32);u.atBase=!!(f&128);u.nat=f>>8;if(u.eng){u.ex=U[o+9];u.ey=U[o+10]}
    if(f&64){const p=u.path[u.path.length-1];if(!p||Math.abs(p.x-U[o+7])>2||Math.abs(p.y-U[o+8])>2){if(!(now-(u.ordT||0)<1200))u.path=[{x:U[o+7],y:U[o+8]}]}}else if(u.path.length&&!(now-(u.ordT||0)<1200))u.path=[]}
  const ok=new Uint32Array(mpAB(d.ok)),ov=new Uint8Array(mpAB(d.ov)),ck=new Uint32Array(mpAB(d.ck)),cq=new Uint8Array(mpAB(d.cq));
  for(let i=0;i<ok.length;i++){const k=ok[i];own[k]=ov[i];dirtyCell(k%GW,(k/GW)|0)}for(let i=0;i<ck.length;i++){const k=ck[i];ctl[k]=cq[i]/15;dirtyCell(k%GW,(k/GW)|0)}
  for(let i=0;i<d.cn.length;i+=2){const c=cities[d.cn[i]];if(c)c.nat=d.cn[i+1]}
  if(d.rel){const R=new Int8Array(mpAB(d.rel));let ch=false;if(R.length===REL.length){for(let i=0;i<R.length;i++)if(R[i]!==REL[i]){REL[i]=R[i];ch=true}}if(ch)refreshRel()}
  if(died){pruneSel();updateList()}fogT=-1;fogTick(units.filter(u=>!u.dead))}
// 참가자 화면: 받은 위치로 부드럽게 다가간다
function mpFrame(dt){if(!MP.on||MP.host||!MP.ready)return;const a=Math.min(1,dt*7);for(const u of units){if(u.dead||u.tx===undefined)continue;u.x+=(u.tx-u.x)*a;u.y+=(u.ty-u.y)*a}}

/* ── 방장이 끊기면: 가장 먼저 들어온 사람이 곧바로 방장을 이어받는다 ── */
function mpHostLost(c){if(!MP.on||MP.host||c!==MP.conn)return;const hostId=MP.players[0]&&MP.players[0].id;MP.players=MP.players.filter(p=>p.id!==hostId);
  const next=MP.players[0];if(!next||!MP.started){toast('방장과의 연결이 끊겼습니다',1);mpLeave();return}MP.epoch++;
  if(next.id===MP.id){MP.host=true;MP.conn=null;MP.conns={};MP.hum={};for(const p of MP.players)if(p.nat)MP.hum[p.nat]=1;document.body.classList.add('mph');document.body.classList.remove('mpc');
    if(!WD)wdInit();MP.ctx={};for(const p of MP.players)if(p.nat&&p.nat!==PID&&!p.out&&p.role!=='g')mpCtxNew(p.nat,p.id);updateDepots(true);computeSupply();try{MP.peer.destroy()}catch(e){}mpOpenHost();mpShadow();mpRestore();MP.chat.push({from:'',to:'',m:'방장 연결 끊김 — '+MP.nick+'이(가) 방장'});MP.net=true;setSpeed(1);MP.net=false;mpUI()}
  else{MP.ready=true;setTimeout(mpConnect,1500)}}

/* ── 게임 쪽에서 부르는 곳 ── */
function mpOrder(u,wx,wy,ctrl){if(MP.on&&!MP.host&&!MP.net&&u.nat===PID&&mpMineU(u)){u.ordT=performance.now();mpSend({t:'ord',id:u.id,x:wx,y:wy,c:!!ctrl})}}
function mpLog(msg,bad,big,body,img){if(!MP.on||!MP.host||!MP.started)return false;if(big===2){mpSend({t:'log',m:msg,b:!!bad,g:2,body:body||null,img:img||null});return false}
  if(MP.as){mpSend({t:'log',m:msg,b:!!bad,g:big|0},MP.asId);return true}return false} // 다른 사람 나라의 소식은 그 사람에게만 간다
document.getElementById('card').addEventListener('click',e=>{if(!MP.on||MP.host)return;const b=e.target.closest('button[data-a]');if(!b)return;const a=b.dataset.a;if(a!=='halt'&&a!=='back')return;
  const ids=(group.length>1?group:selected?[selected]:[]).filter(u=>u.nat===PID).map(u=>u.id);if(ids.length)mpSend({t:'act',a,ids})},true);
addEventListener('beforeunload',()=>{if(MP.on)mpSend({t:'bye'});if(MP.on&&MP.host&&MP.pub)try{navigator.sendBeacon&&fetch(MPSB.url+'/rest/v1/rpc/fl_room_del',{method:'POST',keepalive:true,headers:{apikey:MPSB.key,Authorization:'Bearer '+MPSB.key,'Content-Type':'application/json'},body:JSON.stringify({p_code:MP.code,p_secret:MP.secret})})}catch(e){}});
document.getElementById('reset').addEventListener('click',()=>{if(MP.on)mpReset()},true);
// 살아 있다는 신호: 창을 그냥 닫으면 끊긴 줄을 한참 모르기 때문에 2초마다 주고받는다
setInterval(()=>{if(!MP.on)return;const now=Date.now();mpSend({t:'p'});
  if(MP.host){for(const id in MP.conns){const c=MP.conns[id];if(c.last&&now-c.last>8000){try{c.close()}catch(e){}mpDrop(c)}}}
  else if(MP.conn&&MP.conn.open&&MP.last&&now-MP.last>7000)mpHostLost(MP.conn)},2000);

/* ───── 참가자 나라의 살림·정부 ─────
   방장 화면이 참가자 나라마다 살림 장부(ECO)와 정부 장부(GOV)를 따로 들고, 그 나라 차례에는 PID·ECO·GOV를 잠깐 바꿔 끼워 같은 코드를 돌린다.
   참가자는 버튼을 누르면 '무엇을 하라'만 보내고, 장부는 방장이 1초마다(무언가 한 직후에는 바로) 돌려준다. */
function mpCtxNew(n,id){const p=PID,e=ECO,g=GOV,pp=pops;MP.ctx[p]={ECO:e,GOV:g};PID=n;MP.as=n;MP.asId=id;try{ECO=ecoNew();pops=[];GOV=govBlank();govNew();MP.ctx[n]={ECO,GOV,id,dirty:1,t:0}}finally{PID=p;ECO=e;GOV=g;pops=pp;MP.as=0;MP.asId='';delete MP.ctx[p]}
  if(g&&g.dip[n])g.dip[n].prop=null;for(const k in MP.ctx){const X=MP.ctx[k];if(+k!==n&&X.GOV.dip[n])X.GOV.dip[n].prop=null}}
function mpAs(n,fn){const c=MP.ctx[n];if(!c||n===PID||MP.as)return fn();const p=PID,e=ECO,g=GOV,pp=pops;MP.ctx[p]={ECO:e,GOV:g};PID=n;ECO=c.ECO;GOV=c.GOV;pops=[];MP.as=n;MP.asId=c.id;MP.rr=0;
  try{return fn()}finally{c.ECO=ECO;c.GOV=GOV;PID=p;ECO=e;GOV=g;pops=pp;MP.as=0;MP.asId='';delete MP.ctx[p];if(MP.rr){MP.rr=0;refreshRel()}}}
function mpEco(d){if(!MP.on||!MP.host||!MP.started)return;for(const k in MP.ctx){const n=+k;if(n===PID||!natCnt[n])continue;mpAs(n,()=>{try{ecoTick(d)}catch(e){console.warn(e)}})}}
function mpCtxSend(now){for(const p of MP.players){if(p.id===MP.id||!p.nat||p.out||!MP.conns[p.id])continue;const n=p.nat,X=n===PID?{ECO,GOV}:MP.ctx[n];if(!X)continue;const C=MP.cs[p.id]||(MP.cs[p.id]={t:0});
    if(MP.ctx[n]&&MP.ctx[n].dirty){C.dirty=1}if(!C.dirty&&now-C.t<1000)continue;if(C.busy)continue;C.dirty=0;C.t=now;C.busy=1;
    let s;try{s=JSON.stringify(svPack({E:X.ECO,G:X.GOV,W:{vas:WD.vas||{},scd:WD.scd||{},out:WD.out||{},ethM:WD.ethM||{},pl:WD.pl||[]},C:cities.filter(c=>c.nat===n),gen:generals.map(g=>g.unit?g.unit.id:-1)}))}catch(e){C.busy=0;continue}
    svZip(s).then(r=>{C.busy=0;mpSend({t:'ctx',z:r.z,d:r.d},p.id)},()=>{C.busy=0})}
  for(const k in MP.ctx)MP.ctx[k].dirty=0}
function mpApplyCtx(S){if(!MP.ready||!S||!S.E||!S.G)return;const drag=typeof govDrag!=='undefined'&&govDrag;ECO=S.E;if(drag){for(const k of ['tax','wel','pol','con','mob','edu','milb'])S.G[k]=GOV[k]}GOV=S.G;MP.cc=S.C;if(S.W&&WD)Object.assign(WD,S.W);
  for(const c of S.C){const o=cities[c.id];if(o)Object.assign(o,c)}
  if(S.gen)S.gen.forEach((ui,i)=>{const gn=generals[i];if(!gn)return;const u=ui>=0?units[ui]:null;if(gn.unit!==u){if(gn.unit&&gn.unit.gen===gn)gn.unit.gen=null;gn.unit=u||null;if(u)u.gen=gn}});
  govV++;if(!drag){ecoKey='';cardKey2=''}propRender()}
// 참가자가 보내는 '하라': 이름이 여기 있는 것만 받는다
const MPDO={research:1,setLine:1,build:1,recruit:1,ecoPref:1,ecoPmod:1,govEv:1,govLaw:1,govPty:1,govMarket:1,govAct:1,govSet:1,govPTs:1,assign:1,declareWar:1,unitAuto:1,armSet:1,mpGive:1,mpLend:1,mpDeal:1,ethPol:1,mpCmd:1,terrSign:1,mpPledge:1,govTrade:1,govTradeCut:1};
const mpCli=()=>MP.on&&!MP.host&&!MP.net;
function mpEnc(a){if(a&&typeof a==='object'){if(units[a.id]===a)return {$u:a.id};if(cities[a.id]===a)return {$c:a.id};const gi=generals.indexOf(a);if(gi>=0)return {$g:gi};for(const c of cities){const i=c.fac.indexOf(a);if(i>=0)return {$f:[c.id,i]}}if(a instanceof Set)a=[...a];if(Array.isArray(a))return a.slice(0,800).map(x=>+x|0);return null}return a===undefined?null:a}
function mpDec(a,nat){if(a===null)return null;const t=typeof a;if(t==='string')return a.slice(0,40);if(t==='number')return isFinite(a)?a:undefined;if(t==='boolean')return a;if(t!=='object')return undefined;
  if(Array.isArray(a))return a.slice(0,800).map(x=>+x|0);
  if('$u' in a){const u=units[a.$u|0];return u&&!u.dead&&u.nat===nat?u:undefined}if('$c' in a){const c=cities[a.$c|0];return c&&c.nat===nat?c:undefined}
  if('$g' in a){const gn=generals[a.$g|0];return gn&&(gn.nat===nat||gn.nat===NAT[nat-1].c)?gn:undefined}
  if('$f' in a&&Array.isArray(a.$f)){const c=cities[a.$f[0]|0];return c&&c.nat===nat&&c.fac[a.$f[1]|0]||undefined}return undefined}
function unitAuto(ids,v){for(const id of ids){const u=units[id];if(u&&!u.dead&&u.nat===PID&&(isG(u)||u.type==='nav'))u.auto=!!v}mpUF(ids)}
function armSet(ids){const sv=group;group=ids.map(i=>units[i]).filter(u=>u&&!u.dead&&u.nat===PID);try{mergeGroup()}finally{group=sv}mpUF(ids)}
let mpWrapped=false;
function mpWrap(){if(mpWrapped)return;mpWrapped=true;for(const f in MPDO){const o=window[f];if(typeof o!=='function'){delete MPDO[f];continue}MPDO[f]=o;window[f]=function(...a){if(mpCli()){if(f==='govAct'&&!MP.hum[a[1]]&&GOV&&GOV.dip[a[1]]){const P=GOV.dip[a[1]].prop;if(a[0]==='offer'||(a[0]==='demand'&&!a[2])||(a[0]==='yes'&&P&&P.k==='peace'&&!P.h))return o.apply(this,a)} // 영토를 긋는 화면은 내 쪽에서 연다
      mpSend({t:'do',f,a:a.map(mpEnc)});return}return o.apply(this,a)}}}

/* ── 사람끼리의 외교: 봇처럼 저절로 받아들이지 않고, 상대에게 제안 칸이 뜬다 ── */
const MPPROP={trade:'무역 협정',nap:'불가침 조약',acc:'군사 통행권',ally:'동맹',peace:'강화',vassal:'속국이 되라는 요구',vself:'속국이 되겠다는 제의',deal:'맞바꾸기'};
const mpGov=n=>n===PID?GOV:MP.ctx[n]&&MP.ctx[n].GOV, mpEcoOf=n=>n===PID?ECO:MP.ctx[n]&&MP.ctx[n].ECO;
function mpDirty(n){if(MP.ctx[n])MP.ctx[n].dirty=1}
// A(=PID)가 사람 나라 n에게 하는 일. 처리했으면 true
function mpHumAct(kind,n,val){const A=PID,GA=GOV,GB=mpGov(n);if(!GB||!GB.dip[A])return false;const D=GA.dip[n],DB=GB.dip[A],nm=natName(n),r=rel(A,n);
  if(kind==='eff'||kind==='res'||kind==='tres'||kind==='txres'||kind==='gua'||kind==='denounce'||kind.slice(0,3)==='sp_'||['vtr','vext','vlevy','vcorps','vfree'].includes(kind))return false; // 혼자 할 수 있는 일은 그대로
  if(kind==='offer'){confOpen(A,n);return true}
  if(kind==='war'){declareWar(n);D.msg=null;D.trade=D.nap=D.acc=DB.trade=DB.nap=DB.acc=false;mpDirty(n);return true}
  if(kind==='unally'){setRel(A,n,0);govSync();D.rel=DB.rel=-20;repHit(15);log(jo(nm,'과','와')+'의 동맹을 깼습니다',1,1);mpTell(n,natName(A)+'이(가) 동맹을 깼습니다',1);return true}
  if(kind==='gift'){if((ECO.res.money||0)<30){toast('자금이 모자랍니다',1);return true}mpGive(n,'money',30);return true}
  if((kind==='trade'||kind==='nap'||kind==='acc')&&D[kind]){D[kind]=DB[kind]=false;if(kind==='nap'){D.rel-=15;DB.rel-=15;repHit(20)}log(nm+': '+MPPROP[kind]+' 파기',1,1);mpTell(n,natName(A)+'이(가) '+MPPROP[kind]+'을(를) 끊었습니다',1);return true}
  if(!MPPROP[kind]){toast('사람이 맡은 나라에는 쓸 수 없습니다',1);return true}
  const atw=kind==='peace'||kind==='vassal'||kind==='vself';if(atw&&r>=0)return true;if(!atw&&r<0){toast('전쟁 중입니다',1);return true}if(kind==='ally'&&r>0)return true;
  if(DB.prop&&DB.prop.h){toast('이미 보낸 제안이 있습니다',1);return true}
  DB.prop={k:kind,d:Math.floor(tDays),h:1,s:val==='secret'?1:0,txt:MPPROP[kind]+(val==='secret'?' (비밀)':'')};D.msg={t:MPPROP[kind]+' 제안을 보냈습니다.',ok:true,d:Math.floor(tDays)};mpDirty(n);if(!MP.ctx[n]){const s=MP.as;MP.as=0;try{propWin(A)}finally{MP.as=s}}return true}
const MPHOSTNAT=()=>{const p=MP.ctx;for(const k in MP.hum)if(!p[k]||p[k].ECO===undefined)return +k;return 0};
function mpTell(n,t,bad){const X=MP.ctx[n];if(X&&X.id&&!MP.ctx[n].tmp&&X.id!==undefined&&MP.conns[X.id])mpSend({t:'log',m:t,b:!!bad,g:1},X.id);else if(!X||!X.id){const s=MP.as;MP.as=0;try{log(t,bad,1)}finally{MP.as=s}}}
// B(=PID)가 A의 제안 P에 답한다
function mpHumAns(a,P,yes){const B=PID,GA=mpGov(a),GBv=GOV;if(!GA||!GA.dip[B])return;const DA=GA.dip[B],DB=GBv.dip[a],nm=MPPROP[P.k]||'';
  if(!yes){DA.msg={t:nm+' 제안을 거절했습니다.',ok:false,d:Math.floor(tDays)};mpTell(a,natName(B)+': '+nm+' 제안 거절',1);mpDirty(a);return}
  if(P.k==='trade'||P.k==='nap'||P.k==='acc'){DA[P.k]=DB[P.k]=true;DA.rel=clamp(DA.rel+6,-100,100);DB.rel=clamp(DB.rel+6,-100,100)}
  else if(P.k==='ally'){if(rel(a,B)!==0)return;setRel(a,B,1);for(let m=1;m<RN;m++){if(m===a||m===B)continue;const ra=rel(a,m),rb=rel(B,m);if(ra<0&&rb===0)setRel(B,m,-1);else if(rb<0&&ra===0)setRel(a,m,-1)}govSync();DA.rel=Math.max(DA.rel,80);DB.rel=Math.max(DB.rel,80)}
  else if(P.k==='vassal'){vasMake(B,a);mpDirty(a);mpDirty(B);return}else if(P.k==='vself'){vasMake(a,B);mpDirty(a);mpDirty(B);return}
  else if(P.k==='deal'){const EA=mpEcoOf(a),EB=ECO,[k1,a1]=P.g,[k2,a2]=P.w;if(!EA||(EA.res[k1]||0)<a1||(EB.res[k2]||0)<a2){mpTell(a,'맞바꾸기 무산 — 물자가 모자람',1);toast('물자가 모자랍니다',1);return}EA.res[k1]-=a1;EB.res[k1]=(EB.res[k1]||0)+a1;EB.res[k2]-=a2;EA.res[k2]=(EA.res[k2]||0)+a2}
  else if(P.k==='peace'){if(rel(a,B)>=0)return;for(let x=1;x<RN;x++)for(let y=1;y<RN;y++){if((x===a||rel(x,a)>0)&&(y===B||rel(y,B)>0)&&rel(x,y)<0)setRel(x,y,0)}govSync();DA.rel=DB.rel=-45}
  DA.msg={t:nm+'을(를) 맺었습니다.',ok:true,d:Math.floor(tDays)};DB.msg={t:nm+'을(를) 맺었습니다.',ok:true,d:Math.floor(tDays)};{const s=MP.as;MP.as=0;try{if(P.s||P.k==='deal'){mpTell(a,natName(B)+': '+nm+' 수락',0);if(!s)log(natName(a)+': '+nm+' 성사',0,1);else mpSend({t:'log',m:natName(a)+': '+nm+' 성사',b:false,g:1},MP.asId)}else log(jo(natName(a),'과','와')+' '+natName(B)+' — '+nm+(P.k==='peace'?'':' 체결'),0,P.k==='ally'||P.k==='peace'?2:1)}finally{MP.as=s}}mpDirty(a);mpDirty(B)}
function mpDeal(n,k1,a1,k2,a2){a1=Math.floor(+a1||0);a2=Math.floor(+a2||0);const GB=mpGov(n);if(!GB||!GB.dip[PID]||!(a1>0)||!(a2>0)||!(k1 in ECO.res)||!(k2 in ECO.res)||rel(PID,n)<0)return;if((ECO.res[k1]||0)<a1){toast('가진 것이 모자랍니다',1);return}
  GB.dip[PID].prop={k:'deal',d:Math.floor(tDays),h:1,s:1,g:[k1,a1],w:[k2,a2],txt:RNAME[k1]+' '+a1+' ↔ '+RNAME[k2]+' '+a2};GOV.dip[n].msg={t:'맞바꾸기 제안을 보냈습니다.',ok:true,d:Math.floor(tDays)};mpDirty(n);if(!MP.ctx[n]){const s=MP.as;MP.as=0;try{propWin(PID)}finally{MP.as=s}}}
// 돈·자원·장비를 그냥 건넨다
function mpGive(n,k,amt){amt=Math.floor(+amt||0);const R=ECO.res;if(!(amt>0)||!(k in R)||n===PID||!natCnt[n])return;if((R[k]||0)<amt){toast('가진 것이 모자랍니다',1);return}R[k]-=amt;const EB=mpEcoOf(n);
  if(EB){EB.res[k]=(EB.res[k]||0)+amt;mpDirty(n);mpTell(n,natName(PID)+'이(가) '+RNAME[k]+' '+amt+'을(를) 보냈습니다',0)}
  const D=GOV.dip[n];if(D){if(!EB)D.rel=clamp(D.rel+Math.min(15,amt*(TP[k]||1)/25),-100,100);D.msg={t:RNAME[k]+' '+amt+'을(를) 받았습니다.',ok:true,d:Math.floor(tDays)}}log(natName(n)+'에 '+RNAME[k]+' '+amt+' 보냄',0,0);govV++;ecoKey='';cardKey2=''}
// 군단 빌려주기: 동맹에게 군단의 지휘를 넘긴다. 빌린 쪽이 돌려주거나 빌려준 쪽이 되찾을 수 있다
function mpLend(ids,n){for(const id of ids){const u=units[id];if(!u||u.dead)continue;
    if(u.lend&&(u.nat===PID||u.lend===PID)){const back=u.lend;u.lend=0;u.nat=back;u.path=[];u.arm=0;if(u.gen)assign(u.gen,null);continue} // 돌려주기·되찾기
    if(u.nat!==PID||!n||n===PID||rel(PID,n)<=0||!natCnt[n])continue;if(u.gen)assign(u.gen,null);u.lend=PID;u.nat=n;u.path=[];u.arm=0;u.auto=false}
  refreshRel();mpUF(ids);MP.full=0;if(!MP.as){buildList();pruneSel();cardKey2='';renderCard()}}

/* ── 항복한 사람은 관전만 한다 ── */
function mpDefeat(n){if(WD)(WD.out||(WD.out={}))[n]=1;if(!MP.on||!MP.host||!MP.hum[n]||n===PID)return;const p=MP.players.find(x=>x.nat===n);if(!p)return;p.out=1;delete MP.ctx[n];delete MP.hum[n];mpSend({t:'over'},p.id);mpLob()}
function mpOver(){if(!MP.on)return false;if(MP.as)return true;if(MP.host){const me=mpMe();if(me)me.out=1;delete MP.hum[PID];mpLob();mpSpectate()}return true}
function mpSpectate(){if(MP.spec)return;MP.spec=true;document.body.classList.add('mpc','mpspec');fogT=-1;winOpen('패배','<p>나라가 항복했습니다. 남은 전쟁을 지켜볼 수 있습니다.</p><div class="mpr"><button data-mp="stay" class="go">지켜보기</button><button data-mp="quit">나가기</button></div>','mp')}
document.getElementById('win').addEventListener('click',e=>{const b=e.target.closest('[data-mp]');if(!b)return;if(b.dataset.mp==='stay')winClose();else if(b.dataset.mp==='quit'){winClose();mpLeave()}});

// 군단 빌려주기 칸: 부대 카드 아래에 붙는다
setInterval(()=>{const el=document.getElementById('card');if(!el||pickMode)return;const L=(group.length>1?group:selected?[selected]:[]).filter(u=>!u.dead&&u.nat===PID);const old=el.querySelector('.lend');
  const al=[];for(let n=1;n<RN;n++)if(n!==PID&&natCnt&&natCnt[n]&&rel(PID,n)>0)al.push(n);const bor=L.filter(u=>u.lend),out=units.filter(u=>!u.dead&&u.lend===PID&&u.nat!==PID);
  const key=L.map(u=>u.id).join()+'|'+al.join()+'|'+bor.length+'|'+out.length;if(old&&old.dataset.k===key)return;if(old)old.remove();if(!L.length||(!al.length&&!bor.length&&!out.length))return;
  const d=document.createElement('div');d.className='lend';d.dataset.k=key;d.innerHTML=(bor.length?'<button data-ln="back">돌려준다</button>':al.length?'<select>'+al.map(n=>'<option value="'+n+'">'+NAT[n-1].n+'</option>').join('')+'</select><button data-ln="go">빌려준다</button>':'')+(out.length?'<button data-ln="take">빌려준 군단 '+out.length+'개 되찾기</button>':'');el.appendChild(d)},500);
document.getElementById('card').addEventListener('click',e=>{const b=e.target.closest('[data-ln]');if(!b)return;e.stopPropagation();const L=(group.length>1?group:selected?[selected]:[]).filter(u=>!u.dead&&u.nat===PID),k=b.dataset.ln;
  if(k==='go')mpLend(L.filter(u=>!u.lend).map(u=>u.id),+b.parentNode.querySelector('select').value);else if(k==='back')mpLend(L.filter(u=>u.lend).map(u=>u.id),0);else mpLend(units.filter(u=>!u.dead&&u.lend===PID&&u.nat!==PID).map(u=>u.id),0);select(null)},true);

/* ── 나눠 맡기: 한 나라에 통치자 하나와 장군 여럿. 통치자가 군단을 장군에게 맡기고, 지지율이 30 아래로 떨어지면 장군이 쿠데타로 자리를 빼앗을 수 있다 ── */
// 부대에 붙은 작은 표시(누가 지휘하는지, 묶음, 자동, 빌린 곳)는 바로 알린다
function mpUF(ids){if(!MP.on||!MP.host)return;mpSend({t:'uf',f:ids.map(i=>units[i]).filter(Boolean).map(u=>[u.id,u.cmd||'',u.arm||0,u.auto?1:0,u.lend||0])})}
function mpCmd(ids,pid){const q=MP.players.find(x=>x.id===pid&&x.nat===PID&&x.role==='g');for(const id of ids){const u=units[id];if(u&&!u.dead&&u.nat===PID)u.cmd=q?q.id:undefined}mpUF(ids);if(!MP.as){cardKey2='';renderCard()}}
function mpCoup(p){if(!MP.host||!MP.share||!p||p.role!=='g'||p.out)return;const n=p.nat,G=n===PID?GOV:MP.ctx[n]&&MP.ctx[n].GOV,old=mpRuler(n);if(!G||G.sup>=30)return;
  if(old)old.role='g';p.role='r';{const ch=[];for(const u of units)if(u.cmd===p.id){u.cmd=undefined;ch.push(u.id)}mpUF(ch)}if(MP.ctx[n])MP.ctx[n].id=p.id;G.sup=45;G.stab=Math.max(0,G.stab-15);G.low=0;MP.full=0;
  document.body.classList.toggle('mpg',mpMe().role==='g');log(natName(n)+' 쿠데타 — '+p.nick+' 집권',1,2);mpLob()}
setInterval(()=>{if(MP.on&&MP.share&&MP.started)mpUI()},3000);
// 통치자의 부대 카드: 장군에게 맡기는 칸
setInterval(()=>{const el=document.getElementById('card');if(!el||!MP.on||!MP.share||pickMode)return;const me=mpMe(),old=el.querySelector('.cmdr');if(!me||me.role==='g'){if(old)old.remove();return}
  const L=(group.length>1?group:selected?[selected]:[]).filter(u=>!u.dead&&u.nat===PID),gs=MP.players.filter(p=>p.nat===PID&&p.role==='g'&&!p.out),key=L.map(u=>u.id+':'+(u.cmd||'')).join()+'|'+gs.map(p=>p.id).join();
  if(old&&old.dataset.k===key)return;if(old)old.remove();if(!L.length||!gs.length)return;const d=document.createElement('div');d.className='lend cmdr';d.dataset.k=key;const cur=L[0].cmd||'';
  d.innerHTML='<select><option value="">직접 지휘</option>'+gs.map(p=>'<option value="'+p.id+'"'+(cur===p.id?' selected':'')+'>'+mpEsc(p.nick)+'</option>').join('')+'</select><button data-cm>맡긴다</button>';el.appendChild(d)},500);
document.getElementById('card').addEventListener('click',e=>{const b=e.target.closest('[data-cm]');if(!b)return;e.stopPropagation();const L=(group.length>1?group:selected?[selected]:[]).filter(u=>!u.dead&&u.nat===PID);mpCmd(L.map(u=>u.id),b.parentNode.querySelector('select').value)},true);

/* ── 방장이 바뀌어도 수치가 남게: 방장은 30초마다 다음 차례 사람에게 다른 나라들의 장부와 세계 외교 장부를 맡겨 둔다 ── */
function mpBackup(){const nx=MP.players.find(p=>p.id!==MP.id&&MP.conns[p.id]);if(!nx||!WD)return;const ctx={};for(const k in MP.ctx)ctx[k]={ECO:MP.ctx[k].ECO,GOV:MP.ctx[k].GOV};ctx[PID]={ECO,GOV};
  let s;try{s=JSON.stringify(svPack({ctx,WD,AIE,BST,BSH,conf:MP.conf||null}))}catch(e){return}svZip(s).then(r=>mpSend({t:'bk',z:r.z,d:r.d},nx.id),()=>{})}
function mpRestore(){const b=MP.bk;MP.bk=null;if(!b)return;svUnzip(b).then(s=>{const B=svUnpack(JSON.parse(s));if(!MP.on||!MP.host)return;if(B.WD)WD=B.WD;for(const k in AIE)delete AIE[k];Object.assign(AIE,B.AIE||{});BST=B.BST||{};BSH=B.BSH||{};
    for(const k in B.ctx){const n=+k;if(n===PID)continue;if(MP.ctx[n]){MP.ctx[n].ECO=B.ctx[k].ECO;MP.ctx[n].GOV=B.ctx[k].GOV;MP.ctx[n].dirty=1}}
    if(B.conf){MP.conf=B.conf;confSend()}}).catch(()=>{})}

/* ── 멀티플레이 저장·이어하기: 방장의 저장에 방 구성과 다른 사람들의 장부가 함께 들어간다.
      이어하기로 불러오면 새 방이 열리고, 같은 닉네임으로 들어온 사람은 제 나라를 돌려받는다. 안 들어온 나라는 봇이 맡는다 ── */
function mpSaveState(){if(!MP.on||!MP.host||!MP.started)return null;const ctx={};for(const k in MP.ctx){const X=MP.ctx[k];ctx[k]={ECO:X.ECO,GOV:X.GOV}}
  return {name:MP.name,pub:MP.pub,share:MP.share,players:MP.players.map(p=>({nick:p.nick,nat:p.nat,role:p.role,out:p.out?1:0})),keep:MP.keep||{},keepCtx:MP.keepCtx||{},ctx}}
function mpResume(M){mpAuthFresh().then(ok=>{if(!ok){MP.pend=M;mpAcctUI();return}mpResumeGo(M)})}
function mpResumeGo(M){mpWrap();mpLoad().then(()=>{let code='';for(let i=0;i<6;i++)code+='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.random()*32|0];const keep=Object.assign({},M.keep||{}),keepCtx=Object.assign({},M.keepCtx||{},M.ctx||{});
    for(const p of M.players||[])if(p.nick!==MP.nick&&p.nat&&!p.out)keep[p.nick]={nat:p.nat,role:p.role};for(const u of units)u.cmd=undefined;
    Object.assign(MP,{on:true,host:true,code,name:M.name||MP.nick+'의 방',pub:!!M.pub,share:!!M.share,pw:'',epoch:0,started:true,draft:null,players:[{id:MP.id,nick:MP.nick,nat:PID,role:'r'}],hum:{[PID]:1},ctx:{},keep,keepCtx,conf:null,spec:false,
      secret:Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2)+Date.now().toString(36)});
    document.body.classList.add('mp','mph');document.body.classList.remove('mpc','mpg','mpspec');mpOpenHost();mpShadow();mpUI();toast('방 코드 '+code)},()=>toast('연결 도구를 불러오지 못했습니다',1))}
function mpKeepBack(p){const K=MP.keep&&MP.keep[p.nick];if(!MP.started||!K||!natCnt[K.nat])return;const n=K.nat,has=MP.players.some(x=>x!==p&&x.nat===n&&!x.out);if(has&&!MP.share)return;delete MP.keep[p.nick];
  p.nat=n;p.role=has?(mpRuler(n)?'g':'r'):'r';MP.hum[n]=1;
  if(n!==PID){if(!MP.ctx[n]){const C=MP.keepCtx&&MP.keepCtx[n];if(C){MP.ctx[n]={ECO:C.ECO,GOV:C.GOV,id:p.id,dirty:1,t:0};delete MP.keepCtx[n]}else mpCtxNew(n,p.id)}else if(p.role==='r')MP.ctx[n].id=p.id}
  mpLob();mpSend({t:'start',hum:MP.hum},p.id);mpFull(p.id);mpSys(p.nick+' — '+NAT[n-1].n)}
