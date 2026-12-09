import { adjacentUnits as adjUnits, cardCost, hasAbility, hasBanner, hasMastery, tribeOf } from './abilities';
import { CARDS } from './cards';
import { SCALE } from './scale';
import { attackTargets, hitUnit, resolveAttack, type AttackTarget } from './combat';
import { mirrorId, neighbors } from './map';
import { drawCard } from './match';
import { TUNE } from './tuning';
import { HERO_POWERS } from './heroes';
import { createOffer, DRAFT_EVERY, insertIntoDeck, runeCount } from './draft';
import { HQ_HP } from './match';
import { isFlooded, reachablePlaces } from './movement';
import type { CardDef, Effect, MatchState, Side, Unit } from './types';

export type Action =
  | { type: 'move'; uid: string; to: string }
  | { type: 'attack'; uid: string; target: AttackTarget }
  | { type: 'skipFeld' }
  | { type: 'play'; handIndex: number; place?: string; targetUid?: string; slot?: number }
  | { type: 'skipKarte' }
  | { type: 'draftPick'; choice: number; targetUid?: string }
  | { type: 'draw' }
  | { type: 'hero'; targetUid?: string; place?: string }
  | { type: 'endTurn' };

const MAX_MANA = 6;
/** Mana in Runde r = min(6, r + START_MANA - 1). */
export const START_MANA = 2;
export const UNIT_LIMIT = 5;
export const OFFER_UPGRADE = 3;
export const BANNER_SLOTS = 2;
const other = (s: Side): Side => (s === 'A' ? 'B' : 'A');

function place(state: MatchState, id: string) {
  return state.map.places.find((p) => p.id === id)!;
}

/** Einsatzbereit: nicht in diesem Zug gerufen – außer mit Ansturm. */
const ready = (state: MatchState, u: Unit) => u.summonedOnTurn < state.turn || u.keywords.includes('ansturm');

/** Kartenorte in einer für beide Seiten gleichen Reihenfolge (für Rot gespiegelt sortiert). */
function sideOrder<T extends { id: string }>(side: Side, items: T[]): T[] {
  if (side === 'A') return items;
  return [...items].sort((a, b) => (mirrorId(a.id) < mirrorId(b.id) ? -1 : mirrorId(a.id) > mirrorId(b.id) ? 1 : 0));
}

/** Mögliche Ziele eines Kampfschreis mit Ziel, wenn die Einheit auf `at` erscheint. */
export function battlecryTargets(state: MatchState, side: Side, at: string, effect: Effect): Unit[] | null {
  if (effect.kind === 'buffTarget') {
    return adjUnits(state, at).filter((u) => u.side === side && (!effect.tribe || tribeOf(u) === effect.tribe));
  }
  if (effect.kind === 'swapWithTarget') return state.units.filter((u) => place(state, u.place).kind !== 'hq');
  return null;
}

export function holdsRune(state: MatchState, side: Side): boolean {
  return state.units.some((u) => u.side === side && place(state, u.place).rune);
}

export function deployPlaces(state: MatchState, side: Side, card: CardDef): string[] {
  const occupied = new Set(state.units.map((u) => u.place));
  const free = (id: string) => !occupied.has(id) && !state.collapsed.includes(id);
  if (card.keywords?.includes('sprung')) {
    // Sprung: frei wählbar, aber nur in der eigenen Hälfte (keine Runen)
    return state.map.places
      .filter((p) => p.kind !== 'hq' && !p.rune && !p.noJump && p.id.endsWith(`_${side}`) && free(p.id) && !isFlooded(state, p.id))
      .map((p) => p.id);
  }
  return state.map.places
    .filter((p) => {
      if (!free(p.id)) return false;
      // Einsetzen nur auf die eigenen drei Einstiege (der Ausguck ist kein Einstieg mehr)
      return p.kind === 'entry' && p.side === side;
    })
    .map((p) => p.id);
}

function spellTargets(state: MatchState, side: Side, effect: Effect): Partial<Action & { type: 'play' }>[] | null {
  switch (effect.kind) {
    case 'damage':
      return state.units.filter((u) => u.side !== side).map((u) => ({ targetUid: u.uid }));
    case 'heal':
    case 'buffTarget':
    case 'grantShield':
      return state.units.filter((u) => u.side === side).map((u) => ({ targetUid: u.uid }));
    case 'damageFreeze':
      return state.units.filter((u) => u.side !== side).map((u) => ({ targetUid: u.uid }));
    case 'damageOrHq': {
      const hq = state.map.places.find((p) => p.kind === 'hq' && p.side === other(side))!;
      return [...state.units.filter((u) => u.side !== side).map((u) => ({ targetUid: u.uid })), { place: hq.id }];
    }
    case 'collapseBridge':
      return state.map.places
        .filter((p) => p.terrain === 'bruecke' && !state.collapsed.includes(p.id))
        .map((p) => ({ place: p.id }));
    default:
      return null; // kein Ziel nötig
  }
}

