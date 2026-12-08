import { effectiveAtk } from './abilities';
import { applyTrusted, legalActions, type Action } from './actions';
import { CARDS } from './cards';
import { runesHeld } from './draft';
import { distance, mirrorId } from './map';
import { attackTargets, previewAttack } from './combat';
import { SCALE } from './scale';
import { TUNE } from './tuning';
import type { MatchState, Side } from './types';

const other = (s: Side): Side => (s === 'A' ? 'B' : 'A');
/** Wert einer Karte im Deck für die KI (Draft-Entscheidung gegen Upgrade). */
/** Gewicht für das Vorrücken jeder eigenen Einheit Richtung gegnerisches Langhaus. */
export const AGGRESSION = 1.2;
/** Wert einer Handkarte (damit die KI im 3-Aktionen-System nachzieht). */
export const HAND_VALUE = 0.8;
/** Zug zur nächsten Rune (je Einheit, ab 3 Feldern Nähe). */
export const RUNE_PULL = 0.8;
const RARITY_VALUE = { gewoehnlich: 0.5, selten: 1.2, episch: 1.8, legendaer: 3 } as const;

export function evaluate(state: MatchState, side: Side): number {
  if (state.winner === side) return 1000;
  if (state.winner === other(side)) return -1000;
  if (state.winner === 'draw') return 0;
  const me = state.players[side];
  const foe = state.players[other(side)];
  let score = (3 * (me.hqHp - foe.hqHp)) / SCALE;
  for (const u of state.units) {
    const shield = u.keywords.includes('schild') && !u.shieldUsed ? 2.5 : 0;
    const guard = u.keywords.includes('waechter') ? 1 : 0;
    score += (u.side === side ? 1 : -1) * ((effectiveAtk(state, u) + u.hp) / SCALE + (u.level - 1) * 2 + shield + guard);
  }
  score += TUNE.runeWeight * (runesHeld(state, side) - runesHeld(state, other(side)));
  // Handkarten: Grundwert + Seltenheit, damit Ziehen nicht von der (verdeckten) obersten Karte abhängt.
  score += me.hand.reduce((n, id) => n + HAND_VALUE + RARITY_VALUE[CARDS[id]?.rarity ?? 'gewoehnlich'], 0);
  score += 3 * ((state.banners?.[side]?.length ?? 0) - (state.banners?.[other(side)]?.length ?? 0));
  score += me.deck.reduce((n, id) => n + (RARITY_VALUE[CARDS[id]?.rarity ?? 'gewoehnlich']), 0);
  // Ermüdung voraussehen: ein leeres Deck kostet später viel Leben – nicht leerziehen
  score -= [10, 5, 2][me.deck.length] ?? 0;
  const enemyHq = state.map.places.find((p) => p.kind === 'hq' && p.side === other(side))!;
  const runes = state.map.places.filter((p) => p.rune).map((p) => p.id);
  for (const u of state.units) {
    if (u.side !== side) continue;
    const toRune = Math.min(...runes.map((r) => distance(state.map, u.place, r)));
    score += RUNE_PULL * Math.max(0, 3 - toRune);
  }
  for (const u of state.units) {
    if (u.side === side) score += TUNE.aggression * (10 - distance(state.map, u.place, enemyHq.id));
  }
  return score;
}

/**
 * KI: jede legale Aktion simulieren und die beste nehmen (Gleichstand: erste).
 * depth 2 = schaut eine weitere eigene Aktion voraus, solange derselbe Spieler am Zug bleibt.
 */
