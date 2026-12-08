import { adjacentUnits, canSiege, effectiveAtk, effectiveRange, hasAbility, hasBanner, hasMastery, levelOf, reducedDamage, eventActive } from './abilities';
import { distance, neighbors } from './map';
import { SCALE } from './scale';
import { TUNE } from './tuning';
import type { BoardState, Level, Side, Unit } from './types';

export type AttackTarget = { kind: 'unit'; uid: string } | { kind: 'hq'; side: Side };

const ORDER: Record<Level, number> = { tal: 0, ebene: 1, hoehe: 2 };
/** Höhe: +15 % Schaden von oben, −15 % von unten (gerundet). */
export const HEIGHT_FACTOR = 0.15;

export function heightMod(attackerLevel: Level, defenderLevel: Level): -1 | 0 | 1 {
  const d = ORDER[attackerLevel] - ORDER[defenderLevel];
  return d > 0 ? 1 : d < 0 ? -1 : 0;
}

function findUnit(board: BoardState, uid: string): Unit {
  const u = board.units.find((x) => x.uid === uid);
  if (!u) throw new Error(`Unbekannte Einheit ${uid}`);
  return u;
}

function hqOf(board: BoardState, side: Side) {
  return board.map.places.find((p) => p.kind === 'hq' && p.side === side)!;
}

export function attackTargets(board: BoardState, uid: string): AttackTarget[] {
  const u = findUnit(board, uid);
  const out: AttackTarget[] = [];
  // Bergnebel: auf den Höhen sieht man nichts
  const fog = eventActive(board, 'bergnebel');
  const onHeight = (placeId: string) => board.map.places.find((p) => p.id === placeId)?.level === 'hoehe';
  if (fog && onHeight(u.place)) return [];
  // Wächter: Wer neben einem feindlichen Wächter steht, darf nur Wächter angreifen.
  const guards = adjacentUnits(board, u.place).filter((x) => x.side !== u.side && x.keywords.includes('waechter') && !(fog && onHeight(x.place)));
  if (guards.length) return guards.map((g) => ({ kind: 'unit', uid: g.uid }));
  for (const enemy of board.units) {
    if (enemy.side === u.side) continue;
    if (fog && onHeight(enemy.place)) continue;
    if (distance(board.map, u.place, enemy.place) <= effectiveRange(board, u, enemy.place)) {
      out.push({ kind: 'unit', uid: enemy.uid });
    }
  }
  const enemySide: Side = u.side === 'A' ? 'B' : 'A';
  const hq = hqOf(board, enemySide);
  if (neighbors(board.map, u.place).some((n) => n.id === hq.id) || (TUNE.hqReach > 1 && distance(board.map, u.place, hq.id) <= TUNE.hqReach) || canSiege(board, u, hq.id)) {
    out.push({ kind: 'hq', side: enemySide });
  }
  return out;
}

/** Rohschaden ohne Schild/Reduktion; Langhaus-Angriffe ohne Höhenmodifikator. */
function rawDamage(board: BoardState, attacker: Unit, targetPlace: string, vsHq = false): number {
  const atk = effectiveAtk(board, attacker);
  if (vsHq) return TUNE.hqMult * Math.max(0, (atk + (hasMastery(attacker, 'belagerung') ? 2 * SCALE : 0)) * 1);
  const mod = heightMod(levelOf(board, attacker.place), levelOf(board, targetPlace));
  return Math.max(0, Math.round(atk * (1 + HEIGHT_FACTOR * mod)));
}

/** Schaden nach Reduktion und Schild, ohne Zustand zu ändern. */
function landed(board: BoardState, u: Unit, dmg: number): number {
  const d = reducedDamage(board, u, dmg);
  if (d > 0 && u.keywords.includes('schild') && !u.shieldUsed) return 0;
  return d;
}

export function takeDamage(u: Unit, dmg: number): Unit {
  if (dmg <= 0) return u;
  if (u.keywords.includes('schild') && !u.shieldUsed) return { ...u, shieldUsed: true };
  return { ...u, hp: u.hp - dmg };
}

