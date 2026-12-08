import { createMatch } from '../src/core/match';
import { applyAction } from '../src/core/actions';
import { chooseAction } from '../src/core/ai';
const counts: Record<string, number> = {};
for (let g = 0; g < 20; g++) {
  let s = createMatch(1000 + g, { A: g % 2 ? 'asen' : 'joetunn', B: g % 2 ? 'joetunn' : 'asen' });
  for (let i = 0; i < 400 && !s.winner; i++) {
    const before = new Set(s.units.map((u) => u.uid));
    const a = chooseAction(s, { depth: 1 });
    s = applyAction(s, a);
    for (const u of s.units) if (!before.has(u.uid)) {
      const p = s.map.places.find((q) => q.id === u.place)!;
      if (p.kind !== 'entry') { const k = `${u.cardId}@${p.id.replace(/_[AB]$/, u.place.endsWith('_' + u.side) ? '_eigen' : '_fremd')} via ${a.type}`; counts[k] = (counts[k] ?? 0) + 1; }
    }
  }
}
console.log(Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 30));
