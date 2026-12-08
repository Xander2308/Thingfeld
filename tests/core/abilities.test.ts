import { describe, expect, test } from 'vitest';
import { applyAction, legalActions } from '../../src/core/actions';
import { cardCost, effectiveAtk, effectiveMove, effectiveRange } from '../../src/core/abilities';
import { CARDS } from '../../src/core/cards';
import { attackTargets } from '../../src/core/combat';
import { createMatch } from '../../src/core/match';
import { reachablePlaces } from '../../src/core/movement';
import type { MatchState, Unit } from '../../src/core/types';
import { unit } from './helpers';

const base = () => createMatch(11, { A: 'asen', B: 'joetunn' });
const at = (units: Unit[], over: Partial<MatchState> = {}): MatchState => ({ ...base(), units, ...over });
const u = (s: MatchState, uid: string) => s.units.find((x) => x.uid === uid);
const attack = (s: MatchState, uid: string, target: string) =>
  applyAction(s, { type: 'attack', uid, target: { kind: 'unit', uid: target } });
const endBoth = (s: MatchState) => {
  let x = s.phase === 'feld' ? applyAction(s, { type: 'skipFeld' }) : s;
  x = applyAction(x, { type: 'skipKarte' });
  x = applyAction(x, { type: 'skipFeld' });
  return applyAction(x, { type: 'skipKarte' });
};

