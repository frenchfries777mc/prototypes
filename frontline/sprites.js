/* 전선 — 병종별 그림 (원래 미니어처와 같은 방식으로 그린 변형) */
// 특수병종의 옷 색. 슈츠슈타펠은 검은 제복(밝은 면을 조금 살려 윤곽이 묻히지 않게), 코만도는 짙은 풀빛, 국토방위대는 평상복
const SSP={l:'#474a52',c:'#26282d',d:'#101114',t:'#1d1e22',hat:'#15161a',hatL:'#3a3d44',trim:'#15161a'},CMP={l:'#7c8a5e',c:'#5d6b43',d:'#3f4a2d',t:'#454d33',hat:'#3d5a3a',hatL:'#5f8258'},
 PNP={l:'#dccb92',c:'#bba76c',d:'#8b7b4d'},T34P={l:'#84966a',c:'#63754a',d:'#465333'};
function trooperX(c,x,y,k,P,side,ph,mv,face,o){o=o||{}; // 원점: 발밑. 외투를 입고 총검 꽂은 소총을 어깨에 멘 병사
  const sw=mv?Math.sin(ph)*2.2:0,bob=mv?Math.abs(Math.cos(ph))*.9:0;
  c.save();c.translate(x,y);sShadow(c,2.5*k,.6*k,6.5*k,2.1*k);c.scale(k*face,k);c.lineJoin='round';c.lineCap='round';c.strokeStyle=OUT;c.lineWidth=.7;
  for(const [hx,off] of [[-2.2,sw],[2.2,-sw]]){ // 다리와 장화
    c.fillStyle=P.t;c.beginPath();c.moveTo(hx-1.9,-10-bob);c.lineTo(hx+1.9,-10-bob);c.lineTo(hx+2+off,-5);c.lineTo(hx-2+off,-5);c.closePath();c.fill();c.stroke();
    c.fillStyle='#1b1d20';c.beginPath();c.moveTo(hx-2.1+off*.8,-6);c.lineTo(hx+2.1+off*.8,-6);c.lineTo(hx+3.4+off,-.4);c.lineTo(hx-2.2+off,-.4);c.closePath();c.fill();c.stroke()}
  c.translate(0,-bob);if(o.lean){c.translate(0,-9.5);c.rotate(o.lean);c.translate(0,9.5)}
  // 배낭과 말아 얹은 모포
  if(!o.nopack){c.fillStyle=P.d;c.beginPath();c.rect(-7.6,-22,3.6,8);c.fill();c.stroke();c.fillStyle='#b9ad8c';c.beginPath();c.ellipse(-5.6,-22.6,3,1.7,0,0,7);c.fill();c.stroke()}
  // 외투: 왼쪽에서 빛을 받는 양감
  const gr=c.createLinearGradient(-6,0,6,0);gr.addColorStop(0,P.d);gr.addColorStop(.45,P.c);gr.addColorStop(.8,P.l);gr.addColorStop(1,P.c);
  c.fillStyle=gr;c.beginPath();c.moveTo(-4.6,-22.6);c.quadraticCurveTo(0,-25,4.6,-22.6);c.lineTo(5.9,-8.6);c.lineTo(-5.9,-8.6);c.closePath();c.fill();c.stroke();
  c.strokeStyle='rgba(0,0,0,.35)';c.lineWidth=.6;sLine(c,.3,-22,.3,-9);c.strokeStyle=OUT;
  c.fillStyle=o.ss?'#08090a':'#2a221a';c.fillRect(-5.2,-15.6,10.5,1.7);c.fillStyle=o.ss?'#dfe3e6':'#c9b46a';c.fillRect(-.6,-15.5,1.6,1.5);
  if(!o.ss){c.strokeStyle='#5c4630';c.lineWidth=1.1;sLine(c,-4.2,-22,4.6,-15.4)}
  c.fillStyle=P.trim;c.fillRect(-2.6,-23.6,1.7,1.5);c.fillRect(1.2,-23.6,1.7,1.5);       // 깃 휘장
  if(o.ss){c.strokeStyle='#f1f3f4';c.lineWidth=.3;c.lineJoin='miter';for(const rx of [1.35,2.15]){c.beginPath();c.moveTo(rx+.45,-23.45);c.lineTo(rx,-22.85);c.lineTo(rx+.5,-22.9);c.lineTo(rx+.05,-22.3);c.stroke()}c.lineJoin='round';c.strokeStyle=OUT;c.lineWidth=.7} // 목깃의 룬 문자 둘
  // 팔과 무기: 기본(어깨총) · 조준(aim) · 칼 휘두르기(swing) · 포탄 나르기(carry/up) · 귀 막기(ears)
  const arm=(x1,y1,x2,y2,col)=>{const dx=x2-x1,dy=y2-y1,d=Math.hypot(dx,dy)||.01,l=Math.max(4.25,d/2+.01),h=Math.sqrt(l*l-d*d/4);let px=-dy/d,py=dx/d;if(py<-.25||(Math.abs(py)<=.25&&(dy>0?px>0:px*x1<0))){px=-px;py=-py} // 팔꿈치: 보통 아래로, 내린 팔은 뒤로, 올린 팔은 바깥으로
    c.strokeStyle=OUT;c.lineWidth=3.5;c.beginPath();c.moveTo(x1,y1);c.lineTo((x1+x2)/2+px*h,(y1+y2)/2+py*h);c.lineTo(x2,y2);c.stroke();c.strokeStyle=col;c.lineWidth=2.1;c.stroke();c.strokeStyle=OUT;c.lineWidth=.7;c.fillStyle=SK;c.beginPath();c.arc(x2,y2,1.3,0,7);c.fill();c.stroke()};
  const shellD=(hx,hy,rot)=>{c.save();c.translate(hx,hy-1.6);c.rotate(rot||0);c.fillStyle='#c9a24a';c.beginPath();c.rect(-3.4,-1.3,4.6,2.6);c.fill();c.stroke();c.fillStyle='#5a6068';c.beginPath();c.moveTo(1.2,-1.3);c.lineTo(4.2,0);c.lineTo(1.2,1.3);c.closePath();c.fill();c.stroke();c.restore()},late=o.hands&&o.hands[1]<-24.5;
  const gn=o.gun||'rifle',act=o.hands?'hands':o.swing!=null?'swing':o.aim!=null?'aim':o.arms||'';
  if(act==='hands'){if(!late){arm(-5,-21,o.hands[0],o.hands[1],P.d);arm(5,-21.2,o.hands[2],o.hands[3],P.l);if(o.shell)shellD(o.hands[2],o.hands[3],o.rot)}}
  else if(act==='aim'){const r=(+o.aim||0)*1.2,bt=o.bolt?Math.sin(o.bolt*3.1416):0;let mx=0,my=0;
    if(gn==='none'){arm(-5,-21,3,-17.4,P.d);arm(5,-21.2,9.4,-17.6,P.l)}
    else{arm(-5,-21,1.2-r+3.2*bt,-19.2-2.2*bt,P.d);c.save();c.translate(-r,0);
      if(gn==='smg'){c.translate(1,-2.6);gunX(c,'smg',P);mx=11.8;my=-22.1}
      else if(gn==='atr'){gunX(c,'atr',P);mx=24.6;my=-22.7}
      else{const L=gn==='carbine'?14:17;bar2(c,-3.4,-19.4,.6,-19.9,2.3,'#7b5636');bar2(c,.6,-19.9,L-4,-20.9,1.5,'#7b5636');bar2(c,L-4,-20.9,L,-21.2,1,'#3a3e44');if(gn!=='carbine'){c.strokeStyle='#dfe4e8';c.lineWidth=.7;sLine(c,L,-21.2,L+4,-21.5);c.strokeStyle=OUT}mx=L+1.2;my=-21.3}
      c.restore();arm(5,-21.2,9-r,-20.2,P.l);if(o.flash>0)flashX(c,mx-r,my,o.fr||1.1,o.flash)}}
  else if(act==='swing'){arm(-5.2,-21,-6.1,-13.9,P.d);const sg=o.swing,u1=sg/.45,u2=(sg-.45)/.17,a=sg<.45?.7-3.1*u1*u1*(3-2*u1):sg<.62?-2.4+3.1*u2*u2:.7,hx=5+Math.cos(a)*5.4,hy=-21.2+Math.sin(a)*5.4,tx=hx+Math.cos(a-.12)*15,ty=hy+Math.sin(a-.12)*15;
    if(sg>=.45&&sg<.78){c.strokeStyle='rgba(255,255,255,'+(.6*(1-(sg-.45)/.33))+')';c.lineWidth=2.6;c.beginPath();c.arc(5,-21.2,19,Math.max(-2.4,a-1.6),a);c.stroke()}
    c.strokeStyle=OUT;c.lineWidth=2.1;sLine(c,hx,hy,tx,ty);c.strokeStyle='#e3e7ea';c.lineWidth=1;sLine(c,hx,hy,tx,ty);c.strokeStyle=OUT;c.lineWidth=.7;arm(5,-21.2,hx,hy,P.l);c.fillStyle='#c9b46a';c.beginPath();c.arc(hx+Math.cos(a)*1.6,hy+Math.sin(a)*1.6,1,0,7);c.fill()}
  else if(act==='carry'||act==='up'){const hy=o.hy||(act==='up'?-28.5:-16.8);arm(-5,-21,5.4,hy,P.d);arm(5,-21.2,8.6,hy-.2,P.l);
    if(o.shell){c.save();c.translate(8.6,hy-1.6);if(act==='up')c.rotate(o.rot==null?1.25:o.rot);c.fillStyle='#c9a24a';c.beginPath();c.rect(-3.4,-1.3,4.6,2.6);c.fill();c.stroke();c.fillStyle='#5a6068';c.beginPath();c.moveTo(1.2,-1.3);c.lineTo(4.2,0);c.lineTo(1.2,1.3);c.closePath();c.fill();c.stroke();c.restore()}}
  else if(act!=='ears'){
  // 왼팔
  c.strokeStyle=OUT;c.lineWidth=3.5;sLine(c,-5.2,-21,-6.2,-13.2);c.strokeStyle=P.d;c.lineWidth=2.1;sLine(c,-5.2,-21,-6.2,-13.2);
  c.strokeStyle=OUT;c.lineWidth=.7;c.fillStyle=(P.sk||SK);c.beginPath();c.arc(-6.3,-12.4,1.3,0,7);c.fill();c.stroke();
  // 소총과 총검
  if(o.gun&&o.gun!=='rifle')gunX(c,o.gun,P);else{c.strokeStyle=OUT;c.lineWidth=2.6;sLine(c,4.4,-11.5,6.6,-35.5);c.strokeStyle='#7b5636';c.lineWidth=1.4;sLine(c,4.4,-11.5,6.1,-30);
  c.strokeStyle='#3a3e44';sLine(c,6.1,-30,6.6,-35.5);c.strokeStyle='#dfe4e8';c.lineWidth=.7;sLine(c,6.6,-35.5,7,-40)}
  // 오른팔 (소총을 받침)
  c.strokeStyle=OUT;c.lineWidth=3.5;sLine(c,5,-21.2,5,-14.5);c.strokeStyle=P.l;c.lineWidth=2.1;sLine(c,5,-21.2,5,-14.5);
  c.strokeStyle=OUT;c.lineWidth=.7;c.fillStyle=(P.sk||SK);c.beginPath();c.arc(4.8,-13.6,1.3,0,7);c.fill();c.stroke()}
  if(o.band){c.fillStyle=o.band;c.strokeStyle=OUT;c.lineWidth=.35;c.beginPath();c.rect(3.6,-19.8,2.9,2);c.fill();c.stroke();if(o.ss){c.fillStyle='#f3f3f1';c.beginPath();c.arc(5.05,-18.8,.7,0,7);c.fill()}c.lineWidth=.7} // 왼팔 완장
  // 얼굴
  c.fillStyle=(P.skd||SKD);c.fillRect(-1.2,-24.4,2.6,2);c.fillStyle=(P.sk||SK);c.beginPath();c.ellipse(.3,-27,2.7,3,0,0,7);c.fill();c.stroke();
  c.fillStyle='rgba(120,70,40,.35)';c.beginPath();c.ellipse(-.9,-26.6,1.3,2.4,0,0,7);c.fill();
  c.fillStyle=OUT;c.fillRect(1,-27.6,.9,.8);
  // 머리 장비: 청군은 철모, 적군은 챙 달린 군모
  const hg=c.createLinearGradient(-4,0,4,0);hg.addColorStop(0,P.hat);hg.addColorStop(.7,P.hatL);hg.addColorStop(1,P.hat);c.fillStyle=hg;
  if(o.hat)hatX(c,o.hat,P);else if(side>0){c.beginPath();c.moveTo(-4.3,-27.6);c.quadraticCurveTo(-4,-32.8,.4,-32.8);c.quadraticCurveTo(4.4,-32.8,4.6,-28.2);c.lineTo(5.6,-27.2);c.lineTo(-4.8,-27.2);c.closePath();c.fill();c.stroke()}
  else{c.beginPath();c.moveTo(-3.6,-28.6);c.lineTo(-3.9,-31.6);c.quadraticCurveTo(.4,-33.6,4.3,-31.4);c.lineTo(3.9,-28.6);c.closePath();c.fill();c.stroke();
    c.fillStyle=P.trim;c.fillRect(-3.5,-29.9,7.3,1.3);c.fillStyle='#1b1d20';c.beginPath();c.moveTo(1,-28.7);c.lineTo(6,-27.9);c.lineTo(1,-27.7);c.closePath();c.fill()}
  if(act==='ears'){arm(-5,-21,-3.9,-26.2,P.d);arm(5,-21.2,4.5,-26.2,P.l)}
  if(late){arm(-5,-21,o.hands[0],o.hands[1],P.d);arm(5,-21.2,o.hands[2],o.hands[3],P.l)}
  c.restore()}
