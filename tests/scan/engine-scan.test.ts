// Escaneabilidad de extremo a extremo: motor (src/engine) + verify, en Node con @napi-rs/canvas.
import { beforeAll, describe, expect, it } from 'vitest';
import { exportPNG, normalizeContent, renderQR, setCanvasFactory } from '../../src/engine';
import {
  scanSizesFor,
  setVerifyCanvasFactory,
  verifyScan,
  verifyScanDetailed,
  verifyScanForModules,
} from '../../src/verify';
import { combineScanStatus, estimateStatus } from '../../src/state/scanStatus';
import {
  DEFAULT_STATE,
  VERIFY_SIZE,
  type AppState,
  type ImageAdjust,
  type LoadedImage,
  type OutputFormat,
  type SubjectSettings,
} from '../../src/types';
import { checkerboard, FIXTURES } from '../fixtures/images';
import { decodePngBlob, napiFactory } from '../fixtures/napi';

/** URL realista de ~60 caracteres. */
const LONG_URL = 'https://shop.example.com/products/linen-tote-bag?ref=poster-01';

type FixtureName = keyof typeof FIXTURES;
const NAMES = Object.keys(FIXTURES) as FixtureName[];
const images = {} as Record<FixtureName | 'tablero', LoadedImage>;

interface StatePatch {
  url?: string;
  format?: OutputFormat;
  adjust?: Partial<ImageAdjust>;
  subject?: Partial<SubjectSettings>;
}

function makeState(image: LoadedImage | null, patch: StatePatch = {}): AppState {
  return {
    ...DEFAULT_STATE,
    url: patch.url ?? DEFAULT_STATE.url,
    image,
    adjust: { ...DEFAULT_STATE.adjust, ...patch.adjust },
    subject: { ...DEFAULT_STATE.subject, ...patch.subject },
    output: { ...DEFAULT_STATE.output, format: patch.format ?? DEFAULT_STATE.output.format },
  };
}

/**
 * Render de verificación (Card, VERIFY_SIZE, sin contorno) + comprobación real a tamaños
 * relativos a los módulos, y estado final tal como lo combina la UI (useScanCheck).
 */
async function renderAndVerify(state: AppState) {
  const canvas = napiFactory(1, 1);
  const render = renderQR(canvas, state, 1, { size: VERIFY_SIZE, format: 'card' });
  const scan = await verifyScanDetailed(canvas, render.encodedText, { moduleCount: render.moduleCount });
  const final = combineScanStatus(estimateStatus(render.risk), scan.status);
  return { render, scan, final };
}

const fmt = (scan: Awaited<ReturnType<typeof verifyScanDetailed>>): string =>
  scan.attempts.map((a) => `${a.size}:${a.ok ? 'ok' : '--'}`).join(' ');

beforeAll(() => {
  setCanvasFactory(napiFactory);
  setVerifyCanvasFactory(napiFactory);
  for (const name of NAMES) images[name] = FIXTURES[name]();
  images.tablero = checkerboard();
});

describe('exportPNG → PNG → jsQR devuelve la URL normalizada', () => {
  describe.each(NAMES)('fixture %s', (name) => {
    it('valores por defecto, escala 1', async () => {
      const state = makeState(images[name]);
      const png = await decodePngBlob(await exportPNG(state, 1));
      expect(png.text).toBe(normalizeContent(state.url));
    });

    it('URL larga realista (~60 caracteres)', async () => {
      const state = makeState(images[name], { url: LONG_URL });
      const png = await decodePngBlob(await exportPNG(state, 1));
      expect(png.text).toBe(normalizeContent(LONG_URL));
    });

    it("formato 'stamp'", async () => {
      const state = makeState(images[name], { format: 'stamp' });
      const png = await decodePngBlob(await exportPNG(state, 1));
      expect(png.text).toBe(normalizeContent(state.url));
    });
  });

  it('sin imagen, URL sin esquema → se codifica con https://', async () => {
    const state = makeState(null, { url: '  example.org/menu  ' });
    const png = await decodePngBlob(await exportPNG(state, 1));
    expect(png.text).toBe(normalizeContent(state.url));
    expect(png.text?.startsWith('https://')).toBe(true);
  });
});

