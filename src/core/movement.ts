import { canMove, effectiveMove, eventActive } from './abilities';
import { neighbors } from './map';
import type { BoardState, Place } from './types';

function placeOf(board: BoardState, id: string): Place {
  const p = board.map.places.find((q) => q.id === id);
  if (!p) throw new Error(`Unbekannter Ort ${id}`);
  return p;
}

export function isFlooded(board: BoardState, placeId: string): boolean {
  if (!board.flood || board.flood.untilTurn <= board.turn) return false;
  return placeOf(board, placeId).level === 'tal';
}

/** Alle Orte, die die Einheit in diesem Zug erreichen kann (Dijkstra über Wegkosten). */
export function reachablePlaces(board: BoardState, uid: string, maxMove?: number): string[] {
  const u = board.units.find((x) => x.uid === uid);
  if (!u) throw new Error(`Unbekannte Einheit ${uid}`);
  if (!canMove(board, u) || eventActive(board, 'fjordfrost')) return [];
  const budget = maxMove ?? effectiveMove(board, u);
  const swims = u.keywords.includes('schwimmen');
  if (!swims && isFlooded(board, u.place)) return [];

  const occupied = new Set(board.units.map((x) => x.place));
  const blocked = (id: string) => {
    const p = placeOf(board, id);
    if (p.kind === 'hq') return true;
    if (occupied.has(id)) return true;
    if (board.collapsed.includes(id)) return true;
    if (!swims && isFlooded(board, id)) return true;
    return false;
  };

  const best = new Map<string, number>([[u.place, 0]]);
  const queue: [string, number][] = [[u.place, 0]];
  const result = new Set<string>();
  while (queue.length) {
    queue.sort((a, b) => a[1] - b[1]);
    const [id, cost] = queue.shift()!;
    if (cost > (best.get(id) ?? Infinity)) continue;
    if (id !== u.place && placeOf(board, id).terrain === 'moor') continue;
    for (const n of neighbors(board.map, id)) {
      // Serpentinen (gestrichelt) sind Abstiege: nur von der Höhe hinunter, nicht hinauf
      if (n.serpentine && board.map.serpentineDownOnly && placeOf(board, n.id).level === 'hoehe' && placeOf(board, id).level !== 'hoehe') continue;
      const c = cost + (n.serpentine ? 2 : 1);
      if (c > budget || blocked(n.id)) continue;
      if (c < (best.get(n.id) ?? Infinity)) {
        best.set(n.id, c);
        result.add(n.id);
        queue.push([n.id, c]);
      }
    }
  }
  return [...result];
}
