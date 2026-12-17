// 봇끼리 경기를 화면 없이 빨리 돌려 규칙·스킬이 오류 없이 도는지 본다: node tools/sim_test.mjs [판 수]
import { S, startMatch, step, ROSTER } from '../src/sim.js';
import '../src/heroes.js';
import { think } from '../src/ai.js';
import { MAPS } from '../src/maps.js';
const N = +process.argv[2] || 20, dt = 1 / 60;
const wins = {}, games = {}, evc = {};
let kills = 0, ends = 0, frames = 0, maxLen = 0;
for (let g = 0; g < N; g++) {
  const mode = g % 4 === 3 ? 'duel' : 'team';
  startMatch({ mode, map: g % MAPS.length });
  let t = 0;
  while (S.phase !== 'end' && t < 400) {
    for (const f of S.fighters) think(f, dt);
    step(dt); t += dt; frames++;
    for (const e of S.ev) { evc[e.type] = (evc[e.type] || 0) + 1; if (e.type === 'kill') kills++; }
    for (const f of S.fighters) if (!Number.isFinite(f.x) || !Number.isFinite(f.y) || !Number.isFinite(f.hp)) throw new Error('NaN fighter ' + f.hero);
  }
  if (S.phase === 'end') ends++;
  maxLen = Math.max(maxLen, t);
  for (const f of S.fighters) { games[f.hero] = (games[f.hero] || 0) + 1; if (S.winner === f.team) wins[f.hero] = (wins[f.hero] || 0) + 1; }
  console.log(`#${g} ${mode} ${S.map.id} ${S.score.join(':')} winner=${S.winner} ${t.toFixed(0)}s`, S.fighters.map(f => `${f.hero}${f.team}:${f.kills}/${f.deaths}`).join(' '));
}
console.log('ended', ends, '/', N, 'kills', kills, 'maxLen', maxLen.toFixed(0));
for (const h of ROSTER) console.log(h, ((wins[h] || 0) / (games[h] || 1) * 100).toFixed(0) + '%', games[h]);
console.log(evc);
