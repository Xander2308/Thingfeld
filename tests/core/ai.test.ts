import { describe, expect, test } from 'vitest';
import { applyAction, legalActions } from '../../src/core/actions';
import { chooseAction } from '../../src/core/ai';
import { createMatch } from '../../src/core/match';
import { distance } from '../../src/core/map';
import type { MatchState, Unit } from '../../src/core/types';
import { unit } from './helpers';

const base = () => createMatch(7, { A: 'asen', B: 'joetunn' });
const withUnits = (s: MatchState, units: Unit[]): MatchState => ({ ...s, units });
const isLegal = (s: MatchState, a: ReturnType<typeof chooseAction>) =>
  legalActions(s).some((x) => JSON.stringify(x) === JSON.stringify(a));

describe('einfache KI', () => {
  test('nimmt den Sieg per HQ-Angriff', () => {
    let s = withUnits(base(), [unit('A', 'e2_B', { uid: 'a', atk: 30 }), unit('B', 'furt', { uid: 'b', hp: 10, maxHp: 10 })]);
    s = { ...s, players: { ...s.players, B: { ...s.players.B, hqHp: 3 } } };
    expect(chooseAction(s)).toEqual({ type: 'attack', uid: 'a', target: { kind: 'hq', side: 'B' } });
  });

  test('tötet eine Einheit ohne eigenes Risiko statt zu skippen', () => {
    const s = withUnits(base(), [
      unit('A', 'bach_A', { uid: 'a', atk: 30, hp: 50, maxHp: 50, move: 0 }),
      unit('B', 'furt', { uid: 'b', atk: 10, hp: 20, maxHp: 20 }),
    ]);
    expect(chooseAction(s)).toEqual({ type: 'attack', uid: 'a', target: { kind: 'unit', uid: 'b' } });
  });

  test('spielt eine Einheit statt zu skippen', () => {
    let s = { ...base(), players: { ...base().players, A: { ...base().players.A, hand: ['schildmaid'] } } };
    s = applyAction(s, { type: 'skipFeld' });
    expect(chooseAction(s).type).toBe('play');
  });

  test('200 KI-gegen-KI-Partien laufen fehlerfrei durch', () => {
    let ended = 0;
    for (let seed = 1; seed <= 200; seed++) {
      let s = createMatch(seed, { A: seed % 2 ? 'asen' : 'joetunn', B: seed % 2 ? 'joetunn' : 'asen' });
      let steps = 0;
      while (!s.winner && s.turn <= 200) {
        const a = chooseAction(s);
        if (steps % 25 === 0) expect(isLegal(s, a)).toBe(true);
        s = applyAction(s, a);
        steps++;
      }
      if (s.winner) ended++;
    }
    expect(ended).toBeGreaterThan(190);
  }, 120_000);

  test('Zugwahl bei vollem Brett im Schnitt unter 50 ms', () => {
    const places = ['e1_A', 'e2_A', 'e3_A', 'bach_A', 'hain_A', 'hof_A', 'ausguck_A', 'rune_A', 'e1_B', 'e2_B', 'e3_B', 'bach_B', 'hain_B', 'hof_B', 'ausguck_B', 'rune_B'];
    const s = withUnits(base(), places.map((p, i) => unit(i < 8 ? 'A' : 'B', p, { uid: `p${i}`, range: i % 3 === 0 ? 2 : 1, keywords: i % 3 === 0 ? ['fernkampf'] : [] })));
    const t0 = performance.now();
    for (let i = 0; i < 10; i++) chooseAction(s);
    expect((performance.now() - t0) / 10).toBeLessThan(50);
  });
});

describe('KI rückt vor', () => {
  test('zieht eine Einheit vom eigenen Einstieg nach vorn, statt zu skippen', () => {
    const s0 = createMatch(7, { A: 'asen', B: 'joetunn' });
    const s = { ...s0, units: [unit('A', 'furt', { uid: 'lead', move: 0 }), unit('A', 'e1_A', { uid: 'a' }), unit('A', 'e3_A', { uid: 'b' })] };
    const a = chooseAction(s);
    expect(a.type).toBe('move');
    expect(['a', 'b']).toContain((a as { uid: string }).uid);
    const mv = a as { uid: string; to: string };
    const from = s.units.find((u) => u.uid === mv.uid)!.place;
    expect(distance(s.map, mv.to, 'hq_B')).toBeLessThan(distance(s.map, from, 'hq_B'));
  });
});

describe('KI im 3-Aktionen-System', () => {
  const AP3 = { mode: 'ap' as const, ap: 3, endDraw: false };

  test('zieht eine Karte, statt den Zug ungenutzt zu beenden', () => {
    let s = createMatch(7, { A: 'asen', B: 'joetunn' }, AP3);
    s = { ...s, players: { ...s.players, A: { ...s.players.A, hand: ['thor'], mana: 2, maxMana: 2 } } };
    expect(chooseAction(s).type).toBe('draw');
  });

  test('starke KI (2 Aktionen vorausschauend) schlägt die einfache meistens', () => {
    let strongWins = 0;
    let decided = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const strongSide = seed % 2 ? 'A' : 'B';
      let s = createMatch(seed, { A: 'asen', B: 'joetunn' }, AP3);
      while (!s.winner && s.turn <= 120) {
        s = applyAction(s, chooseAction(s, { depth: s.active === strongSide ? 2 : 1 }));
      }
      if (s.winner === 'A' || s.winner === 'B') {
        decided++;
        if (s.winner === strongSide) strongWins++;
      }
    }
    expect(strongWins).toBeGreaterThan(decided / 2);
  }, 300_000);
});
