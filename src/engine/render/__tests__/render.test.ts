import { beforeAll, describe, expect, it } from 'vitest';
import {
  DEFAULT_ADJUST,
  DEFAULT_SUBJECT,
  EXPORT_SCALES,
  ModuleRole,
  PREVIEW_SIZE,
  type CanvasLike,
  type CodeMatrix,
} from '../../../types';
import { syntheticPortrait } from '../../__tests__/helpers';
import { exportCode, getCodeSize, placeLogo, renderCode } from '../index';
import { traceContour } from '../contour';
import { SvgPath } from '../path';
import {
  diff,
  inputWith,
  newCanvas,
  pixels,
  qrMatrix,
  rectMatrix,
  render,
  testLogo,
  textForVersion,
  useNapiCanvas,
} from './helpers';

beforeAll(useNapiCanvas);

const rgba = (c: CanvasLike, x: number, y: number, data = pixels(c)) => {
  const i = (Math.floor(y) * c.width + Math.floor(x)) * 4;
  return Array.from(data.slice(i, i + 4));
};

describe('tamaños', () => {
  it('QR con quiet zone 4: módulo entero a todas las escalas', () => {
    const m = qrMatrix('https://example.com');
    const sizes = EXPORT_SCALES.map((scale) => getCodeSize(m, inputWith(), scale));
    expect(sizes.map((z) => z.width)).toEqual([703, 1443, 2886, 4329, 5772]);
    expect(sizes.every((z) => z.height === z.width && z.width % 37 === 0)).toBe(true);
    expect(getCodeSize(qrMatrix(textForVersion(10)), inputWith(), 4).width).toBe(4680);
  });
  it('rectangular: módulo entero, proporción exacta y 10.000 px como tope', () => {
    for (const [w, h] of [[139, 17], [17, 139], [43, 7]]) {
      const m = rectMatrix(w, h);
      for (const s of EXPORT_SCALES) {
        const input = inputWith({ quietZone: 2 });
        const size = getCodeSize(m, input, s);
        const px = size.width / (w + 4);
        expect(Number.isInteger(px)).toBe(true);
        expect(size.height).toBe((h + 4) * px);
        expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(10_000);
      }
      const r = renderCode(newCanvas(), m, inputWith({ quietZone: 2 }), { size: 900 });
      expect(Math.max(r.width, r.height)).toBe(900);
    }
  });
  it('stamp: quiet zone efectiva ≥ 4 y perforación en los cuatro lados', () => {
    const m = rectMatrix(43, 17);
    const input = inputWith({ quietZone: 2 }, { format: 'stamp' });
    const c = newCanvas();
    const r = renderCode(c, m, input, getCodeSizeOption(m, input));
    expect(r.quietZone).toBe(4);
    expect(renderCode(newCanvas(), m, { ...input, format: 'card' }, { size: 900 }).quietZone).toBe(2);
    const d = pixels(c);
    const holesOn = (at: (t: number) => number, length: number) => {
      let runs = 0;
      for (let t = 1; t < length; t++) if (d[at(t) * 4 + 3] < 128 && d[at(t - 1) * 4 + 3] >= 128) runs++;
      return runs;
    };
    const { width: w, height: h } = r;
    const top = holesOn((t) => t, w);
    const left = holesOn((t) => t * w, h);
    expect(top).toBe(holesOn((t) => (h - 1) * w + t, w));
    expect(left).toBe(holesOn((t) => t * w + w - 1, h));
    expect(top).toBeGreaterThan(left);
    expect(left).toBeGreaterThanOrEqual(8);
  });
});

function getCodeSizeOption(m: CodeMatrix, input: ReturnType<typeof inputWith>) {
  const { width, height } = getCodeSize(m, input, 1);
  return { size: Math.max(width, height) };
}