describe("renderQR(VERIFY_SIZE, 'card') + verifyScan → 'ok' con valores por defecto", () => {
  it('sin imagen', async () => {
    const { render, scan } = await renderAndVerify(makeState(null));
    expect(render.size).toBe(VERIFY_SIZE);
    expect(render.tooLong).toBe(false);
    expect(render.encodedText).toBe(normalizeContent(DEFAULT_STATE.url));
    expect(scan.status).toBe('ok');
    expect(scan.decoded).toBe(render.encodedText);
    expect(render.moduleCount).toBe(29);
    expect(scan.attempts.map((a) => a.size)).toEqual([VERIFY_SIZE, ...scanSizesFor(29)]);
    expect(scan.minReadablePx).toBe(Math.min(...scanSizesFor(29)));
  });

  it.each(NAMES)('fixture %s', async (name) => {
    const { render, scan, final } = await renderAndVerify(makeState(images[name]));
    console.info(`[scan] ${name} defaults: risk=${render.risk.toFixed(3)} ${fmt(scan)} (${scan.ms.toFixed(0)} ms)`);
    expect(render.size).toBe(VERIFY_SIZE);
    expect(render.encodedText).toBe(normalizeContent(DEFAULT_STATE.url));
    expect(scan.status).toBe('ok');
    expect(final).toBe('ok');
  });

  it('acepta el resultado tal como lo usa la UI (verifyScanForModules y verifyScan del contrato)', async () => {
    const canvas = napiFactory(1, 1);
    const render = renderQR(canvas, makeState(images.retrato), 1, { size: VERIFY_SIZE, format: 'card' });
    const ui = await verifyScanForModules(canvas, render.encodedText, render.moduleCount);
    expect(ui.status).toBe('ok');
    expect(ui.method).toBe('jsqr');
    // Sin módulos: verifyScan los deduce de la versión leída y prueba los mismos tamaños.
    const contract = await verifyScanDetailed(canvas, render.encodedText);
    expect(contract.attempts.map((a) => a.size)).toEqual([VERIFY_SIZE, ...scanSizesFor(render.moduleCount)]);
    expect((await verifyScan(canvas, render.encodedText)).status).toBe('ok');
  });
});

describe("valores por defecto + URL larga realista (LONG_URL, 45 módulos) → estado final 'ok' (QA-003)", () => {
  it.each(NAMES)('fixture %s', async (name) => {
    const { render, scan, final } = await renderAndVerify(makeState(images[name], { url: LONG_URL }));
    console.info(`[scan] ${name} LONG_URL: n=${render.moduleCount} risk=${render.risk.toFixed(3)} ${fmt(scan)}`);
    expect(render.moduleCount).toBe(45);
    expect(render.encodedText).toBe(normalizeContent(LONG_URL));
    expect(scan.attempts.map((a) => a.size)).toEqual([VERIFY_SIZE, ...scanSizesFor(45)]);
    expect(scan.status).toBe('ok');
    expect(final).toBe('ok');
  });
});

describe('criterio de aceptación negativo: opacidad 100 % y protección 0 % con imagen contrastada', () => {
  // Con DEFAULT_ADJUST la opacidad ya es 100; solo se baja la protección a 0.
  // subjectDot / backgroundDot se dejan en sus valores por defecto (40 / 100).
  // Estado final = peor(estimación, comprobación real), como en la UI (QA-001).
  const NEGATIVE = { adjust: { opacity: 100 }, subject: { protection: 0 } } satisfies StatePatch;

  it.each(['clara', 'oscura', 'plana', 'tablero'] as const)(
    "%s → estado final ≠ 'ok' (la estimación ve el riesgo)",
    async (name) => {
      const { render, scan, final } = await renderAndVerify(makeState(images[name], NEGATIVE));
      console.info(
        `[scan] NEGATIVO ${name}: final=${final} estimación=${estimateStatus(render.risk)} ` +
          `risk=${render.risk.toFixed(3)} check=${scan.status} ${fmt(scan)}`,
      );
      expect(render.risk).toBeGreaterThan(0.1);
      expect(final).not.toBe('ok');
    },
  );

  // Retrato: bajo los puntos de fondo casi no hay celdas cuyo promedio caiga del lado
  // equivocado del umbral, así que la estimación no ve riesgo (risk ≈ 0,002) y jsQR lo lee
  // a todos los tamaños. No se fuerza el aviso: se registra el dato (docs/qa-report.md).
  it('retrato → dato informativo (la estimación no detecta riesgo)', async () => {
    const { render, scan, final } = await renderAndVerify(makeState(images.retrato, NEGATIVE));
    console.info(
      `[scan] NEGATIVO retrato: final=${final} risk=${render.risk.toFixed(3)} check=${scan.status} ${fmt(scan)}`,
    );
    expect(render.risk).toBeLessThan(0.03);
  });
});

describe('informe: riesgo y lectura según protección (datos para calibrar)', () => {
  it('risk no aumenta al subir la protección', async () => {
    const rows: string[] = [];
    for (const name of [...NAMES, 'tablero'] as const) {
      let prev = Infinity;
      for (const protection of [0, 50, 100]) {
        const { render, scan } = await renderAndVerify(makeState(images[name], { subject: { protection } }));
        rows.push(
          `${name.padEnd(8)} prot=${String(protection).padStart(3)} risk=${render.risk.toFixed(3)} ` +
            `status=${scan.status.padEnd(4)} ${fmt(scan)}`,
        );
        expect(render.risk).toBeLessThanOrEqual(prev + 1e-9);
        prev = render.risk;
      }
    }
    console.info(`[scan] matriz:\n${rows.join('\n')}`);
  });
});
