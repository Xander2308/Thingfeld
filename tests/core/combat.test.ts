import { describe, expect, test } from 'vitest';
import { attackTargets, heightMod, resolveAttack } from '../../src/core/combat';
import { boardWith, unit } from './helpers';

const uids = (ts: ReturnType<typeof attackTargets>) =>
  ts.flatMap((t) => (t.kind === 'unit' ? [t.uid] : [`hq_${t.side}`]));

describe('Angriffsziele', () => {
  test('Nahkampf nur auf benachbarte Gegner', () => {
    const a = unit('A', 'bach_A', { uid: 'a' });
    const near = unit('B', 'furt', { uid: 'near' });
    const far = unit('B', 'bach_B', { uid: 'far' });
    const friend = unit('A', 'hain_A', { uid: 'friend' });
    expect(uids(attackTargets(boardWith([a, near, far, friend]), 'a'))).toEqual(['near']);
  });

  test('Fernkampf trifft bis Distanz 2', () => {
    const a = unit('A', 'bach_A', { uid: 'a', range: 2, keywords: ['fernkampf'] });
    const t2 = unit('B', 'bach_B', { uid: 't2' });
    const t3 = unit('B', 'e2_B', { uid: 't3' });
    expect(uids(attackTargets(boardWith([a, t2, t3]), 'a'))).toEqual(['t2']);
  });

  test('Höhe gibt Fernkämpfern keine zusätzliche Reichweite', () => {
    const a = unit('A', 'rune_A', { uid: 'a', range: 2, keywords: ['fernkampf'] });
    const t = unit('B', 'bach_B', { uid: 't' }); // rune_A-bach_A-furt-bach_B = 3
    expect(uids(attackTargets(boardWith([a, t]), 'a'))).toEqual([]);
  });

  test('HQ nur von einem damit verbundenen Ort', () => {
    const atEntry = unit('A', 'e2_B', { uid: 'x' });
    const notThere = unit('A', 'bach_B', { uid: 'y' });
    expect(uids(attackTargets(boardWith([atEntry]), 'x'))).toContain('hq_B');
    expect(uids(attackTargets(boardWith([notThere]), 'y'))).not.toContain('hq_B');
  });
});

