import { mirrorId } from '../map';
import type { Edge, MapDef, Place } from '../types';

/**
 * Zweite Karte „Rabenklippen“: Die Runen liegen auf Klippen an der eigenen Flanke,
 * erreichbar vom Gegner über den Wald seiner Hälfte. In der Mitte treffen sich Fluss und zwei Brücken an der Furt.
 */
const half: Place[] = [
  { id: 'hq_A', name: 'Langhaus', level: 'ebene', x: 340, y: 50, kind: 'hq', side: 'A' },
  { id: 'e1_A', name: 'Einstieg 1', level: 'ebene', x: 200, y: 110, kind: 'entry', side: 'A' },
  { id: 'e2_A', name: 'Einstieg 2', level: 'ebene', x: 340, y: 120, kind: 'entry', side: 'A' },
  { id: 'e3_A', name: 'Einstieg 3', level: 'ebene', x: 480, y: 110, kind: 'entry', side: 'A' },
  { id: 'bach_A', name: 'Bach', level: 'tal', x: 340, y: 230, kind: 'normal' },
  { id: 'hof_A', name: 'Hof', level: 'ebene', x: 105, y: 175, kind: 'normal' },
  { id: 'hain_A', name: 'Hain', level: 'ebene', x: 225, y: 225, kind: 'normal' },
  { id: 'weide_A', name: 'Weide', level: 'ebene', x: 575, y: 180, kind: 'normal' },
  { id: 'hang_A', name: 'Hang', level: 'ebene', x: 470, y: 225, kind: 'normal' },
  { id: 'horst_A', name: 'Rabenhorst', level: 'hoehe', x: 55, y: 265, kind: 'normal' },
  { id: 'rune_A', name: 'Runenklippe', level: 'hoehe', x: 145, y: 315, kind: 'normal', rune: true },
  { id: 'wald_A', name: 'Wald', level: 'ebene', x: 600, y: 310, kind: 'normal', noJump: true },
  { id: 'bruecke_A', name: 'Brücke', level: 'ebene', x: 470, y: 320, kind: 'normal', terrain: 'bruecke' },
];

const furt: Place = { id: 'furt', name: 'Furt', level: 'tal', x: 340, y: 360, kind: 'normal' };

const halfEdges: Edge[] = [
  { a: 'hq_A', b: 'e1_A', serpentine: false },
  { a: 'hq_A', b: 'e2_A', serpentine: false },
  { a: 'hq_A', b: 'e3_A', serpentine: false },
  { a: 'e1_A', b: 'e2_A', serpentine: false },
  { a: 'e2_A', b: 'e3_A', serpentine: false },
  { a: 'e1_A', b: 'hof_A', serpentine: false },
  { a: 'e1_A', b: 'hain_A', serpentine: false },
  { a: 'e3_A', b: 'hang_A', serpentine: false },
  { a: 'e3_A', b: 'weide_A', serpentine: false },
  { a: 'e1_A', b: 'bach_A', serpentine: false },
  { a: 'e2_A', b: 'bach_A', serpentine: false },
  { a: 'e3_A', b: 'bach_A', serpentine: false },
  { a: 'hain_A', b: 'bach_A', serpentine: false },
  { a: 'hang_A', b: 'bach_A', serpentine: false },
  { a: 'bach_A', b: 'furt', serpentine: false },
  { a: 'hof_A', b: 'horst_A', serpentine: true },
  { a: 'horst_A', b: 'rune_A', serpentine: false },
  { a: 'hain_A', b: 'rune_A', serpentine: true },
  { a: 'rune_A', b: 'wald_B', serpentine: true },
  { a: 'weide_A', b: 'wald_A', serpentine: false },
  { a: 'hang_A', b: 'bruecke_A', serpentine: false },
  { a: 'bruecke_A', b: 'furt', serpentine: false },
  { a: 'wald_A', b: 'bruecke_A', serpentine: false },
];

function mirrorPlace(p: Place): Place {
  const m: Place = { ...p, id: mirrorId(p.id), x: 680 - p.x, y: 720 - p.y };
  if (p.side) m.side = p.side === 'A' ? 'B' : 'A';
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

export const RABENKLIPPEN: MapDef = {
  id: 'rabenklippen',
  places: [...half, furt, ...half.map(mirrorPlace)],
  edges: mirrorEdges(halfEdges),
};
