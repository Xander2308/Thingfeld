import type { MapDef } from './types';

export function neighbors(map: MapDef, placeId: string): { id: string; serpentine: boolean }[] {
  const out: { id: string; serpentine: boolean }[] = [];
  for (const e of map.edges) {
    if (e.a === placeId) out.push({ id: e.b, serpentine: e.serpentine });
    else if (e.b === placeId) out.push({ id: e.a, serpentine: e.serpentine });
  }
  return out;
}

/** Anzahl Kanten auf dem kürzesten Weg (BFS), Infinity wenn unerreichbar. */
export function distance(map: MapDef, from: string, to: string): number {
  if (from === to) return 0;
  const seen = new Set([from]);
  let frontier = [from];
  let d = 0;
  while (frontier.length) {
    d++;
    const next: string[] = [];
    for (const id of frontier) {
      for (const n of neighbors(map, id)) {
        if (n.id === to) return d;
        if (!seen.has(n.id)) {
          seen.add(n.id);
          next.push(n.id);
        }
      }
    }
    frontier = next;
  }
  return Infinity;
}

export function mirrorId(id: string): string {
  if (id.endsWith('_A')) return id.slice(0, -2) + '_B';
  if (id.endsWith('_B')) return id.slice(0, -2) + '_A';
  return id;
}

export function validateMap(map: MapDef): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const p of map.places) {
    if (ids.has(p.id)) errors.push(`doppelte ID ${p.id}`);
    ids.add(p.id);
  }
  const seenEdges = new Set<string>();
  for (const e of map.edges) {
    if (!ids.has(e.a) || !ids.has(e.b)) errors.push(`Kante ${e.a}-${e.b} zeigt auf unbekannten Ort`);
    if (e.a === e.b) errors.push(`Schleife an ${e.a}`);
    const key = [e.a, e.b].sort().join('|');
    if (seenEdges.has(key)) errors.push(`doppelte Kante ${key}`);
    seenEdges.add(key);
  }
  const first = map.places[0]?.id;
  if (first) {
    for (const p of map.places) {
      if (distance(map, first, p.id) === Infinity) errors.push(`${p.id} ist nicht erreichbar`);
    }
  }
  for (const p of map.places) {
    if (p.plateauRune && !ids.has(p.plateauRune)) errors.push(`${p.id}: unbekannte Plateau-Rune`);
  }
  return errors;
}