describe('módulos', () => {
  it('cuadrado al 100 %: sin costuras, ni con módulos fuera de px entero', () => {
    // Bloque macizo mitad Solid, mitad Data: cualquier costura dejaría un px interior no negro.
    const n = 24;
    const m = { ...rectMatrix(n, n), modules: new Uint8Array(n * n).fill(1) };
    for (const size of [900, 777, 431]) {
      const c = newCanvas();
      const { codeRect: a } = renderCode(c, m, inputWith(), { size });
      const d = pixels(c);
      let max = 0;
      for (let y = Math.ceil(a.y) + 1; y < a.y + a.height - 2; y++) {
        for (let x = Math.ceil(a.x) + 1; x < a.x + a.width - 2; x++) max = Math.max(max, d[(y * c.width + x) * 4]);
      }
      expect(max).toBe(0);
    }
  });

  it('Solid siempre completo y Format nunca por debajo del 80 %', () => {
    const m = qrMatrix('https://example.com');
    const c = newCanvas();
    const { codeRect: a, modulePx: p } = renderCode(c, m, inputWith({ moduleShape: 'circle', moduleSize: 50 }), {
      size: 37 * 40,
    });
    const d = pixels(c);
    const at = (x: number, y: number, fx: number, fy: number) =>
      rgba(c, a.x + (x + fx) * p, a.y + (y + fy) * p, d)[0] < 128;
    let formats = 0;
    for (let y = 0; y < m.height; y++) {
      for (let x = 0; x < m.width; x++) {
        const i = y * m.width + x;
        const role = m.roles[i];
        const dark = m.modules[i] === 1;
        if (role === ModuleRole.Pattern) continue;
        expect(at(x, y, 0.5, 0.5)).toBe(dark);
        if (role === ModuleRole.Solid) expect(at(x, y, 0.04, 0.04)).toBe(dark);
        if (role === ModuleRole.Format && dark) {
          formats++;
          expect(at(x, y, 0.13, 0.5)).toBe(true);
        }
        if (role === ModuleRole.Data) expect(at(x, y, 0.13, 0.5)).toBe(false);
      }
    }
    expect(formats).toBeGreaterThan(0);
  });

  it('contorno: un bloque da un bucle, un anillo dos, y en diagonal quedan separados', () => {
    const loops = (rows: string[]) => {
      const p = new SvgPath();
      const on = Uint8Array.from(rows.join(''), (ch) => (ch === '#' ? 1 : 0));
      traceContour(p, { width: rows[0].length, height: rows.length, on }, 0, 0, 1);
      return p.toString().split('M').slice(1);
    };
    expect(loops(['##', '##'])).toEqual(['0 0L0 0L2 0L2 2L0 2Z']);
    expect(loops(['###', '#.#', '###'])).toHaveLength(2);
    expect(loops(['#.', '.#'])).toHaveLength(2);
    expect(loops(['.#', '#.'])).toHaveLength(2);
    // Hueco cuya esquina toca una celda en diagonal.
    expect(loops(['####', '#.##', '##.#', '####'])).toHaveLength(2);
  });

  it('contorno: rellena exactamente las celdas pedidas en rejillas al azar', () => {
    for (let k = 0; k < 20; k++) {
      const m = rectMatrix(13 + k, 11);
      m.roles.fill(ModuleRole.Data);
      for (let i = 0; i < m.modules.length; i++) m.modules[i] = (Math.imul(i + 3, 2654435761 + k * 97) >>> 13) & 1;
      const c = newCanvas();
      const { codeRect: a, modulePx: p } = renderCode(c, m, inputWith({ quietZone: 2 }), { size: (17 + k) * 4 });
      const d = pixels(c);
      for (let i = 0; i < m.modules.length; i++) {
        const x = Math.floor(a.x + ((i % m.width) + 0.5) * p);
        const y = Math.floor(a.y + (Math.floor(i / m.width) + 0.5) * p);
        expect(d[(y * c.width + x) * 4]).toBe(m.modules[i] ? 0 : 255);
      }
    }
  });

  it('sin imagen, la máscara del sujeto y el contorno no afectan', () => {
    const m = qrMatrix('https://example.com');
    const a = newCanvas();
    const b = newCanvas();
    const subject = { ...DEFAULT_SUBJECT, subjectDot: 0, backgroundDot: 10, protection: 0 };
    renderCode(a, m, inputWith(), { size: 900, preview: true });
    renderCode(b, m, inputWith({}, { subject }), { size: 900, preview: true });
    expect(diff(a, b).max).toBe(0);
    const red = pixels(a).filter((_, i) => i % 4 === 0);
    const blue = pixels(a).filter((_, i) => i % 4 === 2);
    expect(red.every((v, i) => v === blue[i])).toBe(true); // gris: ni rastro del contorno amarillo
  });

  it('imagen en un código rectangular: se ignora', () => {
    const m = rectMatrix(43, 17);
    const image = syntheticPortrait();
    expect(diff(render(m, inputWith()), render(m, inputWith({}, { image }))).max).toBe(0);
  });
});

describe('color', () => {
  it('el degradado abarca el código entero, no cada módulo', () => {
    const n = 20;
    const m = { ...rectMatrix(n, n), modules: new Uint8Array(n * n).fill(1) };
    const c = newCanvas();
    const foreground = { kind: 'linear', from: '#000000', to: '#c80000', angle: 0 } as const;
    const { codeRect: a } = renderCode(c, m, inputWith({ foreground }), { size: 840 });
    const red = [0.02, 0.5, 0.98].map((t) => rgba(c, a.x + a.width * t, a.y + a.height / 2)[0]);
    expect(red[0]).toBeLessThan(8);
    expect(Math.abs(red[1] - 100)).toBeLessThan(5);
    expect(red[2]).toBeGreaterThan(190);
  });
  it('transparente: claros con alfa 0, también en la quiet zone', () => {
    const c = render(qrMatrix('https://example.com'), inputWith({ transparent: true }));
    expect(rgba(c, 5, 5)[3]).toBe(0);
    const d = pixels(c);
    let reddest = 0;
    for (let i = 0; i < d.length; i += 4) reddest = Math.max(reddest, d[i]);
    expect(reddest).toBe(0); // solo negro con más o menos alfa
  });
  it('con imagen se ignoran degradado, transparente, tamaño y formas unidas', () => {
    const m = qrMatrix('https://example.com');
    const image = syntheticPortrait();
    const plain = render(m, inputWith({}, { image }));
    const fancy = render(
      m,
      inputWith(
        {
          moduleShape: 'liquid',
          moduleSize: 60,
          transparent: true,
          foreground: { kind: 'radial', from: '#aa0000', to: '#00aa00' },
        },
        { image },
      ),
    );
    expect(diff(plain, fancy).max).toBe(0);
  });
});

