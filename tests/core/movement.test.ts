import { describe, expect, test } from 'vitest';
import { isFlooded, reachablePlaces } from '../../src/core/movement';
import { boardWith, unit } from './helpers';

describe('Bewegung', () => {
  test('Tal-Sprint: von E2 zwei Schritte bis zur Furt, nicht weiter', () => {
    const u = unit('A', 'e2_A', { uid: 'x' });
    const r = reachablePlaces(boardWith([u]), 'x');
    expect(r).toContain('bach_A');
    expect(r).toContain('furt');
    expect(r).not.toContain('bach_B');
  });

  test('besetzte Orte sind weder Ziel noch Durchgang', () => {
    const u = unit('A', 'e2_A', { uid: 'x' });
    const block = unit('B', 'bach_A');
    const r = reachablePlaces(boardWith([u, block]), 'x');
    expect(r).not.toContain('bach_A');
    expect(r).not.toContain('furt');
  });

  test('HQ-Orte sind nie erreichbar', () => {
    const u = unit('A', 'e2_A', { uid: 'x' });
    const r = reachablePlaces(boardWith([u]), 'x');
    expect(r).not.toContain('hq_A');
    expect(r).not.toContain('hq_B');
  });

  test('Serpentine kostet 2', () => {
    const u = unit('A', 'bruecke_A', { uid: 'x', move: 2 });
    const r = reachablePlaces(boardWith([u]), 'x');
    expect(r).toContain('ausguck_A');
    expect(r).not.toContain('rune_B');
  });

  test('auf den Ausguck führt nur die Serpentine (kostet 2)', () => {
    const u1 = unit('A', 'hain_A', { uid: 'x', move: 1 });
    expect(reachablePlaces(boardWith([u1]), 'x')).not.toContain('ausguck_A');
    const u2 = unit('A', 'hain_A', { uid: 'x', move: 2 });
    expect(reachablePlaces(boardWith([u2]), 'x')).toContain('ausguck_A');
  });
  test('Runenstein (Höhe) nur über Serpentinen erreichbar', async () => {
    const { REFERENZ_V2 } = await import('../../src/core/maps/referenz-v2');
    const level = new Map(REFERENZ_V2.places.map((p) => [p.id, p.level]));
    for (const e of REFERENZ_V2.edges) {
      const up = (level.get(e.a) === 'hoehe') !== (level.get(e.b) === 'hoehe');
      if (up) expect(e.serpentine, `${e.a}–${e.b}`).toBe(true);
    }
  });

  test('Moor beendet die Bewegung', () => {
    const u = unit('A', 'wald_A', { uid: 'x', move: 3 });
    const r = reachablePlaces(boardWith([u]), 'x');
    expect(r).toContain('moor_B');
    expect(r).not.toContain('weide_B');
  });

  test('eingestürzte Brücke ist weder Ziel noch Durchgang', () => {
    const u = unit('A', 'hof_A', { uid: 'x', move: 2 });
    const r = reachablePlaces(boardWith([u], { collapsed: ['bruecke_A'] }), 'x');
    expect(r).not.toContain('bruecke_A');
    expect(r).not.toContain('wald_A');
  });

  test('Flut: Einheit im Tal sitzt fest, Tal nicht betretbar', () => {
    const flood = { untilTurn: 9 };
    const stuck = unit('A', 'bach_A', { uid: 's' });
    const walker = unit('A', 'e2_A', { uid: 'w' });
    const board = boardWith([stuck, walker], { flood, turn: 5 });
    expect(isFlooded(board, 'bach_A')).toBe(true);
    expect(isFlooded(board, 'hain_A')).toBe(false);
    expect(reachablePlaces(board, 's')).toEqual([]);
    expect(reachablePlaces(board, 'w')).not.toContain('bach_A');
  });

  test('Flut ist vorbei, wenn untilTurn erreicht ist', () => {
    const board = boardWith([], { flood: { untilTurn: 5 }, turn: 5 });
    expect(isFlooded(board, 'bach_A')).toBe(false);
  });

  test('Schwimmen ignoriert die Flut', () => {
    const swimmer = unit('A', 'bach_A', { uid: 's', keywords: ['schwimmen'] });
    const board = boardWith([swimmer], { flood: { untilTurn: 9 }, turn: 5 });
    expect(reachablePlaces(board, 's')).toContain('furt');
  });
});
