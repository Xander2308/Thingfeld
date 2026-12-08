import { describe, expect, test } from 'vitest';
import { canonicalKey, chooseAction } from '../../src/core/ai';
import { createMatch } from '../../src/core/match';
import { mirrorId } from '../../src/core/map';
import type { MatchState, Rules, Side, Unit } from '../../src/core/types';
import { unit } from './helpers';

const AP: Rules = { mode: 'ap', ap: 3, endDraw: false, multiMove: true };
const other = (s: Side): Side => (s === 'A' ? 'B' : 'A');

function mirrorState(s: MatchState): MatchState {
  const units: Unit[] = s.units.map((u) => ({ ...u, side: other(u.side), place: mirrorId(u.place) }));
  return { ...s, units, active: other(s.active), players: { A: s.players.B, B: s.players.A }, banners: { A: s.banners.B, B: s.banners.A } };
}

describe('KI ist seitensymmetrisch', () => {
  test.each([
    [['A:e1_A', 'B:e1_B']],
    [['A:hain_A', 'A:e3_A', 'B:hof_B', 'B:bach_B']],
    [['A:furt', 'B:bach_B', 'B:hain_B']],
  ])('gespiegelte Stellung %j → gespiegelte Wahl', (spec) => {
    const base = createMatch(7, { A: 'joetunn', B: 'joetunn' }, AP);
    const units = (spec as string[]).map((x, i) => {
      const [side, place] = x.split(':');
      return unit(side as Side, place, { uid: `t${i}` });
    });
    const s: MatchState = { ...base, units, players: { ...base.players, B: { ...base.players.A } } };
    const m = mirrorState(s);
    expect(canonicalKey(m, chooseAction(m))).toBe(canonicalKey(s, chooseAction(s)));
  });
});
