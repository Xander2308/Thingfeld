import { applyTrusted } from '../src/core/actions';
import { chooseAction } from '../src/core/ai';
import { createMatch } from '../src/core/match';
import type { Faction, Rules } from '../src/core/types';
import { CARDS } from '../src/core/cards';
// Varianten: BUFF="bogenschuetze.hp=30,berserker.hp=50"
for (const kv of (process.env.BUFF ?? '').split(',').filter(Boolean)) {
  const [k, v] = kv.split('='); const [id, f] = k.split('.');
  (CARDS[id] as unknown as Record<string, number>)[f] = Number(v);
}

const RULES: Rules = { mode: 'ap', ap: 3, endDraw: false, multiMove: true };
const N = Number(process.argv[2] ?? 60);
const pairs: [Faction, Faction][] = [['asen', 'joetunn'], ['joetunn', 'asen']];
for (const [fa, fb] of pairs) {
  const res = { A: 0, B: 0, draw: 0 } as Record<string, number>;
  let rounds = 0;
  for (let i = 0; i < N; i++) {
    let s = createMatch(1000 + i, { A: fa, B: fb }, RULES);
    let g = 0;
    while (!s.winner && g++ < 3000) s = applyTrusted(s, chooseAction(s));
    res[String(s.winner ?? 'draw')]++;
    rounds += s.turn;
  }
  console.log(`A=${fa} B=${fb}: A ${res.A} | B ${res.B} | remis ${res.draw} | Ø Züge ${(rounds / N).toFixed(1)}`);
}
