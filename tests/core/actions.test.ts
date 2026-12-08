import { describe, expect, test } from 'vitest';
import { applyAction, deployPlaces, legalActions, type Action } from '../../src/core/actions';
import { CARDS } from '../../src/core/cards';
import { createMatch } from '../../src/core/match';
import type { MatchState, Side, Unit } from '../../src/core/types';
import { unit } from './helpers';

const base = () => createMatch(42, { A: 'asen', B: 'joetunn' });

function withPlayer(s: MatchState, side: Side, over: Partial<MatchState['players']['A']>): MatchState {
  return { ...s, players: { ...s.players, [side]: { ...s.players[side], ...over } } };
}
const withUnits = (s: MatchState, units: Unit[]): MatchState => ({ ...s, units });
const types = (s: MatchState) => [...new Set(legalActions(s).map((a) => a.type))].sort();

describe('Phasen', () => {
  test('in feld nur Feld-Aktionen und skipFeld', () => {
    const s = withUnits(base(), [unit('A', 'e2_A', { uid: 'x' })]);
    expect(types(s)).toEqual(['attack', 'move', 'skipFeld'].filter((t) => t !== 'attack'));
  });

  test('in karte nur play und skipKarte', () => {
    const s = applyAction(withPlayer(base(), 'A', { hand: ['schildmaid'] }), { type: 'skipFeld' });
    expect(s.phase).toBe('karte');
    expect(types(s)).toEqual(['play', 'skipKarte']);
  });

  test('frisch eingesetzte Einheit handelt nicht im selben Zug', () => {
    let s = withPlayer(base(), 'A', { hand: ['schildmaid'] });
    s = applyAction(s, { type: 'skipFeld' });
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'e2_A' });
    expect(s.units).toHaveLength(1);
    expect(s.units[0].summonedOnTurn).toBe(1);
    // B ist dran; danach wieder A: jetzt darf sie ziehen
    s = applyAction(applyAction(s, { type: 'skipFeld' }), { type: 'skipKarte' });
    expect(legalActions(s).some((a) => a.type === 'move')).toBe(true);
  });
});

describe('Mana und Zugwechsel', () => {
  test('zu teure Karte ist nicht legal, Ausspielen kostet Mana', () => {
    let s = withPlayer(base(), 'A', { hand: ['bogenschuetze', 'schildmaid'], mana: 1, maxMana: 1 });
    s = applyAction(s, { type: 'skipFeld' });
    const plays = legalActions(s).filter((a): a is Extract<Action, { type: 'play' }> => a.type === 'play');
    expect(plays.every((a) => a.handIndex === 1)).toBe(true);
  });

  test('Zugende: ziehen, Seitenwechsel, Mana-Aufbau bis 6', () => {
    let s = base();
    const handA = s.players.A.hand.length;
    s = applyAction(applyAction(s, { type: 'skipFeld' }), { type: 'skipKarte' });
    expect(s.active).toBe('B');
    expect(s.players.A.hand).toHaveLength(handA + 1);
    expect(s.players.B.round).toBe(1);
    expect(s.players.B.mana).toBe(2);
    s = applyAction(applyAction(s, { type: 'skipFeld' }), { type: 'skipKarte' });
    expect(s.players.A.maxMana).toBe(3);
    for (let i = 0; i < 20; i++) {
      if (s.phase === 'draft') s = applyAction(s, { type: 'draftPick', choice: 0 });
      s = applyAction(applyAction(s, { type: 'skipFeld' }), { type: 'skipKarte' });
    }
    expect(s.players.A.maxMana).toBe(6);
  });
});

describe('Einsetzen', () => {
  test('nur freie eigene Einstiege', () => {
    const s = withUnits(base(), [unit('A', 'e1_A')]);
    expect(deployPlaces(s, 'A', CARDS.schildmaid).sort()).toEqual(['e2_A', 'e3_A']);
  });

  test('Sprung: freie Orte der eigenen Hälfte (auch der eigene Ausguck), keine Runen', () => {
    const s = base();
    const places = deployPlaces(s, 'A', CARDS.walkuere);
    expect(places).toContain('hof_A');
    expect(places).toContain('bach_A');
    expect(places).not.toContain('furt');
    expect(places).not.toContain('e2_B');
    expect(places).toContain('ausguck_A');
    expect(places).not.toContain('ausguck_B');
    expect(places).not.toContain('rune_A');
    expect(places).not.toContain('hq_A');
  });

  test('Ausguck nur mit besetzter Plateau-Rune, Furt nie', () => {
    const plain = base();
    expect(deployPlaces(plain, 'A', CARDS.schildmaid)).not.toContain('ausguck_A');
    expect(deployPlaces(plain, 'A', CARDS.schildmaid)).not.toContain('furt');
    const held = withUnits(base(), [unit('A', 'rune_B')]);
    expect(deployPlaces(held, 'A', CARDS.schildmaid)).toContain('ausguck_A');
    expect(deployPlaces(held, 'B', CARDS.frostling)).not.toContain('ausguck_A');
    const blocked = withUnits(base(), [unit('A', 'rune_B'), unit('B', 'ausguck_A')]);
    expect(deployPlaces(blocked, 'A', CARDS.schildmaid)).not.toContain('ausguck_A');
  });

  test('Fenrir nur mit gehaltener Rune', () => {
    let s = withPlayer(base(), 'A', { faction: 'joetunn', hand: ['fenrir'], mana: 6, maxMana: 6 });
    s = applyAction(s, { type: 'skipFeld' });
    expect(types(s)).toEqual(['skipKarte']);
    s = withUnits(s, [unit('A', 'rune_A')]);
    expect(types(s)).toEqual(['play', 'skipKarte']);
  });
});

