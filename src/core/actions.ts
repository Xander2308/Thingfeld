import { CARDS } from './cards';
import { attackTargets, resolveAttack, takeDamage, type AttackTarget } from './combat';
import { neighbors } from './map';
import { drawCard } from './match';
import { reachablePlaces } from './movement';
import type { CardDef, Effect, MatchState, Side, Unit } from './types';

export type Action =
  | { type: 'move'; uid: string; to: string }
  | { type: 'attack'; uid: string; target: AttackTarget }
  | { type: 'skipFeld' }
  | { type: 'play'; handIndex: number; place?: string; targetUid?: string }
  | { type: 'skipKarte' }
  | { type: 'draftPick'; choice: number; targetUid?: string };

const MAX_MANA = 6;
const other = (s: Side): Side => (s === 'A' ? 'B' : 'A');

function place(state: MatchState, id: string) {
  return state.map.places.find((p) => p.id === id)!;
}

export function holdsRune(state: MatchState, side: Side): boolean {
  return state.units.some((u) => u.side === side && place(state, u.place).rune);
}

export function deployPlaces(state: MatchState, side: Side, card: CardDef): string[] {
  const occupied = new Set(state.units.map((u) => u.place));
  const free = (id: string) => !occupied.has(id) && !state.collapsed.includes(id);
  if (card.keywords?.includes('sprung')) {
    return state.map.places.filter((p) => p.kind !== 'hq' && free(p.id)).map((p) => p.id);
  }
  return state.map.places
    .filter((p) => {
      if (!free(p.id)) return false;
      if (p.kind === 'entry') return p.side === side;
      if (p.neutralEntry && p.plateauRune) {
        return state.units.some((u) => u.side === side && u.place === p.plateauRune);
      }
      return false;
    })
    .map((p) => p.id);
}

function spellTargets(state: MatchState, side: Side, effect: Effect): Partial<Action & { type: 'play' }>[] | null {
  switch (effect.kind) {
    case 'damage':
      return state.units.filter((u) => u.side !== side).map((u) => ({ targetUid: u.uid }));
    case 'heal':
      return state.units.filter((u) => u.side === side).map((u) => ({ targetUid: u.uid }));
    case 'collapseBridge':
      return state.map.places
        .filter((p) => p.terrain === 'bruecke' && !state.collapsed.includes(p.id))
        .map((p) => ({ place: p.id }));
    default:
      return null; // kein Ziel nötig
  }
}

export function legalActions(state: MatchState): Action[] {
  if (state.winner || state.phase === 'ende') return [];
  const side = state.active;
  const out: Action[] = [];
  if (state.phase === 'feld') {
    for (const u of state.units) {
      if (u.side !== side || u.summonedOnTurn >= state.turn) continue;
      for (const to of reachablePlaces(state, u.uid)) out.push({ type: 'move', uid: u.uid, to });
      for (const target of attackTargets(state, u.uid)) out.push({ type: 'attack', uid: u.uid, target });
    }
    out.push({ type: 'skipFeld' });
  } else if (state.phase === 'karte') {
    const p = state.players[side];
    const seen = new Set<string>();
    p.hand.forEach((cardId, handIndex) => {
      if (seen.has(cardId)) return;
      seen.add(cardId);
      const card = CARDS[cardId];
      if (card.cost > p.mana) return;
      if (card.condition === 'holdsRune' && !holdsRune(state, side)) return;
      if (card.type === 'unit') {
        for (const pl of deployPlaces(state, side, card)) out.push({ type: 'play', handIndex, place: pl });
      } else if (card.onPlay) {
        const targets = spellTargets(state, side, card.onPlay);
        if (targets === null) out.push({ type: 'play', handIndex });
        else for (const t of targets) out.push({ type: 'play', handIndex, ...t });
      }
    });
    out.push({ type: 'skipKarte' });
  }
  return out;
}

function checkWinner(state: MatchState): MatchState {
  for (const side of ['A', 'B'] as const) {
    if (state.players[side].hqHp <= 0) {
      return { ...state, winner: other(side), phase: 'ende', log: [...state.log, `${other(side)} gewinnt!`] };
    }
  }
  return state;
}

function endTurn(state: MatchState): MatchState {
  let s = drawCard(state, state.active);
  s = checkWinner(s);
  if (s.winner) return s;
  const next = other(s.active);
  const p = s.players[next];
  const round = p.round + 1;
  const maxMana = Math.min(MAX_MANA, round);
  return {
    ...s,
    turn: s.turn + 1,
    active: next,
    phase: 'feld',
    players: { ...s.players, [next]: { ...p, round, maxMana, mana: maxMana } },
  };
}

function damageUnit(state: MatchState, uid: string, amount: number): MatchState {
  const units = state.units
    .map((u) => (u.uid === uid ? takeDamage(u, amount) : u))
    .filter((u) => u.hp > 0);
  return { ...state, units };
}

function adjacentUnits(state: MatchState, placeId: string): Unit[] {
  const ids = new Set(neighbors(state.map, placeId).map((n) => n.id));
  return state.units.filter((u) => ids.has(u.place));
}

