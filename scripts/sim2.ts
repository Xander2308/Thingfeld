import { applyTrusted } from '../src/core/actions';
import { chooseAction } from '../src/core/ai';
import { createMatch } from '../src/core/match';
import type { Faction, MatchState, Rules } from '../src/core/types';
const RULES: Rules = { mode: 'ap', ap: 3, endDraw: false, multiMove: true };
const N = Number(process.argv[2] ?? 200);
const variant = process.argv[3] ?? 'base';
for (const f of ['asen', 'joetunn'] as Faction[]) {
  const res: Record<string, number> = { A: 0, B: 0, draw: 0 };
  const how: Record<string, number> = {};
  for (let i = 0; i < N; i++) {
    let s: MatchState = createMatch(3000 + i, { A: f, B: f }, RULES);
    if (variant === 'a4') s = { ...s, ap: 4 };
    if (variant === 'a1') s = { ...s, ap: 2 };
    let g = 0, tweaked = false;
    while (!s.winner && g++ < 3000) {
      s = applyTrusted(s, chooseAction(s));
      if (variant === 'b2' && !tweaked && s.active === 'B' && s.phase === 'aktion') { s = { ...s, ap: 2 }; tweaked = true; }
    }
    res[String(s.winner ?? 'draw')]++;
    const k = s.turn >= 22 ? 'spät(Ragnarök)' : 'früh';
    how[`${k}:${s.winner}`] = (how[`${k}:${s.winner}`] ?? 0) + 1;
  }
  console.log(variant, f, JSON.stringify(res), JSON.stringify(how));
}
