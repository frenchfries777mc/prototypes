// 효과음: 파일 없이 WebAudio 로 바로 만든다.
let ctx = null, master = null, noiseBuf = null, muted = false;
const last = {};
export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  master = ctx.createGain(); master.gain.value = muted ? 0 : .5;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
  master.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
export function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : .5; return muted; }
export const isMuted = () => muted;

function env(g, t, a, d, v) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0008, t + a + d); }
function tone(type, f0, f1, dur, vol, o = {}) {
  const t = ctx.currentTime + (o.delay || 0), osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(f0, t); osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  env(g, t, o.a ?? .005, dur, vol); osc.connect(g); g.connect(o.dest || master); osc.start(t); osc.stop(t + dur + .05);
}
function noise(dur, vol, o = {}) {
  const t = ctx.currentTime + (o.delay || 0), src = ctx.createBufferSource(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
  src.buffer = noiseBuf; fl.type = o.type || 'lowpass'; fl.frequency.setValueAtTime(o.f0 || 2000, t); if (o.f1) fl.frequency.exponentialRampToValueAtTime(o.f1, t + dur); fl.Q.value = o.q || .8;
  env(g, t, o.a ?? .003, dur, vol); src.connect(fl); fl.connect(g); g.connect(o.dest || master); src.start(t, Math.random() * .5); src.stop(t + dur + .05);
}
/* 거리에 따른 크기 (k: 0~1) */
export function sfx(name, k = 1) {
  if (!ctx || muted || k <= .02) return;
  const now = ctx.currentTime; if (last[name] && now - last[name] < .03) return; last[name] = now;
  const v = Math.min(1, k);
  switch (name) {
    case 'disc': noise(.25, .25 * v, { type: 'bandpass', f0: 2600, f1: 1200, q: 4 }); tone('sawtooth', 300, 520, .2, .06 * v); break;
    case 'grav': tone('sine', 220, 80, .35, .22 * v); tone('triangle', 660, 180, .3, .08 * v); break;
    case 'seek': noise(.16, .3 * v, { type: 'highpass', f0: 1800 }); tone('square', 700, 1100, .08, .05 * v); break;
    case 'frost': noise(.12, .18 * v, { type: 'highpass', f0: 4000 }); break;
    case 'freeze': noise(.3, .5 * v, { type: 'highpass', f0: 3000, f1: 6000 }); tone('triangle', 1800, 900, .25, .12 * v); tone('sine', 2600, 2400, .3, .06 * v, { delay: .05 }); break;
    case 'nail': tone('square', 1200, 300, .05, .12 * v); noise(.05, .3 * v, { f0: 5000 }); break;
    case 'blood': tone('sawtooth', 180, 70, .18, .18 * v); noise(.12, .2 * v, { type: 'bandpass', f0: 900, q: 2 }); break;
    case 'bloodback': tone('sine', 300, 600, .15, .15 * v); tone('sine', 450, 900, .15, .1 * v, { delay: .06 }); break;
    case 'ric': tone('sine', 2400, 1600, .12, .07 * v); break;
    case 'gacha': tone('triangle', 500, 900, .12, .14 * v); break;
    case 'gacha2': tone('triangle', 600, 1200, .15, .16 * v); tone('triangle', 900, 1800, .15, .12 * v, { delay: .08 }); break;
    case 'legend': tone('sawtooth', 220, 880, .5, .12 * v); tone('triangle', 660, 1320, .6, .18 * v, { delay: .1 }); noise(.6, .25 * v, { type: 'highpass', f0: 3000 }); break;
    case 'slash': noise(.14, .5 * v, { type: 'bandpass', f0: 3000, f1: 900, q: 1.2 }); tone('triangle', 420, 160, .1, .12 * v); break;
    case 'bolt': tone('square', 900, 420, .09, .07 * v); tone('sine', 1400, 700, .08, .08 * v); break;
    case 'arrow': noise(.09, .25 * v, { type: 'highpass', f0: 2500 }); tone('triangle', 520, 300, .07, .1 * v); break;
    case 'throw': noise(.18, .2 * v, { type: 'bandpass', f0: 600, f1: 1800, q: 2 }); break;
    case 'boom': noise(.6, .9 * v, { f0: 1400, f1: 90 }); tone('sine', 120, 38, .5, .6 * v); break;
    case 'bigboom': noise(1.1, 1 * v, { f0: 1800, f1: 60 }); tone('sine', 90, 28, .9, .8 * v); tone('sawtooth', 160, 40, .4, .15 * v); break;
    case 'hit': tone('square', 240, 90, .06, .15 * v); noise(.05, .25 * v, { f0: 3500 }); break;
    case 'hitme': tone('sawtooth', 160, 60, .12, .22 * v); noise(.08, .3 * v, { f0: 1200 }); break;
    case 'hit2': tone('sine', 150, 55, .09, .5 * v); tone('square', 2200, 1400, .03, .07 * v); noise(.05, .35 * v, { f0: 2600 }); break;      // 맞힘: 둔탁한 퍽 + 짧은 틱
    case 'head': tone('sine', 150, 55, .09, .5 * v); tone('square', 1900, 1500, .035, .06 * v); noise(.04, .4 * v, { type: 'highpass', f0: 3500 }); noise(.07, .3 * v, { type: 'bandpass', f0: 1200, q: 2 }); break;      // 헤드샷: 울리는 핑 대신 짧고 단단한 '탁'
    case 'kill2': tone('sine', 110, 32, .3, .75); noise(.16, .5, { f0: 1100, f1: 120 }); tone('square', 420, 220, .06, .07, { delay: .02 }); break;      // 처치: 묵직한 '쿵' (띵 소리 없음)
    case 'headkill': tone('sine', 110, 32, .3, .75); noise(.16, .5, { f0: 1100, f1: 120 }); noise(.05, .45, { type: 'highpass', f0: 3500 }); tone('square', 520, 260, .07, .08, { delay: .02 }); break;
    case 'thump': tone('sine', 110, 38, .14, .4 * v); break;      // 내 총소리 밑에 까는 저음
    case 'crit': tone('square', 880, 1760, .08, .12 * v); tone('square', 1320, 2200, .1, .08 * v, { delay: .04 }); break;
    case 'dash': noise(.2, .3 * v, { type: 'bandpass', f0: 500, f1: 2400, q: 1.5 }); break;
    case 'jump': tone('sine', 200, 600, .25, .2 * v); noise(.25, .25 * v, { f0: 800, f1: 200 }); break;
    case 'land': noise(.3, .6 * v, { f0: 600, f1: 80 }); tone('sine', 110, 40, .3, .5 * v); break;
    case 'shock': tone('sine', 300, 60, .4, .4 * v); noise(.4, .4 * v, { type: 'bandpass', f0: 400, f1: 2000 }); break;
    case 'kill': [523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, f, .18, .16, { delay: i * .06 })); break;
    case 'die': tone('sawtooth', 300, 50, .7, .25); noise(.5, .3, { f0: 900, f1: 100 }); break;
    case 'ult': tone('sawtooth', 110, 880, .6, .18 * v, { a: .05 }); tone('square', 220, 1760, .6, .08 * v, { a: .05 }); noise(.6, .2 * v, { type: 'highpass', f0: 500, f1: 4000 }); break;
    case 'sword': tone('sawtooth', 2200, 200, 1.0, .2 * v, { a: .3 }); break;
    case 'awaken': [392, 523, 659, 784, 1046].forEach((f, i) => tone('sine', f, f * 1.01, .35, .16 * v, { delay: i * .05 })); break;
    case 'heal': tone('sine', 660, 990, .2, .08 * v); break;
    case 'hook': tone('square', 700, 300, .15, .1 * v); noise(.15, .15 * v, { type: 'highpass', f0: 3000 }); break;
    case 'stun': [1200, 1500, 1800].forEach((f, i) => tone('sine', f, f, .08, .06 * v, { delay: i * .05 })); break;
    case 'click': tone('square', 800, 600, .04, .08); break;
    case 'go': tone('square', 523, 523, .12, .15); tone('square', 1046, 1046, .25, .15, { delay: .12 }); break;
    case 'count': tone('square', 440, 440, .1, .12); break;
    case 'win': [523, 659, 784, 1046, 1318].forEach((f, i) => tone('triangle', f, f, .3, .18, { delay: i * .1 })); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone('triangle', f, f * .98, .35, .16, { delay: i * .14 })); break;
    case 'warn': tone('square', 600, 600, .08, .06 * v); tone('square', 600, 600, .08, .06 * v, { delay: .14 }); break;
    case 'rifle': noise(.12, .55 * v, { f0: 3200, f1: 500 }); tone('square', 180, 60, .07, .14 * v); break;
    case 'smg': noise(.08, .45 * v, { f0: 3800, f1: 900 }); tone('square', 240, 90, .05, .1 * v); break;
    case 'shotgun': noise(.32, .95 * v, { f0: 2400, f1: 140 }); tone('sine', 110, 40, .25, .45 * v); break;
    case 'sniper': noise(.5, 1 * v, { f0: 4200, f1: 120 }); tone('sawtooth', 160, 40, .35, .3 * v); tone('sine', 90, 30, .5, .4 * v); break;
    case 'lmg': noise(.14, .6 * v, { f0: 2600, f1: 300 }); tone('square', 140, 50, .08, .16 * v); break;
    case 'pistol': noise(.1, .5 * v, { f0: 3600, f1: 700 }); tone('square', 260, 90, .05, .12 * v); break;
    case 'quiet': noise(.07, .22 * v, { type: 'bandpass', f0: 1800, f1: 600, q: 1 }); tone('sine', 300, 120, .04, .06 * v); break;
    case 'zap': tone('sawtooth', 1800, 300, .12, .1 * v); noise(.1, .25 * v, { type: 'highpass', f0: 4000 }); break;
    case 'flame': noise(.12, .18 * v, { type: 'bandpass', f0: 700, f1: 300, q: .5 }); break;
    case 'laser': tone('sine', 1600, 1500, .07, .05 * v); tone('square', 800, 780, .07, .02 * v); break;
    case 'rocket': noise(.5, .6 * v, { type: 'bandpass', f0: 400, f1: 1600, q: .7 }); tone('sawtooth', 90, 200, .4, .12 * v); break;
    case 'gl': tone('sine', 180, 80, .15, .35 * v); noise(.12, .3 * v, { f0: 900, f1: 200 }); break;
    case 'reload': noise(.05, .25, { type: 'bandpass', f0: 1800, q: 3 }); tone('square', 300, 200, .04, .06); break;
    case 'reloaded': noise(.06, .35, { type: 'bandpass', f0: 2600, q: 4 }); tone('square', 700, 500, .04, .07, { delay: .05 }); break;
    case 'fire': noise(.4, .2 * v, { type: 'bandpass', f0: 900, f1: 400, q: .6 }); break;
  }
}
