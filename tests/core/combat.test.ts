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

  test('Langhaus angreifbar aus bis zu 2 Feldern', () => {
    const atEntry = unit('A', 'e2_B', { uid: 'x' });
    const twoAway = unit('A', 'bach_B', { uid: 'z' });
    const notThere = unit('A', 'furt', { uid: 'y' });
    expect(uids(attackTargets(boardWith([atEntry]), 'x'))).toContain('hq_B');
    expect(uids(attackTargets(boardWith([twoAway]), 'z'))).toContain('hq_B');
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
    const top = unit('A', 'ausguck_A', { uid: 'top', atk: 40 });
    const d1 = unit('B', 'hain_A', { uid: 'd1', hp: 100, maxHp: 100, atk: 0 });
    const r1 = resolveAttack(boardWith([top, d1]), 'top', { kind: 'unit', uid: 'd1' });
    expect(r1.board.units.find((u) => u.uid === 'd1')!.hp).toBe(54); // 40 × 1,15 = 46

    const low = unit('A', 'bach_A', { uid: 'low', atk: 40 });
    const d2 = unit('B', 'hain_A', { uid: 'd2', hp: 100, maxHp: 100, atk: 0 });
    const r2 = resolveAttack(boardWith([low, d2]), 'low', { kind: 'unit', uid: 'd2' });
    expect(r2.board.units.find((u) => u.uid === 'd2')!.hp).toBe(66); // 40 × 0,85 = 34

    const small = unit('A', 'ausguck_A', { uid: 's', atk: 20 });
    const d3 = unit('B', 'hain_A', { uid: 'd3', hp: 100, maxHp: 100, atk: 0 });
    expect(resolveAttack(boardWith([small, d3]), 's', { kind: 'unit', uid: 'd3' }).board.units.find((u) => u.uid === 'd3')!.hp).toBe(77); // 20 × 1,15 = 23
  });

  test('Rückschlag im Nahkampf, nicht gegen Fernkämpfer auf Distanz', () => {
    const a = unit('A', 'bach_A', { uid: 'a', atk: 10, hp: 50, maxHp: 50 });
    const d = unit('B', 'furt', { uid: 'd', atk: 20, hp: 50, maxHp: 50 });
    const r = resolveAttack(boardWith([a, d]), 'a', { kind: 'unit', uid: 'd' });
    expect(r.board.units.find((u) => u.uid === 'a')!.hp).toBe(30);

    const ranged = unit('A', 'bach_A', { uid: 'r', atk: 10, range: 2, keywords: ['fernkampf'] });
    const d3 = unit('B', 'bach_B', { uid: 'd3', atk: 30, hp: 50, maxHp: 50 });
    const r3 = resolveAttack(boardWith([ranged, d3]), 'r', { kind: 'unit', uid: 'd3' });
    expect(r3.board.units.find((u) => u.uid === 'r')!.hp).toBe(20);
  });

  test('Schild schluckt den ersten Schaden', () => {
    const a = unit('A', 'bach_A', { uid: 'a', atk: 30 });
    const d = unit('B', 'furt', { uid: 'd', atk: 0, hp: 30, maxHp: 30, keywords: ['schild'] });
    const r = resolveAttack(boardWith([a, d]), 'a', { kind: 'unit', uid: 'd' });
    const after = r.board.units.find((u) => u.uid === 'd')!;
    expect(after.hp).toBe(30);
    expect(after.shieldUsed).toBe(true);
  });

  test('Wut: +1 Angriff, solange verletzt', () => {
    const a = unit('A', 'bach_A', { uid: 'a', atk: 20, hp: 10, maxHp: 30, keywords: ['wut'] });
    const d = unit('B', 'furt', { uid: 'd', atk: 0, hp: 100, maxHp: 100 });
    const r = resolveAttack(boardWith([a, d]), 'a', { kind: 'unit', uid: 'd' });
    expect(r.board.units.find((u) => u.uid === 'd')!.hp).toBe(70);
  });

  test('Kill entfernt das Ziel und hebt die Stufe des Angreifers', () => {
    const a = unit('A', 'bach_A', { uid: 'a', atk: 30, hp: 50, maxHp: 50 });
    const d = unit('B', 'furt', { uid: 'd', atk: 10, hp: 20, maxHp: 20 });
    const r = resolveAttack(boardWith([a, d]), 'a', { kind: 'unit', uid: 'd' });
    expect(r.board.units.find((u) => u.uid === 'd')).toBeUndefined();
    const up = r.board.units.find((u) => u.uid === 'a')!;
    expect(up.level).toBe(2);
    expect(up.atk).toBe(40);
    expect(up.maxHp).toBe(60);
    expect(up.hp).toBe(50); // 5 - 1 Rückschlag + 1
  });

  test('Stufe ist bei 3 gedeckelt', () => {
    const a = unit('A', 'bach_A', { uid: 'a', atk: 30, hp: 50, maxHp: 50, level: 3 });
    const d = unit('B', 'furt', { uid: 'd', atk: 0, hp: 10, maxHp: 10 });
    const r = resolveAttack(boardWith([a, d]), 'a', { kind: 'unit', uid: 'd' });
    expect(r.board.units.find((u) => u.uid === 'a')!.level).toBe(3);
    expect(r.board.units.find((u) => u.uid === 'a')!.atk).toBe(30);
  });

  test('gegenseitiger Tod: beide weg, keine Stufe', () => {
    const a = unit('A', 'bach_A', { uid: 'a', atk: 20, hp: 20, maxHp: 20 });
    const d = unit('B', 'furt', { uid: 'd', atk: 20, hp: 20, maxHp: 20 });
    const r = resolveAttack(boardWith([a, d]), 'a', { kind: 'unit', uid: 'd' });
    expect(r.board.units).toHaveLength(0);
  });

  test('HQ-Angriff: doppelter Angriff als Schaden, kein Rückschlag', () => {
    const a = unit('A', 'e2_B', { uid: 'a', atk: 30 });
    const r = resolveAttack(boardWith([a]), 'a', { kind: 'hq', side: 'B' });
    expect(r.hqDamage).toBe(60);
    expect(r.board.units.find((u) => u.uid === 'a')!.hp).toBe(20);
  });
});