function riderX(c,x,y,k,P,side,ph,mv,face,coat,o){ // 기병: 말과 기수
  const sw=mv?Math.sin(ph)*3:0;
  c.save();c.translate(x,y);sShadow(c,1*k,.6*k,15*k,3.2*k);c.scale(k*face,k);c.lineJoin='round';c.lineCap='round';c.strokeStyle=OUT;c.lineWidth=.7;
  const hc=coat||'#6b4a30',hd='#3c2818';
  for(const [lx,o] of [[-8,-sw],[-5.4,sw],[6.4,sw],[9,-sw]]){c.strokeStyle=OUT;c.lineWidth=3;sLine(c,lx,-11,lx+o*.6,-.6);c.strokeStyle=hd;c.lineWidth=1.7;sLine(c,lx,-11,lx+o*.6,-.6)}
  c.strokeStyle=OUT;c.lineWidth=.7;
  const gr=c.createLinearGradient(0,-19,0,-9);gr.addColorStop(0,'#9a7350');gr.addColorStop(.5,hc);gr.addColorStop(1,hd);
  c.fillStyle=gr;c.beginPath();c.ellipse(0,-14,11.4,5.4,0,0,7);c.fill();c.stroke();
  c.beginPath();c.moveTo(7,-17.6);c.quadraticCurveTo(11,-25,14,-27.4);c.lineTo(19.6,-23.6);c.lineTo(18.6,-21.4);c.lineTo(14.6,-22);c.quadraticCurveTo(12.4,-15,10.6,-12);c.closePath();c.fill();c.stroke(); // 목과 머리
  c.fillStyle=hd;c.beginPath();c.moveTo(13.2,-27.6);c.lineTo(13.9,-30);c.lineTo(15.2,-27);c.closePath();c.fill();c.strokeStyle=hd;c.lineWidth=1.6;sLine(c,8,-19,11.6,-25.6);
  c.strokeStyle=OUT;c.lineWidth=2.4;c.beginPath();c.moveTo(-11,-15.4);c.quadraticCurveTo(-15.6,-13,-14.6,-6);c.stroke();c.strokeStyle=hd;c.lineWidth=1.3;c.stroke();
  c.strokeStyle=OUT;c.lineWidth=.7;c.fillStyle=P.trim;c.beginPath();c.rect(-5,-19.4,8.4,5.2);c.fill();c.stroke();   // 안장 깔개
  c.restore();
  // 기수: 병사의 상반신을 안장 위에
  c.save();c.translate(x-1*k*face,y-9.6*k);c.beginPath();c.rect(-34*k,-62*k,68*k,52.6*k);c.clip();trooperX(c,0,0,k*.94,P,side,0,false,face,o);c.restore();
  c.save();c.translate(x,y);c.scale(k*face,k);c.strokeStyle=OUT;c.lineWidth=3.2;c.lineCap='round';sLine(c,-.6,-19.4,2.6,-11.4);c.strokeStyle=P.t;c.lineWidth=1.9;sLine(c,-.6,-19.4,2.6,-11.4);
  c.strokeStyle=OUT;c.lineWidth=2.6;sLine(c,2.6,-11.4,4.6,-9.4);c.restore()}
function panzerX(c,x,y,k,P,mv,ph,face,o){o=Object.assign({wn:5,bl:28,bw:2,cmd:1},o); // 원점: 궤도 바닥 가운데
  const bob=mv?Math.sin(ph*1.6)*.4:0;
  c.save();c.translate(x,y);sShadow(c,2*k,1*k,25*k,4.6*k);c.scale(k*face,k);c.lineJoin='round';c.lineCap='round';c.strokeStyle=OUT;c.lineWidth=1;
  // 궤도와 바퀴
  c.fillStyle='#202327';c.beginPath();c.moveTo(-19,-9.5);c.lineTo(18,-9.5);c.quadraticCurveTo(24,-5,18.5,0);c.lineTo(-18,0);c.quadraticCurveTo(-24,-5,-19,-9.5);c.fill();c.stroke();
  for(let i=0;i<o.wn;i++){const wx=-15+i*30/(o.wn-1),wr=o.wn>5?2.5:3;c.fillStyle='#555c64';c.beginPath();c.arc(wx,-3.6,wr,0,7);c.fill();c.stroke();c.fillStyle='#23262a';c.beginPath();c.arc(wx,-3.6,1,0,7);c.fill()}
  for(let i=0;i<3;i++){c.fillStyle='#3c4148';c.beginPath();c.arc(-9+i*8,-8.4,1.1,0,7);c.fill()}
  c.fillStyle='#555c64';c.beginPath();c.arc(-19.6,-5.4,2.3,0,7);c.fill();c.stroke();c.beginPath();c.arc(19.6,-5.6,2.3,0,7);c.fill();c.stroke();
  c.translate(0,bob);
  // 차체
  let gr=c.createLinearGradient(0,-17,0,-9);gr.addColorStop(0,P.l);gr.addColorStop(.5,P.c);gr.addColorStop(1,P.d);
  c.fillStyle=gr;c.beginPath();c.moveTo(-21,-9.5);c.lineTo(-19,-16.4);if(o.slope){c.lineTo(7,-16.4);c.lineTo(23.5,-9.5)}else{c.lineTo(12,-16.4);c.lineTo(22,-11.5);c.lineTo(21,-9.5)}c.closePath();c.fill();c.stroke();
  c.fillStyle='#2b2f34';c.fillRect(-20,-18.6,5,2.2);                       // 배기구
  c.fillStyle=P.em;c.beginPath();c.arc(-9,-13,2.3,0,7);c.fill();c.strokeStyle='#f1ead6';c.lineWidth=.7;c.stroke();c.strokeStyle=OUT;c.lineWidth=1;
  // 포신과 포탑
  c.strokeStyle=OUT;c.lineWidth=o.bw+1.6;sLine(c,7,-21.4,o.bl,-21.4-(o.bl-7)*.057);c.strokeStyle=P.c;c.lineWidth=o.bw;sLine(c,7,-21.4,o.bl-.4,-21.4-(o.bl-7)*.057);c.strokeStyle=OUT;c.lineWidth=1;
  if(o.brake){c.fillStyle=P.d;c.fillRect(o.bl-1.6,-24.6-(o.bl-28)*.057,3.4,4.6);c.strokeRect(o.bl-1.6,-24.6-(o.bl-28)*.057,3.4,4.6)}
  if(o.skirt){c.fillStyle=P.d;c.beginPath();c.rect(-17,-11,33,4.6);c.fill();c.stroke();for(let i=1;i<4;i++)sLine(c,-17+i*8.25,-11,-17+i*8.25,-6.4)}
  gr=c.createLinearGradient(0,-26,0,-16);gr.addColorStop(0,P.l);gr.addColorStop(1,P.c);
  c.fillStyle=gr;c.beginPath();c.moveTo(-9,-16.4);c.lineTo(-7.4,-24.4);c.quadraticCurveTo(0,-26.4,6,-24.6);c.lineTo(10.4,-19);c.lineTo(9.6,-16.4);c.closePath();c.fill();c.stroke();
  c.fillStyle=P.d;c.beginPath();c.rect(6.4,-23.4,3.4,4.6);c.fill();c.stroke();
  if(o.box){c.fillStyle=P.d;c.beginPath();c.rect(-13,-23.6,5,6);c.fill();c.stroke()}
  if(o.cmd){c.fillStyle=P.d;c.beginPath();c.moveTo(-5.4,-25);c.lineTo(-4.6,-30);c.lineTo(1,-30);c.lineTo(1.8,-25.4);c.closePath();c.fill();c.stroke();
  c.fillStyle=(P.sk||SK);c.beginPath();c.arc(-1.6,-32.2,2.4,0,7);c.fill();c.stroke();c.fillStyle='#1b1d20';c.beginPath();c.arc(-1.8,-32.8,2.8,Math.PI*1.02,-.1);c.closePath();c.fill()}else{c.fillStyle=P.d;c.beginPath();c.rect(-4.6,-27.4,6,2);c.fill();c.stroke()}
  c.restore()}
const GR=(c,x0,y0,x1,y1,...st)=>{const g=c.createLinearGradient(x0,y0,x1,y1);st.forEach((s,i)=>g.addColorStop(i/(st.length-1),s));return g};
const bar2=(c,x1,y1,x2,y2,w,col)=>{c.strokeStyle=OUT;c.lineWidth=w+1.4;sLine(c,x1,y1,x2,y2);c.strokeStyle=col;c.lineWidth=w;sLine(c,x1,y1,x2,y2);c.strokeStyle=OUT;c.lineWidth=.7};
function gunX(c,t,P){ // 병사 자리표(발밑 원점) 안에서 그리는 무기
  if(t==='carbine'){bar2(c,4.4,-12,6.2,-31,1.3,'#7b5636')}
  else if(t==='smg'){bar2(c,-3,-17.6,9.6,-19.4,1.7,'#2b2f34');bar2(c,3.4,-18,3.9,-13,1.2,'#2b2f34');bar2(c,-3,-17.6,-5.6,-15.6,1.5,'#7b5636')}
  else if(t==='atr'){bar2(c,-6,-18,21,-22.6,1.8,'#33373c');bar2(c,-6,-18,-9,-16.4,2,'#7b5636');bar2(c,14,-21,15,-13.6,.8,'#33373c');bar2(c,14,-21,17.4,-13.8,.8,'#33373c');c.fillStyle='#33373c';c.fillRect(20,-24.2,3,3.2);c.strokeRect(20,-24.2,3,3.2)}
  else if(t==='shovel'){bar2(c,4.6,-10,6.6,-33,1.1,'#7b5636');c.fillStyle=GR(c,4,0,10,0,'#6f777f','#aab2b8');c.beginPath();c.moveTo(4.6,-32.6);c.lineTo(8.8,-32.9);c.lineTo(8.6,-38);c.quadraticCurveTo(6.9,-40,5.2,-38);c.closePath();c.fill();c.stroke()}
  else if(t==='sabre'){c.strokeStyle=OUT;c.lineWidth=2;c.beginPath();c.moveTo(5,-15);c.quadraticCurveTo(12,-28,8.6,-38);c.stroke();c.strokeStyle='#e3e7ea';c.lineWidth=.9;c.stroke();c.strokeStyle=OUT;c.lineWidth=.7;c.fillStyle='#c9b46a';c.fillRect(3.8,-15.6,2.6,1.6)}
  else if(t==='lance'){bar2(c,4.6,-6,8.6,-50,1,'#7b5636');c.fillStyle=P.trim;c.beginPath();c.moveTo(8.2,-47);c.lineTo(16,-44.6);c.lineTo(8,-42.4);c.closePath();c.fill();c.stroke();c.fillStyle='#e3e7ea';c.beginPath();c.moveTo(8,-49.6);c.lineTo(8.9,-53.6);c.lineTo(9.6,-49.6);c.closePath();c.fill();c.stroke()}}