/** Ziele der Heldenkraft (leer = nicht nutzbar). */
export function heroTargets(state: MatchState, side: Side): { targetUid?: string; place?: string }[] {
  const hp = HERO_POWERS[state.players[side].faction];
  if (!hp) return [];
  const own = state.units.filter((u) => u.side === side).map((u) => ({ targetUid: u.uid }));
  const hqOf = (sd: Side) => state.map.places.find((p) => p.kind === 'hq' && p.side === sd)!.id;
  if (hp.effect.kind === 'grantShield') return state.units.filter((u) => u.side === side && !(u.keywords.includes('schild') && !u.shieldUsed)).map((u) => ({ targetUid: u.uid }));
  if (hp.target === 'own') return own;
  if (hp.target === 'ownOrHq') return [...own, { place: hqOf(side) }];
  if (hp.target === 'enemy') return state.units.filter((u) => u.side !== side).map((u) => ({ targetUid: u.uid }));
  return [...state.units.filter((u) => u.side !== side).map((u) => ({ targetUid: u.uid })), { place: hqOf(other(side)) }];
}

export function canUseHero(state: MatchState): boolean {
  if (!TUNE.heroPowers || state.phase !== 'aktion' || state.bonus || state.heroUsed) return false;
  const hp = HERO_POWERS[state.players[state.active].faction];
  return !!hp && state.players[state.active].mana >= hp.cost && heroTargets(state, state.active).length > 0;
}

function useHero(state: MatchState, action: Action & { type: 'hero' }): MatchState {
  const side = state.active;
  const hp = HERO_POWERS[state.players[side].faction];
  const p = state.players[side];
  const target = action.targetUid ? state.units.find((u) => u.uid === action.targetUid) : undefined;
  const what = target ? unitName(target) : action.place ? 'Langhaus' : '';
  let s: MatchState = {
    ...state,
    heroUsed: true,
    players: { ...state.players, [side]: { ...p, mana: p.mana - hp.cost } },
    log: [...state.log, `${side} nutzt ${hp.name}${what ? ` auf ${what}` : ''}`],
  };
  s = processDeaths(s, applyEffect(s, hp.effect, { side, targetUid: action.targetUid, place: action.place }));
  return checkWinner(s);
}

export function legalActions(state: MatchState): Action[] {
  if (state.winner || state.phase === 'ende') return [];
  const side = state.active;
  const out: Action[] = [];
  if (state.phase === 'draft' && state.draftOffer) {
    const offer = state.draftOffer;
    offer.cards.forEach((_, choice) => out.push({ type: 'draftPick', choice }));
    if (offer.upgradeAvailable) {
      for (const u of state.units) if (u.side === side) out.push({ type: 'draftPick', choice: OFFER_UPGRADE, targetUid: u.uid });
    }
    return out;
  }
  if ((state.phase === 'feld' || state.phase === 'aktion') && state.bonus) {
    const b = state.bonus;
    if (b.kind === 'attack') for (const target of attackTargets(state, b.uid)) out.push({ type: 'attack', uid: b.uid, target });
    else for (const to of reachablePlaces(state, b.uid, 1)) out.push({ type: 'move', uid: b.uid, to });
    out.push({ type: 'skipFeld' });
  } else if (state.phase === 'feld') {
    for (const u of state.units) {
      if (u.side !== side || !ready(state, u)) continue;
      for (const to of reachablePlaces(state, u.uid)) out.push({ type: 'move', uid: u.uid, to });
      for (const target of attackTargets(state, u.uid)) out.push({ type: 'attack', uid: u.uid, target });
    }
    out.push({ type: 'skipFeld' });
  } else if (state.phase === 'karte') {
    out.push(...cardPlays(state));
    out.push({ type: 'skipKarte' });
  } else if (state.phase === 'aktion') {
    const apMode = state.rules.mode === 'ap';
    const canSpend = !apMode || state.ap > 0;
    for (const u of state.units) {
      if (u.side !== side || !ready(state, u) || state.acted.includes(u.uid) || !canSpend) continue;
      if (!state.moved.includes(u.uid) || state.rules.multiMove) for (const to of reachablePlaces(state, u.uid)) out.push({ type: 'move', uid: u.uid, to });
      for (const target of attackTargets(state, u.uid)) out.push({ type: 'attack', uid: u.uid, target });
    }
    if (canSpend) out.push(...cardPlays(state));
    const p = state.players[side];
    if (apMode && state.ap > 0 && p.deck.length > 0 && p.hand.length < 7) out.push({ type: 'draw' });
    if (canUseHero(state)) for (const t of heroTargets(state, side)) out.push({ type: 'hero', ...t });
    out.push({ type: 'endTurn' });
  }
  return out;
}

