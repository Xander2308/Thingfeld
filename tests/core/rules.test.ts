import { describe, expect, test } from 'vitest';
import { applyAction, legalActions } from '../../src/core/actions';
import { createMatch } from '../../src/core/match';
import type { MatchState, Rules, Unit } from '../../src/core/types';
import { unit } from './helpers';

const make = (rules: Rules, units: Unit[] = [], hand: string[] = []): MatchState => {
  const s = createMatch(4, { A: 'asen', B: 'joetunn' }, rules);
  return { ...s, ap: rules.ap ?? s.ap, units, players: { ...s.players, A: { ...s.players.A, hand: hand.length ? hand : s.players.A.hand, mana: 6, maxMana: 6 } } };
};
const AP3: Rules = { mode: 'ap', ap: 3, endDraw: true };

describe('Aktionspunkte (AP)', () => {
  test('Start in Phase aktion; wer beginnt, hat im ersten Zug 1 AP weniger', () => {
    const s = createMatch(4, { A: 'asen', B: 'joetunn' }, AP3);
    expect(s.phase).toBe('aktion');
    expect(s.ap).toBe(2);
    const t = applyAction(s, { type: 'endTurn' });
    expect(t.ap).toBe(3);
  });

  test('jede Einheit handelt einmal pro Zug, jede Aktion kostet 1 AP', () => {
    let s = make(AP3, [unit('A', 'bach_A', { uid: 'a' }), unit('A', 'hain_A', { uid: 'b' })], ['schildmaid']);
    s = applyAction(s, { type: 'move', uid: 'a', to: 'furt' });
    expect(s.ap).toBe(2);
    expect(legalActions(s).some((x) => 'uid' in x && x.uid === 'a')).toBe(false);
    s = applyAction(s, { type: 'move', uid: 'b', to: 'bach_A' });
    expect(s.ap).toBe(1);
    expect(s.active).toBe('A');
  });

  test('Karte spielen beendet den Zug nicht, kostet Mana und 1 AP', () => {
    let s = make(AP3, [], ['schildmaid', 'schildmaid']);
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'e1_A' });
    expect(s.active).toBe('A');
    expect(s.ap).toBe(2);
    expect(s.players.A.mana).toBe(5);
  });

  test('Karte ziehen kostet 1 AP', () => {
    let s = make(AP3);
    const hand = s.players.A.hand.length;
    s = applyAction(s, { type: 'draw' });
    expect(s.players.A.hand).toHaveLength(hand + 1);
    expect(s.ap).toBe(2);
  });

  test('bei 0 AP endet der Zug automatisch; Zug beenden geht jederzeit', () => {
    let s = make(AP3);
    s = applyAction(applyAction(applyAction(s, { type: 'draw' }), { type: 'draw' }), { type: 'draw' });
    expect(s.active).toBe('B');
    expect(s.ap).toBe(3);
    s = applyAction(s, { type: 'endTurn' });
    expect(s.active).toBe('A');
  });

  test('ohne Ziehen am Zugende (endDraw: false)', () => {
    let s = make({ mode: 'ap', ap: 3, endDraw: false });
    const hand = s.players.A.hand.length;
    s = applyAction(s, { type: 'endTurn' });
    expect(s.players.A.hand).toHaveLength(hand);
  });
});

describe('Frei (jede Einheit zieht und greift an)', () => {
  const FREI: Rules = { mode: 'frei', ap: 0, endDraw: true };
  test('Einheit darf erst ziehen, dann angreifen, danach nichts mehr', () => {
    let s = make(FREI, [unit('A', 'bach_A', { uid: 'a' }), unit('B', 'bach_B', { uid: 'v', hp: 90, maxHp: 90 })]);
    s = applyAction(s, { type: 'move', uid: 'a', to: 'furt' });
    expect(legalActions(s).some((x) => x.type === 'move' && x.uid === 'a')).toBe(false);
    expect(legalActions(s).some((x) => x.type === 'attack' && x.uid === 'a')).toBe(true);
    s = applyAction(s, { type: 'attack', uid: 'a', target: { kind: 'unit', uid: 'v' } });
    expect(legalActions(s).some((x) => 'uid' in x && x.uid === 'a')).toBe(false);
  });

  test('mehrere Karten pro Zug, nur durch Mana begrenzt; kein Ziehen als Aktion', () => {
    let s = make(FREI, [], ['schildmaid', 'frostling', 'schildmaid']);
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'e1_A' });
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'e2_A' });
    expect(s.units).toHaveLength(2);
    expect(legalActions(s).some((x) => x.type === 'draw')).toBe(false);
  });
});