describe('Asen', () => {
  test('Schildwall (Meister): benachbarte Verbündete erleiden 1 weniger', () => {
    const s = at([
      unit('B', 'bach_A', { uid: 'att', atk: 30 }),
      unit('A', 'furt', { uid: 'tgt', atk: 0, hp: 50, maxHp: 50 }),
      unit('A', 'bach_B', { uid: 'maid', cardId: 'schildmaid', level: 3, atk: 0, hp: 90, maxHp: 90 }),
    ], { active: 'B' });
    expect(u(attack(s, 'att', 'tgt'), 'tgt')!.hp).toBe(30);
  });

  test('Salve (Meister): zweiter Feind in Reichweite bekommt 1', () => {
    const s = at([
      unit('A', 'bach_A', { uid: 'bow', cardId: 'bogenschuetze', level: 3, atk: 20, range: 2, keywords: ['fernkampf'] }),
      unit('B', 'bach_B', { uid: 't1', atk: 0, hp: 50, maxHp: 50 }),
      unit('B', 'hain_A', { uid: 't2', atk: 0, hp: 50, maxHp: 50 }),
    ]);
    const r = attack(s, 'bow', 't1');
    expect(u(r, 't1')!.hp).toBe(30);
    expect(u(r, 't2')!.hp).toBe(40);
  });

  test('Blutrausch: nach Kill noch ein Angriff derselben Einheit, einmal pro Zug', () => {
    let s = at([
      unit('A', 'furt', { uid: 'ber', cardId: 'berserker', atk: 30, hp: 90, maxHp: 90 }),
      unit('B', 'bach_A', { uid: 'v1', atk: 0, hp: 10, maxHp: 10 }),
      unit('B', 'bach_B', { uid: 'v2', atk: 0, hp: 10, maxHp: 10 }),
      unit('B', 'e2_B', { uid: 'v3', atk: 0, hp: 90, maxHp: 90 }),
    ]);
    s = attack(s, 'ber', 'v1');
    expect(s.phase).toBe('feld');
    expect(legalActions(s).every((a) => a.type === 'skipFeld' || (a.type === 'attack' && a.uid === 'ber'))).toBe(true);
    s = attack(s, 'ber', 'v2');
    expect(s.phase).toBe('karte');
  });

  test('Raserei (Meister): Wut gibt +2', () => {
    const ber = unit('A', 'furt', { uid: 'b', cardId: 'berserker', level: 3, atk: 30, hp: 10, maxHp: 40, keywords: ['wut'] });
    expect(effectiveAtk(at([ber]), ber)).toBe(50);
  });

  test('Walhall: Einherjar kehrt einmal als 1/1 auf freien Einstieg zurück', () => {
    let s = at([
      unit('B', 'bach_A', { uid: 'att', atk: 90, hp: 90, maxHp: 90 }),
      unit('A', 'furt', { uid: 'ein', cardId: 'einherjar', atk: 0, hp: 10, maxHp: 10 }),
    ], { active: 'B' });
    s = attack(s, 'att', 'ein');
    const back = s.units.find((x) => x.cardId === 'einherjar')!;
    expect(back.atk).toBe(10);
    expect(back.hp).toBe(20);
    expect(['e1_A', 'e2_A', 'e3_A']).toContain(back.place);
    expect(back.returned).toBe(true);
  });

  test('Walhall (Meister): kehrt als 3/3 zurück, kein zweites Mal', () => {
    let s = at([
      unit('B', 'bach_A', { uid: 'att', atk: 90, hp: 90, maxHp: 90 }),
      unit('A', 'furt', { uid: 'ein', cardId: 'einherjar', level: 3, atk: 0, hp: 10, maxHp: 10 }),
    ], { active: 'B' });
    s = attack(s, 'att', 'ein');
    expect(s.units.find((x) => x.cardId === 'einherjar')).toMatchObject({ atk: 30, hp: 60 });
    const gone = at([
      unit('B', 'bach_A', { uid: 'att', atk: 90, hp: 90, maxHp: 90 }),
      unit('A', 'furt', { uid: 'ein', cardId: 'einherjar', returned: true, atk: 0, hp: 10, maxHp: 10 }),
    ], { active: 'B' });
    expect(attack(gone, 'att', 'ein').units.find((x) => x.cardId === 'einherjar')).toBeUndefined();
  });

  test('Heldenlied: benachbarte Verbündete +1 Angriff, Marschlied (Meister) +1 Bewegung', () => {
    const sk = unit('A', 'bach_A', { uid: 'sk', cardId: 'skalde' });
    const ally = unit('A', 'furt', { uid: 'al', atk: 20, move: 2 });
    const far = unit('A', 'bach_B', { uid: 'far', atk: 20 });
    const s = at([sk, ally, far]);
    expect(effectiveAtk(s, ally)).toBe(30);
    expect(effectiveAtk(s, far)).toBe(20);
    expect(effectiveMove(s, ally)).toBe(2);
    const s3 = at([{ ...sk, level: 3 }, ally]);
    expect(effectiveMove(s3, ally)).toBe(3);
  });

  test('Seelenfang (Meister): Kill bringt eine Karte', () => {
    const s = at([
      unit('A', 'furt', { uid: 'w', cardId: 'walkuere', level: 3, atk: 50, hp: 90, maxHp: 90 }),
      unit('B', 'bach_B', { uid: 'v', atk: 0, hp: 10, maxHp: 10 }),
    ]);
    const before = s.players.A.hand.length;
    expect(attack(s, 'w', 'v').players.A.hand.length).toBe(before + 1);
  });

  test('Späher: Fernkämpfer neben dem Raben +1 Reichweite', () => {
    const bow = unit('A', 'bach_A', { uid: 'b', range: 2, keywords: ['fernkampf'] });
    const raven = unit('A', 'hain_A', { uid: 'r', cardId: 'odinsrabe' });
    expect(effectiveRange(at([bow, raven]), bow, 'furt')).toBe(3);
    expect(effectiveRange(at([bow]), bow, 'furt')).toBe(2);
  });

  test('Auge Odins (Meister): Karten kosten 1 weniger, mindestens 1', () => {
    const s = at([unit('A', 'hain_A', { cardId: 'odinsrabe', level: 3 })]);
    expect(cardCost(s, 'A', CARDS.einherjar)).toBe(3);
    expect(cardCost(s, 'A', CARDS.schildmaid)).toBe(1);
    expect(cardCost(s, 'B', CARDS.reifriese)).toBe(4);
  });

  test('Odins Rabe hat jetzt 1/2', () => {
    expect(CARDS.odinsrabe).toMatchObject({ atk: 10, hp: 20 });
  });

  test('Mjölnir (Meister): trifft Feinde neben dem Ziel mit 2', () => {
    const s = at([
      unit('A', 'bach_A', { uid: 't', cardId: 'thor', level: 3, atk: 60, hp: 200, maxHp: 200 }),
      unit('B', 'furt', { uid: 'x', atk: 0, hp: 90, maxHp: 90 }),
      unit('B', 'bach_B', { uid: 'y', atk: 0, hp: 90, maxHp: 90 }),
    ]);
    expect(u(attack(s, 't', 'x'), 'y')!.hp).toBe(70);
  });
});

