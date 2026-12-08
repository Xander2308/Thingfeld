import { CARDS } from './cards';
import { distance, neighbors } from './map';
import { SCALE } from './scale';
import { TUNE } from './tuning';
import type { AbilityId, BoardState, CardDef, Level, Side, Tribe, Unit } from './types';


const cardOf = (u: Unit): CardDef | undefined => CARDS[u.cardId];

export const isMaster = (u: Unit) => u.level >= 3 && !!cardOf(u)?.mastery;
export const hasAbility = (u: Unit, id: AbilityId) => cardOf(u)?.ability === id;
export const hasMastery = (u: Unit, id: AbilityId) => isMaster(u) && cardOf(u)?.mastery === id;
/** Ist ein globales Ereignis gerade aktiv? */
export const eventActive = (board: BoardState, id: 'fjordfrost' | 'bergnebel') => !!board.events?.some((e) => e.id === id && board.turn <= e.until);
export const tribeOf = (u: Unit): Tribe | undefined => cardOf(u)?.tribe;
const otherAllies = (board: BoardState, u: Unit) => board.units.filter((x) => x.side === u.side && x.uid !== u.uid);

export function levelOf(board: BoardState, placeId: string): Level {
  const p = board.map.places.find((q) => q.id === placeId);
  if (!p) throw new Error(`Unbekannter Ort ${placeId}`);
  return p.level;
}

export function adjacentUnits(board: BoardState, placeId: string): Unit[] {
  const ids = new Set(neighbors(board.map, placeId).map((n) => n.id));
  return board.units.filter((u) => ids.has(u.place));
}

const adjacentAllies = (board: BoardState, u: Unit) => adjacentUnits(board, u.place).filter((x) => x.side === u.side);
const adjacentEnemies = (board: BoardState, u: Unit) => adjacentUnits(board, u.place).filter((x) => x.side !== u.side);

export const hasBanner = (board: BoardState, side: Side, id: string) => board.banners?.[side]?.includes(id) ?? false;

export function effectiveAtk(board: BoardState, u: Unit): number {
  let atk = u.atk + (u.tempAtk ?? 0);
  if (tribeOf(u) === 'krieger') atk += otherAllies(board, u).filter((a) => hasAbility(a, 'kriegsherr')).length * SCALE;
  if (u.keywords.includes('wut') && u.hp < u.maxHp) atk += (hasMastery(u, 'raserei') ? 2 : 1) * SCALE;
  const allies = adjacentAllies(board, u);
  atk += allies.filter((a) => hasAbility(a, 'heldenlied')).length * SCALE;
  if (hasAbility(u, 'rudel') || hasBanner(board, u.side, 'rudelhorn')) atk += allies.length * SCALE;
  if (hasBanner(board, u.side, 'kriegsbanner')) atk = Math.round(atk * 1.15);
  return atk;
}

export function effectiveMove(board: BoardState, u: Unit): number {
  const pack = tribeOf(u) === 'bestie' && otherAllies(board, u).some((a) => hasAbility(a, 'rudelfuehrer')) ? 1 : 0;
  return u.move + pack + (adjacentAllies(board, u).some((a) => hasMastery(a, 'marschlied')) ? 1 : 0);
}

export function effectiveRange(board: BoardState, u: Unit, targetPlace: string): number {
  if (!u.keywords.includes('fernkampf')) return u.range;
  void targetPlace;
  const scout = adjacentAllies(board, u).some((a) => hasAbility(a, 'spaeher'));
  return u.range + (scout ? 1 : 0) + (hasBanner(board, u.side, 'odinsauge') ? 1 : 0);
}

export function damageReduction(board: BoardState, u: Unit): number {
  return ((hasMastery(u, 'frostpanzer') ? 1 : 0) + (adjacentAllies(board, u).some((a) => hasMastery(a, 'schildwall')) ? 1 : 0)) * SCALE;
}

export function canMove(board: BoardState, u: Unit): boolean {
  if (board.turn < u.frozenUntilTurn) return false;
  return !adjacentEnemies(board, u).some((e) => hasMastery(e, 'wuergegriff'));
}

export function canSiege(board: BoardState, u: Unit, hqPlace: string): boolean {
  return (hasAbility(u, 'belagerung') || hasAbility(u, 'flammenschwert') || hasBanner(board, u.side, 'belagerungsturm')) && distance(board.map, u.place, hqPlace) <= TUNE.hqReach + 1;
}

export function cardCost(board: BoardState, side: Side, card: CardDef): number {
  const eye = board.units.some((u) => u.side === side && hasMastery(u, 'auge'));
  return eye ? Math.max(1, card.cost - 1) : card.cost;
}

/** Schaden nach fester Reduktion und Schildstandarte (ohne Schild). */
export function reducedDamage(board: BoardState, u: Unit, dmg: number): number {
  const d = Math.max(0, dmg - damageReduction(board, u));
  return hasBanner(board, u.side, 'schildstandarte') ? Math.round(d * 0.85) : d;
}
