import { describe, expect, test } from 'vitest';
import { applyAction, legalActions } from '../../src/core/actions';
import { chooseAction, evaluate } from '../../src/core/ai';
import { draftPool, CARDS } from '../../src/core/cards';
import { createOffer, rarityWeights, runesHeld } from '../../src/core/draft';
import { createMatch } from '../../src/core/match';
import type { MatchState, Unit } from '../../src/core/types';
import { unit } from './helpers';

const base = () => createMatch(5, { A: 'asen', B: 'joetunn' });
const pass = (s: MatchState) => {
  let x = s;
  if (x.phase === 'draft') x = applyAction(x, legalActions(x)[0]);
  if (x.phase === 'feld') x = applyAction(x, { type: 'skipFeld' });
  return applyAction(x, { type: 'skipKarte' });
};

describe('Draft', () => {
  test('Seltenheits-Gewichte mit Runen', () => {
    expect(rarityWeights(0)).toEqual({ gewoehnlich: 60, selten: 25, episch: 12, legendaer: 3 });
    expect(rarityWeights(2)).toEqual({ gewoehnlich: 40, selten: 25, episch: 22, legendaer: 13 });
  });

  test('Runen werden gezählt', () => {
    const s = { ...base(), units: [unit('A', 'rune_A'), unit('A', 'rune_B'), unit('B', 'furt')] };
    expect(runesHeld(s, 'A')).toBe(2);
    expect(runesHeld(s, 'B')).toBe(0);
  });

  test('Draft beginnt zu Beginn jeder 3. eigenen Runde, nur draftPick legal', () => {
    let s = base();
    for (let i = 0; i < 4; i++) s = pass(s); // A: R1,R2 / B: R1,R2 → A Runde 3
    expect(s.active).toBe('A');
    expect(s.players.A.round).toBe(3);
    expect(s.phase).toBe('draft');
    expect(legalActions(s).every((a) => a.type === 'draftPick')).toBe(true);
  });

  test('Angebot: 3 verschiedene Karten aus dem Fraktions-Pool', () => {
    const s = createOffer(base(), 'A');
    const cards = s.draftOffer!.cards;
    expect(new Set(cards).size).toBe(3);
    for (const id of cards) expect(draftPool('asen')).toContain(id);
  });

  test('gewählte Karte landet im Deck', () => {
    let s = createOffer({ ...base(), phase: 'draft' }, 'A');
    const before = s.players.A.deck.length;
    const pick = s.draftOffer!.cards[1];
    s = applyAction(s, { type: 'draftPick', choice: 1 });
    expect(s.players.A.deck).toHaveLength(before + 1);
    expect(s.players.A.deck).toContain(pick);
    expect(s.phase).toBe('feld');
    expect(s.draftOffer).toBeNull();
  });

  test('Upgrade stärkt eine eigene Einheit um +10/+10', () => {
    let s: MatchState = { ...base(), phase: 'draft', units: [unit('A', 'furt', { uid: 'x', atk: 20, hp: 30, maxHp: 30 })] };
    s = createOffer(s, 'A');
    expect(s.draftOffer!.upgradeAvailable).toBe(true);
    s = applyAction(s, { type: 'draftPick', choice: 3, targetUid: 'x' });
    expect(s.units[0]).toMatchObject({ atk: 30, hp: 40, maxHp: 40 });
  });

  test('ohne eigene Einheiten kein Upgrade', () => {
    const s = createOffer({ ...base(), phase: 'draft' }, 'A');
    expect(s.draftOffer!.upgradeAvailable).toBe(false);
    expect(legalActions(s).some((a) => a.type === 'draftPick' && a.choice === 3)).toBe(false);
  });

  test('erschöpfte Seltenheit weicht auf niedrigere aus', () => {
    // Asen-Pool hat nur eine epische Karte (Seherin) – viele Seeds mit 2 Runen dürfen nie doppelt anbieten
    for (let seed = 1; seed <= 50; seed++) {
      const runes: Unit[] = [unit('A', 'rune_A'), unit('A', 'rune_B')];
      const s = createOffer({ ...createMatch(seed, { A: 'asen', B: 'joetunn' }), phase: 'draft', units: runes }, 'A');
      expect(new Set(s.draftOffer!.cards).size).toBe(3);
      expect(s.draftOffer!.cards.every((id) => CARDS[id])).toBe(true);
    }
  });

  test('KI wählt im Draft eine legale Aktion', () => {
    const s = createOffer({ ...base(), phase: 'draft' }, 'A');
    expect(chooseAction(s).type).toBe('draftPick');
  });

  test('KI bewertet eine gehaltene Rune höher', () => {
    const s0 = base();
    const onRune = { ...s0, units: [unit('A', 'rune_A', { uid: 'r' })] };
    const offRune = { ...s0, units: [unit('A', 'ausguck_B', { uid: 'r' })] };
    expect(evaluate(onRune, 'A')).toBeGreaterThan(evaluate(offRune, 'A'));
  });
});