describe('Kampfauflösung', () => {
  test('Höhenmodifikator', () => {
    expect(heightMod('hoehe', 'ebene')).toBe(1);
    expect(heightMod('tal', 'ebene')).toBe(-1);
    expect(heightMod('ebene', 'ebene')).toBe(0);
  });

  test('Angriff von oben +15 %, von unten −15 % (gerundet)', () => {
    const top = unit('A', 'ausguck_A', { uid: 'top', atk: 4 });
    const d1 = unit('B', 'hain_A', { uid: 'd1', hp: 10, maxHp: 10, atk: 0 });
    const r1 = resolveAttack(boardWith([top, d1]), 'top', { kind: 'unit', uid: 'd1' });
    expect(r1.board.units.find((u) => u.uid === 'd1')!.hp).toBe(5); // 4,6 → 5

    const low = unit('A', 'bach_A', { uid: 'low', atk: 4 });
    const d2 = unit('B', 'hain_A', { uid: 'd2', hp: 10, maxHp: 10, atk: 0 });
    const r2 = resolveAttack(boardWith([low, d2]), 'low', { kind: 'unit', uid: 'd2' });
    expect(r2.board.units.find((u) => u.uid === 'd2')!.hp).toBe(7); // 3,4 → 3

    const small = unit('A', 'ausguck_A', { uid: 's', atk: 2 });
    const d3 = unit('B', 'hain_A', { uid: 'd3', hp: 10, maxHp: 10, atk: 0 });
    expect(resolveAttack(boardWith([small, d3]), 's', { kind: 'unit', uid: 'd3' }).board.units.find((u) => u.uid === 'd3')!.hp).toBe(8);
  });

  test('Rückschlag im Nahkampf, nicht gegen Fernkämpfer auf Distanz', () => {
    const a = unit('A', 'bach_A', { uid: 'a', atk: 1, hp: 5, maxHp: 5 });
    const d = unit('B', 'furt', { uid: 'd', atk: 2, hp: 5, maxHp: 5 });
    const r = resolveAttack(boardWith([a, d]), 'a', { kind: 'unit', uid: 'd' });
    expect(r.board.units.find((u) => u.uid === 'a')!.hp).toBe(3);

    const ranged = unit('A', 'bach_A', { uid: 'r', atk: 1, range: 2, keywords: ['fernkampf'] });
    const d3 = unit('B', 'bach_B', { uid: 'd3', atk: 3, hp: 5, maxHp: 5 });
    const r3 = resolveAttack(boardWith([ranged, d3]), 'r', { kind: 'unit', uid: 'd3' });
    expect(r3.board.units.find((u) => u.uid === 'r')!.hp).toBe(2);
  });

  test('Schild schluckt den ersten Schaden', () => {
    const a = unit('A', 'bach_A', { uid: 'a', atk: 3 });
    const d = unit('B', 'furt', { uid: 'd', atk: 0, hp: 3, maxHp: 3, keywords: ['schild'] });
    const r = resolveAttack(boardWith([a, d]), 'a', { kind: 'unit', uid: 'd' });
    const after = r.board.units.find((u) => u.uid === 'd')!;
    expect(after.hp).toBe(3);
    expect(after.shieldUsed).toBe(true);
  });

  test('Wut: +1 Angriff, solange verletzt', () => {
    const a = unit('A', 'bach_A', { uid: 'a', atk: 2, hp: 1, maxHp: 3, keywords: ['wut'] });
    const d = unit('B', 'furt', { uid: 'd', atk: 0, hp: 10, maxHp: 10 });
    const r = resolveAttack(boardWith([a, d]), 'a', { kind: 'unit', uid: 'd' });
    expect(r.board.units.find((u) => u.uid === 'd')!.hp).toBe(7);
  });

  test('Kill entfernt das Ziel und hebt die Stufe des Angreifers', () => {
    const a = unit('A', 'bach_A', { uid: 'a', atk: 3, hp: 5, maxHp: 5 });
    const d = unit('B', 'furt', { uid: 'd', atk: 1, hp: 2, maxHp: 2 });
    const r = resolveAttack(boardWith([a, d]), 'a', { kind: 'unit', uid: 'd' });
    expect(r.board.units.find((u) => u.uid === 'd')).toBeUndefined();
    const up = r.board.units.find((u) => u.uid === 'a')!;
    expect(up.level).toBe(2);
    expect(up.atk).toBe(4);
    expect(up.maxHp).toBe(6);
    expect(up.hp).toBe(5); // 5 - 1 Rückschlag + 1
  });

  test('Stufe ist bei 3 gedeckelt', () => {
    const a = unit('A', 'bach_A', { uid: 'a', atk: 3, hp: 5, maxHp: 5, level: 3 });
    const d = unit('B', 'furt', { uid: 'd', atk: 0, hp: 1, maxHp: 1 });
    const r = resolveAttack(boardWith([a, d]), 'a', { kind: 'unit', uid: 'd' });
    expect(r.board.units.find((u) => u.uid === 'a')!.level).toBe(3);
    expect(r.board.units.find((u) => u.uid === 'a')!.atk).toBe(3);
  });

  test('gegenseitiger Tod: beide weg, keine Stufe', () => {
    const a = unit('A', 'bach_A', { uid: 'a', atk: 2, hp: 2, maxHp: 2 });
    const d = unit('B', 'furt', { uid: 'd', atk: 2, hp: 2, maxHp: 2 });
    const r = resolveAttack(boardWith([a, d]), 'a', { kind: 'unit', uid: 'd' });
    expect(r.board.units).toHaveLength(0);
  });

  test('HQ-Angriff: Schaden = Angriff, kein Rückschlag', () => {
    const a = unit('A', 'e2_B', { uid: 'a', atk: 3 });
    const r = resolveAttack(boardWith([a]), 'a', { kind: 'hq', side: 'B' });
    expect(r.hqDamage).toBe(3);
    expect(r.board.units.find((u) => u.uid === 'a')!.hp).toBe(2);
  });
});

describe('Angriffsvorschau', () => {
  test('zeigt Schaden, Rückschlag und Ausgang wie die echte Auflösung', async () => {
    const { previewAttack } = await import('../../src/core/combat');
    const a = unit('A', 'bach_A', { uid: 'a', atk: 3, hp: 2, maxHp: 2 });
    const d = unit('B', 'furt', { uid: 'd', atk: 2, hp: 3, maxHp: 3 });
    expect(previewAttack(boardWith([a, d]), 'a', { kind: 'unit', uid: 'd' })).toEqual({
      toDefender: 3, toAttacker: 2, defenderDies: true, attackerDies: true,
    });
  });

  test('Schild: Vorschau zeigt 0 Schaden', async () => {
    const { previewAttack } = await import('../../src/core/combat');
    const a = unit('A', 'bach_A', { uid: 'a', atk: 3 });
    const d = unit('B', 'furt', { uid: 'd', atk: 0, hp: 3, maxHp: 3, keywords: ['schild'] });
    expect(previewAttack(boardWith([a, d]), 'a', { kind: 'unit', uid: 'd' }).toDefender).toBe(0);
  });

  test('HQ: Schaden ohne Rückschlag', async () => {
    const { previewAttack } = await import('../../src/core/combat');
    const a = unit('A', 'e2_B', { uid: 'a', atk: 4 });
    expect(previewAttack(boardWith([a]), 'a', { kind: 'hq', side: 'B' })).toEqual({
      toDefender: 4, toAttacker: 0, defenderDies: false, attackerDies: false,
    });
  });
});