function cardPlays(state: MatchState): Action[] {
  const side = state.active;
  const out: Action[] = [];
  const p = state.players[side];
  const seen = new Set<string>();
  p.hand.forEach((cardId, handIndex) => {
    if (seen.has(cardId)) return;
    seen.add(cardId);
    const card = CARDS[cardId];
    if (cardCost(state, side, card) > p.mana) return;
    if (card.event && state.eventPlayed) return;
    if (card.condition === 'holdsRune' && !holdsRune(state, side)) return;
    if (card.type === 'banner') {
      const own = state.banners[side];
      if (own.includes(card.id)) return;
      if (own.length < BANNER_SLOTS) out.push({ type: 'play', handIndex });
      else for (let slot = 0; slot < BANNER_SLOTS; slot++) out.push({ type: 'play', handIndex, slot });
    } else if (card.type === 'unit') {
      if (state.units.filter((u) => u.side === side).length >= UNIT_LIMIT) return;
      for (const pl of deployPlaces(state, side, card)) {
        const targets = card.onPlay ? battlecryTargets(state, side, pl, card.onPlay) : null;
        if (!targets || targets.length === 0) out.push({ type: 'play', handIndex, place: pl });
        else for (const t of targets) out.push({ type: 'play', handIndex, place: pl, targetUid: t.uid });
      }
    } else if (card.onPlay) {
      const targets = spellTargets(state, side, card.onPlay);
      if (targets === null) out.push({ type: 'play', handIndex });
      else for (const t of targets) out.push({ type: 'play', handIndex, ...t });
    }
  });
  return out;
}

function checkWinner(state: MatchState): MatchState {
  if (state.winner) return state;
  const a = state.players.A.hqHp;
  const b = state.players.B.hqHp;
  if (a > 0 && b > 0) return state;
  const winner: MatchState['winner'] = a <= 0 && b <= 0 ? (a === b ? 'draw' : a > b ? 'A' : 'B') : a <= 0 ? 'B' : 'A';
  const both = a <= 0 && b <= 0;
  const reason = both ? [winner === 'draw' ? 'Beide Langhäuser fallen gleichzeitig' : `Beide Langhäuser fallen – ${winner} hat mehr übrig`] : [];
  return { ...state, winner, phase: 'ende', log: [...state.log, ...reason, winner === 'draw' ? 'Unentschieden!' : `${winner} gewinnt!`] };
}

/** Runen-Druck am Ende des eigenen Zugs: eigene Runen treffen das gegnerische Langhaus. */
function runePressureOwn(state: MatchState, side: Side): MatchState {
  const dmg = runeCount(state, side) * SCALE;
  if (!dmg) return state;
  const foe = other(side);
  return {
    ...state,
    players: { ...state.players, [foe]: { ...state.players[foe], hqHp: state.players[foe].hqHp - dmg } },
    log: [...state.log, `Runen von ${side} treffen das Langhaus von ${foe} (${dmg})`],
  };
}

export const RAGNAROK_ROUND = 12;

/** Ragnarök: ab Runde 12 verlieren beide Langhäuser am Rundenende steigend Leben – jedes Match endet. */
function ragnarok(state: MatchState): MatchState {
  const round = state.players.B.round;
  if (round < RAGNAROK_ROUND) return state;
  const dmg = (round - RAGNAROK_ROUND + 1) * SCALE;
  return {
    ...state,
    players: {
      A: { ...state.players.A, hqHp: state.players.A.hqHp - dmg },
      B: { ...state.players.B, hqHp: state.players.B.hqHp - dmg },
    },
    log: [...state.log, `Ragnarök! Beide Langhäuser verlieren ${dmg}`],
  };
}

