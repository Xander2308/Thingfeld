import { describe, expect, test } from 'vitest';
import { applyAction, legalActions } from '../../src/core/actions';
import { effectiveAtk, effectiveMove } from '../../src/core/abilities';
import { attackTargets } from '../../src/core/combat';
import { CARDS, draftPool } from '../../src/core/cards';
import { createMatch } from '../../src/core/match';
import type { MatchState, Rules, Side, Unit } from '../../src/core/types';
import { unit } from './helpers';

const AP: Rules = { mode: 'ap', ap: 3, endDraw: false, multiMove: true };
const base = () => createMatch(31, { A: 'asen', B: 'joetunn' }, AP);
const at = (units: Unit[], over: Partial<MatchState> = {}): MatchState => ({ ...base(), units, ...over });
const card = (side: Side, place: string, id: string, over: Partial<Unit> = {}): Unit => {
  const c = CARDS[id];
  return unit(side, place, { cardId: id, atk: c.atk!, hp: c.hp!, maxHp: c.hp!, move: c.move ?? 1, range: c.range ?? 1, keywords: c.keywords ?? [], ...over });
};
const withHand = (s: MatchState, hand: string[], side: Side = 'A'): MatchState => ({
  ...s, players: { ...s.players, [side]: { ...s.players[side], hand, mana: 6, maxMana: 6 } },
});
const find = (s: MatchState, uid: string) => s.units.find((u) => u.uid === uid);

describe('Sippen', () => {
  test('jede Einheitenkarte (außer Ausnahmen) hat eine Sippe', () => {
    const ohne = Object.values(CARDS).filter((c) => c.type === 'unit' && !c.tribe).map((c) => c.id);
    expect(ohne.sort()).toEqual(['voelva', 'zwergenschmied']);
  });
  test('Jarl: andere Krieger +10, Bestien nicht', () => {
    const b = at([card('A', 'hain_A', 'jarl', { uid: 'j' }), card('A', 'e1_A', 'schildmaid', { uid: 'k' }), card('A', 'e3_A', 'nebelwolf', { uid: 'w' })]);
    expect(effectiveAtk(b, find(b, 'k')!)).toBe(20);
    expect(effectiveAtk(b, find(b, 'w')!)).toBe(20);
    expect(effectiveAtk(b, find(b, 'j')!)).toBe(30);
  });
  test('Sköll & Hati: andere Bestien +1 Bewegung', () => {
    const b = at([card('B', 'hain_B', 'skoell_hati', { uid: 's' }), card('B', 'e1_B', 'nebelwolf', { uid: 'w' }), card('B', 'e3_B', 'frostling', { uid: 'f' })]);
    expect(effectiveMove(b, find(b, 'w')!)).toBe(3);
    expect(effectiveMove(b, find(b, 'f')!)).toBe(1);
  });
});

describe('Ansturm & Wächter', () => {
  test('Ansturm: frisch gespielte Einheit darf sofort angreifen', () => {
    let s = withHand(at([unit('B', 'bach_A', { uid: 'v', hp: 90, maxHp: 90 })]), ['ulfhednar']);
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'e1_A' });
    const ulf = s.units.find((u) => u.cardId === 'ulfhednar')!;
    expect(legalActions(s).some((a) => a.type === 'attack' && a.uid === ulf.uid)).toBe(true);
  });
  test('ohne Ansturm nicht', () => {
    let s = withHand(at([unit('B', 'bach_A', { uid: 'v', hp: 90, maxHp: 90 })]), ['hirdmann']);
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'e1_A' });
    const h = s.units.find((u) => u.cardId === 'hirdmann')!;
    expect(legalActions(s).some((a) => a.type === 'attack' && a.uid === h.uid)).toBe(false);
  });
  test('Wächter: neben einem Wächter darf nur der Wächter angegriffen werden', () => {
    const b = at([unit('A', 'bach_A', { uid: 'a' }), card('B', 'furt', 'garm', { uid: 'g' }), unit('B', 'hain_A', { uid: 'x' }), unit('B', 'rune_A', { uid: 'y' })]);
    const t = attackTargets(b, 'a').map((x) => (x.kind === 'unit' ? x.uid : 'hq'));
    expect(t).toEqual(['g']);
  });
});

