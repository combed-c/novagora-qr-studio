// Tests de verifyScan que NO dependen del motor: el QR se dibuja con qrcode-generator.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  blurInPlace,
  flattenOnWhite,
  gaussian3,
  resetDecoderCache,
  scanSizesFor,
  setVerifyCanvasFactory,
  verifyScan,
  verifyScanDetailed,
} from '../../src/verify';
import { asCanvasLike, decodeCanvasWithJsQR, napiFactory, newCanvas } from '../fixtures/napi';
import { cleanQRModules, drawCleanQR, punchStampEdges } from '../fixtures/qr';

const URL = 'https://example.com';
/** URL realista de ~60 caracteres (45 módulos a nivel H). */
const LONG_URL = 'https://shop.example.com/products/linen-tote-bag?ref=poster-01';
/** Tamaños esperados para 29 módulos (e = 37): 10 / 7 / 5 px por módulo. */
const SIZES_29 = [370, 259, 185];

beforeEach(() => {
  setVerifyCanvasFactory(napiFactory);
  resetDecoderCache();
});

afterEach(() => {
  delete (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector;
  resetDecoderCache();
});

describe('verifyScan con QR limpio (sin imagen)', () => {
  it('fixture: el QR limpio se lee con jsQR directo', () => {
    expect(decodeCanvasWithJsQR(drawCleanQR(URL))).toBe(URL);
  });

  it('scanSizesFor: px por módulo con quiet zone y mínimo', () => {
    expect(scanSizesFor(29)).toEqual(SIZES_29);
    expect(scanSizesFor(45)).toEqual([530, 371, 265]);
    expect(Math.min(...scanSizesFor(1))).toBeGreaterThanOrEqual(120);
  });

  it("720 px → 'ok', legible hasta 185 px (5 px/módulo), método jsqr", async () => {
    const r = await verifyScanDetailed(asCanvasLike(drawCleanQR(URL)), URL);
    expect(r.attempts.map((a) => a.size)).toEqual([720, ...SIZES_29]);
    expect(r.attempts.every((a) => a.ok)).toBe(true);
    expect(r.status).toBe('ok');
    expect(r.decoded).toBe(URL);
    expect(r.method).toBe('jsqr');
    expect(r.minReadablePx).toBe(185);
    console.info(`[verify] QR limpio 720px: ${r.ms.toFixed(1)} ms (Node + @napi-rs/canvas)`);
  });

  it('devuelve solo los campos del contrato ScanResult', async () => {
    const r = await verifyScan(asCanvasLike(drawCleanQR(URL)), URL);
    expect(r).toEqual({ status: 'ok', decoded: URL, method: 'jsqr', minReadablePx: 185 });
  });

  it("LONG_URL limpio (45 módulos) → 'ok' con verifyScan del contrato (QA-003)", async () => {
    expect(cleanQRModules(LONG_URL).getModuleCount()).toBe(45);
    const r = await verifyScanDetailed(asCanvasLike(drawCleanQR(LONG_URL)), LONG_URL);
    expect(r.attempts.map((a) => a.size)).toEqual([720, ...scanSizesFor(45)]);
    expect(r.status).toBe('ok');
    expect((await verifyScan(asCanvasLike(drawCleanQR(LONG_URL)), LONG_URL)).status).toBe('ok');
  });

  it('con moduleCount explícito no hace falta deducirlo', async () => {
    const r = await verifyScanDetailed(asCanvasLike(drawCleanQR(URL)), URL, { moduleCount: 29 });
    expect(r.attempts.map((a) => a.size)).toEqual([720, ...SIZES_29]);
    expect(r.status).toBe('ok');
  });

  it("texto esperado distinto → 'bad' aunque se lea algo (comparación exacta)", async () => {
    const r = await verifyScan(asCanvasLike(drawCleanQR(URL)), 'https://example.com/');
    expect(r.status).toBe('bad');
    expect(r.decoded).toBe(URL);
    expect(r.minReadablePx).toBeNull();
  });

  it("lienzo en blanco → 'bad', sin texto", async () => {
    const c = newCanvas(720, 720);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 720, 720);
    const r = await verifyScan(asCanvasLike(c), URL);
    expect(r).toEqual({ status: 'bad', decoded: null, method: 'jsqr', minReadablePx: null });
  });

  it('QR muy denso → las reducciones escalan con los módulos y se lee a todas', async () => {
    const text = `https://example.com/${'a1b2c3d4e5'.repeat(26)}`;
    const n = cleanQRModules(text).getModuleCount();
    const r = await verifyScanDetailed(asCanvasLike(drawCleanQR(text)), text);
    console.info(
      `[verify] QR denso (${n} módulos): ` +
        r.attempts.map((a) => `${a.size}px=${a.ok ? 'ok' : 'no'}`).join(' '),
    );
    // Las reducciones mayores que la muestra completa (720 px) se omiten.
    expect(r.attempts.map((a) => a.size)).toEqual([720, ...scanSizesFor(n).filter((s) => s < 720)]);
    expect(r.status).toBe('ok');
  });

  it("reducción demasiado pequeña para la densidad → no se lee ahí → 'warn'", async () => {
    const text = `https://example.com/${'a1b2c3d4e5'.repeat(26)}`;
    // moduleCount 1 a propósito: todas las reducciones caen al mínimo (SCAN_MIN_PX = 120 px),
    // ~1,3 px por módulo para este código de 85 módulos.
    const r = await verifyScanDetailed(asCanvasLike(drawCleanQR(text)), text, { moduleCount: 1 });
    expect(r.attempts.map((a) => a.size)).toEqual([720, 120]);
    expect(r.status).toBe('warn');
    expect(r.attempts[0].ok).toBe(true);
    expect(r.attempts[1].ok).toBe(false);
    expect(r.minReadablePx).toBe(720);
  });

  it('bordes de Stamp transparentes → se tratan como papel blanco', async () => {
    const c = drawCleanQR(URL);
    punchStampEdges(c, cleanQRModules(URL).getModuleCount());
    expect(c.getContext('2d').getImageData(0, 0, 1, 1).data[3]).toBe(0);
    const r = await verifyScan(asCanvasLike(c), URL);
    expect(r.status).toBe('ok');
  });

  it('fondo totalmente transparente (solo módulos negros) → se compone sobre blanco', async () => {
    const r = await verifyScan(asCanvasLike(drawCleanQR(URL, { transparent: true })), URL);
    expect(r.status).toBe('ok');
  });

  it('lienzo menor que la primera reducción → solo prueba las más pequeñas', async () => {
    const r = await verifyScanDetailed(asCanvasLike(drawCleanQR(URL, { size: 300 })), URL);
    expect(r.attempts.map((a) => a.size)).toEqual([300, 259, 185]);
    expect(r.status).toBe('ok');
  });

  it('lienzo enorme (2000 px) → la primera muestra se reduce a VERIFY_SIZE', async () => {
    const r = await verifyScanDetailed(asCanvasLike(drawCleanQR(URL, { size: 2000 })), URL);
    expect(r.attempts.map((a) => a.size)).toEqual([720, ...SIZES_29]);
    expect(r.status).toBe('ok');
  });

  it("lienzo de 0×0 → 'bad' con método 'none'", async () => {
    const r = await verifyScan(asCanvasLike(newCanvas(0, 0)), URL);
    expect(r).toEqual({ status: 'bad', decoded: null, method: 'none', minReadablePx: null });
  });

  it("sin factoría utilizable (Node sin OffscreenCanvas) → 'bad'/'none', no lanza", async () => {
    setVerifyCanvasFactory(null);
    const r = await verifyScan(asCanvasLike(drawCleanQR(URL)), URL);
    expect(r.method).toBe('none');
    expect(r.status).toBe('bad');
  });
});