function hatX(c,t,P){const hg=GR(c,-4,0,4,0,P.hat,P.hatL,P.hat);c.fillStyle=hg;
  if(t==='visor'){ // 검은 정모: 높은 윗판, 검은 챙, 앞이마의 해골 휘장
    c.beginPath();c.moveTo(-4.4,-28.7);c.lineTo(-5,-32.4);c.quadraticCurveTo(-1,-35.2,5.6,-33);c.lineTo(4.3,-28.6);c.closePath();c.fill();c.stroke();
    c.fillStyle='#0b0c0e';c.beginPath();c.moveTo(.8,-28.8);c.lineTo(6.6,-27.8);c.lineTo(.8,-27.6);c.closePath();c.fill();c.stroke();
    c.fillStyle='#f1f3f4';c.beginPath();c.arc(2.5,-30.6,.75,0,7);c.fill();c.fillRect(2.1,-30.1,.8,.6);c.fillStyle='#0b0c0e';c.fillRect(2.15,-30.8,.25,.25);c.fillRect(2.6,-30.8,.25,.25);return}
  if(t==='tin'){c.beginPath();c.ellipse(.4,-29.3,5.6,1.3,0,0,7);c.fill();c.stroke();c.beginPath();c.moveTo(-3.4,-29.4);c.quadraticCurveTo(.4,-33.6,4.2,-29.4);c.closePath();c.fill();c.stroke();return} // 접시 모양 철모
  if(t==='mtn'){c.beginPath();c.moveTo(-3.8,-28.6);c.lineTo(-3.4,-32.6);c.lineTo(4.2,-32.2);c.lineTo(4,-28.6);c.closePath();c.fill();c.stroke();c.fillStyle='#1b1d20';c.beginPath();c.moveTo(1,-28.8);c.lineTo(6.6,-28);c.lineTo(1,-27.7);c.closePath();c.fill();c.strokeStyle='#eef1f2';c.lineWidth=.9;sLine(c,-2.4,-32,-3.6,-36);c.strokeStyle=OUT;c.lineWidth=.7}
  else if(t==='beret'){c.beginPath();c.ellipse(.9,-30.4,4.9,2.5,-.18,0,7);c.fill();c.stroke();c.fillStyle=P.trim;c.fillRect(2.4,-30.6,1.5,1.5)}
  else if(t==='side'){c.beginPath();c.moveTo(-3.8,-28.8);c.lineTo(-2.6,-32);c.lineTo(4.6,-30.8);c.lineTo(4.2,-28.6);c.closePath();c.fill();c.stroke()}
  else if(t==='flat'){c.fillStyle=GR(c,-5,0,5,0,'#5b4d3e','#8a7862','#5b4d3e');c.beginPath();c.ellipse(.4,-30.4,5.2,1.9,0,0,7);c.fill();c.stroke();c.fillStyle='#1b1d20';c.beginPath();c.moveTo(1,-29.2);c.lineTo(6.4,-28.6);c.lineTo(1,-28.1);c.closePath();c.fill()}
  else if(t==='czapka'){c.beginPath();c.moveTo(-3.6,-28.8);c.lineTo(-3.2,-31.4);c.lineTo(3.8,-31.4);c.lineTo(4,-28.8);c.closePath();c.fill();c.stroke();c.fillStyle=P.trim;c.beginPath();c.moveTo(-4.6,-31.4);c.lineTo(5.2,-31.4);c.lineTo(3.4,-34.6);c.lineTo(-3,-34.6);c.closePath();c.fill();c.stroke();c.fillStyle='#1b1d20';c.beginPath();c.moveTo(1,-28.9);c.lineTo(6,-28.1);c.lineTo(1,-27.8);c.closePath();c.fill()}}
// 무릎앉아(상반신만 낮춰) 그린 병사
function crouchX(c,x,y,k,P,side,face,o){const cr=o&&o.cr!=null?o.cr:1;c.save();c.beginPath();c.rect(x-34*k,y-62*k,68*k,62*k);c.clip();c.translate(0,5.4*k*cr);trooperX(c,x,y,k,P,side,0,false,face,o);c.restore();sShadow(c,x+2*k,y+.4*k,7*k,2*k);if(cr>.5){c.save();c.translate(x,y);c.scale(k*face,k);c.fillStyle=P.t;c.strokeStyle=OUT;c.lineWidth=.7;c.beginPath();c.moveTo(-5,-4);c.lineTo(6,-4);c.lineTo(8,-.4);c.lineTo(-4,-.4);c.closePath();c.fill();c.stroke();c.restore()}}
function fieldGunX(c,x,y,k,P,face,o){o=Object.assign({bx:23,by:-13.6,bw:2.6,wr:6.2,shield:1,trail:1},o);
  c.save();c.translate(x,y);sShadow(c,0,1*k,(o.bx*.5+9)*k,3.4*k);c.scale(k*face,k);c.lineJoin='round';c.lineCap='round';c.strokeStyle=OUT;
  if(o.trail){c.lineWidth=3.2;sLine(c,-2,-6,-20,-.8);c.strokeStyle='#6b6f66';c.lineWidth=1.7;sLine(c,-2,-6,-20,-.8);if(o.trail>1){c.strokeStyle=OUT;c.lineWidth=3.2;sLine(c,-2,-6,-17,-4.4);c.strokeStyle='#585c54';c.lineWidth=1.7;sLine(c,-2,-6,-17,-4.4)}}
  c.strokeStyle=OUT;c.lineWidth=o.bw+1.8;sLine(c,0,-9.6,o.bx,o.by);c.strokeStyle='#7a8078';c.lineWidth=o.bw;sLine(c,0,-9.6,o.bx-.4,o.by);
  if(o.band){const bl=Math.hypot(o.bx,o.by+9.6),ux=o.bx/bl,uy=(o.by+9.6)/bl;c.lineCap='butt';for(const [q,w,col] of [[.16,o.bw+3.6,OUT],[.16,o.bw+2,'#5d635c'],[.93,o.bw+3,OUT],[.93,o.bw+1.4,'#5d635c']]){c.strokeStyle=col;c.lineWidth=w;const e=col===OUT?.9:0;sLine(c,ux*(bl*q-1.3-e),-9.6+uy*(bl*q-1.3-e),ux*(bl*q+1.3+e),-9.6+uy*(bl*q+1.3+e))}c.lineCap='round'} // 굵은 포신의 보강 띠
  c.strokeStyle=OUT;c.lineWidth=1;if(o.brake){c.save();c.translate(o.bx,o.by);c.rotate(Math.atan2(o.by+9.6,o.bx));c.fillStyle='#4f554f';c.fillRect(-1.6,-o.bw*.9,3.4,o.bw*1.8);c.strokeRect(-1.6,-o.bw*.9,3.4,o.bw*1.8);c.restore()}
  if(o.shield){c.fillStyle=GR(c,0,-19,0,-3,P.l,P.d);c.beginPath();c.moveTo(1,-18.6*o.shield);c.lineTo(5.4,-17.6*o.shield);c.lineTo(5,-3.4);c.lineTo(.4,-3.4);c.closePath();c.fill();c.stroke()}
  c.fillStyle='#2a2d31';c.beginPath();c.arc(-1,-o.wr+.2,o.wr,0,7);c.fill();c.stroke();c.strokeStyle='#8b8f88';c.lineWidth=.8;for(let i=0;i<6;i++){const a=i*Math.PI/3;sLine(c,-1,-o.wr+.2,-1+Math.cos(a)*(o.wr-.8),-o.wr+.2+Math.sin(a)*(o.wr-.8))}
  c.fillStyle='#8b8f88';c.beginPath();c.arc(-1,-o.wr+.2,1.5,0,7);c.fill();c.restore()}
function mortarX(c,x,y,k,face){c.save();c.translate(x,y);sShadow(c,2*k,.6*k,9*k,2.4*k);c.scale(k*face,k);c.lineCap='round';c.fillStyle='#4f554f';c.strokeStyle=OUT;c.lineWidth=.7;c.beginPath();c.ellipse(-3,-.6,5,1.5,0,0,7);c.fill();c.stroke();
  bar2(c,-3,-1.4,7,-19,2.8,'#7a8078');bar2(c,5,-15.4,1.6,-.6,.8,'#55595c');bar2(c,5,-15.4,10,-.6,.8,'#55595c');c.restore()}
function mgX(c,x,y,k,face){c.save();c.translate(x,y);sShadow(c,2*k,.6*k,12*k,2.4*k);c.scale(k*face,k);c.lineCap='round';for(const a of[-5,2,8])bar2(c,1.4,-7.4,a,-.4,.9,'#55595c');
  bar2(c,-4,-8.4,17,-10.4,2.4,'#3b4046');c.fillStyle=GR(c,0,-12,0,-5,'#7a8078','#3f444a');c.strokeStyle=OUT;c.lineWidth=.7;c.beginPath();c.rect(-6,-11.6,8.6,5.6);c.fill();c.stroke();bar2(c,6,-9.2,14,-10,3.6,'#5d646b');
  c.fillStyle='#8c7d50';c.beginPath();c.rect(-12,-4.6,5.6,4.2);c.fill();c.stroke();c.restore()}
function aaX(c,x,y,k,P,face){c.save();c.translate(x,y);sShadow(c,0,.8*k,15*k,3.2*k);c.scale(k*face,k);c.lineCap='round';c.lineJoin='round';c.strokeStyle=OUT;c.lineWidth=.8;
  for(const a of[-13,13])bar2(c,0,-3,a,-.4,1.8,'#585c54');c.fillStyle=GR(c,0,-12,0,-2,P.l,P.d);c.beginPath();c.moveTo(-5,-2.6);c.lineTo(-3.6,-11);c.lineTo(4,-11);c.lineTo(5.4,-2.6);c.closePath();c.fill();c.stroke();
  bar2(c,-1.6,-10,9.4,-33,1.5,'#7a8078');bar2(c,1.6,-9,12.6,-32,1.5,'#7a8078');c.fillStyle='#4f554f';c.beginPath();c.arc(-4.6,-9.6,3,0,7);c.fill();c.stroke();
  c.fillStyle=GR(c,0,-16,0,-6,P.l,P.d);c.beginPath();c.moveTo(4.6,-15);c.lineTo(8,-13.4);c.lineTo(7,-5);c.lineTo(4,-5);c.closePath();c.fill();c.stroke();c.restore()}
function acarX(c,x,y,k,P,mv,ph,face){const bob=mv?Math.sin(ph*1.6)*.4:0;c.save();c.translate(x,y);sShadow(c,1*k,1*k,20*k,3.6*k);c.scale(k*face,k);c.lineJoin='round';c.lineCap='round';c.strokeStyle=OUT;c.lineWidth=1;
  for(const wx of[-12.5,-1,12.5]){c.fillStyle='#202327';c.beginPath();c.arc(wx,-4,4.2,0,7);c.fill();c.stroke();c.fillStyle='#6b727a';c.beginPath();c.arc(wx,-4,1.6,0,7);c.fill()}
  c.translate(0,bob);c.fillStyle=GR(c,0,-18,0,-6,P.l,P.c,P.d);c.beginPath();c.moveTo(-18,-6);c.lineTo(-16,-15.6);c.lineTo(6,-16.4);c.lineTo(18,-11.4);c.lineTo(19,-6);c.closePath();c.fill();c.stroke();
  c.fillStyle='#1d2a36';c.fillRect(8.4,-13.6,4.4,2);c.fillStyle=P.em;c.beginPath();c.arc(-9,-11,2.2,0,7);c.fill();c.strokeStyle='#f1ead6';c.lineWidth=.7;c.stroke();c.strokeStyle=OUT;c.lineWidth=1;
  bar2(c,2,-20.4,15,-21.6,1.3,'#3b4046');c.lineWidth=1;c.fillStyle=GR(c,0,-24,0,-16,P.l,P.c);c.beginPath();c.moveTo(-7,-16.2);c.lineTo(-5.6,-22.6);c.lineTo(3,-23);c.lineTo(5.4,-16.4);c.closePath();c.fill();c.stroke();c.restore()}
// 로켓포 차량: 짐칸 위에 비스듬히 선 발사 레일과 그 위아래에 걸린 로켓
function katyX(c,x,y,k,P,face){c.save();c.translate(x,y);sShadow(c,1*k,1*k,21*k,3.6*k);c.scale(k*face,k);c.lineJoin='round';c.lineCap='round';c.strokeStyle=OUT;c.lineWidth=1;
  for(const wx of[-12,-5,12]){c.fillStyle='#202327';c.beginPath();c.arc(wx,-3.8,4,0,7);c.fill();c.stroke();c.fillStyle='#6b727a';c.beginPath();c.arc(wx,-3.8,1.5,0,7);c.fill()}
  c.fillStyle=GR(c,0,-12,0,-6,P.c,P.d);c.beginPath();c.rect(-18,-10.4,25,4);c.fill();c.stroke();                                                   // 짐칸
  c.fillStyle=GR(c,0,-19,0,-6,P.l,P.c);c.beginPath();c.moveTo(7,-6.4);c.lineTo(7,-17.6);c.lineTo(13,-17.6);c.lineTo(16,-12.6);c.lineTo(20,-11.6);c.lineTo(20,-6.4);c.closePath();c.fill();c.stroke(); // 운전실과 엔진 덮개
  c.fillStyle='#1d2a36';c.beginPath();c.moveTo(9,-16.2);c.lineTo(12.4,-16.2);c.lineTo(14.4,-12.8);c.lineTo(9,-12.8);c.closePath();c.fill();
  bar2(c,-14,-10.4,-8,-17,1.2,P.d);bar2(c,2,-10.4,8,-25,1.2,P.d);                                                                                // 받침대
  for(let i=0;i<2;i++){const oy=-i*2.6;bar2(c,-17,-14.4+oy,13,-27.4+oy,1.1,'#3b4046');                                                          // 레일
    for(let j=0;j<3;j++){const tx=-12+j*8,ty=-16.3+oy-j*3.47;c.save();c.translate(tx,ty-1.1);c.rotate(-.409);c.fillStyle='#8d949b';c.beginPath();c.rect(-3,-.75,5,1.5);c.fill();c.stroke();c.fillStyle='#b3261e';c.beginPath();c.moveTo(2,-.75);c.lineTo(3.8,0);c.lineTo(2,.75);c.closePath();c.fill();c.restore()}}
  c.restore()}