/** Ermüdung: am Ende jeder Runde (nach Zug von B) gleichzeitig für alle mit leerem Deck. */
function roundEndFatigue(state: MatchState): MatchState {
  let s = state;
  for (const side of ['A', 'B'] as const) {
    const p = s.players[side];
    if (p.deck.length > 0) continue;
    const fatigue = p.fatigue + 1;
    s = {
      ...s,
      players: { ...s.players, [side]: { ...p, fatigue, hqHp: p.hqHp - fatigue * SCALE } },
      log: [...s.log, `${side}: Ermüdung ${fatigue * SCALE} Schaden`],
    };
  }
  return s;
}

function endTurn(state: MatchState): MatchState {
  const quiet = state.log.length === 0 || state.log[state.log.length - 1].startsWith('— Zug');
  let s: MatchState = quiet ? { ...state, log: [...state.log, `${state.active} passt`] } : state;
  s = { ...s, eventPlayed: false, heroUsed: false, cardsPlayed: 0, events: (s.events ?? []).filter((e) => e.until > s.turn) };
  if (s.units.some((u) => u.tempAtk)) s = { ...s, units: s.units.map((u) => (u.tempAtk ? { ...u, tempAtk: 0 } : u)) };
  if (s.rules.endDraw) s = drawCard(s, s.active);
  if (!TUNE.runeAtStart) s = runePressureOwn(s, s.active);
  if (s.active !== (s.first ?? 'A')) s = ragnarok(roundEndFatigue(s));
  s = checkWinner(s);
  if (s.winner) return s;
  const next = other(s.active);
  const p = s.players[next];
  const round = p.round + 1;
  const maxMana = Math.min(MAX_MANA, round + START_MANA - 1);
  const started: MatchState = {
    ...s,
    log: [...s.log, `— Zug ${s.turn + 1}: ${next} —`],
    turn: s.turn + 1,
    active: next,
    phase: startPhase(s),
    bonus: null,
    ap: s.rules.ap,
    acted: [],
    moved: [],
    // Münzwurf-Ausgleich: Wer als Zweiter beginnt, hat im ersten Zug ein Mana mehr
    players: { ...s.players, [next]: { ...p, round, maxMana, mana: maxMana + (round === 1 && next !== (s.first ?? 'A') ? 1 : 0) } },
  };
  let s2 = startOfTurn(started, next);
  if (TUNE.runeAtStart) {
    s2 = checkWinner(runePressureOwn(s2, next));
    if (s2.winner) return s2;
  }
  if (round % DRAFT_EVERY === 0) return { ...createOffer(s2, next), phase: 'draft' };
  return s2;
}

/** Zugbeginn-Fähigkeiten: Regeneration, Sumpfgift. */
function startOfTurn(state: MatchState, side: Side): MatchState {
  let s = state;
  if (hasBanner(s, side, 'yggdrasil')) {
    s = { ...s, units: s.units.map((x) => (x.side === side ? { ...x, hp: Math.min(x.maxHp, x.hp + SCALE) } : x)) };
  }
  for (const u of state.units.filter((x) => x.side === side)) {
    if (hasAbility(u, 'regeneration')) {
      const master = hasMastery(u, 'regeneration');
      const heal = new Map<string, number>([[u.uid, (master ? 2 : 1) * SCALE]]);
      if (master) for (const a of adjUnits(s, u.place)) if (a.side === side) heal.set(a.uid, (heal.get(a.uid) ?? 0) + SCALE);
      s = { ...s, units: s.units.map((x) => (heal.has(x.uid) ? { ...x, hp: Math.min(x.maxHp, x.hp + heal.get(x.uid)!) } : x)) };
    }
    if (hasMastery(u, 'sumpfgift')) {
      const victim = adjUnits(s, u.place).find((x) => x.side !== side);
      if (victim) s = processDeaths(s, damageUnit(s, victim.uid, SCALE));
    }
  }
  return s;
}

/** Erzeugt eine frische Einheit aus einer Karte. */
function makeUnit(state: MatchState, cardId: string, side: Side, at: string): Unit {
  const card = CARDS[cardId];
  return {
    uid: `u${state.nextUid}`, cardId, side, place: at,
    atk: card.atk!, hp: card.hp!, maxHp: card.hp!, move: card.move ?? 1, range: card.range ?? 1,
    keywords: card.keywords ?? [], level: 1, shieldUsed: false, summonedOnTurn: state.turn, frozenUntilTurn: 0, returned: false,
  };
}