describe('BarcodeDetector', () => {
  type Detect = (src: unknown) => Promise<{ rawValue: string }[]>;
  function installDetector(detect: Detect, formats = ['qr_code']): { calls: number } {
    const stats = { calls: 0 };
    class FakeBarcodeDetector {
      static getSupportedFormats(): Promise<string[]> {
        return Promise.resolve(formats);
      }
      constructor(opts: { formats: string[] }) {
        expect(opts.formats).toEqual(['qr_code']);
      }
      detect(src: unknown) {
        stats.calls++;
        return detect(src);
      }
    }
    (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector = FakeBarcodeDetector;
    return stats;
  }

  it("se usa si existe y soporta qr_code (method 'barcode-detector')", async () => {
    const stats = installDetector(() => Promise.resolve([{ rawValue: URL }]));
    const r = await verifyScan(asCanvasLike(drawCleanQR(URL)), URL);
    expect(r.method).toBe('barcode-detector');
    expect(r.status).toBe('ok');
    expect(stats.calls).toBe(4);
  });

  it("si BarcodeDetector no lee nada → 'bad' con su método (no mezcla con jsQR)", async () => {
    installDetector(() => Promise.resolve([]));
    const r = await verifyScan(asCanvasLike(drawCleanQR(URL)), URL);
    expect(r).toEqual({ status: 'bad', decoded: null, method: 'barcode-detector', minReadablePx: null });
  });

  it('si detect() lanza → cae a jsQR y no se vuelve a intentar', async () => {
    const stats = installDetector(() => Promise.reject(new Error('NotSupported')));
    const r1 = await verifyScan(asCanvasLike(drawCleanQR(URL)), URL);
    expect(r1.method).toBe('jsqr');
    expect(r1.status).toBe('ok');
    const calls = stats.calls;
    const r2 = await verifyScan(asCanvasLike(drawCleanQR(URL)), URL);
    expect(r2.method).toBe('jsqr');
    expect(stats.calls).toBe(calls);
  });

  it('si no soporta qr_code → jsQR', async () => {
    const stats = installDetector(() => Promise.resolve([{ rawValue: URL }]), ['ean_13']);
    const r = await verifyScan(asCanvasLike(drawCleanQR(URL)), URL);
    expect(r.method).toBe('jsqr');
    expect(stats.calls).toBe(0);
  });
});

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