describe('Angriffsvorschau', () => {
  test('zeigt Schaden, Rückschlag und Ausgang wie die echte Auflösung', async () => {
    const { previewAttack } = await import('../../src/core/combat');
    const a = unit('A', 'bach_A', { uid: 'a', atk: 30, hp: 20, maxHp: 20 });
    const d = unit('B', 'furt', { uid: 'd', atk: 20, hp: 30, maxHp: 30 });
    expect(previewAttack(boardWith([a, d]), 'a', { kind: 'unit', uid: 'd' })).toEqual({
      toDefender: 30, toAttacker: 20, defenderDies: true, attackerDies: true,
    });
  });

  test('Schild: Vorschau zeigt 0 Schaden', async () => {
    const { previewAttack } = await import('../../src/core/combat');
    const a = unit('A', 'bach_A', { uid: 'a', atk: 30 });
    const d = unit('B', 'furt', { uid: 'd', atk: 0, hp: 30, maxHp: 30, keywords: ['schild'] });
    expect(previewAttack(boardWith([a, d]), 'a', { kind: 'unit', uid: 'd' }).toDefender).toBe(0);
  });

  test('HQ: Schaden ohne Rückschlag', async () => {
    const { previewAttack } = await import('../../src/core/combat');
    const a = unit('A', 'e2_B', { uid: 'a', atk: 40 });
    expect(previewAttack(boardWith([a]), 'a', { kind: 'hq', side: 'B' })).toEqual({
      toDefender: 80, toAttacker: 0, defenderDies: false, attackerDies: false,
    });
  });
});