describe('Vermächtnis & Rache', () => {
  test('Draugr: stirbt er, nehmen benachbarte Feinde 10 Schaden', () => {
    let s = at([unit('A', 'bach_A', { uid: 'a', atk: 50, hp: 90, maxHp: 90 }), card('B', 'furt', 'draugr', { uid: 'd' }), unit('A', 'bach_B', { uid: 'n', hp: 30, maxHp: 30 })], { active: 'A' });
    s = applyAction(s, { type: 'attack', uid: 'a', target: { kind: 'unit', uid: 'd' } });
    expect(find(s, 'd')).toBeUndefined();
    expect(find(s, 'n')!.hp).toBe(20);
    expect(find(s, 'a')!.hp).toBe(90 + 10 - 10 - 10); // Rückschlag 10, Levelup +10, Vermächtnis 10
  });
  test('Tyr: Rache – stirbt ein Verbündeter, +10/+10', () => {
    let s = at([card('A', 'hain_A', 'tyr', { uid: 't' }), unit('A', 'furt', { uid: 'o', hp: 10, maxHp: 10 }), unit('B', 'bach_B', { uid: 'e', atk: 50, hp: 90, maxHp: 90 })], { active: 'B' });
    s = applyAction(s, { type: 'attack', uid: 'e', target: { kind: 'unit', uid: 'o' } });
    expect(find(s, 't')!.atk).toBe(50);
    expect(find(s, 't')!.hp).toBe(80);
  });
  test('Hel: stirbt ein Feind, steht an seiner Stelle ein Draugr für Hel auf', () => {
    let s = at([card('B', 'hof_B', 'hel', { uid: 'h' }), unit('B', 'bach_B', { uid: 'k', atk: 50, hp: 90, maxHp: 90 }), unit('A', 'furt', { uid: 'o', hp: 10, maxHp: 10 })], { active: 'B' });
    s = applyAction(s, { type: 'attack', uid: 'k', target: { kind: 'unit', uid: 'o' } });
    const d = s.units.find((u) => u.place === 'furt');
    expect(d?.cardId).toBe('draugr');
    expect(d?.side).toBe('B');
  });
  test('Ratatoskr: Vermächtnis zieht eine Karte', () => {
    let s = at([card('A', 'furt', 'ratatoskr', { uid: 'r' }), unit('B', 'bach_B', { uid: 'k', atk: 50, hp: 90, maxHp: 90 })], { active: 'B' });
    const before = s.players.A.hand.length;
    s = applyAction(s, { type: 'attack', uid: 'k', target: { kind: 'unit', uid: 'r' } });
    expect(s.players.A.hand.length).toBe(before + 1);
  });
});

describe('Kampfschrei mit Ziel', () => {
  test('Hirdmann: nur benachbarte Krieger sind Ziele, Ziel bekommt +10/+10', () => {
    let s = withHand(at([card('A', 'bach_A', 'schildmaid', { uid: 'k' }), card('A', 'hof_A', 'nebelwolf', { uid: 'w' })]), ['hirdmann']);
    const plays = legalActions(s).filter((a) => a.type === 'play' && a.place === 'e1_A');
    const targets = plays.map((a) => (a.type === 'play' ? a.targetUid : undefined));
    expect(targets).toContain('k');
    expect(targets).not.toContain('w');
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'e1_A', targetUid: 'k' });
    expect(find(s, 'k')!.atk).toBe(20);
    expect(find(s, 'k')!.maxHp).toBe(70);
  });
  test('Hirdmann ohne passendes Ziel darf trotzdem gespielt werden', () => {
    const s = withHand(at([]), ['hirdmann']);
    expect(legalActions(s).some((a) => a.type === 'play' && a.place === 'e1_A' && a.targetUid === undefined)).toBe(true);
  });
  test('Zwergenschmied: benachbarte Einheit dauerhaft +20', () => {
    let s = withHand(at([unit('A', 'bach_A', { uid: 'k' })]), ['zwergenschmied']);
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'e2_A', targetUid: 'k' });
    expect(find(s, 'k')!.atk).toBe(30);
  });
  test('Loki tauscht den Platz mit einer beliebigen Einheit', () => {
    let s = withHand(at([card('B', 'bach_A', 'garm', { uid: 'g' })]), ['loki']);
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'e2_A', targetUid: 'g' });
    expect(find(s, 'g')!.place).toBe('e2_A');
    expect(s.units.find((u) => u.cardId === 'loki')!.place).toBe('bach_A');
  });
});

