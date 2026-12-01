import { beforeAll, describe, expect, it } from 'vitest';
import { PREVIEW_SIZE, VERIFY_SIZE, type CanvasLike } from '../../types';
import { exportPNG, getOutputSize, renderQR, stampGeometry } from '../index';
import { ctxOf, decode, newCanvas, stateWith, stripes, syntheticPortrait, useNapiCanvas } from './helpers';

beforeAll(() => useNapiCanvas());

function pixels(c: CanvasLike): Uint8ClampedArray {
  return ctxOf(c).getImageData(0, 0, c.width, c.height).data;
}
function alphaAt(c: CanvasLike, x: number, y: number): number {
  return ctxOf(c).getImageData(x, y, 1, 1).data[3];
}
function countAccent(c: CanvasLike): number {
  const d = pixels(c);
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 150 && d[i + 2] < 110) n++;
  return n;
}

describe('renderQR', () => {
  it('geometría del resultado y quiet zone blanca', () => {
    const c = newCanvas(1, 1);
    const r = renderQR(c, stateWith({ image: syntheticPortrait() }), 1);
    expect(r.size).toBe(703);
    expect(c.width).toBe(703);
    expect(r.moduleCount).toBe(29);
    expect(r.modulePx).toBe(19);
    expect(r.qrRect).toEqual({ x: 76, y: 76, size: 551 });
    expect(r.tooLong).toBe(false);
    expect(r.encodedText).toBe('https://example.com');
    const d = ctxOf(c).getImageData(10, 350, 1, 1).data; // quiet zone
    expect(Array.from(d)).toEqual([255, 255, 255, 255]);
  });

  it('respeta options.size', () => {
    const c = newCanvas(1, 1);
    expect(renderQR(c, stateWith({}), 4, { size: PREVIEW_SIZE }).size).toBe(900);
    expect(c.width).toBe(900);
  });

  it('Card: opaco en todo el lienzo', () => {
    const c = newCanvas(1, 1);
    renderQR(c, stateWith({ image: syntheticPortrait() }), 1, { format: 'card' });
    const d = pixels(c);
    let transparent = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) transparent++;
    expect(transparent).toBe(0);
  });

  it('Stamp: perforación transparente en bordes, interior opaco', () => {
    const c = newCanvas(1, 1);
    const r = renderQR(c, stateWith({ output: { format: 'stamp' } }), 1);
    const { step } = stampGeometry(r.size, r.modulePx);
    expect(alphaAt(c, 0, 0)).toBe(0);
    expect(alphaAt(c, Math.round(step), 0)).toBe(0);
    expect(alphaAt(c, r.size - 1, r.size - 1)).toBe(0);
    expect(alphaAt(c, 0, Math.round(step * 3))).toBe(0);
    expect(alphaAt(c, Math.round(step / 2), 0)).toBe(255); // entre huecos
    expect(alphaAt(c, Math.round(r.size / 2), Math.round(r.size / 2))).toBe(255);
    expect(alphaAt(c, 40, 40)).toBe(255); // quiet zone interior
  });

  it('contorno solo en preview (nunca en export/verificación)', () => {
    const state = stateWith({});
    const prev = newCanvas(1, 1);
    renderQR(prev, state, 1, { size: PREVIEW_SIZE, preview: true });
    const exp = newCanvas(1, 1);
    renderQR(exp, state, 1, { size: PREVIEW_SIZE });
    expect(countAccent(prev)).toBeGreaterThan(500);
    expect(countAccent(exp)).toBe(0);
    const off = newCanvas(1, 1);
    renderQR(off, stateWith({ subject: { showOutline: false } }), 1, { size: PREVIEW_SIZE, preview: true });
    expect(countAccent(off)).toBe(0);
    const noShape = newCanvas(1, 1);
    renderQR(noShape, stateWith({ subject: { shape: 'off' } }), 1, { size: PREVIEW_SIZE, preview: true });
    expect(countAccent(noShape)).toBe(0);
  });

  it('arrastre del sujeto: trazo continuo y más grueso', () => {
    const state = stateWith({});
    const idle = newCanvas(1, 1);
    renderQR(idle, state, 1, { size: PREVIEW_SIZE, preview: true });
    const drag = newCanvas(1, 1);
    renderQR(drag, state, 1, { size: PREVIEW_SIZE, preview: true, activeDrag: 'subject' });
    expect(countAccent(drag)).toBeGreaterThan(countAccent(idle) * 1.3);
  });

  it('contenido demasiado largo: blanco + tooLong', () => {
    const c = newCanvas(1, 1);
    const r = renderQR(c, stateWith({ url: 'x'.repeat(2000) }), 1, { size: 300 });
    expect(r.tooLong).toBe(true);
    expect(r.moduleCount).toBe(0);
    const d = pixels(c);
    let nonWhite = 0;
    for (let i = 0; i < d.length; i++) if (d[i] !== 255) nonWhite++;
    expect(nonWhite).toBe(0);
  });

  it('el tamaño del punto cambia con la máscara (sujeto más pequeño)', () => {
    // Sin imagen, sin protección: los puntos oscuros dentro del sujeto son más pequeños.
    const state = stateWith({ subject: { protection: 0, x: 0, y: 0, width: 100, height: 100, feather: 0 } });
    const big = newCanvas(1, 1);
    renderQR(big, stateWith({ subject: { protection: 0, shape: 'off' } }), 1);
    const small = newCanvas(1, 1);
    renderQR(small, state, 1);
    const dark = (c: CanvasLike) => {
      const d = pixels(c);
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] < 128) n++;
      return n;
    };
    expect(dark(small)).toBeLessThan(dark(big));
  });
});

