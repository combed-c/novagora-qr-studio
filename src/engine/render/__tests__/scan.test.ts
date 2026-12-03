// Lectura real: jsQR y zxing-wasm a tamaño completo y a 10/7/5 px por módulo.
import { beforeAll, describe, expect, it } from 'vitest';
import type { CodeMatrix, DesignSettings, SymbologyCapabilities } from '../../../types';
import { syntheticPortrait } from '../../__tests__/helpers';
import { DESIGN_PRESETS, placeLogo } from '../index';
import { bwipMatrix, inputWith, QR_CAPS, qrMatrix, readFailures, render, testLogo, textForVersion, useNapiCanvas } from './helpers';

beforeAll(useNapiCanvas);

const SHAPES = ['square', 'rounded', 'circle', 'diamond', 'liquid', 'vertical', 'horizontal'] as const;
const FRAMES = ['square', 'rounded', 'circle', 'leaf'] as const;
const CENTERS = ['square', 'rounded', 'circle', 'diamond'] as const;
const PAINTS: Array<Pick<DesignSettings, 'foreground' | 'background'>> = [
  { foreground: { kind: 'solid', color: '#000000' }, background: { kind: 'solid', color: '#ffffff' } },
  {
    foreground: { kind: 'linear', from: '#5b1a8a', to: '#0b5d4a', angle: 45 },
    background: { kind: 'solid', color: '#ffffff' },
  },
  {
    foreground: { kind: 'radial', from: '#8a1c1c', to: '#10243f' },
    background: { kind: 'linear', from: '#ffffff', to: '#f6e7c8', angle: 90 },
  },
];

describe('QR: formas × ojos × degradado × logo', () => {
  const m = qrMatrix('https://example.com/p');
  // zxing lee todas. jsQR pierde a veces el localizador con rombos (en el centro del ojo, o en los
  // módulos junto a un centro que no sea cuadrado): ahí la app mostrará 'warn' y no se le exige.
  const jsqrShaky = (shape: string, center: string) =>
    center === 'diamond' || (shape === 'diamond' && center !== 'square');
  for (const moduleShape of SHAPES) {
    it(moduleShape, async () => {
      const fails: string[] = [];
      for (const [e, eyeFrame] of FRAMES.entries()) {
        for (const eyeCenter of CENTERS) {
          for (const paint of [PAINTS[0], PAINTS[1 + (e % 2)]]) {
            for (const logo of [null, testLogo()]) {
              const input = inputWith({ moduleShape, eyeFrame, eyeCenter, ...paint, logo, logoSize: 20 });
              const readers = jsqrShaky(moduleShape, eyeCenter) ? (['zxing'] as const) : (['jsqr', 'zxing'] as const);
              const f = await readFailures(render(m, input), m, 4, readers);
              if (f.length) fails.push(`${eyeFrame}/${eyeCenter} ${paint.foreground.kind} logo=${!!logo}: ${f.join(' ')}`);
            }
          }
        }
      }
      expect(fails).toEqual([]);
    }, 120_000);
  }
});

describe('QR con logo al máximo', () => {
  it('versiones 1–28, también con la alineación central debajo', async () => {
    const fails: string[] = [];
    let covered = 0;
    for (let v = 1; v <= 28; v++) {
      const m = qrMatrix(textForVersion(v));
      const input = inputWith({ logo: testLogo(), logoSize: 25 });
      if (placeLogo(m, input.design)?.dropped) covered++;
      const f = await readFailures(render(m, input, (m.width + 8) * 12), m);
      if (f.length) fails.push(`v${v}: ${f.join(' ')}`);
    }
    expect(covered).toBeGreaterThanOrEqual(8); // 7–13 y varias desde la 21
    expect(fails).toEqual([]);
  }, 120_000);
});

describe('QR con imagen', () => {
  for (const moduleShape of ['square', 'rounded', 'circle', 'diamond'] as const) {
    it(`${moduleShape}, ojos de color y logo`, async () => {
      const m = qrMatrix('https://example.com/p');
      const input = inputWith(
        { moduleShape, eyeFrame: 'rounded', eyeCenter: 'circle', eyeFrameColor: '#0b5d4a', logo: testLogo(), logoSize: 18 },
        { image: syntheticPortrait() },
      );
      expect(await readFailures(render(m, input), m)).toEqual([]);
    });
  }
});

describe('presets', () => {
  for (const preset of DESIGN_PRESETS) {
    it(`${preset.id}: QR de varias densidades`, async () => {
      for (const v of [1, 3, 7, 14]) {
        const m = qrMatrix(textForVersion(v));
        const f = await readFailures(render(m, inputWith(preset.patch), (m.width + 8) * 12), m);
        expect(f, `v${v}`).toEqual([]);
      }
    }, 60_000);
  }

  // Otros tipos: matriz real de bwip-js y solo las zonas de localización en sólido.
  const caps: SymbologyCapabilities = { ...QR_CAPS, eyes: false, quietZone: { min: 0, default: 2, max: 8 } };
  const text = 'https://example.com/p/123?ref=abc';
  const ring = (r: number) => (x: number, y: number, w: number, h: number) =>
    Math.max(Math.abs(x - (w >> 1)), Math.abs(y - (h >> 1))) <= r;
  const types: Array<[string, () => Promise<CodeMatrix>]> = [
    ['Data Matrix', () =>
      bwipMatrix('datamatrix', 'datamatrix', text, {}, (x, y, w, h) => x === 0 || y === 0 || x === w - 1 || y === h - 1)],
    ['Aztec', () => bwipMatrix('aztec', 'azteccode', text, { format: 'full' }, ring(7))],
    ['Aztec compacto', () => bwipMatrix('aztec-compact', 'azteccodecompact', text, {}, ring(5))],
    ['Micro QR', () => bwipMatrix('microqr', 'microqrcode', '12345678', {}, (x, y) => x < 9 && y < 9)],
    ['rMQR', () =>
      bwipMatrix('rmqr', 'rectangularmicroqrcode', text, { version: 'R17x43' }, (x, y, w, h) =>
        (x < 12 && y < 9) || (x >= w - 9 && y >= h - 7) || x === 0 || y === 0 || x === w - 1 || y === h - 1 ||
        (x >= 20 && x <= 22))],
  ];
  for (const [name, make] of types) {
    it(`${name}: todos`, async () => {
      const m = await make();
      const fails: string[] = [];
      for (const { id, patch } of DESIGN_PRESETS) {
        const c = render(m, inputWith(patch, {}, caps), (Math.max(m.width, m.height) + 4) * 12);
        const f = await readFailures(c, m, 2, ['zxing']);
        if (f.length) fails.push(`${id}: ${f.join(' ')}`);
      }
      expect(fails).toEqual([]);
    });
  }
});