describe('Jötunn', () => {
  test('Frostbiss: Getroffener kann sich im nächsten Zug nicht bewegen', () => {
    let s = at([
      unit('B', 'bach_A', { uid: 'f', cardId: 'frostling', atk: 10, hp: 90, maxHp: 90 }),
      unit('A', 'hain_A', { uid: 'v', atk: 0, hp: 90, maxHp: 90 }),
    ], { active: 'B' });
    s = applyAction(attack(s, 'f', 'v'), { type: 'skipKarte' });
    expect(reachablePlaces(s, 'v')).toEqual([]);
    s = endBoth(s);
    expect(reachablePlaces(s, 'v').length).toBeGreaterThan(0);
  });

  test('Frostbiss (Meister) friert auch beim Rückschlag', () => {
    let s = at([
      unit('A', 'hain_A', { uid: 'a', atk: 10, hp: 90, maxHp: 90 }),
      unit('B', 'bach_A', { uid: 'f', cardId: 'frostling', level: 3, atk: 10, hp: 90, maxHp: 90 }),
    ]);
    s = applyAction(attack(s, 'a', 'f'), { type: 'skipKarte' });
    s = applyAction(applyAction(s, { type: 'skipFeld' }), { type: 'skipKarte' });
    expect(reachablePlaces(s, 'a')).toEqual([]);
  });

  test('Regeneration: Troll heilt zu Zugbeginn 1, Meister 2 und Nachbarn 1', () => {
    let s = at([
      unit('B', 'bach_B', { uid: 't', cardId: 'trollwaechter', hp: 10, maxHp: 40 }),
      unit('B', 'furt', { uid: 'n', hp: 10, maxHp: 40 }),
    ]);
    s = applyAction(applyAction(s, { type: 'skipFeld' }), { type: 'skipKarte' });
    expect(u(s, 't')!.hp).toBe(20);
    expect(u(s, 'n')!.hp).toBe(10);
    let m = at([
      unit('B', 'bach_B', { uid: 't', cardId: 'trollwaechter', level: 3, hp: 10, maxHp: 40 }),
      unit('B', 'furt', { uid: 'n', hp: 10, maxHp: 40 }),
    ]);
    m = applyAction(applyAction(m, { type: 'skipFeld' }), { type: 'skipKarte' });
    expect(u(m, 't')!.hp).toBe(30);
    expect(u(m, 'n')!.hp).toBe(20);
  });

  test('Rudel: +1 Angriff je benachbartem Verbündeten', () => {
    const wolf = unit('B', 'furt', { uid: 'w', cardId: 'nebelwolf', atk: 20 });
    const s = at([wolf, unit('B', 'bach_A'), unit('B', 'bach_B'), unit('A', 'hain_A')]);
    expect(effectiveAtk(s, wolf)).toBe(40);
  });

  test('Hetzjagd (Meister): nach dem Angriff 1 Feld ziehen', () => {
    let s = at([
      unit('B', 'furt', { uid: 'w', cardId: 'nebelwolf', level: 3, atk: 20, hp: 90, maxHp: 90 }),
      unit('A', 'bach_A', { uid: 'v', atk: 0, hp: 90, maxHp: 90 }),
    ], { active: 'B' });
    s = attack(s, 'w', 'v');
    expect(s.phase).toBe('feld');
    const moves = legalActions(s).filter((a) => a.type === 'move');
    expect(moves.length).toBeGreaterThan(0);
    expect(moves.every((a) => a.type === 'move' && a.uid === 'w')).toBe(true);
    expect(moves.map((a) => (a as { to: string }).to)).toEqual(['bach_B']);
  });

  test('Belagerung: Steinwerfer greift das Langhaus aus 2 Feldern an, Meister +2', () => {
    const st = unit('B', 'bach_A', { uid: 's', cardId: 'steinwerfer', atk: 20, range: 2, keywords: ['fernkampf'] });
    const s = at([st], { active: 'B' });
    expect(attackTargets(s, 's')).toContainEqual({ kind: 'hq', side: 'A' });
    const r = applyAction(s, { type: 'attack', uid: 's', target: { kind: 'hq', side: 'A' } });
    expect(r.players.A.hqHp).toBe(180);
    const m = at([{ ...st, level: 3 }], { active: 'B' });
    expect(applyAction(m, { type: 'attack', uid: 's', target: { kind: 'hq', side: 'A' } }).players.A.hqHp).toBe(160);
  });

  test('Stampfen: Feinde neben dem Ziel bekommen 1; Frostpanzer (Meister) −1 Schaden', () => {
    const s = at([
      unit('B', 'bach_B', { uid: 'r', cardId: 'reifriese', atk: 40, hp: 90, maxHp: 90 }),
      unit('A', 'furt', { uid: 'x', atk: 30, hp: 90, maxHp: 90 }),
      unit('A', 'bach_A', { uid: 'y', atk: 0, hp: 90, maxHp: 90 }),
    ], { active: 'B' });
    const r = attack(s, 'r', 'x');
    expect(u(r, 'y')!.hp).toBe(80);
    expect(u(r, 'r')!.hp).toBe(60);
    const m = attack({ ...s, units: s.units.map((x) => (x.uid === 'r' ? { ...x, level: 3 } : x)) }, 'r', 'x');
    expect(u(m, 'r')!.hp).toBe(70);
  });

  test('Sumpfgift (Meister): Zugbeginn 1 Schaden an benachbartem Feind', () => {
    let s = at([
      unit('B', 'bach_B', { uid: 'h', cardId: 'moorhexe', level: 3 }),
      unit('A', 'furt', { uid: 'v', hp: 50, maxHp: 50, atk: 0 }),
    ]);
    s = applyAction(applyAction(s, { type: 'skipFeld' }), { type: 'skipKarte' });
    expect(u(s, 'v')!.hp).toBe(40);
  });

  test('Verschlinger (Meister): Fenrir heilt sich beim Kill voll', () => {
    const s = at([
      unit('B', 'bach_A', { uid: 'f', cardId: 'fenrir', level: 3, atk: 70, hp: 50, maxHp: 90 }),
      unit('A', 'furt', { uid: 'v', atk: 10, hp: 10, maxHp: 10 }),
    ], { active: 'B' });
    expect(u(attack(s, 'f', 'v'), 'f')!.hp).toBe(90);
  });

  test('Würgegriff (Meister): benachbarte Feinde können sich nicht bewegen', () => {
    const s = at([
      unit('B', 'furt', { uid: 'j', cardId: 'joermungandr', level: 3 }),
      unit('A', 'bach_A', { uid: 'v' }),
    ]);
    expect(reachablePlaces(s, 'v')).toEqual([]);
  });
});

