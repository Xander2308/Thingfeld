import { describe, expect, test } from 'vitest';
import { CARDS, STARTDECK, draftPool } from '../../src/core/cards';

describe('Karten', () => {
  test('Startdecks haben 15 bekannte Karten', () => {
    for (const f of ['asen', 'joetunn'] as const) {
      expect(STARTDECK[f]).toHaveLength(15);
      for (const id of STARTDECK[f]) expect(CARDS[id], id).toBeDefined();
    }
  });

  test('Einheiten haben Werte, Zauber einen Effekt', () => {
    for (const c of Object.values(CARDS)) {
      if (c.type === 'unit') {
        expect(c.atk, c.id).toBeTypeOf('number');
        expect(c.hp, c.id).toBeTypeOf('number');
      } else if (c.type === 'spell') {
        expect(c.onPlay, c.id).toBeDefined();
      } else {
        expect(c.text, c.id).toBeTruthy();
      }
    }
  });

  test('Draft-Pool: eigene Karten doppelt, Neutrale einfach, keine fremden', () => {
    const pool = draftPool('asen');
    expect(pool.filter((id) => id === 'thor')).toHaveLength(2);
    expect(pool.filter((id) => id === 'flut')).toHaveLength(1);
    expect(pool).not.toContain('fenrir');
  });
});

test('jedes Schlüsselwort hat einen Erklärtext', async () => {
  const { KEYWORD_TEXT } = await import('../../src/core/cards');
  for (const k of ['schild', 'fernkampf', 'schwimmen', 'wut', 'sprung']) expect(KEYWORD_TEXT[k as keyof typeof KEYWORD_TEXT]).toBeTruthy();
});

test('Standardbewegung ist 1, schnelle Einheiten 2, nur Sleipnir 3', async () => {
  const { CARDS: C } = await import('../../src/core/cards');
  expect(C.schildmaid.move ?? 1).toBe(1);
  expect(C.nebelwolf.move).toBe(2);
  expect(C.odinsrabe.move).toBe(2);
  expect(Object.values(C).filter((c) => (c.move ?? 1) > 2).map((c) => c.id)).toEqual(['sleipnir']);
});

test('Werte ×10: Schildmaid 10/60, Frostling 10/40', async () => {
  const { CARDS: C } = await import('../../src/core/cards');
  expect(C.schildmaid).toMatchObject({ atk: 10, hp: 60 });
  expect(C.frostling).toMatchObject({ atk: 10, hp: 40 });
});