export function chooseAction(state: MatchState, opts: { depth?: 1 | 2 } = {}): Action {
  const side = state.active;
  const actions = legalActions(state);
  if (actions.length === 0) throw new Error('Keine legale Aktion');
  const depth = opts.depth ?? 1;
  let best = actions[0];
  let bestScore = -Infinity;
  let bestKey = '';
  for (const a of actions) {
    const next = simulate(state, a);
    let score = evaluate(next, side);
    if (depth === 2) score = a.type === 'endTurn' || next.winner ? evaluate(next, side) - TUNE.threatWeight * threat(next, side) : rolloutTurn(next, side);
    // Gleichstand seitenneutral auflösen (sonst gewinnt die Reihenfolge der Kartenorte)
    const tie = Math.abs(score - bestScore) < 1e-9;
    if (score > bestScore + 1e-9 || tie) {
      const key = canonicalKey(state, a);
      if (!tie || key < bestKey) {
        bestScore = score;
        best = a;
        bestKey = key;
      }
    }
  }
  return best;
}

/**
 * Zustand nach der Aktion, aber vor der Zugübergabe. So wird jede Aktion auf derselben Basis bewertet –
 * sonst rechnet Rot beim Zugende die Rundenende-Effekte mit ein, Blau nicht (Seitenbias).
 * Ein durch Zugende-Effekte erreichter Sieg zählt trotzdem.
 */
export function simulate(state: MatchState, a: Action): MatchState {
  const full = applyTrusted(state, a);
  if (full.winner || full.active === state.active) return full;
  if (a.type === 'endTurn') return state;
  if (state.phase !== 'aktion' || state.rules.mode !== 'ap') return full;
  const held = applyTrusted({ ...state, ap: state.ap + 1 }, a);
  if (held.winner) return held;
  return held.active === state.active ? { ...held, ap: Math.max(0, held.ap - 1) } : full;
}

/** Aktion aus Sicht der aktiven Seite beschrieben (Orte für Rot gespiegelt), damit Gleichstände für beide Seiten gleich entschieden werden. */
export function canonicalKey(state: MatchState, a: Action): string {
  const side = state.active;
  const rel = (id: string | undefined) => (id === undefined ? '' : side === 'B' ? mirrorId(id) : id);
  const at = (uid: string | undefined) => rel(state.units.find((u) => u.uid === uid)?.place);
  switch (a.type) {
    case 'move': return `move|${at(a.uid)}|${rel(a.to)}`;
    case 'attack': return `attack|${at(a.uid)}|${a.target.kind === 'unit' ? at(a.target.uid) : 'hq'}`;
    case 'play': return `play|${a.handIndex}|${rel(a.place)}|${at(a.targetUid)}|${a.slot ?? ''}`;
    case 'draftPick': return `draft|${a.choice}|${at(a.targetUid)}`;
    case 'hero': return `hero|${at(a.targetUid)}|${rel(a.place)}`;
    default: return a.type;
  }
}

/** Spielt den eigenen Zug mit der einfachen KI zu Ende und bewertet den Stand danach (vor dem Gegnerzug). */
function rolloutTurn(state: MatchState, side: Side): number {
  let s = state;
  let guard = 0;
  while (!s.winner && s.active === side && s.phase !== 'draft' && guard++ < 6) {
    const a = chooseAction(s, { depth: 1 });
    if (a.type === 'endTurn') break;
    s = simulate(s, a);
  }
  return evaluate(s, side) - TUNE.threatWeight * threat(s, side);
}

export const THREAT_WEIGHT = 0.6;

/** Grobe Bedrohung: was jede gegnerische Einheit im nächsten Zug von ihrem Platz aus maximal anrichten kann. */
export function threat(state: MatchState, side: Side): number {
  let total = 0;
  for (const e of state.units) {
    if (e.side === side) continue;
    let best = 0;
    for (const t of attackTargets(state, e.uid)) {
      const pv = previewAttack(state, e.uid, t);
      let v = pv.toDefender / SCALE;
      if (t.kind === 'hq') v *= 3;
      else if (pv.defenderDies) {
        const victim = state.units.find((u) => u.uid === t.uid);
        if (victim) v += (victim.atk + victim.maxHp) / SCALE;
      }
      best = Math.max(best, v);
    }
    total += best;
  }
  return total;
}
