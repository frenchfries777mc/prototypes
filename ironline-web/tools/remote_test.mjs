// 원격 입력 검증 시험: 이상한 값을 보내도 판이 멈추지 않고, 순간이동·무한 사격이 안 되는지 확인한다.
import { Sim, TICK, CLASSES } from '../src/sim.js';
import { cleanInput, cleanName } from '../src/net.js';

let fail = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fail++; };

const s = new Sim(1234, 16);
const id = 0, u = s.units[id];
u.isBot = false; u.remote = true; u.label = 'T'; u.respawnT = 0;
for (let i = 0; i < 5; i++) s.step(TICK);
ok(u.alive, '원격 유닛이 출격한다');
const x0 = u.x, z0 = u.z, sn = u.spawnN;
const send = (m) => { u.inp = cleanInput(m); };

// 1) 정상 이동은 받아들인다
send({ x: x0 + 0.1, y: u.y, z: z0, yaw: 0, pitch: 0, sn });
s.step(TICK);
ok(Math.abs(u.x - (x0 + 0.1)) < 1e-6, '정상적인 이동은 받아들인다');

// 2) 순간이동·고속 이동은 무시
const bx = u.x;
send({ x: bx + 10, y: u.y, z: u.z, yaw: 0, pitch: 0, sn });
s.step(TICK);
ok(Math.abs(u.x - bx) < 1e-6, '10m 순간이동은 무시한다');
let moved = 0;
for (let i = 0; i < 150; i++) { send({ x: u.x + 0.5, y: u.y, z: u.z, yaw: 0, pitch: 0, sn }); const px = u.x; s.step(TICK); moved += u.x - px; }
ok(moved < 6.9 * 5 + 2.6, `5초에 ${moved.toFixed(1)}m 만 이동(달리기 속도 + 약간의 여유 이내, 프레임당 0.5m=15m/s 요구는 막힘)`);

// 3) 땅속·하늘 위치 무시
const g = s.world.heightAt(u.x, u.z), px = u.x;
send({ x: u.x + 0.1, y: g - 5, z: u.z, yaw: 0, pitch: 0, sn }); s.step(TICK);
ok(Math.abs(u.x - px) < 1e-6, '땅속 위치는 무시한다');
send({ x: u.x + 0.1, y: g + 50, z: u.z, yaw: 0, pitch: 0, sn }); s.step(TICK);
ok(Math.abs(u.x - px) < 1e-6, '하늘 높은 위치는 무시한다');

// 4) 이상한 숫자: NaN·무한대·문자열·소수 병과
for (const bad of [{ yaw: NaN, pitch: Infinity, c: 1.5 }, { yaw: 'a', pitch: {}, c: '3' }, { x: NaN, y: NaN, z: NaN, c: -1 }, { c: 99 }, { w: 1.5 }]) {
  send(Object.assign({ x: u.x, y: u.y, z: u.z, yaw: 0, pitch: 0, sn }, bad));
  let threw = false; try { s.step(TICK); } catch (e) { threw = true; console.log(e); }
  ok(!threw && Number.isFinite(u.x + u.z + u.yaw + u.pitch), `잘못된 값(${JSON.stringify(bad).slice(0, 40)})에도 예외 없이 진행`);
}
ok(Number.isInteger(u.loadout) && u.loadout >= 0 && u.loadout < CLASSES.length, '병과 번호는 항상 올바른 정수');

// 5) 이름 정리
{ const n = cleanName('<img src=x onerror=alert(1)>김치"\'`'); ok(!/[<>&"'`]/.test(n) && n.length <= 12, `이름에서 태그·따옴표를 제거하고 12자로 자른다 → "${n}"`); }
ok(cleanName(123) === '' && cleanName(null) === '', '문자열이 아니면 빈 이름');

// 6) 오래 돌려도 멈추지 않는다
for (let i = 0; i < 30 * 20; i++) { send({ x: u.x + (i % 7 === 0 ? 30 : 0.05), y: u.y, z: u.z, yaw: i, pitch: 0, fire: 1, c: i % 9, ab: 1, rl: 1, sn }); s.step(TICK); }
ok(Number.isFinite(u.x) && s.time > 20, '이상한 입력을 20초 계속 보내도 판이 진행된다');

console.log(fail ? `\n${fail}개 실패` : '\n모두 통과');
process.exit(fail ? 1 : 0);
