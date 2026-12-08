import { TUNE } from './tuning';
import { STARTDECK } from './cards';
import { MAPS } from './maps';
import { shuffle } from './rng';
import type { Faction, MatchState, PlayerState, Rules, Side } from './types';

export const KLASSISCH: Rules = { mode: 'klassisch', ap: 0, endDraw: true };

export const HQ_HP = 200;
const START_HAND = 4;
export const HAND_LIMIT = 7;

function newPlayer(faction: Faction, deck: string[], round: number): PlayerState {
  const mana = round === 0 ? 0 : round + 1;
  return { faction, deck, hand: [], mana, maxMana: mana, hqHp: HQ_HP, fatigue: 0, round };
}

export function createMatch(seed: number, factions: Record<Side, Faction>, rules: Rules = KLASSISCH, first: Side = 'A', mapId = 'referenz-v2'): MatchState {
  const [deckA, s1] = shuffle(STARTDECK[factions.A], seed);
  const [deckB, s2] = shuffle(STARTDECK[factions.B], s1);
  let state: MatchState = {
    map: (MAPS[mapId] ?? MAPS['referenz-v2']).def,
    units: [],
    flood: null,
    collapsed: [],
    turn: 1,
    banners: { A: [], B: [] },
    seed: s2,
    active: first,
    first,
    phase: rules.mode === 'klassisch' ? 'feld' : 'aktion',
    players: { A: newPlayer(factions.A, deckA, first === 'A' ? 1 : 0), B: newPlayer(factions.B, deckB, first === 'B' ? 1 : 0) },
    draftOffer: null,
    winner: null,
    log: [],
    nextUid: 1,
    bonus: null,
    rules,
    // Startvorteil dämpfen: wer beginnt, hat im allerersten Zug eine Aktion weniger
    ap: TUNE.firstApMalus ? Math.max(1, rules.ap - 1) : rules.ap,
    acted: [],
    moved: [],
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
    return { ...state, log: [...state.log, `${side}: Deck leer – keine Karte`] };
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