describe('Zauber', () => {
  test('Speerwurf: 1/2 überlebt, 1/1 stirbt', () => {
    let s = withPlayer(base(), 'A', { hand: ['speerwurf'] });
    s = withUnits(s, [unit('B', 'furt', { uid: 'big', hp: 30, maxHp: 30 }), unit('B', 'bach_B', { uid: 'small', hp: 20, maxHp: 20 })]);
    s = applyAction(s, { type: 'skipFeld' });
    const hit = applyAction(s, { type: 'play', handIndex: 0, targetUid: 'big' });
    expect(hit.units.find((u) => u.uid === 'big')!.hp).toBe(10);
    const kill = applyAction(s, { type: 'play', handIndex: 0, targetUid: 'small' });
    expect(kill.units.find((u) => u.uid === 'small')).toBeUndefined();
  });

  test('Zauber ohne gültiges Ziel ist nicht spielbar', () => {
    let s = withPlayer(base(), 'A', { hand: ['speerwurf'] });
    s = applyAction(s, { type: 'skipFeld' });
    expect(types(s)).toEqual(['skipKarte']);
  });
});

describe('Sieg', () => {
  test('HQ-Angriff senkt Leben, bei 0 ist Schluss', () => {
    let s = withUnits(base(), [unit('A', 'e2_B', { uid: 'a', atk: 30 })]);
    s = withPlayer(s, 'B', { hqHp: 50 });
    s = applyAction(s, { type: 'attack', uid: 'a', target: { kind: 'hq', side: 'B' } });
    expect(s.players.B.hqHp).toBe(20);
    expect(s.winner).toBeNull();
    s = applyAction(s, { type: 'skipKarte' });
    s = applyAction(applyAction(s, { type: 'skipFeld' }), { type: 'skipKarte' });
    s = applyAction(s, { type: 'attack', uid: 'a', target: { kind: 'hq', side: 'B' } });
    expect(s.winner).toBe('A');
    expect(s.phase).toBe('ende');
    expect(legalActions(s)).toEqual([]);
  });

  test('Ermüdung kann das Spiel beenden (am Rundenende)', () => {
    let s = withPlayer(base(), 'A', { deck: [], hqHp: 1 });
    s = applyAction(applyAction(s, { type: 'skipFeld' }), { type: 'skipKarte' });
    expect(s.winner).toBeNull();
    s = applyAction(applyAction(s, { type: 'skipFeld' }), { type: 'skipKarte' });
    expect(s.winner).toBe('B');
  });

  test('Ermüdung trifft am Rundenende alle mit leerem Deck gleichzeitig und steigt', () => {
    let s = withPlayer(withPlayer(base(), 'A', { deck: [] }), 'B', { deck: [] });
    const round = (x: MatchState) => {
      let y = applyAction(applyAction(x, { type: 'skipFeld' }), { type: 'skipKarte' });
      return applyAction(applyAction(y, { type: 'skipFeld' }), { type: 'skipKarte' });
    };
    s = round(s);
    expect(s.players.A.hqHp).toBe(190);
    expect(s.players.B.hqHp).toBe(190);
    s = round(s);
    expect(s.players.A.hqHp).toBe(170);
    expect(s.players.B.hqHp).toBe(170);
  });

  test('nur wer kein Deck mehr hat, nimmt Ermüdung', () => {
    let s = withPlayer(base(), 'B', { deck: [] });
    s = applyAction(applyAction(s, { type: 'skipFeld' }), { type: 'skipKarte' });
    s = applyAction(applyAction(s, { type: 'skipFeld' }), { type: 'skipKarte' });
    expect(s.players.A.hqHp).toBe(200);
    expect(s.players.B.hqHp).toBe(190);
  });

  test('fallen beide gleichzeitig: höheres Langhaus gewinnt, Gleichstand = Unentschieden', () => {
    const both = (a: number, b: number) => {
      let s = withPlayer(withPlayer(base(), 'A', { deck: [], hqHp: a }), 'B', { deck: [], hqHp: b });
      s = applyAction(applyAction(s, { type: 'skipFeld' }), { type: 'skipKarte' });
      return applyAction(applyAction(s, { type: 'skipFeld' }), { type: 'skipKarte' });
    };
    expect(both(5, 8).winner).toBe('B');
    expect(both(8, 5).winner).toBe('A');
    expect(both(5, 5).winner).toBe('draw');
    expect(both(5, 8).log).toContain('Beide Langhäuser fallen – B hat mehr übrig');
  });
});

