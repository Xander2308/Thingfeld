import { describe, expect, test } from 'vitest';
import { applyAction, legalActions } from '../../src/core/actions';
import { attackTargets } from '../../src/core/combat';
import { CARDS, draftPool } from '../../src/core/cards';
import { createMatch, HQ_HP } from '../../src/core/match';
import type { MatchState, Rules, Side, Unit } from '../../src/core/types';
import { unit } from './helpers';

const AP: Rules = { mode: 'ap', ap: 3, endDraw: false, multiMove: true };
const base = () => createMatch(31, { A: 'asen', B: 'joetunn' }, AP);
const at = (units: Unit[], over: Partial<MatchState> = {}): MatchState => ({ ...base(), units, ...over });
const withHand = (s: MatchState, hand: string[], side: Side = 'A'): MatchState => ({
  ...s, players: { ...s.players, [side]: { ...s.players[side], hand, mana: 6, maxMana: 6 } },
});

describe('Ereigniskarten', () => {
  test('sind neutral, im Draft und als Ereignis markiert', () => {
    const ids = ['fjordfrost', 'bergnebel', 'freyas_segen', 'fimbulwinter', 'odins_blick', 'ragnaroeks_vorbote'];
    for (const id of ids) {
      expect(CARDS[id].event, id).toBe(true);
      expect(CARDS[id].faction).toBe('neutral');
      expect(draftPool('asen')).toContain(id);
    }
    expect(CARDS.odins_blick.cost).toBe(2);
  });

  test('Fjordfrost: niemand kann ziehen, Angreifen geht – bis Ende des eigenen nächsten Zugs', () => {
    let s = withHand(at([unit('A', 'bach_A', { uid: 'a' }), unit('B', 'furt', { uid: 'b' })]), ['fjordfrost']);
    s = applyAction(s, { type: 'play', handIndex: 0 });
    expect(legalActions(s).some((x) => x.type === 'move')).toBe(false);
    expect(legalActions(s).some((x) => x.type === 'attack')).toBe(true);
    s = applyAction(s, { type: 'endTurn' }); // Gegner
    expect(legalActions(s).some((x) => x.type === 'move')).toBe(false);
    s = applyAction(s, { type: 'endTurn' }); // eigener nächster Zug
    expect(legalActions(s).some((x) => x.type === 'move')).toBe(false);
    s = applyAction(s, { type: 'endTurn' }); // vorbei
    expect(legalActions(s).some((x) => x.type === 'move')).toBe(true);
  });

  test('Bergnebel: auf den Höhen kein Angriff hin oder von dort', () => {
    let s = withHand(at([unit('A', 'ausguck_A', { uid: 'a', range: 2 }), unit('B', 'rune_B', { uid: 'b' }), unit('B', 'bruecke_A', { uid: 'c' })]), ['bergnebel']);
    expect(attackTargets(s, 'a').length).toBeGreaterThan(0);
    s = applyAction(s, { type: 'play', handIndex: 0 });
    expect(attackTargets(s, 'a')).toEqual([]);
    expect(attackTargets(s, 'c').some((t) => t.kind === 'unit' && t.uid === 'a')).toBe(false);
  });

  test('Freyas Segen heilt eigene Einheiten und Langhaus um 20 (bis zum Maximum)', () => {
    let s = withHand(at([unit('A', 'bach_A', { uid: 'a', hp: 5, maxHp: 30 }), unit('A', 'hof_A', { uid: 'c', hp: 30, maxHp: 30 }), unit('B', 'furt', { uid: 'b', hp: 5, maxHp: 30 })]), ['freyas_segen']);
    s = { ...s, players: { ...s.players, A: { ...s.players.A, hqHp: HQ_HP - 4 } } };
    s = applyAction(s, { type: 'play', handIndex: 0 });
    const hp = (uid: string) => s.units.find((u) => u.uid === uid)!.hp;
    expect([hp('a'), hp('c'), hp('b')]).toEqual([25, 30, 5]);
    expect(s.players.A.hqHp).toBe(HQ_HP);
  });

  test('Fimbulwinter: 10 Schaden an allen Einheiten, Tote werden verarbeitet', () => {
    let s = withHand(at([unit('A', 'bach_A', { uid: 'a', hp: 10, maxHp: 10 }), unit('B', 'furt', { uid: 'b', hp: 30, maxHp: 30 })]), ['fimbulwinter']);
    s = applyAction(s, { type: 'play', handIndex: 0 });
    expect(s.units.map((u) => [u.uid, u.hp])).toEqual([['b', 20]]);
  });

  test('Odins Blick zieht 2, Ragnaröks Vorbote trifft beide Langhäuser mit 20', () => {
    let s = withHand(at([]), ['odins_blick', 'ragnaroeks_vorbote']);
    s = applyAction(s, { type: 'play', handIndex: 0 });
    expect(s.players.A.hand.length).toBe(3);
    const i = s.players.A.hand.indexOf('ragnaroeks_vorbote');
    s = { ...s, eventPlayed: false, players: { ...s.players, A: { ...s.players.A, mana: 6 } } };
    s = applyAction(s, { type: 'play', handIndex: i });
    expect([s.players.A.hqHp, s.players.B.hqHp]).toEqual([HQ_HP - 20, HQ_HP - 20]);
  });

  test('höchstens ein Ereignis pro Zug', () => {
    let s = withHand(at([]), ['odins_blick', 'bergnebel']);
    s = applyAction(s, { type: 'play', handIndex: 0 });
    const plays = legalActions(s).filter((x) => x.type === 'play').map((x) => (x.type === 'play' ? s.players.A.hand[x.handIndex] : ''));
    expect(plays).not.toContain('bergnebel');
    s = applyAction(applyAction(s, { type: 'endTurn' }), { type: 'endTurn' });
    expect(s.eventPlayed).toBe(false);
  });
});