describe('escaneabilidad (jsQR)', () => {
  it('valores por defecto + imagen sintética decodifican a 720 px (y reducciones)', () => {
    const c = newCanvas(1, 1);
    const r = renderQR(c, stateWith({ image: syntheticPortrait() }), 1, { size: VERIFY_SIZE, format: 'card' });
    expect(r.risk).toBeLessThan(0.03);
    expect(decode(c)).toBe(r.encodedText);
    expect(decode(c, 360)).toBe(r.encodedText);
    expect(decode(c, 240)).toBe(r.encodedText);
  });

  it('valores por defecto sin imagen decodifican', () => {
    const c = newCanvas(1, 1);
    const r = renderQR(c, stateWith({}), 1, { size: VERIFY_SIZE });
    expect(decode(c)).toBe(r.encodedText);
    expect(decode(c, 170)).toBe(r.encodedText);
  });

  it('enlace largo con imagen y valores por defecto decodifica', () => {
    const url = 'https://example.com/landing/2026/promo?utm_source=print&utm_medium=card&id=12345';
    const c = newCanvas(1, 1);
    const r = renderQR(c, stateWith({ url, image: syntheticPortrait() }), 1, { size: VERIFY_SIZE });
    expect(decode(c)).toBe(r.encodedText);
  });

  it('protección 0 + puntos pequeños sobre imagen contrastada → risk alto', () => {
    const img = stripes();
    const safe = renderQR(newCanvas(1, 1), stateWith({ image: img }), 1, { size: VERIFY_SIZE });
    const bad = renderQR(
      newCanvas(1, 1),
      stateWith({ image: img, subject: { protection: 0, subjectDot: 15, backgroundDot: 25 } }),
      1,
      { size: VERIFY_SIZE },
    );
    expect(safe.risk).toBeLessThan(0.03);
    expect(bad.risk).toBeGreaterThan(0.25);
  });

  it('protección máxima recupera la lectura con puntos al 0 %', () => {
    const c = newCanvas(1, 1);
    const r = renderQR(
      c,
      stateWith({ image: stripes(), subject: { protection: 100, subjectDot: 0, backgroundDot: 0 } }),
      1,
      { size: VERIFY_SIZE },
    );
    expect(r.risk).toBeLessThan(0.03);
    expect(decode(c, 360)).toBe(r.encodedText);
  });

  it('filtros, zoom y posición no rompen la lectura por defecto', () => {
    const c = newCanvas(1, 1);
    const r = renderQR(
      c,
      stateWith({
        image: syntheticPortrait(),
        adjust: { zoom: 1.6, posX: 30, posY: -20, brightness: 0.7, contrast: 1.8, saturation: 0.3 },
      }),
      1,
      { size: VERIFY_SIZE },
    );
    expect(decode(c)).toBe(r.encodedText);
  });
});

describe('exportPNG', () => {
  it('devuelve un PNG del tamaño exacto', async () => {
    const state = stateWith({ image: syntheticPortrait() });
    const blob = await exportPNG(state, 1);
    expect(blob.type).toBe('image/png');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
    // ancho en la cabecera IHDR (big-endian, offset 16)
    const width = (bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19];
    expect(width).toBe(getOutputSize(state, 1));
  });
  it('rechaza contenido demasiado largo', async () => {
    await expect(exportPNG(stateWith({ url: 'x'.repeat(2000) }), 1)).rejects.toThrow(/demasiado largo/);
  });
});

describe('rendimiento', () => {
  it('preview 900 px tras caché en pocos ms', () => {
    const state = stateWith({ image: syntheticPortrait(1200, 1600), adjust: { contrast: 1.2 } });
    const c = newCanvas(1, 1);
    renderQR(c, state, 4, { size: PREVIEW_SIZE, preview: true }); // calienta cachés
    const t0 = performance.now();
    const runs = 10;
    for (let i = 0; i < runs; i++) renderQR(c, state, 4, { size: PREVIEW_SIZE, preview: true });
    const avg = (performance.now() - t0) / runs;
    // Umbral holgado para CI (Skia por CPU); el objetivo en navegador es < 16 ms.
    expect(avg).toBeLessThan(60);
  });
});
