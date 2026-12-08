import { createMatch } from '../src/core/match';
import { applyAction } from '../src/core/actions';
import { chooseAction } from '../src/core/ai';
const tot: Record<string, number> = {};
const add = (k: string, n: number) => (tot[k] = (tot[k] ?? 0) + n);
for (let g = 0; g < 16; g++) {
  const fa = g % 2 ? 'asen' : 'joetunn';
  let s = createMatch(500 + g, { A: fa as 'asen', B: (g % 2 ? 'joetunn' : 'asen') as 'asen' }, { mode: 'ap', ap: 3, endDraw: false, multiMove: true });
  for (let i = 0; i < 500 && !s.winner; i++) s = applyAction(s, chooseAction(s));
  const fac = (side: string) => (side === 'A' ? s.players.A.faction : s.players.B.faction);
  for (const l of s.log) {
    let m = l.match(/^Runen von (A|B) treffen das Langhaus von (A|B) \((\d+)\)/);
    if (m) add(`rune by ${fac(m[1])}`, +m[3]);
    m = l.match(/^(A|B) trifft das Langhaus von (?:A|B) \((\d+)\)/);
    if (m) add(`hq-attack by ${fac(m[1])}`, +m[2]);
  }
  add(`win ${s.winner === 'draw' ? 'draw' : fac(s.winner!)}`, 1);
  add(`units placed`, 0);
}
console.log(tot);
