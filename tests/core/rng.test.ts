import { describe, expect, test } from 'vitest';
import { nextInt, shuffle } from '../../src/core/rng';

describe('rng', () => {
  test('gleicher Seed liefert gleiche Folge', () => {
    const seq = (seed: number) => {
      const out: number[] = [];
      let s = seed;
      for (let i = 0; i < 10; i++) {
        const [v, n] = nextInt(s, 100);
        out.push(v);
        s = n;
      }
      return out;
    };
    expect(seq(42)).toEqual(seq(42));
    expect(seq(42)).not.toEqual(seq(43));
  });

  test('nextInt bleibt im Bereich', () => {
    let s = 7;
    for (let i = 0; i < 200; i++) {
      const [v, n] = nextInt(s, 5);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(5);
      s = n;
    }
  });

  test('shuffle behält alle Elemente', () => {
    const [out] = shuffle([1, 2, 3, 4, 5, 6], 9);
    expect([...out].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
