import { mirrorId } from '../map';
import type { Edge, MapDef, Place } from '../types';

/** Seite A (obere Hälfte) plus Furt; Seite B entsteht durch Punktspiegelung. */
const half: Place[] = [
  { id: 'hq_A', name: 'Langhaus', level: 'ebene', x: 340, y: 50, kind: 'hq', side: 'A' },
  { id: 'e1_A', name: 'Einstieg 1', level: 'ebene', x: 200, y: 110, kind: 'entry', side: 'A' },
  { id: 'e2_A', name: 'Einstieg 2', level: 'ebene', x: 340, y: 120, kind: 'entry', side: 'A' },
  { id: 'e3_A', name: 'Einstieg 3', level: 'ebene', x: 480, y: 110, kind: 'entry', side: 'A' },
  { id: 'bach_A', name: 'Bach', level: 'tal', x: 340, y: 230, kind: 'normal' },
  { id: 'hain_A', name: 'Hain', level: 'ebene', x: 230, y: 215, kind: 'normal' },
  { id: 'hof_A', name: 'Hof', level: 'ebene', x: 110, y: 180, kind: 'normal' },
  { id: 'bruecke_A', name: 'Brücke', level: 'ebene', x: 80, y: 270, kind: 'normal', terrain: 'bruecke' },
  { id: 'wald_A', name: 'Wald', level: 'ebene', x: 80, y: 360, kind: 'normal' },
  { id: 'moor_A', name: 'Moor', level: 'ebene', x: 600, y: 270, kind: 'normal', terrain: 'moor' },
  { id: 'weide_A', name: 'Weide', level: 'ebene', x: 570, y: 180, kind: 'normal' },
  { id: 'ausguck_A', name: 'Ausguck', level: 'hoehe', x: 200, y: 300, kind: 'normal', neutralEntry: true, plateauRune: 'rune_B' },
  { id: 'rune_A', name: 'Runenstein', level: 'hoehe', x: 480, y: 300, kind: 'normal', rune: true },
];

const furt: Place = { id: 'furt', name: 'Furt', level: 'tal', x: 340, y: 360, kind: 'normal' };

const halfEdges: Edge[] = [
  { a: 'hq_A', b: 'e1_A', serpentine: false },
  { a: 'hq_A', b: 'e2_A', serpentine: false },
  { a: 'hq_A', b: 'e3_A', serpentine: false },
  { a: 'e1_A', b: 'hof_A', serpentine: false },
  { a: 'e3_A', b: 'weide_A', serpentine: false },
  { a: 'hof_A', b: 'bruecke_A', serpentine: false },
  { a: 'bruecke_A', b: 'wald_A', serpentine: false },
  { a: 'weide_A', b: 'moor_A', serpentine: false },
  { a: 'moor_A', b: 'wald_B', serpentine: false },
  { a: 'hof_A', b: 'hain_A', serpentine: false },
  { a: 'ausguck_A', b: 'rune_B', serpentine: false },
  { a: 'e1_A', b: 'e2_A', serpentine: false },
  { a: 'e2_A', b: 'e3_A', serpentine: false },
  { a: 'e1_A', b: 'bach_A', serpentine: false },
  { a: 'e2_A', b: 'bach_A', serpentine: false },
  { a: 'e3_A', b: 'bach_A', serpentine: false },
  { a: 'bach_A', b: 'furt', serpentine: false },
  { a: 'hain_A', b: 'bach_A', serpentine: false },
  { a: 'ausguck_A', b: 'bruecke_A', serpentine: true },
  { a: 'rune_A', b: 'bach_A', serpentine: true },
  { a: 'hain_A', b: 'ausguck_A', serpentine: false },
];

function mirrorPlace(p: Place): Place {
  const m: Place = { ...p, id: mirrorId(p.id), x: 680 - p.x, y: 720 - p.y };
  if (p.side) m.side = p.side === 'A' ? 'B' : 'A';
  if (p.plateauRune) m.plateauRune = mirrorId(p.plateauRune);
  return m;
}

function mirrorEdges(edges: Edge[]): Edge[] {
  const key = (a: string, b: string) => [a, b].sort().join('|');
  const all = new Map<string, Edge>();
  for (const e of edges) {
    all.set(key(e.a, e.b), e);
    const m = { a: mirrorId(e.a), b: mirrorId(e.b), serpentine: e.serpentine };
    all.set(key(m.a, m.b), m);
  }
  return [...all.values()];
}

export const REFERENZ_V2: MapDef = {
  id: 'referenz-v2',
  serpentineDownOnly: true,
  places: [...half, furt, ...half.map(mirrorPlace)],
  edges: mirrorEdges(halfEdges),
};
