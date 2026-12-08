import { describe, expect, test } from 'vitest';
import { createMatch, drawCard } from '../../src/core/match';

const factions = { A: 'asen', B: 'joetunn' } as const;

describe('Match-Aufbau', () => {
  test('Startzustand', () => {
    const s = createMatch(42, factions);
    for (const side of ['A', 'B'] as const) {
      expect(s.players[side].hqHp).toBe(200);
      expect(s.players[side].hand).toHaveLength(4);
      expect(s.players[side].deck).toHaveLength(11);
    }
    expect(s.active).toBe('A');
    expect(s.phase).toBe('feld');
    expect(s.players.A.round).toBe(1);
    expect(s.players.A.maxMana).toBe(2);
    expect(s.players.A.mana).toBe(2);
    expect(s.units).toEqual([]);
    expect(s.winner).toBeNull();
  });

  test('gleicher Seed, gleiche Hände; anderer Seed, andere', () => {
    expect(createMatch(1, factions).players.A.hand).toEqual(createMatch(1, factions).players.A.hand);
    expect(createMatch(1, factions).players.A.deck).not.toEqual(createMatch(2, factions).players.A.deck);
  });

  test('volle Hand: gezogene Karte verfällt', () => {
    let s = createMatch(3, factions);
    s = { ...s, players: { ...s.players, A: { ...s.players.A, hand: Array(7).fill('schildmaid') } } };
    const deckBefore = s.players.A.deck.length;
    const after = drawCard(s, 'A');
    expect(after.players.A.hand).toHaveLength(7);
    expect(after.players.A.deck).toHaveLength(deckBefore - 1);
    expect(after.log.at(-1)).toMatch(/verfällt/);
  });

  test('leeres Deck: Ermüdung schadet dem HQ steigend', () => {
    let s = createMatch(3, factions);
    s = { ...s, players: { ...s.players, A: { ...s.players.A, deck: [] } } };
    s = drawCard(s, 'A');
    expect(s.players.A.fatigue).toBe(1);
    expect(s.players.A.hqHp).toBe(190);
    s = drawCard(s, 'A');
    expect(s.players.A.hqHp).toBe(170);
  });
});
