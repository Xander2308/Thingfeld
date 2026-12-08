import { describe, expect, test } from 'vitest';
import { validateMap, distance } from '../../src/core/map';
import { MAPS } from '../../src/core/maps';
import { createMatch } from '../../src/core/match';
import { applyTrusted } from '../../src/core/actions';
import { chooseAction } from '../../src/core/ai';

describe('Karten', () => {
  for (const [id, m] of Object.entries(MAPS)) {
    test(`${id}: gültig, je Seite 3 Einstiege und Runen gleich weit`, () => {
      expect(validateMap(m.def)).toEqual([]);
      for (const side of ['A', 'B'] as const) expect(m.def.places.filter((p) => p.kind === 'entry' && p.side === side)).toHaveLength(3);
      const runes = m.def.places.filter((p) => p.rune);
      expect(runes.length).toBeGreaterThan(0);
      expect(distance(m.def, 'hq_A', 'hq_B')).toBe(distance(m.def, 'hq_B', 'hq_A'));
    });
  }
  test('Rabenklippen: eine KI-Partie läuft bis zum Ende', () => {
    let s = createMatch(3, { A: 'vanen', B: 'zwerge' }, { mode: 'ap', ap: 3, endDraw: false, multiMove: true }, 'A', 'rabenklippen');
    expect(s.map.id).toBe('rabenklippen');
    let n = 0;
    while (!s.winner && n++ < 3000) s = applyTrusted(s, chooseAction(s));
    expect(s.winner).not.toBeNull();
  });
});
