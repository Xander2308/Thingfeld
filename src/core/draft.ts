import { CARDS, draftPool } from './cards';
import { nextInt } from './rng';
import type { MatchState, Rarity, Side } from './types';

const ORDER: Rarity[] = ['gewoehnlich', 'selten', 'episch', 'legendaer'];
export const DRAFT_EVERY = 3;
export const OFFER_SIZE = 3;

export function runesHeld(state: MatchState, side: Side): number {
  return state.units.filter((u) => u.side === side && state.map.places.find((p) => p.id === u.place)?.rune).length;
}

/** Gehaltene Runen, mit Runenmeister doppelt gezählt. */
export function runeCount(state: MatchState, side: Side): number {
  return runesHeld(state, side) * (state.banners?.[side]?.includes('runenmeister') ? 2 : 1);
}

export function rarityWeights(runes: number): Record<Rarity, number> {
  return {
    gewoehnlich: Math.max(0, 60 - 10 * runes),
    selten: 25,
    episch: 12 + 5 * runes,
    legendaer: 3 + 5 * runes,
  };
}

function rollRarity(weights: Record<Rarity, number>, seed: number): [Rarity, number] {
  const total = ORDER.reduce((n, r) => n + weights[r], 0);
  const [roll, next] = nextInt(seed, total);
  let acc = 0;
  for (const r of ORDER) {
    acc += weights[r];
    if (roll < acc) return [r, next];
  }
  return ['gewoehnlich', next];
}

/** Erzeugt ein Draft-Angebot für `side` (setzt draftOffer und schreitet den Seed fort). */
export function createOffer(state: MatchState, side: Side): MatchState {
  const pool = draftPool(state.players[side].faction);
  const weights = rarityWeights(runeCount(state, side));
  let seed = state.seed;
  const cards: string[] = [];
  while (cards.length < OFFER_SIZE) {
    const remaining = pool.filter((id) => !cards.includes(id));
    if (remaining.length === 0) break;
    const [rarity, s1] = rollRarity(weights, seed);
    seed = s1;
    let candidates: string[] = [];
    for (let i = ORDER.indexOf(rarity); i >= 0 && candidates.length === 0; i--) {
      candidates = remaining.filter((id) => CARDS[id].rarity === ORDER[i]);
    }
    if (candidates.length === 0) candidates = remaining;
    const [idx, s2] = nextInt(seed, candidates.length);
    seed = s2;
    cards.push(candidates[idx]);
  }
  const upgradeAvailable = state.units.some((u) => u.side === side);
  return { ...state, seed, draftOffer: { side, cards, upgradeAvailable } };
}

/** Mischt eine Karte an zufälliger Position ins Deck. */
export function insertIntoDeck(state: MatchState, side: Side, cardId: string): MatchState {
  const deck = state.players[side].deck;
  const [pos, seed] = nextInt(state.seed, deck.length + 1);
  const next = [...deck.slice(0, pos), cardId, ...deck.slice(pos)];
  return { ...state, seed, players: { ...state.players, [side]: { ...state.players[side], deck: next } } };
}