function summon(state: MatchState, unit: Unit, line?: string): MatchState {
  return { ...state, units: [...state.units, unit], nextUid: state.nextUid + 1, log: line ? [...state.log, line] : state.log };
}

const ownCount = (s: MatchState, side: Side) => s.units.filter((u) => u.side === side).length;
const isFree = (s: MatchState, id: string) => !s.units.some((u) => u.place === id) && !s.collapsed.includes(id);

/** Tode verarbeiten: Walhall, Gefallenen-Liste, Rache, Totenreich (Hel), Vermächtnis – auch Kettenreaktionen. */
function processDeaths(before: MatchState, after: MatchState, depth = 0): MatchState {
  const dead = before.units.filter((d) => !after.units.some((u) => u.uid === d.uid));
  if (dead.length === 0 || depth > 6) return after;
  let s = after;
  const snapshot = after;
  for (const d of dead) {
    const card = CARDS[d.cardId];
    if (card && !card.token) {
      const fallen = s.fallen ?? { A: [], B: [] };
      s = { ...s, fallen: { ...fallen, [d.side]: [...fallen[d.side], d.cardId] } };
    }
    // Walhall
    if (hasAbility(d, 'walhall') && !d.returned && ownCount(s, d.side) < UNIT_LIMIT) {
      const spot = sideOrder(d.side, s.map.places).find((p) => p.kind === 'entry' && p.side === d.side && isFree(s, p.id));
      if (spot) {
        const atk = (d.level >= 3 ? 3 : 1) * SCALE;
        const back: Unit = {
          ...d, uid: `u${s.nextUid}`, place: spot.id, atk, hp: atk * 2, maxHp: atk * 2,
          level: 1, shieldUsed: false, summonedOnTurn: s.turn, frozenUntilTurn: 0, returned: true, tempAtk: 0,
        };
        s = summon(s, back, `${d.side}: ${unitName(d)} kehrt aus Walhall zurück`);
      }
    }
    // Rache
    s = {
      ...s,
      units: s.units.map((a) => {
        if (a.side !== d.side) return a;
        if (hasAbility(a, 'rache')) return { ...a, atk: a.atk + SCALE, hp: a.hp + SCALE, maxHp: a.maxHp + SCALE };
        if (hasAbility(a, 'blutrache')) return { ...a, atk: a.atk + 2 * SCALE };
        return a;
      }),
    };
    // Totenreich (Hel): an der Stelle des Feindes steht ein Draugr auf
    const hel = s.units.find((h) => h.side !== d.side && hasAbility(h, 'totenreich'));
    if (hel && isFree(s, d.place) && ownCount(s, hel.side) < UNIT_LIMIT) {
      s = summon(s, makeUnit(s, 'draugr', hel.side, d.place), `${hel.side}: Ein Draugr erhebt sich aus ${unitName(d)}`);
    }
    // Vermächtnis
    if (card?.onDeath) {
      s = { ...applyEffect(s, card.onDeath, { side: d.side, place: d.place }), log: [...s.log, `Vermächtnis: ${card.name}`] };
    }
  }
  return processDeaths(snapshot, s, depth + 1);
}