function shipX(c,x,y,k,P,face,o){ // 옆에서 본 군함의 종류별 변형
  c.save();c.translate(x,y);c.scale(k*face,k);c.lineJoin='round';c.lineCap='round';const L=o.len;
  c.fillStyle='rgba(225,242,246,.4)';c.beginPath();c.ellipse(-2,1.6,L+4,2.4,0,0,7);c.fill();c.strokeStyle=OUT;c.lineWidth=.8;
  if(o.sub){c.fillStyle=GR(c,0,-6,0,1,P.l,P.d);c.beginPath();c.moveTo(-L,-1.6);c.quadraticCurveTo(-L*.6,-5.4,0,-5.4);c.quadraticCurveTo(L*.7,-5.4,L,-2.4);c.lineTo(L*.9,.8);c.lineTo(-L*.9,.8);c.closePath();c.fill();c.stroke();
    c.fillStyle=P.c;c.beginPath();c.moveTo(-4,-5.2);c.lineTo(-3,-12);c.lineTo(4.6,-12);c.lineTo(6,-5.2);c.closePath();c.fill();c.stroke();c.lineWidth=.7;sLine(c,0,-12,0,-19);sLine(c,2.6,-12,2.6,-16);bar2(c,9,-6.6,14,-7.6,1,'#7a8078');c.fillStyle=P.trim;c.fillRect(0,-19,3.6,2.2);
    if(o.F){const f=fireC(o.F.now,o.F.uid*397,o.F.per),q=f.p,tx=L+2+q*.8/.8*34;if(q<.8){const qq=q/.8;c.strokeStyle='rgba(235,246,250,'+(.75*(1-qq*.6))+')';c.lineWidth=1.1;sLine(c,L+1,1.7,L+qq*34,1.7);c.fillStyle='#2b2f34';c.beginPath();c.ellipse(L+2+qq*34,1.7,2.2,.7,0,0,7);c.fill()}else boomX(c,L+36,.5,3.2,(q-.8)/.2)}
    c.restore();return}
  const hh=o.hh||5.4;c.fillStyle=GR(c,0,-hh-3,0,2,P.l,P.d);c.beginPath();c.moveTo(-L,-hh);c.lineTo(L+2.4,-hh-.8);c.lineTo(L-4,1);c.lineTo(-L+2,1);c.closePath();c.fill();c.stroke();
  c.strokeStyle=P.trim;c.lineWidth=.9;sLine(c,-L+2.6,-.6,L-3.6,-.6);c.strokeStyle=OUT;c.lineWidth=.8;
  if(o.cv){c.fillStyle=GR(c,0,-hh-3,0,-hh,'#c9b98c','#9a8c62');c.beginPath();c.rect(-L-2,-hh-2.6,2*L+6,2.6);c.fill();c.stroke();c.fillStyle=P.c;c.beginPath();c.rect(L*.2,-hh-11,7,8.4);c.fill();c.stroke();c.fillStyle=P.t;c.beginPath();c.rect(L*.2+1.6,-hh-15.6,3.2,4.6);c.fill();c.stroke();sLine(c,L*.2+3.2,-hh-15.6,L*.2+3.2,-hh-21);
    for(let i=0;i<3;i++){c.save();c.translate(-L*.7+i*8.6,-hh-4.2);c.fillStyle=P.l;c.beginPath();c.rect(-3.2,-.6,6.4,1.2);c.fill();c.stroke();c.beginPath();c.rect(-.7,-2.4,1.4,4);c.fill();c.stroke();c.restore()}c.fillStyle=P.trim;c.fillRect(L*.2+3.2,-hh-21,4,2.4);if(o.F)cvAirX(c,L,hh,P,o.F);c.restore();return}
  const sp=o.sup;c.fillStyle=P.c;c.beginPath();c.rect(-L*.28,-hh-sp*.55,L*.56,sp*.55);c.fill();c.stroke();c.beginPath();c.rect(-L*.1,-hh-sp,L*.2,sp*.45);c.fill();c.stroke();
  if(o.pagoda){c.beginPath();c.rect(-L*.06,-hh-sp-5,L*.12,5);c.fill();c.stroke()}
  c.fillStyle=P.t;for(let i=0;i<o.fun;i++){c.beginPath();c.rect(-L*.26+i*5+ (o.fun>1?0:2),-hh-sp*.55-5.4,3,5.4);c.fill();c.stroke()}
  for(let i=0;i<o.tur.length;i++){const [tx,bl,up]=o.tur[i],d=tx>0?1:-1,X0=tx*L,Y0=-hh-.4*(X0+L)/L-(up||0),f=o.F?fireC(o.F.now+i*o.F.per*600/o.tur.length,o.F.uid*397,o.F.per):{k:0},b2=bl-f.k*1.4;
    if(up){c.fillStyle=P.t;c.strokeStyle=OUT;c.lineWidth=.8;c.beginPath();c.rect(X0-2.1,Y0-.2,4.2,up+.5);c.fill();c.stroke()}   // 높은 포탑을 받치는 포좌
    bar2(c,X0+d*2,Y0-2.1,X0+d*b2,Y0-2.9,o.bw,'#7a8078');c.lineWidth=.8;c.fillStyle=GR(c,0,Y0-3.8,0,Y0,P.l,P.d);c.beginPath();c.moveTo(X0-d*2.7,Y0);c.lineTo(X0-d*2.7,Y0-3.7);c.lineTo(X0+d*1.5,Y0-3.7);c.lineTo(X0+d*3.1,Y0-1.3);c.lineTo(X0+d*3.1,Y0);c.closePath();c.fill();c.stroke();
    if(f.k>0){flashX(c,X0+d*(b2+1.4),Y0-3,o.bw*1.2+.5,f.k);const U=o.F.u,TC=U._tc||(U._tc={});if(TC[i]!==f.c){TC[i]=f.c;puffX(x+face*k*(X0+d*bl),y+k*(Y0-3),2.6,face*d,U)}}}
  c.lineWidth=.7;sLine(c,0,-hh-sp,0,-hh-sp-7-(o.pagoda?5:0));c.fillStyle=P.trim;c.fillRect(0,-hh-sp-7-(o.pagoda?5:0),4.2,2.5);c.restore()}
function planeX(c,x,y,k,ang,P,sh,o){ // 위에서 본 항공기(기수가 +x). span 날개 길이, len 동체 길이
  c.save();c.translate(x,y);c.rotate(ang);c.scale(k,k);const S=o.span/2,Lh=o.len/2,ch=o.chord,fw=o.fw||1.7;
  const wing=(xo,s,cw)=>{c.beginPath();c.moveTo(xo+cw/2,-fw);c.lineTo(xo+cw/2-(o.sweep||0),-s);c.lineTo(xo-cw/2+(o.taper||1),-s);c.lineTo(xo-cw/2,-fw);c.lineTo(xo-cw/2,fw);c.lineTo(xo-cw/2+(o.taper||1),s);c.lineTo(xo+cw/2-(o.sweep||0),s);c.lineTo(xo+cw/2,fw);c.closePath()};
  const gull=()=>{c.beginPath();c.moveTo(4,-fw);c.lineTo(1.6,-S*.42);c.lineTo(4.4,-S);c.lineTo(.6,-S);c.lineTo(-3,-S*.42);c.lineTo(-1.6,-fw);c.lineTo(-1.6,fw);c.lineTo(-3,S*.42);c.lineTo(.6,S);c.lineTo(4.4,S);c.lineTo(1.6,S*.42);c.lineTo(4,fw);c.closePath()};
  const body=()=>{c.beginPath();c.moveTo(Lh,0);c.quadraticCurveTo(Lh-1,-fw,Lh-4,-fw);c.lineTo(-Lh+3,-fw*.55);c.lineTo(-Lh,0);c.lineTo(-Lh+3,fw*.55);c.lineTo(Lh-4,fw);c.quadraticCurveTo(Lh-1,fw,Lh,0);c.closePath()};
  const tail=()=>{c.beginPath();c.rect(-Lh,-S*.3,ch*.42,S*.6);};
  const all=f=>{if(o.gull){gull();f()}else{wing(o.wx||1.5,S,ch);f()}if(o.bi){wing((o.wx||1.5)+2.4,S*.92,ch*.86);f()}tail();f();body();f()};
  if(sh){c.fillStyle='rgba(0,0,0,.26)';all(()=>c.fill());c.restore();return}
  c.strokeStyle=OUT;c.lineWidth=.7;c.lineJoin='round';c.fillStyle=GR(c,0,-S,0,S,P.l,P.c,P.d);all(()=>{c.fill();c.stroke()});
  for(let i=0;i<(o.eng||0);i++)for(const d of[-1,1]){const ey=d*S*(.26+i*.24);c.fillStyle=P.d;c.beginPath();c.rect((o.wx||1.5)+ch*.1,ey-1.3,ch*.62+2,2.6);c.fill();c.stroke();c.strokeStyle='rgba(240,240,240,.7)';sLine(c,(o.wx||1.5)+ch*.72+2.4,ey-3.4,(o.wx||1.5)+ch*.72+2.4,ey+3.4);c.strokeStyle=OUT}
  if(!o.eng){c.strokeStyle='rgba(240,240,240,.7)';sLine(c,Lh+.4,-3.6,Lh+.4,3.6);c.strokeStyle=OUT}
  if(o.twintail)for(const d of[-1,1]){c.fillStyle=P.d;c.beginPath();c.rect(-Lh-.6,d*S*.3-1,ch*.5,2);c.fill();c.stroke()}
  c.fillStyle='#1d2a36';c.beginPath();c.ellipse(Lh*.3,0,o.can||2.4,fw*.6,0,0,7);c.fill();if(o.bomb){c.fillStyle='#2b2f34';c.beginPath();c.ellipse(-1,0,3.4,1.1,0,0,7);c.fill()}
  c.fillStyle=P.trim;c.fillRect((o.wx||1.5)-1,-S+.6,1.9,2.6);c.fillRect((o.wx||1.5)-1,S-3.2,1.9,2.6);c.restore()}