function applyEffect(
  state: MatchState,
  effect: Effect,
  ctx: { side: Side; place?: string; targetUid?: string },
): MatchState {
  switch (effect.kind) {
    case 'damage':
      return damageUnit(state, ctx.targetUid!, effect.amount);
    case 'heal':
      return {
        ...state,
        units: state.units.map((u) => (u.uid === ctx.targetUid ? { ...u, hp: Math.min(u.maxHp, u.hp + effect.amount) } : u)),
      };
    case 'buffAdjacent': {
      const ids = new Set(adjacentUnits(state, ctx.place!).filter((u) => u.side === ctx.side).map((u) => u.uid));
      return { ...state, units: state.units.map((u) => (ids.has(u.uid) ? { ...u, atk: u.atk + effect.atk } : u)) };
    }
    case 'debuffAdjacent': {
      const ids = new Set(adjacentUnits(state, ctx.place!).filter((u) => u.side !== ctx.side).map((u) => u.uid));
      return { ...state, units: state.units.map((u) => (ids.has(u.uid) ? { ...u, atk: Math.max(0, u.atk - effect.atk) } : u)) };
    }
    case 'aoeAdjacentEnemies': {
      let s = state;
      for (const u of adjacentUnits(state, ctx.place!).filter((x) => x.side !== ctx.side)) s = damageUnit(s, u.uid, effect.amount);
      return s;
    }
    case 'flood':
      return { ...state, flood: { untilTurn: state.turn + effect.rounds * 2 } };
    case 'collapseBridge': {
      const bridge = ctx.place!;
      const collapsed = [...state.collapsed, bridge];
      const victim = state.units.find((u) => u.place === bridge);
      if (!victim) return { ...state, collapsed };
      const occupied = new Set(state.units.map((u) => u.place));
      const refuge = neighbors(state.map, bridge).find(
        (n) => !occupied.has(n.id) && !collapsed.includes(n.id) && place(state, n.id).kind !== 'hq',
      );
      const units = refuge
        ? state.units.map((u) => (u.uid === victim.uid ? { ...u, place: refuge.id } : u))
        : state.units.filter((u) => u.uid !== victim.uid);
      return { ...state, collapsed, units };
    }
    case 'draw': {
      let s = state;
      for (let i = 0; i < effect.count; i++) s = drawCard(s, ctx.side);
      return checkWinner(s);
    }
  }
}

function playCard(state: MatchState, action: Extract<Action, { type: 'play' }>): MatchState {
  const side = state.active;
  const p = state.players[side];
  const card = CARDS[p.hand[action.handIndex]];
  const hand = p.hand.filter((_, i) => i !== action.handIndex);
  let s: MatchState = {
    ...state,
    players: { ...state.players, [side]: { ...p, hand, mana: p.mana - card.cost } },
    log: [...state.log, `${side} spielt ${card.name}`],
  };
  if (card.type === 'unit') {
    const u: Unit = {
      uid: `u${s.nextUid}`,
      cardId: card.id,
      side,
      place: action.place!,
      atk: card.atk!,
      hp: card.hp!,
      maxHp: card.hp!,
      move: card.move ?? 2,
      range: card.range ?? 1,
      keywords: card.keywords ?? [],
      level: 1,
      shieldUsed: false,
      summonedOnTurn: s.turn,
    };
    s = { ...s, units: [...s.units, u], nextUid: s.nextUid + 1 };
  }
  if (card.onPlay) s = applyEffect(s, card.onPlay, { side, place: action.place, targetUid: action.targetUid });
  return s;
}

const unitName = (u: Unit) => CARDS[u.cardId]?.name ?? 'Einheit';

const same = (a: Action, b: Action) => JSON.stringify(a) === JSON.stringify(b);

export function applyAction(state: MatchState, action: Action): MatchState {
  if (!legalActions(state).some((a) => same(a, action))) {
    throw new Error(`Illegale Aktion: ${JSON.stringify(action)}`);
  }
  return applyTrusted(state, action);
}

/** Wendet eine Aktion an, die bereits aus legalActions stammt (ohne erneute Prüfung). */
export function applyTrusted(state: MatchState, action: Action): MatchState {
  const side = state.active;
  switch (action.type) {
    case 'move': {
      const mover = state.units.find((u) => u.uid === action.uid)!;
      return {
        ...state,
        units: state.units.map((u) => (u.uid === action.uid ? { ...u, place: action.to } : u)),
        phase: 'karte',
        log: [...state.log, `${side}: ${unitName(mover)} zieht nach ${place(state, action.to).name}`],
      };
    }
    case 'attack': {
      const { board, hqDamage } = resolveAttack(state, action.uid, action.target);
      let s: MatchState = { ...state, units: board.units, phase: 'karte' };
      if (action.target.kind === 'unit') {
        const attacker = state.units.find((u) => u.uid === action.uid)!;
        const tgt = action.target.uid;
        const defender = state.units.find((u) => u.uid === tgt)!;
        s = { ...s, log: [...s.log, `${side}: ${unitName(attacker)} greift ${unitName(defender)} an`] };
      }
      if (action.target.kind === 'hq') {
        const enemy = action.target.side;
        s = {
          ...s,
          players: { ...s.players, [enemy]: { ...s.players[enemy], hqHp: s.players[enemy].hqHp - hqDamage } },
          log: [...s.log, `${side} trifft das Langhaus von ${enemy} (${hqDamage})`],
        };
      }
      return checkWinner(s);
    }
    case 'skipFeld':
      return { ...state, phase: 'karte' };
    case 'play': {
      const s = playCard(state, action);
      return s.winner ? s : endTurn(s);
    }
    case 'skipKarte':
      return endTurn(state);
    case 'draftPick':
      throw new Error('Draft folgt in Task 9');
  }
}