function damageUnit(state: MatchState, uid: string, amount: number): MatchState {
  const units = state.units
    .map((u) => (u.uid === uid ? hitUnit(state, u, amount) : u))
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
  ctx: { side: Side; place?: string; targetUid?: string; selfUid?: string },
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
      return { ...state, flood: { untilTurn: Math.max(state.flood?.untilTurn ?? 0, state.turn + effect.rounds * 2) } };
    case 'collapseBridge': {
      const bridge = ctx.place!;
      const collapsed = [...state.collapsed, bridge];
      const victim = state.units.find((u) => u.place === bridge);
      if (!victim) return { ...state, collapsed };
      const occupied = new Set(state.units.map((u) => u.place));
      const refuge = neighbors(state.map, bridge).find(
        (n) => !occupied.has(n.id) && !collapsed.includes(n.id) && place(state, n.id).kind !== 'hq' && !isFlooded(state, n.id),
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
    case 'buffTarget':
      if (!ctx.targetUid) return state;
      return {
        ...state,
        units: state.units.map((u) => (u.uid === ctx.targetUid ? { ...u, atk: u.atk + effect.atk, hp: u.hp + effect.hp, maxHp: u.maxHp + effect.hp } : u)),
      };
    case 'swapWithTarget': {
      const self = state.units.find((u) => u.uid === ctx.selfUid);
      const t = state.units.find((u) => u.uid === ctx.targetUid);
      if (!self || !t) return state;
      return { ...state, units: state.units.map((u) => (u.uid === self.uid ? { ...u, place: t.place } : u.uid === t.uid ? { ...u, place: self.place } : u)) };
    }
    case 'tempBuffTribe':
      return { ...state, units: state.units.map((u) => (u.side === ctx.side && tribeOf(u) === effect.tribe ? { ...u, tempAtk: (u.tempAtk ?? 0) + effect.atk } : u)) };
    case 'damageOrHq': {
      if (ctx.targetUid) return damageUnit(state, ctx.targetUid, effect.amount);
      const foe = other(ctx.side);
      return checkWinner({ ...state, players: { ...state.players, [foe]: { ...state.players[foe], hqHp: state.players[foe].hqHp - effect.hq } } });
    }
    case 'summonAdjacent': {
      if (ownCount(state, ctx.side) >= UNIT_LIMIT) return state;
      const spot = sideOrder(ctx.side, neighbors(state.map, ctx.place!)).find(
        (n) => place(state, n.id).kind !== 'hq' && isFree(state, n.id) && !isFlooded(state, n.id),
      );
      if (!spot) return state;
      return summon(state, makeUnit(state, effect.cardId, ctx.side, spot.id), `${CARDS[effect.cardId].name} erscheint`);
    }
    case 'freezeNearTribe': {
      const ids = new Set<string>();
      for (const own of state.units.filter((u) => u.side === ctx.side && tribeOf(u) === effect.tribe)) {
        for (const e of adjacentUnits(state, own.place)) if (e.side !== ctx.side) ids.add(e.uid);
      }
      return { ...state, units: state.units.map((u) => (ids.has(u.uid) ? { ...u, frozenUntilTurn: state.turn + 2 } : u)) };
    }
    case 'resurrectLast': {
      const fallen = state.fallen?.[ctx.side] ?? [];
      if (fallen.length === 0 || ownCount(state, ctx.side) >= UNIT_LIMIT) return state;
      const spot = state.map.places.find((p) => p.kind === 'entry' && p.side === ctx.side && isFree(state, p.id));
      if (!spot) return state;
      const id = fallen[fallen.length - 1];
      const s = { ...state, fallen: { ...state.fallen!, [ctx.side]: fallen.slice(0, -1) } };
      return summon(s, makeUnit(s, id, ctx.side, spot.id), `${CARDS[id].name} kehrt zurück`);
    }
    case 'globalEvent': {
      const ev = { id: effect.id, until: state.turn + 2, side: ctx.side };
      return { ...state, events: [...(state.events ?? []).filter((e) => e.id !== effect.id), ev] };
    }
    case 'healAll': {
      const p = state.players[ctx.side];
      return {
        ...state,
        units: state.units.map((u) => (u.side === ctx.side ? { ...u, hp: Math.min(u.maxHp, u.hp + effect.amount) } : u)),
        players: { ...state.players, [ctx.side]: { ...p, hqHp: Math.min(HQ_HP, p.hqHp + effect.hq) } },
      };
    }
    case 'damageAll': {
      let s = state;
      for (const u of state.units) s = damageUnit(s, u.uid, effect.amount);
      return s;
    }
    case 'hqDamageBoth':
      return checkWinner({
        ...state,
        players: {
          A: { ...state.players.A, hqHp: state.players.A.hqHp - effect.amount },
          B: { ...state.players.B, hqHp: state.players.B.hqHp - effect.amount },
        },
      });
    case 'healOrHq': {
      if (ctx.targetUid) return { ...state, units: state.units.map((u) => (u.uid === ctx.targetUid ? { ...u, hp: Math.min(u.maxHp, u.hp + effect.amount) } : u)) };
      const p = state.players[ctx.side];
      return { ...state, players: { ...state.players, [ctx.side]: { ...p, hqHp: Math.min(HQ_HP, p.hqHp + effect.hq) } } };
    }
    case 'damageFreeze': {
      const s = { ...state, units: state.units.map((u) => (u.uid === ctx.targetUid ? { ...u, frozenUntilTurn: Math.max(u.frozenUntilTurn, state.turn + 2) } : u)) };
      return damageUnit(s, ctx.targetUid!, effect.amount);
    }
    case 'shieldAll':
      return {
        ...state,
        units: state.units.map((u) => (u.side === ctx.side ? { ...u, shieldUsed: false, keywords: u.keywords.includes('schild') ? u.keywords : [...u.keywords, 'schild'] } : u)),
      };
    case 'grantShield':
      return {
        ...state,
        units: state.units.map((u) => (u.uid === ctx.targetUid ? { ...u, shieldUsed: false, keywords: u.keywords.includes('schild') ? u.keywords : [...u.keywords, 'schild'] } : u)),
      };
    case 'drawBestOfTop': {
      const p = state.players[ctx.side];
      const top = p.deck.slice(0, effect.count);
      if (top.length === 0) return state;
      let best = 0;
      top.forEach((id, i) => { if (CARDS[id].cost > CARDS[top[best]].cost) best = i; });
      const deck = p.deck.filter((_, i) => i !== best);
      const hand = p.hand.length < 7 ? [...p.hand, top[best]] : p.hand;
      return { ...state, players: { ...state.players, [ctx.side]: { ...p, deck, hand } } };
    }
  }
}

function playSuffix(state: MatchState, action: Extract<Action, { type: 'play' }>): string {
  if (action.targetUid) {
    const t = state.units.find((u) => u.uid === action.targetUid);
    return t ? ` auf ${unitName(t)}` : '';
  }
  return action.place ? ` auf ${place(state, action.place).name}` : '';
}

function playCard(state: MatchState, action: Extract<Action, { type: 'play' }>): MatchState {
  const side = state.active;
  const p = state.players[side];
  const card = CARDS[p.hand[action.handIndex]];
  const hand = p.hand.filter((_, i) => i !== action.handIndex);
  let s: MatchState = {
    ...state,
    players: { ...state.players, [side]: { ...p, hand, mana: p.mana - cardCost(state, side, card) } },
    log: [...state.log, `${side} spielt ${card.name}${playSuffix(state, action)}`],
    eventPlayed: state.eventPlayed || !!card.event,
    cardsPlayed: (state.cardsPlayed ?? 0) + 1,
  };
  if (card.type === 'banner') {
    const own = [...s.banners[side]];
    if (action.slot !== undefined) own[action.slot] = card.id;
    else own.push(card.id);
    s = { ...s, banners: { ...s.banners, [side]: own } };
  }
  let selfUid: string | undefined;
  if (card.type === 'unit') {
    const u = makeUnit(s, card.id, side, action.place!);
    selfUid = u.uid;
    s = summon(s, u);
  }
  const combo = (state.cardsPlayed ?? 0) > 0 && card.comboOnPlay;
  const eff = combo ? card.comboOnPlay! : card.onPlay;
  if (combo) s = { ...s, log: [...s.log, `Kombo: ${card.name}`] };
  if (eff) s = processDeaths(s, applyEffect(s, eff, { side, place: action.place, targetUid: action.targetUid, selfUid }));
  return s;
}

const startPhase = (s: MatchState): MatchState['phase'] => (s.rules.mode === 'klassisch' ? 'feld' : 'aktion');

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
  if (state.phase !== 'aktion') return applyCore(state, action);
  return applyAktion(state, action);
}