// 병종별 대열. (cx, fy): 앞줄 발밑 가운데. F가 있으면 전투 자세(F={now,uid,u,per,…})
function drawKindX(c,id,cx,fy,k,P,side,t,mv,face,F){let si=0;
  const fo=o=>{if(!F)return o;const g=(o&&o.gun)||'rifle',i=si++;return g==='shovel'||g==='none'||g==='sabre'||g==='lance'?o:aimOpt(F.now,F.uid,i,F.per||1.6,o,F)};
  const T=(x,y,kk,o,ph)=>trooperX(c,cx+x*k*face,fy+y*k,k*kk,P,side,t+(ph||0),mv,face,fo(o)),Cr=(x,y,kk,o)=>crouchX(c,cx+x*k*face,fy+y*k,k*kk,P,side,face,fo(o));
  const sw=(i,o)=>F?Object.assign(o,{swing:((F.now+F.uid*397+i*470)%1150)/1150}):o,SH=(sc,o)=>{o.F=F;shipX(c,cx,fy-3*k,k*sc,P,face,o)},X=x=>cx+x*k*face,Y=y=>fy+y*k;
  const civ={l:'#b9a488',c:'#8d7860',d:'#5f4f3e',t:'#4a4136',hat:'#5b4d3e',hatL:'#8a7862',trim:P.trim,em:P.em,em2:P.em2};
  switch(id){
   case 'native':nativeSquad(c,cx,fy,k,F?F.now/1000:t/6,mv,face,!!F,P.trim,1);break;
   case 'militia':trooperX(c,X(-8),fy-2*k,k*.9,civ,side,t,mv,face,fo({hat:'flat',nopack:1,gun:'carbine'}));trooperX(c,X(3),fy+1*k,k*.95,civ,side,t+2,mv,face,fo({hat:'flat',nopack:1}));trooperX(c,X(13),fy-3*k,k*.88,P,side,t+3,mv,face,fo({hat:'side',nopack:1}));break;
   case 'mountain':{c.save();c.translate(cx,fy);c.scale(k,k);c.strokeStyle=OUT;c.lineWidth=.8;c.fillStyle=GR(c,-20,0,16,0,'#b8bcc0','#7d848a');c.beginPath();c.moveTo(-24,2);c.lineTo(-13,-20);c.lineTo(-6,-9);c.lineTo(1,-15);c.lineTo(11,2);c.closePath();c.fill();c.stroke();c.fillStyle='#f2f4f5';c.beginPath();c.moveTo(-16.4,-13.4);c.lineTo(-13,-20);c.lineTo(-9.6,-14.4);c.lineTo(-12.6,-12);c.closePath();c.fill();c.stroke();c.restore();
     T(-2,-3,.9,{hat:'mtn',gun:'carbine'});T(9,1,.95,{hat:'mtn',gun:'carbine'},2);T(19,-2,.9,{hat:'mtn',gun:F?'carbine':'shovel'},3);break}
   case 'light':for(let i=0;i<4;i++)T(-18+i*12,(i%2?-3:1),.9,{hat:'beret',gun:'carbine',nopack:1},i*1.9);break;
   case 'ss':{const B=Object.assign({},P,SSP),S=(x,y,kk,ph)=>trooperX(c,cx+x*k*face,fy+y*k,k*kk,B,side,t+(ph||0),mv,face,fo({hat:'visor',nopack:1,ss:1,band:'#b3261e'}));S(-11,-5,.88,0);S(0,-6,.88,1.7);S(-5,1,.96,1);S(7,0,.96,3.1);break}
   case 'commando':{const B=Object.assign({},P,CMP);for(let i=0;i<3;i++)trooperX(c,cx+(-11+i*11)*k*face,fy+(i===1?1:-3)*k,k*.94,B,side,t+i*1.9,mv,face,fo({hat:'beret',gun:'smg',nopack:1}));break}
   case 'homeguard':trooperX(c,X(-10),fy-3*k,k*.9,civ,side,t,mv,face,fo({hat:'flat',nopack:1,band:'#e9e3cc'}));trooperX(c,X(1),fy+1*k,k*.95,civ,side,t+2,mv,face,fo({hat:'tin',nopack:1,gun:'carbine',band:'#e9e3cc'}));trooperX(c,X(12),fy-2*k,k*.9,civ,side,t+3,mv,face,fo({hat:'flat',nopack:1,gun:F?'carbine':'shovel',band:'#e9e3cc'}));break;
   case 'panther':panzerX(c,cx,fy,k*1.1,Object.assign({},P,PNP),mv,t,face,{wn:8,bl:37,bw:2.2,brake:1,cmd:0,slope:1});break;
   case 't34':{const B=Object.assign({},P,T34P);panzerX(c,cx-13*k*face,fy-7*k,k*.6,B,mv,t+1,face,{wn:5,bl:25,bw:1.9,cmd:0,slope:1});panzerX(c,cx+15*k*face,fy-6*k,k*.6,B,mv,t+2,face,{wn:5,bl:25,bw:1.9,cmd:0,slope:1});panzerX(c,cx,fy+1*k,k*.68,B,mv,t,face,{wn:5,bl:25,bw:1.9,cmd:0,slope:1});break}
   case 'katyusha':T(-22,-2,.88,{gun:'none'});katyX(c,cx+3*k*face,fy,k,P,face);break;
   case 'rifle':for(let i=0;i<4;i++)T(-13.5+i*9,-6.5,.84,null,i*1.7);for(let i=0;i<3;i++)T(-9+i*9,0,.93,null,i*2.1+1);break;
   case 'assault':T(-14,-4,.9,{gun:'smg',nopack:1});T(-2,1,.98,{gun:'smg',nopack:1},2);T(11,-3,.92,{gun:'smg',nopack:1},3);T(21,2,.95,{gun:'smg',nopack:1},1);break;
   case 'mg':if(F){ // 중기관총: 사수가 잡고 길게 끊어 쏘고, 부사수가 탄띠를 먹인다
       const tt=F.now+F.uid*397,on=tt%2300<1750,fl=on?.6+.4*Math.sin(tt/17):0,sh=on?Math.sin(tt/23)*.55:0;
       T(-28,-4,.84,null);Cr(-13+sh*.4,0,.95,{gun:'none',aim:0});mgX(c,X(1+sh),fy,k*.95,face);
       if(on){flashX(c,X(18.6+sh),Y(-10),1.5*k,fl);c.strokeStyle='rgba(255,236,160,.85)';c.lineWidth=1.1*k;c.lineCap='round';for(let j=0;j<2;j++){const d=((tt/150+j*.5)%1)*34;sLine(c,X(21+d),Y(-10.2),X(26+d),Y(-10.3))}
         c.fillStyle='#d9b45a';for(let j=0;j<3;j++){const q=(tt/210+j/3)%1;c.fillRect(X(-3-q*8)-k*.6,Y(-11-22*q*(1-q)+q*9),1.4*k,.9*k)}}
       c.strokeStyle=OUT;c.lineWidth=2*k;c.beginPath();c.moveTo(X(-9.6),Y(-3.8));c.quadraticCurveTo(X(-8),Y(-9.4),X(-3.4),Y(-8.8));c.stroke();c.strokeStyle='#c9a24a';c.lineWidth=1.1*k;c.setLineDash([1.2*k,.7*k]);c.stroke();c.setLineDash([]);
       Cr(-1,5,.9,{gun:'none',aim:0,nopack:1})}
     else{Cr(-13,0,.95,{gun:'none'});mgX(c,cx+1*k*face,fy,k*.95,face);Cr(16,1,.95,{gun:'none',nopack:1});T(-24,-4,.84,null)}break;
   case 'engineer':{c.save();c.translate(cx,fy);c.scale(k,k);c.strokeStyle=OUT;c.lineWidth=.7;for(let i=0;i<5;i++){c.fillStyle=GR(c,0,-4,0,1,'#c9b98c','#8f7f56');c.beginPath();c.ellipse(-18+i*9,1+(i%2),5,2.3,0,0,7);c.fill();c.stroke()}c.restore();
     T(-11,-4,.92,F?{nopack:1}:{gun:'shovel',nopack:1});T(1,-5,.9,F?{hat:'side',nopack:1,gun:'carbine'}:{gun:'shovel',hat:'side',nopack:1},2);T(13,-3,.92,null,1);c.save();c.translate(cx,fy);c.scale(k,k);c.strokeStyle=OUT;c.lineWidth=.7;for(let i=0;i<4;i++){c.fillStyle=GR(c,0,-2,0,3,'#d2c296','#96865c');c.beginPath();c.ellipse(-14+i*9.4,3,5,2.3,0,0,7);c.fill();c.stroke()}c.restore();break}
   case 'at':if(F){T(-33,-4,.84,null);Cr(-21,2,.9,{gun:'none'});Cr(-4,0,.98,{gun:'atr',fr:2.3})}else{Cr(-12,0,.98,{gun:'atr'});Cr(14,-1,.9,{gun:'none'});T(-24,-4,.84,null)}break;
   case 'mortar':Cr(-14,0,.95,{gun:'none'});mortarX(c,cx+2*k*face,fy,k*1.05,face);T(15,-1,.92,{gun:'none'});break;
   case 'howitzer':T(-17,-3,.88,{gun:'none'});fieldGunX(c,cx+3*k*face,fy,k*1.05,P,face,{bx:11,by:-19,bw:7.6,shield:0,wr:7.2,band:1});Cr(18,1,.9,{gun:'none'});break;
   case 'lightgun':T(-16,-4,.86,{gun:'none'});fieldGunX(c,cx+2*k*face,fy,k*.85,P,face,{bx:19,by:-12.4,bw:2,shield:.8,wr:5});break;
   case 'field':T(-24,-4,.86,{gun:'none'});T(-15,2,.92,{gun:'none'},2);fieldGunX(c,cx+3*k*face,fy,k*1.2,P,face,{bx:29,by:-17,bw:3.2,brake:1,trail:2,wr:6.8});break;
   case 'aa':T(-17,-2,.9,{gun:'none'});aaX(c,cx+4*k*face,fy,k*1.05,P,face);break;
   case 'acar':acarX(c,cx,fy,k*.95,P,mv,t,face);break;
   case 'ltank':panzerX(c,cx,fy,k*.78,P,mv,t,face,{wn:4,bl:21,bw:1.4,cmd:0});break;
   case 'mtank':panzerX(c,cx,fy,k*.98,P,mv,t,face,{wn:5,bl:28,bw:2});break;
   case 'htank':panzerX(c,cx,fy,k*1.22,P,mv,t,face,{wn:7,bl:35,bw:3.2,brake:1,skirt:1,box:1});break;
   case 'lcav':riderX(c,X(-9),fy-5*k,k*.84,P,side,t+2,mv,face,'#8a8a86',sw(0,{gun:'sabre',hat:'side',nopack:1}));riderX(c,X(8),fy+1*k,k*.92,P,side,t,mv,face,null,sw(1,{gun:'sabre',hat:'side',nopack:1}));break;
   case 'shock':riderX(c,X(-10),fy-5*k,k*.86,P,side,t+2,mv,face,'#3a302a',sw(0,{gun:'lance',hat:'czapka',nopack:1}));riderX(c,X(8),fy+1*k,k*.96,P,side,t,mv,face,'#4a3626',sw(1,{gun:'lance',hat:'czapka',nopack:1}));break;
   case 'dragoon':riderX(c,X(-9),fy-3*k,k*.9,P,side,t,mv,face,null,fo({gun:'carbine'}));T(13,1,.95,null,2);T(22,-3,.88,null,3);break;
   case 'sub':SH(.8,{sub:1,len:21});break;
   case 'dd':SH(.72,{len:20,hh:4.4,sup:7,fun:2,bw:1,tur:[[.7,6],[-.72,5.4]]});break;
   case 'ca':SH(.82,{len:24,hh:5.4,sup:10,fun:2,bw:1.4,tur:[[.76,7.4],[.52,7,3.6],[-.72,7]]});break;
   case 'bb':SH(.95,{len:27,hh:6.6,sup:13,fun:1,bw:2,pagoda:1,tur:[[.8,9.6],[.55,9,3.8],[-.56,9,3.8],[-.82,9.6]]});break;
   case 'cv':SH(.95,{len:29,hh:6,cv:1});break}}
