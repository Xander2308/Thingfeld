import { CARDS } from './cards';
import { distance, neighbors } from './map';
import type { AbilityId, BoardState, CardDef, Level, Side, Unit } from './types';

const ORDER: Record<Level, number> = { tal: 0, ebene: 1, hoehe: 2 };

const cardOf = (u: Unit): CardDef | undefined => CARDS[u.cardId];

export const isMaster = (u: Unit) => u.level >= 3 && !!cardOf(u)?.mastery;
export const hasAbility = (u: Unit, id: AbilityId) => cardOf(u)?.ability === id;
export const hasMastery = (u: Unit, id: AbilityId) => isMaster(u) && cardOf(u)?.mastery === id;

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

export function effectiveAtk(board: BoardState, u: Unit): number {
  let atk = u.atk;
  if (u.keywords.includes('wut') && u.hp < u.maxHp) atk += hasMastery(u, 'raserei') ? 2 : 1;
  const allies = adjacentAllies(board, u);
  atk += allies.filter((a) => hasAbility(a, 'heldenlied')).length;
  if (hasAbility(u, 'rudel')) atk += allies.length;
  return atk;
}

export function effectiveMove(board: BoardState, u: Unit): number {
  return u.move + (adjacentAllies(board, u).some((a) => hasMastery(a, 'marschlied')) ? 1 : 0);
}

export function effectiveRange(board: BoardState, u: Unit, targetPlace: string): number {
  if (!u.keywords.includes('fernkampf')) return u.range;
  const lower = ORDER[levelOf(board, targetPlace)] < ORDER[levelOf(board, u.place)];
  const scout = adjacentAllies(board, u).some((a) => hasAbility(a, 'spaeher'));
  return u.range + (lower ? 1 : 0) + (scout ? 1 : 0);
}

export function damageReduction(board: BoardState, u: Unit): number {
  return (hasMastery(u, 'frostpanzer') ? 1 : 0) + (adjacentAllies(board, u).some((a) => hasMastery(a, 'schildwall')) ? 1 : 0);
}

export function canMove(board: BoardState, u: Unit): boolean {
  if (board.turn < u.frozenUntilTurn) return false;
  return !adjacentEnemies(board, u).some((e) => hasMastery(e, 'wuergegriff'));
}

export function canSiege(board: BoardState, u: Unit, hqPlace: string): boolean {
  return hasAbility(u, 'belagerung') && distance(board.map, u.place, hqPlace) <= 2;
}

export function cardCost(board: BoardState, side: Side, card: CardDef): number {
  const eye = board.units.some((u) => u.side === side && hasMastery(u, 'auge'));
  return eye ? Math.max(1, card.cost - 1) : card.cost;
}