/** Aktionsphase (Modi ap/frei): Aktionen kosten AP bzw. verbrauchen die Einheit, der Zug endet erst bei endTurn bzw. 0 AP. */
function applyAktion(state: MatchState, action: Action): MatchState {
  if (action.type === 'endTurn') return endTurn(state);
  if (action.type === 'hero') {
    const h = useHero(state, action);
    return h.winner ? { ...h, phase: 'ende' } : h;
  }
  const wasBonus = state.bonus !== null;
  const apMode = state.rules.mode === 'ap';
  let s: MatchState;
  if (action.type === 'draw') {
    s = drawCard(state, state.active);
    s = { ...s, log: [...s.log, `${state.active} zieht eine Karte`] };
  } else if (action.type === 'play') {
    s = playCard(state, action);
  } else if (action.type === 'skipFeld') {
    s = { ...state, bonus: null };
    if (apMode && s.ap <= 0) return endTurn(s);
    return s;
  } else {
    s = applyCore(state, action);
    if (!wasBonus && (action.type === 'move' || action.type === 'attack')) {
      const uid = action.uid;
      if (action.type === 'move' && (state.rules.mode === 'frei' || state.rules.multiMove)) s = { ...s, moved: [...s.moved, uid] };
      else s = { ...s, acted: [...s.acted, uid] };
    }
  }
  s = checkWinner({ ...s, phase: s.winner ? 'ende' : 'aktion' });
  if (s.winner) return s;
  if (apMode && !wasBonus) s = { ...s, ap: s.ap - 1 };
  // Heldenkraft kostet keine Aktion: solange sie nutzbar ist, endet der Zug nicht automatisch
  if (apMode && s.ap <= 0 && !s.bonus && !canUseHero(s)) return endTurn(s);
  return s;
}

