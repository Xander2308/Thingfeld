import { describe, expect, test } from 'vitest';
import { applyAction, legalActions } from '../../src/core/actions';
import { effectiveAtk, effectiveRange } from '../../src/core/abilities';
import { CARDS, STARTDECK } from '../../src/core/cards';
import { attackTargets } from '../../src/core/combat';
import { rarityWeights, runeCount } from '../../src/core/draft';
import { createMatch } from '../../src/core/match';
import type { MatchState, Side, Unit } from '../../src/core/types';
import { unit } from './helpers';

const base = () => createMatch(21, { A: 'asen', B: 'joetunn' });
const withBanners = (s: MatchState, side: Side, ids: string[]): MatchState => ({ ...s, banners: { ...s.banners, [side]: ids } });
const at = (units: Unit[], over: Partial<MatchState> = {}): MatchState => ({ ...base(), units, ...over });
const passRound = (s: MatchState) => {
  let x = s;
  for (let i = 0; i < 2; i++) {
    if (x.phase === 'draft') x = applyAction(x, legalActions(x)[0]);
    if (x.phase === 'feld') x = applyAction(x, { type: 'skipFeld' });
    x = applyAction(x, { type: 'skipKarte' });
  }
  return x;
};

describe('Runen-Druck', () => {
  test('jede gehaltene Rune macht am Rundenende 10 Schaden am gegnerischen Langhaus', () => {
    const s = passRound(at([unit('A', 'rune_A'), unit('A', 'rune_B'), unit('B', 'furt')]));
    expect(s.players.B.hqHp).toBe(180);
    expect(s.players.A.hqHp).toBe(200);
  });

  test('Runenmeister: Runen zählen doppelt (Druck und Draft)', () => {
    const s0 = withBanners(at([unit('A', 'rune_A')]), 'A', ['runenmeister']);
    expect(runeCount(s0, 'A')).toBe(2);
    expect(passRound(s0).players.B.hqHp).toBe(180);
    expect(rarityWeights(runeCount(s0, 'A')).legendaer).toBe(13);
  });
});

describe('Banner ausspielen', () => {
  test('Banner belegt einen der zwei Plätze und bleibt liegen', () => {
    let s = { ...base(), players: { ...base().players, A: { ...base().players.A, hand: ['kriegsbanner'], mana: 3, maxMana: 3 } } };
    s = applyAction(s, { type: 'skipFeld' });
    expect(legalActions(s)).toContainEqual({ type: 'play', handIndex: 0 });
    s = applyAction(s, { type: 'play', handIndex: 0 });
    expect(s.banners.A).toEqual(['kriegsbanner']);
    expect(s.players.A.hand).not.toContain('kriegsbanner');
  });

  test('bei vollen Plätzen ersetzt ein neues Banner ein gewähltes', () => {
    let s = withBanners(base(), 'A', ['kriegsbanner', 'odinsauge']);
    s = { ...s, players: { ...s.players, A: { ...s.players.A, hand: ['rudelhorn'], mana: 3, maxMana: 3 } } };
    s = applyAction(s, { type: 'skipFeld' });
    const plays = legalActions(s).filter((a) => a.type === 'play');
    expect(plays).toEqual([{ type: 'play', handIndex: 0, slot: 0 }, { type: 'play', handIndex: 0, slot: 1 }]);
    s = applyAction(s, { type: 'play', handIndex: 0, slot: 1 });
    expect(s.banners.A).toEqual(['kriegsbanner', 'rudelhorn']);
  });

  test('jedes Startdeck enthält ein Banner und hat 15 Karten', () => {
    for (const f of ['asen', 'joetunn'] as const) {
      expect(STARTDECK[f]).toHaveLength(15);
      expect(STARTDECK[f].some((id) => CARDS[id].type === 'banner')).toBe(true);
    }
  });
});

