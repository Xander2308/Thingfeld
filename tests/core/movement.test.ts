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

  test('Serpentine kostet 2 (bergab)', () => {
    const u1 = unit('A', 'ausguck_A', { uid: 'x', move: 1 });
    expect(reachablePlaces(boardWith([u1]), 'x')).not.toContain('bruecke_A');
    const u2 = unit('A', 'ausguck_A', { uid: 'x', move: 2 });
    expect(reachablePlaces(boardWith([u2]), 'x')).toContain('bruecke_A');
  });

  test('vom Hain führt ein normaler Weg auf den eigenen Ausguck', () => {
    const u = unit('A', 'hain_A', { uid: 'x', move: 1 });
    expect(reachablePlaces(boardWith([u]), 'x')).toContain('ausguck_A');
  });
  test('Serpentinen nur bergab: vom Bach nicht auf den Runenstein, vom Runenstein hinunter schon', () => {
    const up = unit('B', 'bach_B', { uid: 'x', move: 3 });
    expect(reachablePlaces(boardWith([up]), 'x')).not.toContain('rune_B');
    const down = unit('A', 'rune_B', { uid: 'y', move: 2 });
    expect(reachablePlaces(boardWith([down]), 'y')).toContain('bach_B');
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
