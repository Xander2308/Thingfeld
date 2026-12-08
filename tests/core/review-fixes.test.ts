import { describe, expect, test } from 'vitest';
import { applyAction, legalActions, deployPlaces } from '../../src/core/actions';
import { resolveAttack } from '../../src/core/combat';
import { evaluate } from '../../src/core/ai';
import { CARDS } from '../../src/core/cards';
import { createMatch } from '../../src/core/match';
import type { Faction, MatchState, Rules, Unit } from '../../src/core/types';
import { unit } from './helpers';

const AP: Rules = { mode: 'ap', ap: 3, endDraw: false, multiMove: true };
const at = (units: Unit[], f: Record<'A' | 'B', Faction> = { A: 'asen', B: 'joetunn' }, map?: string): MatchState => {
  const s = createMatch(5, f, AP, 'A', map);
  return { ...s, ap: 3, units, players: { ...s.players, A: { ...s.players.A, mana: 6, maxMana: 6, hand: ['speerwurf', 'speerwurf', 'speerwurf'] } } };
};

describe('Review-Fixes', () => {
  test('Heldenkraft verfällt nicht mit der letzten Aktion', () => {
    let s = at([unit('A', 'e1_A', { uid: 'a' }), unit('B', 'furt', { uid: 'b', hp: 200, maxHp: 200 })]);
    for (let i = 0; i < 3; i++) s = applyAction(s, { type: 'play', handIndex: 0, targetUid: 'b' });
    expect(s.active).toBe('A');
    expect(legalActions(s).map((a) => a.type).sort()).toEqual(['endTurn', 'hero']);
  });
  test('Belagerungs-Meister: +20 gegen Langhäuser nach Verdopplung', () => {
    const st = unit('B', 'hain_A', { uid: 's', cardId: 'steinwerfer', atk: 20, range: 2, keywords: ['fernkampf'], level: 3 });
    expect(resolveAttack(at([st]), 's', { kind: 'hq', side: 'A' }).hqDamage).toBe(60);
  });
  test('Schmiedehammer zielt nicht auf Einheiten mit intaktem Schild', () => {
    const s = at([unit('A', 'e1_A', { uid: 'a', keywords: ['schild'] }), unit('A', 'e2_A', { uid: 'c' })], { A: 'zwerge', B: 'asen' });
    expect(legalActions(s).filter((x) => x.type === 'hero')).toEqual([{ type: 'hero', targetUid: 'c' }]);
  });
  test('KI bewertet einen intakten Schild', () => {
    const plain = at([unit('A', 'e1_A', { uid: 'a' })]);
    const shielded = at([unit('A', 'e1_A', { uid: 'a', keywords: ['schild'] })]);
    expect(evaluate(shielded, 'A')).toBeGreaterThan(evaluate(plain, 'A'));
  });
  test('Flut verkürzt keine laufende Flut', () => {
    let s = at([]);
    s = { ...s, flood: { untilTurn: s.turn + 10 }, players: { ...s.players, A: { ...s.players.A, hand: ['njoerd'] } } };
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'e1_A' });
    expect(s.flood!.untilTurn).toBe(s.turn + 10);
  });
  test('Rabenklippen: kein Sprung direkt neben die feindliche Rune', () => {
    const s = at([], { A: 'asen', B: 'joetunn' }, 'rabenklippen');
    expect(deployPlaces(s, 'A', CARDS.walkuere)).not.toContain('wald_A');
  });
});

describe('Kombo', () => {
  test('Speerwurf als zweite Karte im Zug macht 30 statt 20', () => {
    let s = at([unit('B', 'furt', { uid: 'b', hp: 100, maxHp: 100 })]);
    s = applyAction(s, { type: 'play', handIndex: 0, targetUid: 'b' });
    expect(s.units[0].hp).toBe(80);
    s = applyAction(s, { type: 'play', handIndex: 0, targetUid: 'b' });
    expect(s.units[0].hp).toBe(50);
  });
});
