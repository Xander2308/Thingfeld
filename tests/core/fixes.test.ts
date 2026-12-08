import { describe, expect, test } from 'vitest';
import { applyAction, deployPlaces, legalActions } from '../../src/core/actions';
import { CARDS } from '../../src/core/cards';
import { createMatch } from '../../src/core/match';
import type { MatchState, Rules, Unit } from '../../src/core/types';
import { unit } from './helpers';

const AP: Rules = { mode: 'ap', ap: 3, endDraw: false, multiMove: true };
const base = (rules?: Rules) => createMatch(31, { A: 'asen', B: 'joetunn' }, rules);
const at = (units: Unit[], over: Partial<MatchState> = {}, rules?: Rules): MatchState => ({ ...base(rules), units, ...over });

describe('Fixes aus dem Code-Review', () => {
  test('Bonus überspringen bei 0 AP beendet den Zug', () => {
    let s = at([unit('A', 'furt', { uid: 'b', cardId: 'berserker', atk: 90, hp: 90, maxHp: 90 }), unit('B', 'bach_A', { uid: 'v1', atk: 0, hp: 10, maxHp: 10 }), unit('B', 'bach_B', { uid: 'v2', atk: 0, hp: 90, maxHp: 90 })], { ap: 1 }, AP);
    s = applyAction(s, { type: 'attack', uid: 'b', target: { kind: 'unit', uid: 'v1' } });
    expect(s.bonus).not.toBeNull();
    s = applyAction(s, { type: 'skipFeld' });
    expect(s.active).toBe('B');
  });

  test('Walhall-Rückkehr respektiert das Einheitenlimit', () => {
    const own = ['e1_A', 'e3_A', 'hain_A', 'hof_A'].map((p) => unit('A', p));
    let s = at([...own, unit('A', 'furt', { uid: 'ein', cardId: 'einherjar', atk: 0, hp: 10, maxHp: 10 }), unit('B', 'bach_A', { uid: 'att', atk: 90, hp: 90, maxHp: 90 })], { active: 'B' });
    s = { ...s, players: { ...s.players, A: { ...s.players.A } } };
    s = applyAction(s, { type: 'attack', uid: 'att', target: { kind: 'unit', uid: 'ein' } });
    expect(s.units.filter((u) => u.side === 'A').length).toBeLessThanOrEqual(5);
    // Mit 4 eigenen Einheiten (Einherjar war die 5.) darf er zurück
    expect(s.units.some((u) => u.cardId === 'einherjar')).toBe(true);
  });

  test('Walhall: kein Rückkehrer, wenn schon 5 eigene Einheiten stehen', () => {
    const own = ['e1_A', 'e3_A', 'hain_A', 'hof_A', 'wald_A'].map((p) => unit('A', p));
    let s = at([...own, unit('A', 'furt', { uid: 'ein', cardId: 'einherjar', atk: 0, hp: 10, maxHp: 10 }), unit('B', 'bach_A', { uid: 'att', atk: 90, hp: 90, maxHp: 90 })], { active: 'B' });
    s = applyAction(s, { type: 'attack', uid: 'att', target: { kind: 'unit', uid: 'ein' } });
    expect(s.units.filter((u) => u.side === 'A').length).toBe(5);
  });

  test('Sumpfgift-Tod löst Walhall aus', () => {
    let s = at([unit('B', 'bach_B', { uid: 'h', cardId: 'moorhexe', level: 3 }), unit('A', 'furt', { uid: 'ein', cardId: 'einherjar', atk: 0, hp: 10, maxHp: 10 })]);
    s = applyAction(applyAction(s, { type: 'skipFeld' }), { type: 'skipKarte' });
    const back = s.units.find((u) => u.cardId === 'einherjar');
    expect(back?.returned).toBe(true);
  });

  test('Sprung setzt nicht ins geflutete Tal', () => {
    const s = at([], { flood: { untilTurn: 9 } });
    const places = deployPlaces(s, 'A', CARDS.walkuere);
    expect(places).not.toContain('furt');
    expect(places).not.toContain('bach_A');
  });

  test('Brückensturz versetzt nicht ins geflutete Tal', () => {
    let s = at([unit('B', 'bruecke_A', { uid: 'v' }), unit('A', 'wald_A'), unit('A', 'hof_A')], { flood: { untilTurn: 9 } });
    s = { ...s, players: { ...s.players, A: { ...s.players.A, hand: ['brueckensturz'], mana: 6 } } };
    s = applyAction(applyAction(s, { type: 'skipFeld' }), { type: 'play', handIndex: 0, place: 'bruecke_A' });
    const v = s.units.find((u) => u.uid === 'v');
    expect(v === undefined || v.place === 'ausguck_A').toBe(true);
  });

  test('ein liegendes Banner kann nicht doppelt gelegt werden', () => {
    let s: MatchState = { ...base(), banners: { A: ['kriegsbanner'], B: [] } };
    s = { ...s, players: { ...s.players, A: { ...s.players.A, hand: ['kriegsbanner'], mana: 6 } } };
    s = applyAction(s, { type: 'skipFeld' });
    expect(legalActions(s).some((a) => a.type === 'play')).toBe(false);
  });

  test('beim Ersetzen kann nicht durch dasselbe Banner ersetzt werden', () => {
    let s: MatchState = { ...base(), banners: { A: ['kriegsbanner', 'odinsauge'], B: [] } };
    s = { ...s, players: { ...s.players, A: { ...s.players.A, hand: ['odinsauge'], mana: 6 } } };
    s = applyAction(s, { type: 'skipFeld' });
    expect(legalActions(s).some((a) => a.type === 'play')).toBe(false);
  });

  test('Sprung setzt nicht direkt auf ein Runenfeld', () => {
    const s = at([]);
    const runes = s.map.places.filter((p) => p.rune).map((p) => p.id);
    expect(runes.length).toBeGreaterThan(0);
    for (const id of ['walkuere', 'odinsrabe']) {
      const places = deployPlaces(s, 'A', CARDS[id]);
      for (const r of runes) expect(places).not.toContain(r);
    }
  });
});

describe('Münzwurf: wer beginnt', () => {
  test('B beginnt, A bekommt im ersten Zug ein Mana mehr', async () => {
    const { createMatch } = await import('../../src/core/match');
    const { applyAction: ap } = await import('../../src/core/actions');
    let s = createMatch(7, { A: 'asen', B: 'joetunn' }, undefined, 'B');
    expect(s.active).toBe('B');
    expect(s.first).toBe('B');
    const bMana = s.players.B.maxMana;
    // B beendet den Zug (alle Phasen überspringen)
    for (let i = 0; i < 6 && s.active === 'B'; i++) {
      const types = ['endTurn', 'skipKarte', 'skipFeld'] as const;
      let done = false;
      for (const t of types) { try { s = ap(s, { type: t }); done = true; break; } catch { /* nächste */ } }
      if (!done) break;
    }
    expect(s.active).toBe('A');
    expect(s.players.A.mana).toBe(bMana + 1);
  });
});
