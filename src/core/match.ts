import { STARTDECK } from './cards';
import { REFERENZ_V2 } from './maps/referenz-v2';
import { shuffle } from './rng';
import { SCALE } from './scale';
import type { Faction, MatchState, PlayerState, Side } from './types';

const HQ_HP = 20 * SCALE;
const START_HAND = 4;
export const HAND_LIMIT = 7;

function newPlayer(faction: Faction, deck: string[], round: number): PlayerState {
  const mana = round === 0 ? 0 : round + 1;
  return { faction, deck, hand: [], mana, maxMana: mana, hqHp: HQ_HP, fatigue: 0, round };
}

export function createMatch(seed: number, factions: Record<Side, Faction>): MatchState {
  const [deckA, s1] = shuffle(STARTDECK[factions.A], seed);
  const [deckB, s2] = shuffle(STARTDECK[factions.B], s1);
  let state: MatchState = {
    map: REFERENZ_V2,
    units: [],
    flood: null,
    collapsed: [],
    turn: 1,
    seed: s2,
    active: 'A',
    phase: 'feld',
    players: { A: newPlayer(factions.A, deckA, 1), B: newPlayer(factions.B, deckB, 0) },
    draftOffer: null,
    winner: null,
    log: [],
    nextUid: 1,
    bonus: null,
  };
  for (let i = 0; i < START_HAND; i++) {
    state = drawCard(state, 'A');
    state = drawCard(state, 'B');
  }
  return { ...state, log: [] };
}

export function drawCard(state: MatchState, side: Side): MatchState {
  const p = state.players[side];
  if (p.deck.length === 0) {
    const fatigue = p.fatigue + 1;
    return {
      ...state,
      players: { ...state.players, [side]: { ...p, fatigue, hqHp: p.hqHp - fatigue * SCALE } },
      log: [...state.log, `${side}: Deck leer – Ermüdung ${fatigue * SCALE} Schaden`],
    };
  }
  const [card, ...rest] = p.deck;
  if (p.hand.length >= HAND_LIMIT) {
    return {
      ...state,
      players: { ...state.players, [side]: { ...p, deck: rest } },
      log: [...state.log, `${side}: Hand voll – Karte verfällt`],
    };
  }
  return { ...state, players: { ...state.players, [side]: { ...p, deck: rest, hand: [...p.hand, card] } } };
}
