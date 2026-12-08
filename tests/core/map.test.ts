import { describe, expect, test } from 'vitest';
import { REFERENZ_V2 } from '../../src/core/maps/referenz-v2';
import { distance, mirrorId, neighbors, validateMap } from '../../src/core/map';
import type { MapDef } from '../../src/core/types';

const byId = (id: string) => REFERENZ_V2.places.find((p) => p.id === id)!;

function distanceVia(map: MapDef, from: string, to: string, allowed: (id: string) => boolean): number {
  const seen = new Set([from]);
  let frontier = [from];
  let d = 0;
  while (frontier.length) {
    if (frontier.includes(to)) return d;
    d++;
    const next: string[] = [];
    for (const id of frontier) {
      for (const n of neighbors(map, id)) {
        if (!seen.has(n.id) && (allowed(n.id) || n.id === to)) {
          seen.add(n.id);
          next.push(n.id);
        }
      }
    }
    frontier = next;
  }
  return Infinity;
}

describe('Referenzkarte v2', () => {
  test('ist gültig', () => {
    expect(validateMap(REFERENZ_V2)).toEqual([]);
  });

  test('hat 27 Orte', () => {
    expect(REFERENZ_V2.places).toHaveLength(27);
  });

  test('ist punktsymmetrisch (Orte)', () => {
    for (const p of REFERENZ_V2.places) {
      const m = byId(mirrorId(p.id));
      expect(m, p.id).toBeDefined();
      expect(m.level).toBe(p.level);
      expect(m.x).toBe(680 - p.x);
      expect(m.y).toBe(720 - p.y);
    }
  });

  test('ist punktsymmetrisch (Kanten)', () => {
    const key = (a: string, b: string) => [a, b].sort().join('|');
    const edges = new Map(REFERENZ_V2.edges.map((e) => [key(e.a, e.b), e.serpentine]));
    for (const e of REFERENZ_V2.edges) {
      expect(edges.get(key(mirrorId(e.a), mirrorId(e.b))), `${e.a}-${e.b}`).toBe(e.serpentine);
    }
  });

  test('Tal: E2 zu E2 sind 4 Schritte', () => {
    expect(distance(REFERENZ_V2, 'e2_A', 'e2_B')).toBe(4);
  });

  test('Flanke: E1 A zu E3 B nur über Ebene sind 6 Schritte', () => {
    const ebene = (id: string) => byId(id).level === 'ebene';
    expect(distanceVia(REFERENZ_V2, 'e1_A', 'e3_B', ebene)).toBe(6);
  });

  test('Höhen sind nicht mit HQ oder Einstieg verbunden', () => {
    for (const p of REFERENZ_V2.places.filter((q) => q.level === 'hoehe')) {
      for (const n of neighbors(REFERENZ_V2, p.id)) {
        expect(['hq', 'entry']).not.toContain(byId(n.id).kind);
      }
    }
  });

  test('zwei Runen auf Höhen, Ausgucke als neutrale Einstiege', () => {
    const runes = REFERENZ_V2.places.filter((p) => p.rune);
    expect(runes.map((r) => r.id).sort()).toEqual(['rune_A', 'rune_B']);
    expect(runes.every((r) => r.level === 'hoehe')).toBe(true);
    const neutral = REFERENZ_V2.places.filter((p) => p.neutralEntry);
    expect(neutral.map((n) => n.id).sort()).toEqual(['ausguck_A', 'ausguck_B']);
    expect(byId('ausguck_A').plateauRune).toBe('rune_B');
    expect(byId('ausguck_B').plateauRune).toBe('rune_A');
    expect(neighbors(REFERENZ_V2, 'ausguck_A').map((n) => n.id)).toContain('rune_B');
    expect(neighbors(REFERENZ_V2, 'ausguck_B').map((n) => n.id)).toContain('rune_A');
  });
});