function applyCore(state: MatchState, action: Action): MatchState {
  const side = state.active;
  switch (action.type) {
    case 'move': {
      const mover = state.units.find((u) => u.uid === action.uid)!;
      return {
        ...state,
        units: state.units.map((u) => (u.uid === action.uid ? { ...u, place: action.to } : u)),
        phase: 'karte',
        bonus: null,
        log: [...state.log, `${side}: ${unitName(mover)} zieht nach ${place(state, action.to).name}`],
      };
    }
    case 'attack': {
      const { board, hqDamage, killed } = resolveAttack(state, action.uid, action.target);
      const wasBonus = state.bonus !== null;
      let s: MatchState = { ...state, units: board.units, phase: 'karte', bonus: null };
      if (action.target.kind === 'unit') {
        const attacker = state.units.find((u) => u.uid === action.uid)!;
        const tgt = action.target.uid;
        const defender = state.units.find((u) => u.uid === tgt)!;
        const hpAfter = (uid: string) => board.units.find((u) => u.uid === uid)?.hp ?? 0;
        const dealt = Math.max(0, defender.hp - hpAfter(defender.uid));
        const back = Math.max(0, attacker.hp - hpAfter(attacker.uid));
        const lines = [`${side}: ${unitName(attacker)} greift ${unitName(defender)} an (${dealt} Schaden, ${back} zurück)`];
        for (const dead of state.units) if (!board.units.some((u) => u.uid === dead.uid)) lines.push(`✝ ${unitName(dead)} fällt`);
        s = { ...s, log: [...s.log, ...lines] };
      }
      if (action.target.kind === 'hq') {
        const enemy = action.target.side;
        s = {
          ...s,
          players: { ...s.players, [enemy]: { ...s.players[enemy], hqHp: s.players[enemy].hqHp - hqDamage } },
          log: [...s.log, `${side} trifft das Langhaus von ${enemy} (${hqDamage})`],
        };
      }
      s = processDeaths(state, s);
      const att = s.units.find((u) => u.uid === action.uid);
      if (att && killed && hasMastery(att, 'seelenfang')) s = drawCard(s, side);
      if (killed && hasBanner(s, side, 'walhallsruf')) {
        s = { ...s, players: { ...s.players, [side]: { ...s.players[side], hqHp: Math.min(HQ_HP, s.players[side].hqHp + SCALE) } } };
      }
      if (att && !wasBonus && killed && hasAbility(att, 'blutrausch') && attackTargets(s, att.uid).length) {
        s = { ...s, phase: 'feld', bonus: { uid: att.uid, kind: 'attack' } };
      } else if (att && !wasBonus && hasMastery(att, 'hetzjagd') && reachablePlaces(s, att.uid, 1).length) {
        s = { ...s, phase: 'feld', bonus: { uid: att.uid, kind: 'move' } };
      }
      return checkWinner(s);
    }
    case 'skipFeld':
      return { ...state, phase: 'karte', bonus: null };
    case 'play': {
      const s = playCard(state, action);
      return s.winner ? s : endTurn(s);
    }
    case 'skipKarte':
      return endTurn(state);
    case 'draftPick': {
      const offer = state.draftOffer!;
      let s: MatchState;
      if (action.choice === OFFER_UPGRADE) {
        s = {
          ...state,
          units: state.units.map((u) => (u.uid === action.targetUid ? { ...u, atk: u.atk + SCALE, maxHp: u.maxHp + SCALE, hp: u.hp + SCALE } : u)),
          log: [...state.log, `${side} stärkt ${unitName(state.units.find((u) => u.uid === action.targetUid)!)} (+${SCALE}/+${SCALE})`],
        };
      } else {
        const id = offer.cards[action.choice];
        s = { ...insertIntoDeck(state, side, id), log: [...state.log, `${side} draftet ${CARDS[id].name}`] };
      }
      return { ...s, draftOffer: null, phase: startPhase(s) };
    }
    case 'draw':
    case 'endTurn':
    case 'hero':
      throw new Error(`${action.type} nur in der Aktionsphase`);
  }
}