const PLANEX={recon:{span:24,len:17,chord:4.4,bi:1,fw:1.4,can:2},fighter:{span:22,len:19,chord:5.4,sweep:1.6,taper:1.6,fw:1.7},dive:{span:26,len:21,gull:1,chord:5,fw:1.8,bomb:1,can:3.4},luft:{span:25,len:22,chord:5.2,sweep:2.4,taper:2.6,fw:1.6,can:2.8,bomb:1},strat:{span:40,len:27,chord:6.4,eng:2,twintail:1,taper:2,fw:2.2,can:2,wx:2}};
// 도시: 비스듬히 내려다본 건물 무리. L 레벨(1~5), facs 시설 목록
function cityX(c,x,y,k,L,seed,facs,now){facs=facs||[];const rnd=i=>{const v=Math.sin(seed*12.9898+i*78.233)*43758.5453;return v-Math.floor(v)};
  c.save();c.translate(x,y);c.scale(k,k);c.lineJoin='round';c.strokeStyle=OUT;c.lineWidth=.6;const RX=9+L*5.4,RY=3.4+L*1.7;
  c.fillStyle='rgba(0,0,0,.28)';c.beginPath();c.ellipse(2,2,RX+4,RY+2.4,0,0,7);c.fill();c.fillStyle='rgba(150,140,120,.55)';c.beginPath();c.ellipse(0,0,RX+2,RY+1.4,0,0,7);c.fill();
  if(facs.includes('airfield')){c.fillStyle='#6f7376';c.beginPath();c.moveTo(RX-2,-RY-4);c.lineTo(RX+22,-RY-10);c.lineTo(RX+24,-RY-7);c.lineTo(RX,-RY-1);c.closePath();c.fill();c.stroke();c.strokeStyle='#ece8da';c.setLineDash([2.4,2]);sLine(c,RX+1,-RY-3,RX+22,-RY-8.4);c.setLineDash([]);c.strokeStyle=OUT;c.fillStyle=GR(c,0,-RY-16,0,-RY-8,'#9aa6a0','#5f6a64');c.beginPath();c.arc(RX+6,-RY-9,5,Math.PI,0);c.closePath();c.fill();c.stroke()}
  const wall=(a0,a1)=>{c.strokeStyle=OUT;c.lineWidth=3.4;c.beginPath();c.ellipse(0,0,RX+1,RY+.8,0,a0,a1);c.stroke();c.strokeStyle='#a9a08a';c.lineWidth=2.2;c.stroke();c.strokeStyle=OUT;c.lineWidth=.6};
  const fort=facs.includes('fort');if(fort||L>=4)wall(Math.PI,2*Math.PI);
  const bld=(bx,by,w,h,d,kind,ci)=>{const walls=[['#e4d9bf','#b3a688'],['#d6c9a8','#a39678'],['#cfd2cf','#9a9e9c'],['#e0c9a6','#ac9670']][ci%4],roofs=[['#b4563f','#7d3a2b'],['#6b7480','#474e57'],['#a8674a','#70432f']][ci%3];
    c.fillStyle=walls[1];c.beginPath();c.moveTo(bx+w/2,by);c.lineTo(bx+w/2+d,by-d*.55);c.lineTo(bx+w/2+d,by-d*.55-h);c.lineTo(bx+w/2,by-h);c.closePath();c.fill();c.stroke();
    c.fillStyle=GR(c,bx-w/2,0,bx+w/2,0,walls[0],walls[0],walls[1]);c.beginPath();c.rect(bx-w/2,by-h,w,h);c.fill();c.stroke();
    if(kind==='flat'){c.fillStyle='#8e8a80';c.beginPath();c.moveTo(bx-w/2,by-h);c.lineTo(bx-w/2+d,by-h-d*.55);c.lineTo(bx+w/2+d,by-h-d*.55);c.lineTo(bx+w/2,by-h);c.closePath();c.fill();c.stroke()}
    else{const rh=w*.42;c.fillStyle=roofs[1];c.beginPath();c.moveTo(bx,by-h-rh);c.lineTo(bx+d,by-h-rh-d*.55);c.lineTo(bx+w/2+d,by-h-d*.55);c.lineTo(bx+w/2,by-h);c.closePath();c.fill();c.stroke();
      c.fillStyle=roofs[0];c.beginPath();c.moveTo(bx-w/2-.5,by-h);c.lineTo(bx,by-h-rh);c.lineTo(bx+w/2+.5,by-h);c.closePath();c.fill();c.stroke()}
    c.fillStyle=ci%5===0?'#f3d47c':'#2c3238';const rows=Math.max(1,Math.floor(h/3.2)),cols=Math.max(1,Math.floor(w/2.6));for(let r=0;r<rows;r++)for(let q=0;q<cols;q++)c.fillRect(bx-w/2+1+q*(w-2)/cols+.3,by-h+1.2+r*3.1,1.1,1.5)};
  const chim=(bx,by,h)=>{c.fillStyle=GR(c,bx-1,0,bx+1,0,'#9a6f5a','#5f4336');c.beginPath();c.rect(bx-1,by-h,2,h);c.fill();c.stroke();const t=(now||0)/1100+seed;for(let i=0;i<3;i++){const ph=(t+i*.33)%1;c.fillStyle='rgba(232,230,224,'+(.5*(1-ph))+')';c.beginPath();c.arc(bx+ph*6,by-h-1-ph*8,1.2+ph*2.6,0,7);c.fill()}};
  const N=[0,3,6,10,15,22][L],B=[];for(let i=0;i<N;i++){const a=rnd(i)*6.283,r=Math.sqrt(rnd(i+40))*(i?1:0);B.push({x:Math.cos(a)*r*(RX-4),y:Math.sin(a)*r*(RY-1.2),i})}
  if(L>=2)B.push({x:-1,y:-1,i:90,ch:1});if(L>=4)for(let i=0;i<L-2;i++)B.push({x:(rnd(i+70)-.5)*RX*.9,y:(rnd(i+80)-.5)*RY*.8,i:100+i,tw:1});
  if(facs.includes('factory')||facs.includes('arms'))B.push({x:RX*.62,y:RY*.25,i:200,fa:1});if(facs.includes('academy'))B.push({x:-RX*.5,y:RY*.5,i:210,ac:1});if(facs.includes('lab'))B.push({x:RX*.1,y:-RY*.75,i:220,lab:1});if(facs.includes('market'))B.push({x:-RX*.12,y:RY*.82,i:230,mk:1});
  B.sort((a,b)=>a.y-b.y);
  for(const b of B){
    if(b.ch){bld(b.x,b.y,3.2,6.4,1.6,'gable',1);c.fillStyle='#e9e1cc';c.beginPath();c.rect(b.x-3.4,b.y-11,2.2,11);c.fill();c.stroke();c.fillStyle='#55606c';c.beginPath();c.moveTo(b.x-3.8,b.y-11);c.lineTo(b.x-2.3,b.y-16.4);c.lineTo(b.x-.8,b.y-11);c.closePath();c.fill();c.stroke()}
    else if(b.tw)bld(b.x,b.y,3.6+rnd(b.i)*1.4,8+rnd(b.i+1)*5+L*1.2,1.8,'flat',b.i);
    else if(b.fa){bld(b.x,b.y,9,3.6,3,'flat',2);for(let q=0;q<3;q++){c.fillStyle='#59626c';c.beginPath();c.moveTo(b.x-4.5+q*3,b.y-3.6);c.lineTo(b.x-4.5+q*3,b.y-6);c.lineTo(b.x-1.5+q*3,b.y-3.6);c.closePath();c.fill();c.stroke()}chim(b.x+6,b.y-1.6,11);if(facs.includes('factory')&&facs.includes('arms'))chim(b.x+8.6,b.y-2.4,8.6)}
    else if(b.ac){bld(b.x,b.y,8,4.2,2,'gable',0);c.fillStyle='#f4efe0';for(let q=0;q<4;q++)c.fillRect(b.x-3.4+q*2,b.y-4,.8,3.8);sLine(c,b.x,b.y-7.6,b.x,b.y-13);c.fillStyle='#b8322a';c.beginPath();c.moveTo(b.x,b.y-13);c.lineTo(b.x+4,b.y-12);c.lineTo(b.x,b.y-11);c.closePath();c.fill();c.stroke()}
    else if(b.lab){bld(b.x,b.y,6,3.4,2,'flat',2);c.fillStyle=GR(c,b.x-3,0,b.x+3,0,'#c5d2da','#7f909b');c.beginPath();c.arc(b.x+.6,b.y-4.2,2.8,Math.PI,0);c.closePath();c.fill();c.stroke();sLine(c,b.x+4,b.y-4.4,b.x+4,b.y-10)}
    else if(b.mk){for(let q=0;q<3;q++){c.fillStyle=['#b5483b','#3f7a5a','#c9a03d'][q];c.beginPath();c.moveTo(b.x-5.6+q*3.8,b.y-2);c.lineTo(b.x-4.8+q*3.8,b.y-4.2);c.lineTo(b.x-2.2+q*3.8,b.y-4.2);c.lineTo(b.x-1.6+q*3.8,b.y-2);c.closePath();c.fill();c.stroke();c.fillStyle='#d9cfb6';c.fillRect(b.x-5+q*3.8,b.y-2,2.8,1.8)}}
    else bld(b.x,b.y,3+rnd(b.i+5)*1.8,2.6+rnd(b.i+9)*1.6+(L>3?1.4:0),1.5,'gable',b.i)}
  if(fort||L>=4){wall(0,Math.PI);if(fort)for(const a of[.5,2.64]){const tx=Math.cos(a)*(RX+1),ty=Math.sin(a)*(RY+.8);c.fillStyle=GR(c,tx-2,0,tx+2,0,'#c0b79f','#8a826c');c.beginPath();c.rect(tx-2,ty-4.6,4,5);c.fill();c.stroke();bar2(c,tx,ty-3.4,tx+(a<1.5?5:-5),ty-4.4,.9,'#3b4046')}}
  if(facs.includes('port')){c.fillStyle='rgba(96,160,186,.7)';c.beginPath();c.ellipse(-RX-5,RY+1.6,8.6,3.2,0,0,7);c.fill();c.fillStyle='#9a8c70';c.beginPath();c.rect(-RX-9,RY-.4,9,1.6);c.fill();c.stroke();bar2(c,-RX-2,RY-.4,-RX-2,RY-10,.9,'#55606c');bar2(c,-RX-2,RY-10,-RX-8.4,RY-7.6,.8,'#55606c');sLine(c,-RX-7.8,RY-7.6,-RX-7.8,RY-4);
    c.fillStyle=GR(c,0,RY+1,0,RY+4,'#8794a6','#4b5563');c.beginPath();c.moveTo(-RX-11,RY+1.6);c.lineTo(-RX-2,RY+1.4);c.lineTo(-RX-3.6,RY+3.8);c.lineTo(-RX-9.6,RY+3.8);c.closePath();c.fill();c.stroke()}
  c.restore()}

/* ───── 전투 모션: 반동, 포구 화염, 연기 ───── */
// 병종별 포구 위치(대열 가운데·발밑 기준, 오른쪽을 볼 때)와 화염 크기, 발사 간격(초)
const MUZ={native:[[27,-22,1],[27,-22,1],1.4],militia:[[14,-18,1],[9,-22,1],1.1],mountain:[[14,-18,1],[22,-20,1],1.1],light:[[20,-17,1],[9,-21,1],.9],rifle:[[15,-18,1],[19,-23,1],[10,-26,1],.9],assault:[[25,-15,1.1],[14,-20,1.1],[3,-17,1.1],.35],mg:[[19,-10,1.5],.16],engineer:[[18,-18,1],1.4],at:[[12,-22,2],2.2],
 mortar:[[10,-21,2],2.4],howitzer:[[15,-21,3.4],3],lightgun:[[19,-11,2.4],2],field:[[38,-21,3.8],2.8],aa:[[15,-36,2],[18,-35,2],.5],acar:[[15,-21,1.3],.1],ltank:[[17,-17,2.2],1.8],mtank:[[28,-22,3],2.2],panther:[[41,-26,3.4],2.4],t34:[[17,-15,2.2],[4,-21,2],[25,-20,2],1.2],htank:[[43,-27,4],2.8],
 lcav:[],shock:[],dragoon:[[20,-22,1],[26,-24,1],1.1],sub:[[12,-6,1.4],2.6],dd:[[15,-9,1.8],1.6],ca:[[21,-11,2.4],[17,-13,2.4],2],bb:[[32,-13,3.6],[27,-16,3.6],2.6],cv:[[20,-14,1.6],1.2]};
const BUR={acar:[1.2,.45]};
function fireState(u,now){const M=MUZ[u.kd];if(!M||!M.length)return {kick:0,idx:-1};const per=M[M.length-1]*1000,n=M.length-1,tt=now+u.id*397,B=BUR[u.kd];if(B&&tt%((B[0]+B[1])*1000)>B[0]*1000)return {kick:0,idx:-1};const cyc=Math.floor(tt/per),ph=(tt%per)/per,w=Math.min(.6,140/per);return {kick:ph<w?1-ph/w:0,idx:cyc%n,ph,cyc}}
function flashX(c,x,y,r,a){c.save();c.translate(x,y);c.globalAlpha=a;const g=c.createRadialGradient(0,0,0,0,0,r*2.4);g.addColorStop(0,'rgba(255,252,225,1)');g.addColorStop(.35,'rgba(255,205,90,.9)');g.addColorStop(1,'rgba(255,120,30,0)');c.fillStyle=g;c.beginPath();c.arc(0,0,r*2.4,0,7);c.fill();
  c.fillStyle='rgba(255,246,200,.95)';c.beginPath();for(let i=0;i<8;i++){const an=i*Math.PI/4,rr=i%2?r*.5:r*1.7;c.lineTo(Math.cos(an)*rr,Math.sin(an)*rr)}c.closePath();c.fill();c.restore()}
function drawFire(c,u,cx,fy,k,face,now,st){const M=MUZ[u.kd];if(!M||st.idx<0)return;const m=M[st.idx],x=cx+m[0]*k*face,y=fy+m[1]*k;
  if(st.kick>0)flashX(c,x,y,m[2]*k*1.6,st.kick);
  if(u._cyc!==st.cyc){u._cyc=st.cyc;if(m[2]>=2)puffX(x,y,m[2],face,u)}}

/* ───── 전투 자세: 조준 사격, 장전→귀 막기→발사, 칼 휘두르기, 함포, 함재기, 폭탄 투하 ───── */
const FK={ss:{per:1.5},homeguard:{per:2.1},commando:{per:.13,burst:[.7,.6],fr:.9},native:{per:2.2},militia:{per:1.9},mountain:{per:1.7},light:{per:1.4},rifle:{per:1.6},assault:{per:.13,burst:[.7,.6],fr:.9},engineer:{per:1.9},at:{per:3},mg:{per:1.7},dragoon:{per:1.6},sub:{per:3.6},dd:{per:1.8},ca:{per:2.4},bb:{per:3.2},cv:{per:6.5}};
const ART={mortar:2.8,howitzer:3.6,lightgun:2.4,field:3.2,aa:2.6},MECHX={acar:1,ltank:1,mtank:1,htank:1,panther:1,t34:1};
function fireC(now,seed,per,burst){const tt=now+seed,PP=per*1000,p=(tt%PP)/PP,cy=Math.floor(tt/PP);if(burst&&tt%((burst[0]+burst[1])*1000)>burst[0]*1000)return {k:0,c:cy,p};const w=burst?.6:Math.min(.5,150/PP);return {k:p<w?1-p/w:0,c:cy,p}}
function aimOpt(now,uid,i,per,o,F){const B=F&&F.burst,f=fireC(now,uid*397+i*613,per,B),g=(o&&o.gun)||'rifle',ts=f.p*per,bolt=!B&&(g==='rifle'||g==='carbine')&&ts>.22&&ts<.72?(ts-.22)/.5:0; // 쏜 뒤 노리쇠를 당겼다 민다
  return Object.assign({},o,{aim:f.k,flash:f.k,bolt,lean:.07-.11*f.k+Math.sin(now/900+uid+i*2)*.012,fr:(o&&o.fr)||(F&&F.fr)})}