describe('Banner-Wirkungen', () => {
  test('Kriegsbanner: eigene Einheiten +15 % Angriff', () => {
    const u = unit('A', 'furt', { atk: 40 });
    expect(effectiveAtk(withBanners(at([u]), 'A', ['kriegsbanner']), u)).toBe(46);
    expect(effectiveAtk(withBanners(at([u]), 'B', ['kriegsbanner']), u)).toBe(40);
  });

  test('Schildstandarte: eigene Einheiten erleiden 15 % weniger Schaden', () => {
    let s = withBanners(at([unit('B', 'bach_A', { uid: 'a', atk: 40, hp: 90, maxHp: 90 }), unit('A', 'furt', { uid: 'd', atk: 0, hp: 100, maxHp: 100 })], { active: 'B' }), 'A', ['schildstandarte']);
    s = applyAction(s, { type: 'attack', uid: 'a', target: { kind: 'unit', uid: 'd' } });
    expect(s.units.find((u) => u.uid === 'd')!.hp).toBe(66); // 40 × 0,85 = 34
  });

  test('Rudelhorn: alle eigenen Einheiten haben Rudel', () => {
    const u = unit('A', 'furt', { atk: 20 });
    const s = withBanners(at([u, unit('A', 'bach_A'), unit('A', 'bach_B')]), 'A', ['rudelhorn']);
    expect(effectiveAtk(s, u)).toBe(40);
  });

  test('Odins Auge: eigene Fernkämpfer +1 Reichweite', () => {
    const bow = unit('A', 'bach_A', { range: 2, keywords: ['fernkampf'] });
    expect(effectiveRange(withBanners(at([bow]), 'A', ['odinsauge']), bow, 'furt')).toBe(3);
  });

  test('Walhalls Ruf: eigener Kill heilt das Langhaus um 10', () => {
    let s = withBanners(at([unit('A', 'bach_A', { uid: 'a', atk: 50, hp: 90, maxHp: 90 }), unit('B', 'furt', { uid: 'v', atk: 0, hp: 10, maxHp: 10 })]), 'A', ['walhallsruf']);
    s = { ...s, players: { ...s.players, A: { ...s.players.A, hqHp: 150 } } };
    s = applyAction(s, { type: 'attack', uid: 'a', target: { kind: 'unit', uid: 'v' } });
    expect(s.players.A.hqHp).toBe(160);
  });

  test('Frostaltar: Angriffe im Tal frieren das Ziel ein', () => {
    let s = withBanners(at([unit('A', 'bach_A', { uid: 'a', atk: 10, hp: 90, maxHp: 90 }), unit('B', 'furt', { uid: 'v', atk: 0, hp: 90, maxHp: 90 })]), 'A', ['frostaltar']);
    s = applyAction(s, { type: 'attack', uid: 'a', target: { kind: 'unit', uid: 'v' } });
    expect(s.units.find((u) => u.uid === 'v')!.frozenUntilTurn).toBe(s.turn + 2);
  });

  test('Yggdrasils Wurzel: Zugbeginn heilt alle eigenen Einheiten 10', () => {
    let s = withBanners(at([unit('B', 'furt', { uid: 'x', hp: 10, maxHp: 50 })]), 'B', ['yggdrasil']);
    s = applyAction(applyAction(s, { type: 'skipFeld' }), { type: 'skipKarte' });
    expect(s.units.find((u) => u.uid === 'x')!.hp).toBe(20);
  });

  test('Belagerungsturm: eigene Einheiten greifen das Langhaus aus 2 Feldern an', () => {
    const s = withBanners(at([unit('A', 'bach_B', { uid: 'a' })]), 'A', ['belagerungsturm']);
    expect(attackTargets(s, 'a')).toContainEqual({ kind: 'hq', side: 'B' });
    expect(attackTargets(at([unit('A', 'bach_B', { uid: 'a' })]), 'a')).not.toContainEqual({ kind: 'hq', side: 'B' });
  });
});

test('Runen-Druck wirkt am Ende des eigenen Zugs (fair für beide Seiten)', () => {
  let s = at([unit('A', 'rune_A')]);
  s = applyAction(applyAction(s, { type: 'skipFeld' }), { type: 'skipKarte' });
  expect(s.players.B.hqHp).toBe(190);
});
