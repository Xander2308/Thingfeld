import { createMatch } from '../src/core/match';
import { applyTrusted } from '../src/core/actions';
import { chooseAction } from '../src/core/ai';
const tot: Record<string, number> = {};
const add = (k: string, n: number) => (tot[k] = (tot[k] ?? 0) + n);
const RULES = { mode: 'ap', ap: 3, endDraw: false, multiMove: true } as const;
for (let g = 0; g < 30; g++) {
  const fa = g % 2 ? 'asen' : 'joetunn';
  let s = createMatch(700 + g, { A: fa as 'asen', B: (g % 2 ? 'joetunn' : 'asen') as 'asen' }, { ...RULES }, 'A');
  let n = 0;
  while (!s.winner && n++ < 3000) s = applyTrusted(s, chooseAction(s));
  const who = (side: string) => (side === 'A' ? 'first' : 'second');
  for (const l of s.log) {
    let m = l.match(/^Runen von (A|B) treffen das Langhaus von (A|B) \((\d+)\)/); if (m) add(`rune dmg by ${who(m[1])}`, +m[3]);
    m = l.match(/^(A|B) trifft das Langhaus von (?:A|B) \((\d+)\)/); if (m) add(`attack dmg by ${who(m[1])}`, +m[2]);
    m = l.match(/^(A|B): Ermüdung (\d+)/); if (m) add(`fatigue taken by ${who(m[1])}`, +m[2]);
    m = l.match(/^Ragnarök! Beide Langhäuser verlieren (\d+)/); if (m) add(`ragnarok each`, +m[1]);
    m = l.match(/^(A|B) spielt/); if (m) add(`plays ${who(m[1])}`, 1);
    m = l.match(/^(A|B): .* greift .* an/); if (m) add(`unit attacks ${who(m[1])}`, 1);
  }
  add(`win ${s.winner === 'draw' ? 'draw' : who(s.winner!)}`, 1);
  add('turns', s.turn);
}
console.log(tot);
