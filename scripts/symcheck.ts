import { applyTrusted, legalActions } from '../src/core/actions';
import { canonicalKey, chooseAction, evaluate } from '../src/core/ai';
import { createMatch } from '../src/core/match';
import { mirrorId } from '../src/core/map';
import type { MatchState, Rules, Side } from '../src/core/types';
const RULES: Rules = { mode: 'ap', ap: 3, endDraw: false, multiMove: true };
const o = (s: Side): Side => (s === 'A' ? 'B' : 'A');
const mir = (s: MatchState): MatchState => ({ ...s, units: s.units.map((u) => ({ ...u, side: o(u.side), place: mirrorId(u.place) })), active: o(s.active), players: { A: s.players.B, B: s.players.A }, banners: { A: s.banners.B, B: s.banners.A }, flood: s.flood, collapsed: s.collapsed.map(mirrorId) });
let total = 0, diffEval = 0, diffChoice = 0; let shown = 0;
for (let i = 0; i < 6; i++) {
  let s = createMatch(500 + i, { A: 'joetunn', B: 'joetunn' }, RULES);
  let g = 0;
  while (!s.winner && g++ < 400) {
    if (s.phase === 'aktion') {
      total++;
      const m = mir(s);
      if (Math.abs(evaluate(s, s.active) - evaluate(m, m.active)) > 1e-6) { diffEval++; if (shown++ < 3) console.log('EVAL', evaluate(s, s.active), evaluate(m, m.active), s.units.map(u=>u.side+':'+u.cardId+'@'+u.place).join(' ')); }
      if (canonicalKey(s, chooseAction(s)) !== canonicalKey(m, chooseAction(m))) diffChoice++;
      const la = legalActions(s).length, lm = legalActions(m).length; if (la !== lm && shown++ < 6) console.log('LEGAL', la, lm);
    }
    s = applyTrusted(s, chooseAction(s));
  }
}
console.log({ total, diffEval, diffChoice });
// Detail: erste Abweichung zeigen
{
  let s = createMatch(500, { A: 'joetunn', B: 'joetunn' }, RULES); let g = 0;
  while (!s.winner && g++ < 400) {
    if (s.phase === 'aktion') {
      const m = mir(s);
      if (canonicalKey(s, chooseAction(s)) !== canonicalKey(m, chooseAction(m))) {
        const sc = (st: MatchState) => new Map(legalActions(st).map((a) => [canonicalKey(st, a), evaluate(applyTrusted(st, a), st.active)]));
        const a = sc(s), b = sc(m);
        for (const [k, v] of a) if (Math.abs(v - (b.get(k) ?? NaN)) > 1e-6 || !b.has(k)) console.log('DIFF', s.active, k, v, b.get(k));
        console.log('chosen', canonicalKey(s, chooseAction(s)), canonicalKey(m, chooseAction(m)));
        break;
      }
    }
    s = applyTrusted(s, chooseAction(s));
  }
}