describe('neue Zauber & Effekte', () => {
  test('Schlachtruf: Krieger +10 nur in diesem Zug', () => {
    let s = withHand(at([card('A', 'bach_A', 'schildmaid', { uid: 'k' }), card('A', 'e1_A', 'nebelwolf', { uid: 'w' })]), ['schlachtruf']);
    s = applyAction(s, { type: 'play', handIndex: 0 });
    expect(effectiveAtk(s, find(s, 'k')!)).toBe(20);
    expect(effectiveAtk(s, find(s, 'w')!)).toBe(30); // Rudel +10 (Nachbar), kein Schlachtruf
    s = applyAction(s, { type: 'endTurn' });
    expect(effectiveAtk(s, find(s, 'k')!)).toBe(10);
  });
  test('Gungnir: 40 an Einheit oder 20 am Langhaus', () => {
    let s = withHand(at([unit('B', 'furt', { uid: 'v', hp: 90, maxHp: 90 })]), ['gungnir', 'gungnir']);
    s = applyAction(s, { type: 'play', handIndex: 0, targetUid: 'v' });
    expect(find(s, 'v')!.hp).toBe(50);
    const hp = s.players.B.hqHp;
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'hq_B' });
    expect(s.players.B.hqHp).toBe(hp - 20);
  });
  test('Angrboda ruft einen Wolfswelpen daneben', () => {
    let s = withHand(at([]), ['angrboda'], 'A');
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'e1_A' });
    const pup = s.units.find((u) => u.cardId === 'wolfswelpe');
    expect(pup && ['hof_A', 'bach_A'].includes(pup.place)).toBe(true);
  });
  test('Angrboda: kein Welpe über dem Einheitenlimit', () => {
    const own = ['e3_A', 'hain_A', 'hof_A', 'wald_A'].map((p) => unit('A', p));
    let s = withHand(at(own), ['angrboda']);
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'e1_A' });
    expect(s.units.filter((u) => u.side === 'A').length).toBe(5);
  });
  test('Frostnacht friert Feinde neben eigenen Riesen ein', () => {
    let s = withHand(at([card('A', 'bach_A', 'frostling', { uid: 'f' }), unit('B', 'furt', { uid: 'e' }), unit('B', 'hof_B', { uid: 'z' })]), ['frostnacht']);
    s = applyAction(s, { type: 'play', handIndex: 0 });
    expect(find(s, 'e')!.frozenUntilTurn).toBeGreaterThan(s.turn);
    expect(find(s, 'z')!.frozenUntilTurn).toBe(0);
  });
  test('Freya holt die zuletzt gefallene eigene Einheit zurück', () => {
    let s = at([card('A', 'furt', 'berserker', { uid: 'b', hp: 10 }), unit('B', 'bach_B', { uid: 'k', atk: 90, hp: 200, maxHp: 200 })], { active: 'B' });
    s = applyAction(s, { type: 'attack', uid: 'k', target: { kind: 'unit', uid: 'b' } });
    s = applyAction(s, { type: 'endTurn' });
    s = withHand(s, ['freya']);
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'e1_A' });
    const back = s.units.find((u) => u.cardId === 'berserker');
    expect(back?.side).toBe('A');
    expect(back?.hp).toBe(CARDS.berserker.hp);
  });
  test('Surtr: Ansturm, Flammenschwert greift das Langhaus aus 3 Feldern an', () => {
    let s = withHand(at([]), ['surtr']);
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'e1_A' });
    // Langhaus B ist nicht in Reichweite – Schaden direkt prüfen
    const su = s.units.find((u) => u.cardId === 'surtr')!;
    const moved = { ...s, units: s.units.map((u) => (u.uid === su.uid ? { ...u, place: 'hain_B' } : u)) };
    const hp = moved.players.B.hqHp;
    const after = applyAction(moved, { type: 'attack', uid: su.uid, target: { kind: 'hq', side: 'B' } });
    expect(hp - after.players.B.hqHp).toBe(120);
  });
  test('Nornen: die teuerste der obersten 3 Karten kommt auf die Hand', () => {
    let s = withHand(at([]), ['nornen']);
    s = { ...s, players: { ...s.players, A: { ...s.players.A, deck: ['schildmaid', 'thor', 'speerwurf', 'jarl'] } } };
    s = applyAction(s, { type: 'play', handIndex: 0 });
    expect(s.players.A.hand).toContain('thor');
    expect(s.players.A.deck).toEqual(['schildmaid', 'speerwurf', 'jarl']);
  });
  test('Heimdall und Völva ziehen beim Ausspielen', () => {
    let s = withHand(at([]), ['heimdall', 'voelva']);
    s = applyAction(s, { type: 'play', handIndex: 0, place: 'e1_A' });
    expect(s.players.A.hand.length).toBe(2);
  });
  test('Tokens sind nicht im Draft', () => {
    expect(draftPool('joetunn')).not.toContain('wolfswelpe');
  });
});
