import { distance, neighbors } from './map';
import type { BoardState, Level, Side, Unit } from './types';

export type AttackTarget = { kind: 'unit'; uid: string } | { kind: 'hq'; side: Side };

const ORDER: Record<Level, number> = { tal: 0, ebene: 1, hoehe: 2 };

export function heightMod(attackerLevel: Level, defenderLevel: Level): -1 | 0 | 1 {
  const d = ORDER[attackerLevel] - ORDER[defenderLevel];
  return d > 0 ? 1 : d < 0 ? -1 : 0;
}

function levelOf(board: BoardState, placeId: string): Level {
  const p = board.map.places.find((q) => q.id === placeId);
  if (!p) throw new Error(`Unbekannter Ort ${placeId}`);
  return p.level;
}

function findUnit(board: BoardState, uid: string): Unit {
  const u = board.units.find((x) => x.uid === uid);
  if (!u) throw new Error(`Unbekannte Einheit ${uid}`);
  return u;
}

function effectiveAtk(u: Unit): number {
  return u.atk + (u.keywords.includes('wut') && u.hp < u.maxHp ? 1 : 0);
}

function reach(board: BoardState, u: Unit, targetPlace: string): number {
  const lower = ORDER[levelOf(board, targetPlace)] < ORDER[levelOf(board, u.place)];
  return u.range + (u.keywords.includes('fernkampf') && lower ? 1 : 0);
}

export function attackTargets(board: BoardState, uid: string): AttackTarget[] {
  const u = findUnit(board, uid);
  const out: AttackTarget[] = [];
  for (const enemy of board.units) {
    if (enemy.side === u.side) continue;
    if (distance(board.map, u.place, enemy.place) <= reach(board, u, enemy.place)) {
      out.push({ kind: 'unit', uid: enemy.uid });
    }
  }
  for (const n of neighbors(board.map, u.place)) {
    const p = board.map.places.find((q) => q.id === n.id)!;
    if (p.kind === 'hq' && p.side && p.side !== u.side) out.push({ kind: 'hq', side: p.side });
  }
  return out;
}

function damageFrom(board: BoardState, attacker: Unit, targetPlace: string): number {
  return Math.max(0, effectiveAtk(attacker) + heightMod(levelOf(board, attacker.place), levelOf(board, targetPlace)));
}

export function takeDamage(u: Unit, dmg: number): Unit {
  if (dmg <= 0) return u;
  if (u.keywords.includes('schild') && !u.shieldUsed) return { ...u, shieldUsed: true };
  return { ...u, hp: u.hp - dmg };
}

export function resolveAttack(
  board: BoardState,
  uid: string,
  target: AttackTarget,
): { board: BoardState; hqDamage: number } {
  const attacker = findUnit(board, uid);
  if (target.kind === 'hq') {
    const hq = board.map.places.find((p) => p.kind === 'hq' && p.side === target.side)!;
    return { board, hqDamage: damageFrom(board, attacker, hq.id) };
  }
  const defender = findUnit(board, target.uid);
  const toDefender = damageFrom(board, attacker, defender.place);
  const retaliates = distance(board.map, attacker.place, defender.place) === 1;
  const toAttacker = retaliates ? damageFrom(board, defender, attacker.place) : 0;

  let a = takeDamage(attacker, toAttacker);
  const d = takeDamage(defender, toDefender);
  if (d.hp <= 0 && a.hp > 0 && a.level < 3) {
    a = { ...a, level: a.level + 1, atk: a.atk + 1, maxHp: a.maxHp + 1, hp: a.hp + 1 };
  }
  const units = board.units
    .map((u) => (u.uid === a.uid ? a : u.uid === d.uid ? d : u))
    .filter((u) => u.hp > 0);
  return { board: { ...board, units }, hqDamage: 0 };
}

export interface AttackPreview {
  toDefender: number;
  toAttacker: number;
  defenderDies: boolean;
  attackerDies: boolean;
}

/** Vorschau eines Angriffs, ohne den Zustand zu ändern (Schaden nach Schild). */
export function previewAttack(board: BoardState, uid: string, target: AttackTarget): AttackPreview {
  const attacker = findUnit(board, uid);
  if (target.kind === 'hq') {
    const { hqDamage } = resolveAttack(board, uid, target);
    return { toDefender: hqDamage, toAttacker: 0, defenderDies: false, attackerDies: false };
  }
  const defender = findUnit(board, target.uid);
  const raw = damageFrom(board, attacker, defender.place);
  const toDefender = defender.keywords.includes('schild') && !defender.shieldUsed ? 0 : raw;
  const retaliates = distance(board.map, attacker.place, defender.place) === 1;
  const rawBack = retaliates ? damageFrom(board, defender, attacker.place) : 0;
  const toAttacker = attacker.keywords.includes('schild') && !attacker.shieldUsed ? 0 : rawBack;
  return {
    toDefender,
    toAttacker,
    defenderDies: defender.hp - toDefender <= 0,
    attackerDies: attacker.hp - toAttacker <= 0,
  };
}
