import { describe, expect, test } from 'vitest';
import { applyAction, legalActions } from '../../src/core/actions';
import { createMatch } from '../../src/core/match';
import type { Faction, MatchState, Rules, Unit } from '../../src/core/types';
import { unit } from './helpers';

const AP: Rules = { mode: 'ap', ap: 3, endDraw: false, multiMove: true };
const at = (units: Unit[], factions: Record<'A' | 'B', Faction> = { A: 'asen', B: 'joetunn' }): MatchState => {
  const s = createMatch(5, factions, AP);
  return { ...s, ap: 3, units, players: { ...s.players, A: { ...s.players.A, mana: 4, maxMana: 4 } } };
};
const heroes = (s: MatchState) => legalActions(s).filter((a) => a.type === 'hero');

describe('Heldenkräfte', () => {
  test('Walkürenkuss (Asen): +10 Angriff, kostet 2 Mana, keine Aktion, 1× pro Zug', () => {
    let s = at([unit('A', 'e1_A', { uid: 'a', atk: 20 }), unit('B', 'e1_B', { uid: 'b' })]);
    expect(heroes(s)).toEqual([{ type: 'hero', targetUid: 'a' }]);
    s = applyAction(s, { type: 'hero', targetUid: 'a' });
    expect(s.units.find((u) => u.uid === 'a')!.atk).toBe(30);
    expect(s.players.A.mana).toBe(2);
    expect(s.ap).toBe(3);
    expect(heroes(s)).toEqual([]);
  });

  test('Felswurf (Jötunn): 20 Schaden an einer feindlichen Einheit', () => {
    let s = at([unit('A', 'e1_A', { uid: 'a', hp: 30, maxHp: 30 }), unit('A', 'furt', { uid: 'c', hp: 20, maxHp: 20 })], { A: 'joetunn', B: 'asen' });
    expect(heroes(s).map((a) => a.type === 'hero' && a.targetUid)).toEqual([]); // keine Feinde
    s = { ...s, units: s.units.map((u) => (u.uid === 'c' ? { ...u, side: 'B' } : u)) };
    s = applyAction(s, { type: 'hero', targetUid: 'c' });
    expect(s.units.find((u) => u.uid === 'c')).toBeUndefined();
  });

  test('ohne genug Mana nicht nutzbar; im nächsten eigenen Zug wieder frei', () => {
    let s = at([unit('A', 'e1_A', { uid: 'a' })]);
    s = { ...s, players: { ...s.players, A: { ...s.players.A, mana: 1 } } };
    expect(heroes(s)).toEqual([]);
    s = { ...s, players: { ...s.players, A: { ...s.players.A, mana: 4 } } };
    s = applyAction(s, { type: 'hero', targetUid: 'a' });
    s = applyAction(applyAction(s, { type: 'endTurn' }), { type: 'endTurn' });
    expect(s.active).toBe('A');
    expect(s.heroUsed).toBe(false);
  });
});
