import { applyTrusted } from '../src/core/actions';
import { chooseAction } from '../src/core/ai';
import { createMatch } from '../src/core/match';
import type { Faction, Rules } from '../src/core/types';
import { CARDS, STARTDECK } from '../src/core/cards';
// DECK="joetunn:-trollwaechter+nebelwolf;asen:-x+y"
for (const part of (process.env.DECK ?? '').split(';').filter(Boolean)) {
  const [f, ops] = part.split(':');
  for (const op of ops.match(/[+-][a-z_]+/g) ?? []) {
    const d = STARTDECK[f as Faction];
    if (op[0] === '-') d.splice(d.indexOf(op.slice(1)), 1); else d.push(op.slice(1));
  }
}
// Varianten: BUFF="bogenschuetze.hp=30,berserker.hp=50"
for (const kv of (process.env.BUFF ?? '').split(',').filter(Boolean)) {
  const [k, v] = kv.split('='); const [id, f] = k.split('.');
  (CARDS[id] as unknown as Record<string, number>)[f] = Number(v);
}

import { TUNE } from '../src/core/tuning';
for (const kv of (process.env.TUNE ?? '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); (TUNE as Record<string, unknown>)[k] = v === 'true' ? true : v === 'false' ? false : Number(v); }
import { HERO_POWERS } from '../src/core/heroes';
// HERO="joetunn.cost=3,asen.effect.hp=10"
for (const kv of (process.env.HERO ?? '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); const path = k.split('.'); let o: any = HERO_POWERS; for (const q of path.slice(0, -1)) o = o[q]; o[path[path.length - 1]] = isNaN(Number(v)) ? v : Number(v); }
const RULES: Rules = { mode: 'ap', ap: 3, endDraw: false, multiMove: true };
const N = Number(process.argv[2] ?? 60);
const pairs: [Faction, Faction][] = (process.env.MIRROR ? [['asen', 'joetunn'], ['joetunn', 'asen'], ['asen', 'asen'], ['joetunn', 'joetunn']] : [['asen', 'joetunn'], ['joetunn', 'asen']]) as [Faction, Faction][];
for (const [fa, fb] of pairs) {
  const res = { A: 0, B: 0, draw: 0 } as Record<string, number>;
  let rounds = 0;
  let early = 0;
  for (let i = 0; i < N; i++) {
    const first = process.env.FIRST === 'rand' ? (((1000 + i) >> 3) % 2 === 0 ? 'A' : 'B') : (process.env.FIRST as 'A' | 'B' | undefined) ?? 'A';
    let s = createMatch(1000 + i, { A: fa, B: fb }, RULES, first);
    let g = 0;
    while (!s.winner && g++ < 3000) s = applyTrusted(s, chooseAction(s, { depth: (s.active === 'A' ? Number(process.env.DA ?? 1) : Number(process.env.DB ?? 1)) as 1 | 2 }));
    res[String(s.winner ?? 'draw')]++;
    rounds += s.turn;
    if (s.turn < 22) early++;
  }
  console.log(`A=${fa} B=${fb}: A ${res.A} | B ${res.B} | remis ${res.draw} | Ø Züge ${(rounds / N).toFixed(1)} | vor Ragnarök entschieden ${Math.round((100 * early) / N)} %`);
}