/** Trifft eine Einheit mit Reduktion (Schildwall, Frostpanzer) und Schild. */
export function hitUnit(board: BoardState, u: Unit, dmg: number): Unit {
  return takeDamage(u, reducedDamage(board, u, dmg));
}

export function resolveAttack(
  board: BoardState,
  uid: string,
  target: AttackTarget,
): { board: BoardState; hqDamage: number; killed: boolean } {
  const attacker = findUnit(board, uid);
  if (target.kind === 'hq') {
    return { board, hqDamage: rawDamage(board, attacker, hqOf(board, target.side).id, true), killed: false };
  }
  const defender = findUnit(board, target.uid);
  const toDefender = rawDamage(board, attacker, defender.place);
  const retaliates = distance(board.map, attacker.place, defender.place) === 1;
  const toAttacker = retaliates ? rawDamage(board, defender, attacker.place) : 0;

  let a = hitUnit(board, attacker, toAttacker);
  let d = hitUnit(board, defender, toDefender);
  const inValley = levelOf(board, attacker.place) === 'tal' || levelOf(board, defender.place) === 'tal';
  if (hasAbility(attacker, 'frostbiss') || (inValley && hasBanner(board, attacker.side, 'frostaltar'))) d = { ...d, frozenUntilTurn: board.turn + 2 };
  if (retaliates && hasMastery(defender, 'frostbiss')) a = { ...a, frozenUntilTurn: board.turn + 3 };

  const killed = d.hp <= 0;
  if (killed && a.hp > 0) {
    if (a.level < 3) a = { ...a, level: a.level + 1, atk: a.atk + SCALE, maxHp: a.maxHp + SCALE, hp: a.hp + SCALE };
    if (hasMastery(a, 'verschlinger')) a = { ...a, hp: a.maxHp };
  }

  let units = board.units.map((u) => (u.uid === a.uid ? a : u.uid === d.uid ? d : u));
  const splash = new Map<string, number>();
  const addSplash = (id: string, n: number) => splash.set(id, (splash.get(id) ?? 0) + n);
  const enemiesNearTarget = adjacentUnits(board, defender.place).filter((x) => x.side !== attacker.side && x.uid !== defender.uid);
  if (hasMastery(attacker, 'mjoelnir')) enemiesNearTarget.forEach((x) => addSplash(x.uid, 2 * SCALE));
  if (hasAbility(attacker, 'stampfen')) enemiesNearTarget.forEach((x) => addSplash(x.uid, SCALE));
  if (hasMastery(attacker, 'salve')) {
    const second = board.units.find(
      (x) => x.side !== attacker.side && x.uid !== defender.uid &&
        distance(board.map, attacker.place, x.place) <= effectiveRange(board, attacker, x.place),
    );
    if (second) addSplash(second.uid, SCALE);
  }
  units = units.map((u) => (splash.has(u.uid) ? hitUnit(board, u, splash.get(u.uid)!) : u)).filter((u) => u.hp > 0);
  return { board: { ...board, units }, hqDamage: 0, killed };
}

export interface AttackPreview {
  toDefender: number;
  toAttacker: number;
  defenderDies: boolean;
  attackerDies: boolean;
}

export function previewAttack(board: BoardState, uid: string, target: AttackTarget): AttackPreview {
  const attacker = findUnit(board, uid);
  if (target.kind === 'hq') {
    const { hqDamage } = resolveAttack(board, uid, target);
    return { toDefender: hqDamage, toAttacker: 0, defenderDies: false, attackerDies: false };
  }
  const defender = findUnit(board, target.uid);
  const toDefender = landed(board, defender, rawDamage(board, attacker, defender.place));
  const retaliates = distance(board.map, attacker.place, defender.place) === 1;
  const toAttacker = retaliates ? landed(board, attacker, rawDamage(board, defender, attacker.place)) : 0;
  return {
    toDefender,
    toAttacker,
    defenderDies: defender.hp - toDefender <= 0,
    attackerDies: attacker.hp - toAttacker <= 0,
  };
}