describe('Kartentexte', () => {
  test('jede Einheit hat Fähigkeits- und Meisterschaftstext', () => {
    for (const c of Object.values(CARDS).filter((x) => x.type === 'unit')) {
      expect(c.abilityText, c.id).toBeTruthy();
      if (c.mastery) expect(c.masteryText, c.id).toBeTruthy();
    }
  });
});

describe('Einheitenlimit', () => {
  test('mit 5 eigenen Einheiten keine Einheit mehr einsetzbar, Zauber schon', () => {
    let s = at(['bach_A', 'hain_A', 'hof_A', 'furt', 'wald_A'].map((p) => unit('A', p)));
    s = { ...s, players: { ...s.players, A: { ...s.players.A, hand: ['schildmaid', 'iduns_apfel'], mana: 3, maxMana: 3 } } };
    s = applyAction(s, { type: 'skipFeld' });
    const plays = legalActions(s).filter((a) => a.type === 'play');
    expect(plays.length).toBeGreaterThan(0);
    expect(plays.every((a) => a.type === 'play' && a.handIndex === 1)).toBe(true);
  });

  test('mit 4 eigenen Einheiten geht es noch', () => {
    let s = at(['bach_A', 'hain_A', 'hof_A', 'furt'].map((p) => unit('A', p)));
    s = { ...s, players: { ...s.players, A: { ...s.players.A, hand: ['schildmaid'] } } };
    s = applyAction(s, { type: 'skipFeld' });
    expect(legalActions(s).some((a) => a.type === 'play')).toBe(true);
  });
});

test('Fluch der Moorhexe: benachbarte Feinde −10 Angriff (nicht auf 0)', () => {
  let s = at([unit('A', 'e2_B', { uid: 'v', atk: 30 })], { active: 'B' });
  s = { ...s, phase: 'karte', players: { ...s.players, B: { ...s.players.B, hand: ['moorhexe'], mana: 6, maxMana: 6 } } };
  s = applyAction(s, { type: 'play', handIndex: 0, place: 'e1_B' });
  // e1_B grenzt an bach_B/hof_B/hq_B, nicht an e2_B → zweiter Versuch neben dem Ziel
  let t = at([unit('A', 'bach_B', { uid: 'v', atk: 30 })], { active: 'B' });
  t = { ...t, phase: 'karte', players: { ...t.players, B: { ...t.players.B, hand: ['moorhexe'], mana: 6, maxMana: 6 } } };
  t = applyAction(t, { type: 'play', handIndex: 0, place: 'e2_B' });
  expect(t.units.find((x) => x.uid === 'v')!.atk).toBe(20);
  void s;
});