function puffX(x,y,m,dir,u){if(fx.length<480)fx.push({k:'s',x:(x-view.x)/view.s,y:(y-view.y)/view.s,t:0,life:1.6+m*.4,vx:3*dir,vy:-2});if(u)shellX(u,x,y,m)}
// 포탄: 포구에서 나와 포물선으로 날아가 떨어진 자리에서 터진다
function shellX(u,x,y,m){if(!u.eng||fx.length>=480||typeof speed!=='undefined'&&speed<=0)return;const wx=(x-view.x)/view.s,wy=(y-view.y)/view.s,j=()=>(Math.random()-.5)*9,x2=u.ex+j(),y2=u.ey+j(),d=Math.hypot(x2-wx,y2-wy);
  fx.push({k:'p',x:wx,y:wy,x2,y2,t:0,life:Math.min(1.5,Math.max(.45,d/45)),h:d*(u.kd==='mortar'||u.kd==='howitzer'?.5:.16),m:Math.min(2,m/2.4)})}
function boomX(c,x,y,r,t){if(t<.35)flashX(c,x,y,r*.8,1-t/.35);c.save();c.globalAlpha=.62*(1-t);c.fillStyle='#4a4038';c.beginPath();c.arc(x,y-r*t*1.3,r*(.6+t*1.2),0,7);c.fill();c.strokeStyle='rgba(255,244,220,.9)';c.lineWidth=Math.max(.5,r*.14);c.beginPath();c.ellipse(x,y,r*(1+t*2.2),r*(.45+t*1),0,0,7);c.stroke();c.restore()}
// 포병: 상자에서 포탄을 집어 → 포구로 들고 가 → 밀어 넣고 → 비켜서 몸을 낮추고 귀를 막고 → 발사. 자세 사이는 부드럽게 이어진다
const SM=t=>{t=t<0?0:t>1?1:t;return t*t*(3-2*t)};
function kfX(K,ph){let i=0;while(i<K.length-2&&ph>=K[i+1][0])i++;const a=K[i],b=K[i+1],t=SM((ph-a[0])/(b[0]-a[0]));return a.slice(1).map((v,j)=>Array.isArray(v)?v.map((q,n)=>q+(b[j+1][n]-q)*t):v+(b[j+1]-v)*t)}
function artX(c,u,id,cx,fy,k,P,side,now,face){const per=ART[id]*1000,tt=now+u.id*397,ph=(tt%per)/per,cyc=Math.floor(tt/per),aa=id==='aa',shots=aa?[.6,.65,.7,.75,.8]:[.6],X=x=>cx+x*k*face;
  let dt=-1,si=-1;shots.forEach((q,i)=>{if(ph>=q){dt=(ph-q)*per;si=i}});
  const rc=dt<0?0:(dt<40?dt/40:Math.exp(-(dt-40)/(aa?60:240)))*(aa?.9:3.6)*k,fl=dt>=0&&dt<130?1-dt/130:0;
  const G={mortar:{kk:.92,hy:-28.5,rot:1.25,duck:1,lx:19,crew:[[-14,0,.95,1]],mz:[9.4,-20.4,2]},
    howitzer:{g:[3,1.05,{bx:11,by:-19,bw:7.6,shield:0,wr:7.2,band:1}],crew:[[-17,-3,.88]],kk:.9,hy:-21,rot:.5,mz:[15.4,-21.4,4.2]},
    lightgun:{g:[2,.85,{bx:19,by:-12.4,bw:2,shield:.8,wr:5}],crew:[[-17,-3,.86]],kk:.86,hy:-11.6,rot:.15,mz:[18.4,-10.6,2.4]},
    field:{g:[3,1.2,{bx:29,by:-17,bw:3.2,brake:1,trail:2,wr:6.8}],crew:[[-28,-4,.86]],kk:.92,hy:-21.4,rot:.3,mz:[39.8,-20.6,3.8]},
    aa:{g:[4,1.05],crew:[[-17,-2,.9]],kk:.9,hy:-32,rot:.95,mz:si%2?[17.4,-33.8,2]:[14,-34.8,2]}}[id];
  const I=[-6.2,-13,4.9,-13.8],C=[5.4,-16.6,8.6,-17],E=[-3.9,-26.6,4.5,-26.6],hy=G.hy,M=[5.8,hy+.5,8.8,hy],PU=[8.4,hy+.5,11,hy],BK=[3.5,-17,6.5,-17.4],CRT=[6.2,-8.4,8.8,-8.6],dk=G.duck||.3,e1=aa?.86:.8,tc=e1+.12;
  const K=[[0,C,.08,0,0],[.26,C,.08,0,1],[.34,M,.03,0,1],[.385,PU,.12,0,1],[.44,BK,0,0,1],[.54,E,.12,dk,0],[e1,E,.12,dk,0],[e1+.06,I,0,0,0],[tc,CRT,.55,.3,0],[1,C,.08,0,0]];
  const Kc=[[0,I,0,0],[.46,I,0,0],[.54,E,.1,.25],[e1,E,.1,.25],[e1+.07,I,0,0],[1,I,0,0]],cw=kfX(Kc,ph);
  const man=(x,y,kk,o,mv,f)=>{if(o.cr>.02)crouchX(c,X(x),fy+y*k,k*kk,P,side,f,o);else trooperX(c,X(x),fy+y*k,k*kk,P,side,now/110,!!mv,f,o)};
  for(const m of G.crew)man(m[0],m[1],m[2],{gun:'none',hands:cw[0],lean:cw[1],cr:m[3]||cw[2]},false,face);
  if(id==='mortar')mortarX(c,X(2),fy,k*1.05,face);else if(aa)aaX(c,X(G.g[0])-face*rc,fy,k*G.g[1],P,face);else fieldGunX(c,X(G.g[0])-face*rc,fy,k*G.g[1],P,face,G.g[2]);
  // 장전수와 탄약 상자
  const L=kfX(K,ph),mx0=aa?15.7:G.mz[0],fx0=G.lx!=null,lx=fx0?G.lx:mx0+9.2*G.kk,rx=fx0?lx:lx+4,ry=fx0?-1:8,x=rx+(lx-rx)*L[3],y=ry+(1-ry)*(fx0?0:L[3]),bx=X(rx-7.6*G.kk),by=fy+(ry+(fx0?4:1.5))*k;
  c.save();c.translate(bx,by);c.scale(k,k);c.strokeStyle=OUT;c.lineWidth=.7;c.fillStyle='#6d6a45';c.beginPath();c.rect(-3.6,-3.6,7.2,3.6);c.fill();c.stroke();c.fillStyle='#c9a24a';for(let i=0;i<3;i++){c.beginPath();c.arc(-2+i*2,-3.9,.9,Math.PI,0);c.fill();c.stroke()}c.restore();
  man(x,y,G.kk,{gun:'none',nopack:1,hands:L[0],lean:L[1],cr:L[2],shell:ph<.385||ph>tc+.02,rot:ph<.385?G.rot*SM((ph-.26)/.08):0},!fx0&&(ph<.26||(ph>.44&&ph<.54)),-face);
  if(si>=0){const mxx=X(G.mz[0])-face*rc,my=fy+G.mz[1]*k;if(fl>0)flashX(c,mxx,my,G.mz[2]*k*1.6,fl);const key=cyc*8+si;if(u._cyc!==key){u._cyc=key;puffX(mxx,my,G.mz[2],face,u)}}}
// 항공모함: 함재기가 갑판에서 떠서 앞쪽에 폭탄을 떨어뜨리고 돌아와 내린다 (군함 자리표 안)
function sidePlaneX(c,x,y,dir,P,tilt){c.save();c.translate(x,y);c.scale(dir*1.5,1.5);c.rotate(tilt||0);c.strokeStyle=OUT;c.lineWidth=.45;c.fillStyle=P.c;c.beginPath();c.moveTo(-4.2,-.3);c.lineTo(-5,-2.7);c.lineTo(-3.2,-2.3);c.lineTo(-2.4,-.6);c.closePath();c.fill();c.stroke();
  c.fillStyle=P.l;c.beginPath();c.ellipse(0,0,4.5,1.15,0,0,7);c.fill();c.stroke();c.fillStyle=P.d;c.beginPath();c.rect(-1.6,.1,3.6,.9);c.fill();c.stroke();c.fillStyle='#1d2a36';c.beginPath();c.ellipse(1.2,-.8,1.3,.6,0,0,7);c.fill();c.strokeStyle='rgba(240,240,240,.75)';c.lineWidth=.5;sLine(c,4.7,-1.9,4.7,1.9);c.restore()}
function cvAirX(c,L,hh,P,F){const D=-hh-4.6,x0=-L*.7,x1=L*.85,XT=L+22,A=-hh-22,A2=-hh-31,XB=-L-5;
  const KP=[[0,x0,D],[.12,x1,D],[.36,XT,A],[.45,XT+7,A-5],[.5,XT+5,A2],[.8,XB,A2],[.86,XB-5,A2+7],[.93,XB+4,D-7],[1,x0,D],[1.12,x1,D]];
  const lin=p=>{p=((p%1)+1)%1;let i=0;while(p>=KP[i+1][0])i++;const a=KP[i],b=KP[i+1],t=(p-a[0])/(b[0]-a[0]);return [a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]};
  const pos=p=>{if(p<.1)return lin(p);let x=0,y=0;for(let i=-3;i<=3;i++){const q=lin(Math.max(.1,Math.min(.999,p+i*.011)));x+=q[0];y+=q[1]}return [x/7,y/7]};
  for(let j=0;j<3;j++){const p=((F.now+F.uid*397)/(F.per*1000)+j/3)%1,q=pos(p),q2=pos(Math.min(.999,p+.006)),dx=q2[0]-q[0],dy=q2[1]-q[1];
    let dir=p<.45?1:p<.52?Math.cos((p-.45)/.07*Math.PI):p<.8?-1:p<.88?-Math.cos((p-.8)/.08*Math.PI):1;if(Math.abs(dir)<.22)dir=dir<0?-.22:.22;
    const tl=p<.1?0:Math.atan2(dy,Math.abs(dx)+.02)*.7,b0=pos(.37);
    if(p>=.37&&p<.48){const t=(p-.37)/.11;c.save();c.translate(b0[0]+7*t,b0[1]+1.6+(-b0[1]-1)*t*t);c.rotate(.5+t*.8);c.fillStyle='#22262b';c.beginPath();c.ellipse(0,0,1.6,.75,0,0,7);c.fill();c.restore()}
    else if(p>=.48&&p<.63){const t=(p-.48)/.15;boomX(c,b0[0]+7,.4,3.4,t);c.fillStyle='rgba(236,246,250,'+(.8*(1-t))+')';c.beginPath();c.ellipse(b0[0]+7,-4*Math.sin(t*3.14)-1,1.6+t*1.6,2+7*Math.sin(t*3.14),0,0,7);c.fill()}
    sidePlaneX(c,q[0],q[1],dir,P,tl)}}
// 항공기: mode 0 기지(착륙) · 1 비행 · 2 전투(정찰기·전투기는 기총, 급강하 폭격기는 내리꽂으며 한 발, 전략폭격기는 줄지어 투하)
function airX(c,id,sx,cy,k,P,ang,now,uid,mode){const O=PLANEX[id]||PLANEX.fighter,base=mode===0,cb=mode===2,z=base?.78:1,ca=Math.cos(ang),sa=Math.sin(ang),bob=base?0:Math.sin(now/500+uid)*1.5*k,big=id==='strat',bomber=cb&&(big||id==='dive');
  const FM=big?[[-6,-9],[4,7]]:[[-9,-11],[-9,11],[5,0]],per=big?3200:2800,Ls=FM.map(([a,b],i)=>{const jx=cb&&!bomber?Math.sin(now/90+a+uid)*1.2*k:0,ph=((now+uid*397+i*per/FM.length)%per)/per;let dv=0;
    if(bomber&&!big){const t=ph<.32?ph/.32:ph<.7?1-(ph-.32)/.38:0;dv=t*t*(3-2*t)*.5}return {a,px:sx+(ca*a-sa*b)*k*z+jx,py:cy+(sa*a+ca*b)*k*z,ph,dv}});
  if(!base)for(const q of Ls)planeX(c,q.px+7*k,q.py+13*k,k*.8,ang,P,1,O);
  if(bomber)for(const q of Ls)for(let j=0;j<(big?4:1);j++){const rel=big?.08+j*.11:.32,fall=big?.2:.12,t=(q.ph-rel)/fall,gx=q.px+7*k+ca*(big?(j-1.5)*7:9)*k,gy=q.py+13*k+sa*(big?(j-1.5)*7:9)*k;
      if(t>=0&&t<1){const bx=q.px+7*k*q.dv+(gx-q.px-7*k*q.dv)*t,by=q.py+13*k*q.dv+(gy-q.py-13*k*q.dv)*t;c.save();c.translate(bx,by);c.rotate(ang);c.fillStyle='#1f2327';c.beginPath();c.ellipse(0,0,2.2*k*(1-.45*t),.9*k*(1-.45*t),0,0,7);c.fill();c.restore()}
      else if(t>=1&&t<1+.3/fall*.9){boomX(c,gx,gy,(big?3.4:4.4)*k,(t-1)/(.3/fall*.9))}}
  for(const q of Ls){const x=q.px+7*k*q.dv,y=q.py+bob*(1-q.dv*2)+13*k*q.dv;planeX(c,x,y,k*.8*z*(1-q.dv*.5),ang,P,0,O);
    if(cb&&!bomber&&Math.sin(now/70+q.a*3+uid)>.55)flashX(c,x+ca*O.len*.5*k,y+sa*O.len*.5*k,1.5*k,.9)}}
