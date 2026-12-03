import { describe, expect, it } from 'vitest';
import { blurInPlace, flattenOnWhite, gaussian3 } from '../../src/verify/pixels';

describe('operaciones de píxel', () => {
  const px = (w: number, h: number, fill: number) => ({
    width: w,
    height: h,
    data: new Uint8ClampedArray(w * h * 4).fill(fill),
  });

  it('gaussian3(0.7) suma 1 y pondera más el centro', () => {
    const [side, center] = gaussian3(0.7);
    expect(center + 2 * side).toBeCloseTo(1, 10);
    expect(center).toBeGreaterThan(side);
    expect(gaussian3(0)).toEqual([0, 1]);
  });

  it('blur no cambia una imagen uniforme y reparte un punto aislado', () => {
    const u = px(5, 5, 200);
    blurInPlace(u, 0.7);
    expect([...u.data].every((v) => v === 200)).toBe(true);

    const p = px(5, 5, 0);
    const i = (2 * 5 + 2) * 4;
    p.data[i] = 255;
    blurInPlace(p, 0.7);
    const [side, center] = gaussian3(0.7);
    expect(p.data[i]).toBe(Math.round(255 * center * center));
    expect(p.data[i + 4]).toBe(Math.round(255 * center * side));
    expect(p.data[(0 * 5 + 0) * 4]).toBe(0);
  });

  it('flattenOnWhite compone sobre blanco y deja alfa 255', () => {
    const p = { width: 2, height: 1, data: new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 128]) };
    flattenOnWhite(p);
    expect([...p.data]).toEqual([255, 255, 255, 255, 127, 127, 127, 255]);
  });
});
