import { REFERENZ_V2 } from '../../src/core/maps/referenz-v2';
import type { BoardState, Unit } from '../../src/core/types';

let n = 0;
export function unit(side: 'A' | 'B', place: string, over: Partial<Unit> = {}): Unit {
  n++;
  return {
    uid: over.uid ?? `u${n}`,
    cardId: 'test',
    side,
    place,
    atk: 10,
    hp: 20,
    maxHp: 20,
    move: 2,
    range: 1,
    keywords: [],
    level: 1,
    shieldUsed: false,
    summonedOnTurn: 0,
    frozenUntilTurn: 0,
    returned: false,
    ...over,
  };
}

export function boardWith(units: Unit[], opts: Partial<BoardState> = {}): BoardState {
  return { map: REFERENZ_V2, units, flood: null, collapsed: [], turn: 5, banners: { A: [], B: [] }, ...opts };
}