describe('Robustheit', () => {
  test('ohne Möglichkeiten bleibt Überspringen legal und führt zu B', () => {
    let s = withUnits(base(), [unit('A', 'e1_A', { summonedOnTurn: 1 }), unit('A', 'e2_A', { summonedOnTurn: 1 }), unit('A', 'e3_A', { summonedOnTurn: 1 })]);
    s = withPlayer(s, 'A', { mana: 0, hand: ['bogenschuetze'] });
    expect(types(s)).toEqual(['skipFeld']);
    s = applyAction(s, { type: 'skipFeld' });
    expect(types(s)).toEqual(['skipKarte']);
    s = applyAction(s, { type: 'skipKarte' });
    expect(s.active).toBe('B');
  });

  test('illegale Aktion wirft', () => {
    expect(() => applyAction(base(), { type: 'skipKarte' })).toThrow();
  });

  test('deterministisch: gleiche Folge, gleicher Zustand', () => {
    const run = () => {
      let s = base();
      for (let i = 0; i < 12; i++) s = applyAction(s, legalActions(s)[0]);
      return s;
    };
    expect(run()).toEqual(run());
  });
});

describe('Protokoll', () => {
  test('Bewegung und Angriff erscheinen im Log', () => {
    let s = withUnits(base(), [unit('A', 'bach_A', { uid: 'a', cardId: 'berserker' }), unit('B', 'bach_B', { uid: 'b', cardId: 'frostling' })]);
    s = applyAction(s, { type: 'move', uid: 'a', to: 'furt' });
    expect(s.log.at(-1)).toBe('A: Berserker zieht nach Furt');
    s = applyAction(s, { type: 'skipKarte' });
    s = applyAction(s, { type: 'attack', uid: 'b', target: { kind: 'unit', uid: 'a' } });
    expect(s.log.at(-1)).toMatch(/^B: Frostling greift Berserker an \(\d+ Schaden, \d+ zurück\)$/);
  });
});

describe('Verlauf', () => {
  test('Zugwechsel schreibt eine Trennzeile mit Zugnummer und Seite', () => {
    const s = applyAction(applyAction(base(), { type: 'skipFeld' }), { type: 'skipKarte' });
    expect(s.log).toContain('— Zug 2: B —');
  });

  test('Kill wird protokolliert', () => {
    let s = withUnits(base(), [unit('A', 'bach_A', { uid: 'a', cardId: 'berserker', atk: 50, hp: 90, maxHp: 90 }), unit('B', 'furt', { uid: 'b', cardId: 'frostling', hp: 10, maxHp: 10 })]);
    s = applyAction(s, { type: 'attack', uid: 'a', target: { kind: 'unit', uid: 'b' } });
    expect(s.log).toContain('✝ Frostling fällt');
  });
});

describe('Verlauf Details', () => {
  test('Ausspielen nennt Ort bzw. Ziel', () => {
    let s = withPlayer(base(), 'A', { hand: ['schildmaid', 'speerwurf'], mana: 3, maxMana: 3 });
    s = withUnits(s, [unit('B', 'furt', { uid: 'b', cardId: 'frostling', hp: 40, maxHp: 40 })]);
    s = applyAction(s, { type: 'skipFeld' });
    const a = applyAction(s, { type: 'play', handIndex: 0, place: 'e2_A' });
    expect(a.log).toContain('A spielt Schildmaid auf Einstieg 2');
    const b = applyAction(s, { type: 'play', handIndex: 1, targetUid: 'b' });
    expect(b.log).toContain('A spielt Speerwurf auf Frostling');
  });

  test('Zug ohne Aktion wird als gepasst vermerkt', () => {
    const s = applyAction(applyAction(base(), { type: 'skipFeld' }), { type: 'skipKarte' });
    expect(s.log).toContain('A passt');
  });
});