// 전투 중인 지상군·군함 한 부대를 그린다
function fightX(c,u,id,cx,fy,k,P,side,now,face){if(ART[id])return artX(c,u,id,cx,fy,k,P,side,now,face);
  if(id==='katyusha'){const per=2600,tt=now+u.id*397,ph=(tt%per)/per;drawKindX(c,id,cx,fy,k,P,side,now/110,false,face); // 카츄샤: 로켓을 연달아 쏘아 올린다
    if(ph<.45){const n=Math.floor(ph/.09),f=(ph%.09)/.09,x=cx+(3+10*f)*k*face,y=fy-(22+16*f)*k;c.save();c.globalAlpha=1-f;c.strokeStyle='rgba(255,214,140,.95)';c.lineWidth=1.6*k;c.beginPath();c.moveTo(cx+3*k*face,fy-22*k);c.lineTo(x,y);c.stroke();c.fillStyle='rgba(255,170,70,.9)';c.beginPath();c.arc(cx+2*k*face,fy-21*k,(2.5+2*(1-f))*k,0,7);c.fill();c.restore();if(f<.2&&u._kn!==n){u._kn=n;if(typeof shellX==='function')shellX(u,cx,fy-22*k,1)}}return}
  const F=Object.assign({now,uid:u.id,u},FK[id]);
  if(id==='lcav'||id==='shock'){const lunge=(Math.sin(now/260+u.id)*.5+.5)*7*k,hop=Math.abs(Math.sin(now/130+u.id))*1.6*k;return drawKindX(c,id,cx+face*lunge,fy-hop,k,P,side,now/110,true,face,F)}
  if(MECHX[id]){const st=fireState(u,now),M=MUZ[id],dt=st.idx<0?-1:st.ph*M[M.length-1]*1000,e=dt<0?0:dt<40?dt/40:Math.exp(-(dt-40)/230),rc=(id==='acar'?st.kick*.5:e*3.4)*k,rock=id==='acar'?0:e*.035; // 쏘면 차체가 뒤로 밀리며 들썩였다가 천천히 돌아온다
    c.save();c.translate(cx,fy);c.rotate(-face*rock);c.translate(-cx,-fy);drawKindX(c,id,cx-face*rc,fy,k,P,side,now/110,false,face);c.restore();return drawFire(c,u,cx-face*rc,fy,k,face,now,st)}
  drawKindX(c,id,cx,fy,k,P,side,now/110,id==='assault',face,F)}

/* 전선 — 원주민병 모델. 원점: 발밑. 흰 무명옷(샴마)을 두르고 맨발로 선 전사. w: 'spear' 창과 가죽 방패 · 'rifle' 낡은 소총 · 'sword' 굽은 칼 */
function nativeX(c,x,y,k,ph,mv,face,o){o=o||{};const OUT='#15181b',SK='#7a5238',SKD='#553725',W1='#f1ecdc',W2='#d6cfba',W3='#a9a28d',band=o.band||'#b23a2c',w=o.w||'spear';
  const sw=mv?Math.sin(ph)*2.4:0,bob=mv?Math.abs(Math.cos(ph))*.9:0,ln=(a,b,d,e)=>{c.beginPath();c.moveTo(a,b);c.lineTo(d,e);c.stroke()};
  c.save();c.translate(x,y);c.fillStyle='rgba(0,0,0,.28)';c.beginPath();c.ellipse(2.5*k,.6*k,6.5*k,2.1*k,0,0,7);c.fill();c.scale(k*face,k);c.lineJoin='round';c.lineCap='round';c.strokeStyle=OUT;c.lineWidth=.7;
  for(const [hx,off] of [[-2.1,sw],[2.1,-sw]]){ // 다리: 무릎까지 오는 흰 바지, 그 아래는 맨다리와 맨발
    c.fillStyle=W2;c.beginPath();c.moveTo(hx-1.8,-10.5-bob);c.lineTo(hx+1.8,-10.5-bob);c.lineTo(hx+1.6+off*.6,-5.6);c.lineTo(hx-1.6+off*.6,-5.6);c.closePath();c.fill();c.stroke();
    c.fillStyle=SK;c.beginPath();c.moveTo(hx-1.2+off*.6,-5.6);c.lineTo(hx+1.2+off*.6,-5.6);c.lineTo(hx+1.1+off,-.9);c.lineTo(hx-1.1+off,-.9);c.closePath();c.fill();c.stroke();
    c.beginPath();c.ellipse(hx+.9+off,-.5,2,.8,0,0,7);c.fill();c.stroke()}
  c.translate(0,-bob);
  const sh=()=>{c.save();c.translate(-6.4,-17);c.fillStyle='#6b4a2e';c.beginPath();c.ellipse(0,0,4.6,5.6,0,0,7);c.fill();c.stroke();c.strokeStyle='#3f2b1a';c.lineWidth=.5;c.beginPath();c.ellipse(0,0,3,3.8,0,0,7);c.stroke();c.fillStyle='#c9b46a';c.strokeStyle=OUT;c.lineWidth=.5;c.beginPath();c.arc(0,0,1.1,0,7);c.fill();c.stroke();for(const a of [.6,2.2,3.9,5.4]){c.beginPath();c.arc(Math.cos(a)*3.6,Math.sin(a)*4.4,.45,0,7);c.fill()}c.restore();c.lineWidth=.7;c.strokeStyle=OUT};
  // 몸: 무릎 위까지 내려오는 흰 옷
  const gr=c.createLinearGradient(-6,0,6,0);gr.addColorStop(0,W3);gr.addColorStop(.45,W2);gr.addColorStop(.8,W1);gr.addColorStop(1,W2);
  c.fillStyle=gr;c.beginPath();c.moveTo(-4.4,-22.6);c.quadraticCurveTo(0,-24.6,4.4,-22.6);c.lineTo(5.6,-9.4);c.quadraticCurveTo(0,-8,-5.6,-9.4);c.closePath();c.fill();c.stroke();
  // 어깨에서 허리로 비껴 두른 천과 붉은 단
  c.fillStyle=W1;c.beginPath();c.moveTo(-4.6,-22.8);c.lineTo(-1.6,-23.8);c.lineTo(5.8,-13.4);c.lineTo(5.6,-10);c.lineTo(2.4,-10.4);c.closePath();c.fill();c.stroke();
  c.strokeStyle=band;c.lineWidth=1.1;ln(-3,-23,5.4,-11.8);c.strokeStyle='rgba(0,0,0,.22)';c.lineWidth=.5;ln(-1.2,-20,-2,-10);ln(1.4,-14.4,1,-9.6);c.strokeStyle=OUT;c.lineWidth=.7;
  c.fillStyle='#3a2a1c';c.fillRect(-5.2,-14.6,10.4,1.3); // 허리띠
  const arm=(x1,y1,x2,y2,col)=>{const dx=x2-x1,dy=y2-y1,d=Math.hypot(dx,dy)||.01,l=Math.max(4.2,d/2+.01),h=Math.sqrt(l*l-d*d/4);let px=-dy/d,py=dx/d;if(py<0){px=-px;py=-py}
    c.strokeStyle=OUT;c.lineWidth=3.3;c.beginPath();c.moveTo(x1,y1);c.lineTo((x1+x2)/2+px*h,(y1+y2)/2+py*h);c.lineTo(x2,y2);c.stroke();c.strokeStyle=col;c.lineWidth=1.9;c.stroke();c.strokeStyle=OUT;c.lineWidth=.7;c.fillStyle=SK;c.beginPath();c.arc(x2,y2,1.3,0,7);c.fill();c.stroke()};
  const spear=(x1,y1,x2,y2)=>{c.strokeStyle=OUT;c.lineWidth=1.9;ln(x1,y1,x2,y2);c.strokeStyle='#8a6238';c.lineWidth=1;ln(x1,y1,x2,y2);const a=Math.atan2(y2-y1,x2-x1);c.save();c.translate(x2,y2);c.rotate(a);c.fillStyle='#cfd5da';c.strokeStyle=OUT;c.lineWidth=.5;c.beginPath();c.moveTo(0,-1.3);c.lineTo(6.4,0);c.lineTo(0,1.3);c.closePath();c.fill();c.stroke();c.restore();c.lineWidth=.7;c.strokeStyle=OUT};
  const rifle=(x1,y1,x2,y2)=>{const mx=x1+(x2-x1)*.62,my=y1+(y2-y1)*.62;c.strokeStyle=OUT;c.lineWidth=2.6;ln(x1,y1,x2,y2);c.strokeStyle='#6d4a2c';c.lineWidth=1.5;ln(x1,y1,mx,my);c.strokeStyle='#3a3e44';c.lineWidth=1.1;ln(mx,my,x2,y2);c.strokeStyle=OUT;c.lineWidth=.7};
  if(w==='spear'){
    if(o.fight){const t=o.thr||0,r=Math.max(0,Math.sin(t*3.1416))*4;arm(-4.6,-21,-.4+r,-17.8,SKD);spear(-8+r,-16.6,15+r,-19.4);arm(4.6,-21.2,6+r,-18.6,SK);sh()}
    else{sh();spear(6.2,-1.5,7.2,-38);arm(4.6,-21.2,6.6,-17,SK)}}
  else if(w==='sword'){
    arm(-4.6,-21,-5.8,-14,SKD);const a=o.fight?(-1.9+Math.sin((o.thr||0)*6.283)*1.1):-1.25,hx=6.6,hy=-17.6;arm(4.6,-21.2,hx,hy,SK);
    c.save();c.translate(hx,hy);c.rotate(a);c.strokeStyle=OUT;c.lineWidth=2.1;c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(9,-4.5,14,2);c.stroke();c.strokeStyle='#dfe4e8';c.lineWidth=1;c.stroke();c.fillStyle='#c9b46a';c.strokeStyle=OUT;c.lineWidth=.5;c.beginPath();c.arc(0,0,1.1,0,7);c.fill();c.stroke();c.restore();c.lineWidth=.7;c.strokeStyle=OUT}
  else{ // 소총
    if(o.fight){const bt=o.bolt?Math.sin(o.bolt*3.1416):0;arm(-4.6,-21,1.4+3*bt,-19.4-2*bt,SKD);rifle(-3.2,-19.6,16,-21.2);arm(4.6,-21.2,8.6,-20.2,SK);
      if(o.flash>0){c.fillStyle='rgba(255,214,120,'+o.flash+')';c.beginPath();c.moveTo(16,-21.2);c.lineTo(21.5,-23.4);c.lineTo(19.4,-21.2);c.lineTo(22.4,-20.2);c.lineTo(16,-20.6);c.closePath();c.fill();c.fillStyle='rgba(255,255,255,'+o.flash+')';c.beginPath();c.arc(16.8,-21,1.2,0,7);c.fill()}}
    else{arm(-4.6,-21,-5.8,-14,SKD);rifle(4.2,-11.4,6.4,-35);arm(4.6,-21.2,4.8,-14.6,SK)}}
  // 얼굴과 머리: 짧고 둥근 머리, 흰 머리띠
  c.fillStyle=SKD;c.fillRect(-1.2,-24.4,2.6,2);c.fillStyle=SK;c.beginPath();c.ellipse(.3,-27,2.7,3,0,0,7);c.fill();c.stroke();
  c.fillStyle='rgba(30,16,8,.35)';c.beginPath();c.ellipse(-.9,-26.6,1.3,2.4,0,0,7);c.fill();c.fillStyle=OUT;c.fillRect(1.1,-27.6,.9,.8);
  c.fillStyle='#1c1612';c.beginPath();c.moveTo(-3.2,-27.4);c.quadraticCurveTo(-4.4,-32.6,.2,-32.8);c.quadraticCurveTo(4.2,-32.8,3.6,-28.8);c.quadraticCurveTo(.6,-30.4,-1.4,-29);c.closePath();c.fill();c.stroke();
  if(o.head!==0){c.strokeStyle=W1;c.lineWidth=1;ln(-3.3,-29.3,3.5,-29.9);c.strokeStyle=OUT;c.lineWidth=.7}
  c.restore()}
// 한 군단의 미니어처: 창과 방패, 소총, 굽은 칼
function nativeSquad(c,cx,fy,k,t,mv,face,fight,band,nf){const X=d=>cx+d*k*face,cyc=(t*.8)%1,f=cyc<.12?1-cyc/.12:0;
  nativeX(c,X(-9),fy-2*k,k*.9,t*6,mv,face,{w:'sword',fight,thr:(t*.55)%1,band,head:0});
  nativeX(c,X(13),fy-3*k,k*.88,t*6+3,mv,face,{w:'rifle',fight,flash:fight&&!nf?f:0,bolt:fight&&cyc>.3&&cyc<.6?(cyc-.3)/.3:0,band});
  nativeX(c,X(2),fy+1*k,k*.95,t*6+2,mv,face,{w:'spear',fight,thr:(t*.7)%1,band})}