test('klassischer Modus bleibt Standard', () => {
  const s = createMatch(4, { A: 'asen', B: 'joetunn' });
  expect(s.rules.mode).toBe('klassisch');
  expect(s.phase).toBe('feld');
});

describe('Jedes Match endet (3 Aktionen)', () => {
  test('Ragnarök: ab Runde 12 verlieren beide Langhäuser am Rundenende steigend Leben', () => {
    let s = createMatch(4, { A: 'asen', B: 'joetunn' }, { mode: 'ap', ap: 3, endDraw: false });
    const step = (x: typeof s) => applyAction(x, x.phase === 'draft' ? legalActions(x)[0] : { type: 'endTurn' });
    while (!(s.active === 'A' && s.players.A.round === 12 && s.phase !== 'draft')) s = step(s);
    expect(s.players.A.hqHp).toBe(200);
    s = step(s);
    while (s.active !== 'A') s = step(s);
    expect(s.players.A.hqHp).toBeLessThan(200);
    expect(s.players.A.hqHp).toBe(s.players.B.hqHp);
  });

  test('KI-gegen-KI im 3-Aktionen-System endet immer (einfach und stark)', async () => {
    const { chooseAction } = await import('../../src/core/ai');
    for (const depth of [1, 2] as const) {
      for (let seed = 1; seed <= 40; seed++) {
        let s = createMatch(seed, seed % 2 ? { A: 'asen', B: 'joetunn' } : { A: 'joetunn', B: 'asen' }, { mode: 'ap', ap: 3, endDraw: false, multiMove: seed % 3 === 0 });
        let steps = 0;
        while (!s.winner && steps < 3000) { s = applyAction(s, chooseAction(s, { depth })); steps++; }
        expect(s.winner, `seed ${seed} depth ${depth}`).not.toBeNull();
      }
    }
  }, 600_000);
});

describe('3 Aktionen mit freier Bewegung (multiMove)', () => {
  const R: Rules = { mode: 'ap', ap: 3, endDraw: false, multiMove: true };
  test('dieselbe Einheit darf mehrfach ziehen, jede Bewegung kostet 1 AP', () => {
    let s = make(R, [unit('A', 'e2_A', { uid: 'a' })]);
    s = applyAction(s, { type: 'move', uid: 'a', to: 'bach_A' });
    s = applyAction(s, { type: 'move', uid: 'a', to: 'furt' });
    expect(s.units[0].place).toBe('furt');
    expect(s.ap).toBe(1);
  });

  test('nach dem Angriff ist die Einheit fertig, Ziehen vorher erlaubt', () => {
    let s = make(R, [unit('A', 'bach_A', { uid: 'a' }), unit('B', 'bach_B', { uid: 'v', hp: 90, maxHp: 90 })]);
    s = applyAction(s, { type: 'move', uid: 'a', to: 'furt' });
    s = applyAction(s, { type: 'attack', uid: 'a', target: { kind: 'unit', uid: 'v' } });
    expect(legalActions(s).some((x) => 'uid' in x && x.uid === 'a')).toBe(false);
  });

  test('Standard-Regeln im Menü nutzen freie Bewegung', async () => {
    const { RULES_3AP } = await import('../../src/ui/menu');
    expect(RULES_3AP.multiMove).toBe(true);
  });
});
