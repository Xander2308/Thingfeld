import { effectiveAtk } from './abilities';
import { applyTrusted, legalActions, type Action } from './actions';
import { CARDS } from './cards';
import { runesHeld } from './draft';
import { distance } from './map';
import { SCALE } from './scale';
import type { MatchState, Side } from './types';

const other = (s: Side): Side => (s === 'A' ? 'B' : 'A');
/** Wert einer Karte im Deck für die KI (Draft-Entscheidung gegen Upgrade). */
/** Gewicht für das Vorrücken jeder eigenen Einheit Richtung gegnerisches Langhaus. */
export const AGGRESSION = 1.2;
const RARITY_VALUE = { gewoehnlich: 0.5, selten: 1.2, episch: 1.8, legendaer: 3 } as const;

export function evaluate(state: MatchState, side: Side): number {
  if (state.winner === side) return 1000;
  if (state.winner === other(side)) return -1000;
  if (state.winner === 'draw') return 0;
  const me = state.players[side];
  const foe = state.players[other(side)];
  let score = (3 * (me.hqHp - foe.hqHp)) / SCALE;
  for (const u of state.units) score += (u.side === side ? 1 : -1) * ((effectiveAtk(state, u) + u.hp) / SCALE + (u.level - 1) * 2);
  score += 4 * (runesHeld(state, side) - runesHeld(state, other(side)));
  score += me.deck.reduce((n, id) => n + (RARITY_VALUE[CARDS[id]?.rarity ?? 'gewoehnlich']), 0);
  const enemyHq = state.map.places.find((p) => p.kind === 'hq' && p.side === other(side))!;
  for (const u of state.units) {
    if (u.side === side) score += AGGRESSION * (10 - distance(state.map, u.place, enemyHq.id));
  }
  return score;
}

/** Einfache KI: jede legale Aktion eine Ebene tief simulieren, die beste nehmen (Gleichstand: erste). */
export function chooseAction(state: MatchState): Action {
  const side = state.active;
  const actions = legalActions(state);
  if (actions.length === 0) throw new Error('Keine legale Aktion');
  let best = actions[0];
  let bestScore = -Infinity;
  for (const a of actions) {
    const score = evaluate(applyTrusted(state, a), side);
    if (score > bestScore) {
      bestScore = score;
      best = a;
    }
  }
  return best;
}
