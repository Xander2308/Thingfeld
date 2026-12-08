import { describe, expect, test } from 'vitest';
import { applyAction, legalActions } from '../../src/core/actions';
import { createMatch } from '../../src/core/match';
import { isFlooded, reachablePlaces } from '../../src/core/movement';
import type { MatchState } from '../../src/core/types';
import { unit } from './helpers';

const base = () => createMatch(9, { A: 'asen', B: 'joetunn' });
const withHand = (s: MatchState, hand: string[], mana = 6): MatchState => ({
  ...s, players: { ...s.players, A: { ...s.players.A, hand, mana, maxMana: mana } },
});
const pass = (s: MatchState) => {
  let x = s;
  if (x.phase === 'draft') x = applyAction(x, legalActions(x)[0]);
  if (x.phase === 'feld') x = applyAction(x, { type: 'skipFeld' });
  return applyAction(x, { type: 'skipKarte' });
};

describe('Flut', () => {
  test('flutet das Tal für 4 Halbzüge, im 5. ist es frei', () => {
    let s = applyAction(withHand(base(), ['flut']), { type: 'skipFeld' });
    s = applyAction(s, { type: 'play', handIndex: 0 });
    // Flut wurde in Zug 1 gespielt; jetzt ist Zug 2
    for (let turn = 2; turn <= 4; turn++) {
      expect(isFlooded(s, 'bach_A'), `Zug ${s.turn}`).toBe(true);
      s = pass(s);
    }
    expect(s.turn).toBe(5);
    expect(isFlooded(s, 'bach_A')).toBe(false);
  });

  test('eingeschlossene Einheit greift an, zieht aber nicht', () => {
    const s: MatchState = {
      ...base(),
      flood: { untilTurn: 9 },
      units: [unit('A', 'bach_A', { uid: 'a' }), unit('B', 'furt', { uid: 'b' })],
    };
    const acts = legalActions(s).filter((a) => 'uid' in a && a.uid === 'a');
    expect(acts.some((a) => a.type === 'attack')).toBe(true);
    expect(acts.some((a) => a.type === 'move')).toBe(false);
  });

  test('Schwimmer bewegt sich im gefluteten Tal', () => {
    const s: MatchState = { ...base(), flood: { untilTurn: 9 }, units: [unit('A', 'bach_A', { uid: 'a', keywords: ['schwimmen'] })] };
    expect(reachablePlaces(s, 'a')).toContain('furt');
  });

  test('Jörmungandr flutet beim Ausspielen', () => {
    let s = applyAction(withHand(base(), ['joermungandr']), { type: 'skipFeld' });
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'e2_A' });
    expect(isFlooded(s, 'furt')).toBe(true);
  });
});

describe('Brückensturz', () => {
  test('Einheit auf der Brücke wird auf freien Nachbarort versetzt, Brücke danach unbetretbar', () => {
    let s: MatchState = { ...withHand(base(), ['brueckensturz']), units: [unit('B', 'bruecke_A', { uid: 'v' }), unit('A', 'hof_A', { uid: 'w' })] };
    s = applyAction(s, { type: 'skipFeld' });
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'bruecke_A' });
    const v = s.units.find((u) => u.uid === 'v')!;
    expect(['wald_A', 'ausguck_A']).toContain(v.place);
    expect(s.collapsed).toContain('bruecke_A');
    expect(reachablePlaces(s, 'w')).not.toContain('bruecke_A');
  });

  test('ohne freien Nachbarn wird die Einheit zerstört', () => {
    let s: MatchState = {
      ...withHand(base(), ['brueckensturz']),
      units: [unit('B', 'bruecke_A', { uid: 'v' }), unit('A', 'hof_A'), unit('A', 'wald_A'), unit('A', 'ausguck_A')],
    };
    s = applyAction(s, { type: 'skipFeld' });
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'bruecke_A' });
    expect(s.units.find((u) => u.uid === 'v')).toBeUndefined();
  });
});