describe('logo', () => {
  const overlaps = (m: CodeMatrix, logoSize: number, size: [number, number], logoClear = true) => {
    const input = inputWith({ logo: testLogo(...size), logoSize, logoClear });
    const p = placeLogo(m, input.design);
    if (!p) return null;
    const bad: number[] = [];
    for (let i = 0; i < m.roles.length; i++) {
      const x = i % m.width;
      const y = Math.floor(i / m.width);
      const under = x + 1 > p.x + 1e-6 && x < p.x + p.width - 1e-6 && y + 1 > p.y + 1e-6 && y < p.y + p.height - 1e-6;
      const central = m.patterns.some(
        (q) =>
          q.kind === 'alignment' &&
          q.x < m.width / 2 && q.x + 5 > m.width / 2 && q.y < m.height / 2 && q.y + 5 > m.height / 2 &&
          x >= q.x && x < q.x + 5 && y >= q.y && y < q.y + 5,
      );
      if (m.roles[i] !== ModuleRole.Data && !central && (under || p.cleared[i])) bad.push(i);
    }
    expect(bad).toEqual([]);
    expect(p.width / p.height).toBeCloseTo(size[0] / size[1], 5);
    expect(p.x + p.width / 2).toBeCloseTo(m.width / 2, 6);
    expect(p.y + p.height / 2).toBeCloseTo(m.height / 2, 6);
    return p;
  };

  it('nunca pisa Solid, Format ni Pattern (salvo la alineación que contiene el centro)', () => {
    for (let v = 1; v <= 30; v++) {
      const m = qrMatrix(textForVersion(v));
      for (const s of [10, 18, 25]) for (const shape of [[200, 200], [300, 120], [80, 240]] as Array<[number, number]>) {
        overlaps(m, s, shape);
      }
      expect(overlaps(m, 20, [200, 200]), `v${v}`).not.toBeNull();
    }
  });
  it('si el centro es funcional no se dibuja', () => {
    const m = rectMatrix(43, 17);
    for (let y = 0; y < m.height; y++) m.roles[y * m.width + 21] = ModuleRole.Solid;
    const design = { logo: testLogo(), logoSize: 25 };
    expect(placeLogo(m, inputWith(design).design)).toBeNull();
    expect(diff(render(m, inputWith(design)), render(m, inputWith())).max).toBe(0);
  });
  it('logoClear false no quita módulos', () => {
    const p = overlaps(qrMatrix('https://example.com'), 20, [200, 200], false);
    expect(p?.cleared.some((v) => v === 1)).toBe(false);
  });
});

describe('exportCode png', () => {
  it('PNG del tamaño de getCodeSize, sin contorno', async () => {
    const m = rectMatrix(43, 17);
    const input = inputWith({}, { adjust: DEFAULT_ADJUST });
    const blob = await exportCode(m, input, 'png', 1);
    expect(blob.type).toBe('image/png');
    const head = new DataView(await blob.arrayBuffer());
    expect({ width: head.getUint32(16), height: head.getUint32(20) }).toEqual(getCodeSize(m, input, 1));
  });
});

describe('rendimiento', () => {
  it('QR versión 20 a 900 px', () => {
    const m = qrMatrix(textForVersion(20));
    const c = newCanvas();
    const image = syntheticPortrait(1200, 1600);
    const lines: string[] = [];
    let worst = 0;
    const measure = (name: string, input: ReturnType<typeof inputWith>) => {
      const run = () => {
        renderCode(c, m, input, { size: PREVIEW_SIZE, preview: true });
        // En Node el lienzo graba órdenes y pinta al leer: sin esto no se mide el rasterizado.
        (c as unknown as { getContext(id: '2d'): CanvasRenderingContext2D }).getContext('2d').getImageData(0, 0, 1, 1);
      };
      for (let i = 0; i < 5; i++) run();
      const times = Array.from({ length: 15 }, () => {
        const t0 = performance.now();
        run();
        return performance.now() - t0;
      }).sort((x, y) => x - y);
      worst = Math.max(worst, times[7]);
      lines.push(`${name} ${times[7].toFixed(1)} ms`);
    };
    for (const moduleShape of ['square', 'rounded', 'circle', 'diamond', 'liquid', 'vertical', 'horizontal'] as const) {
      measure(moduleShape, inputWith({ moduleShape }));
    }
    measure('liquid + degradado', inputWith({ moduleShape: 'liquid', foreground: { kind: 'radial', from: '#400000', to: '#000040' } }));
    measure('imagen', inputWith({}, { image }));
    measure('imagen + círculos', inputWith({ moduleShape: 'circle' }, { image }));
    console.info(`mediana v20 a 900 px: ${lines.join(' · ')}`);
    // Solo detecta un desastre: con otros procesos en marcha el tiempo se triplica.
    expect(worst).toBeLessThan(250);
  });
});
