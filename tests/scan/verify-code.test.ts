// Tests de verifyCode sin el motor: matrices de bwip-js y qrcode-generator dibujadas aquí.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CodeMatrix, CodePayload, SymbologyId } from '../../src/types';
import {
  getVerifySize,
  preloadReader,
  resetDecoderCache,
  setVerifyCanvasFactory,
  setZxingWasm,
  verifyCode,
} from '../../src/verify/code';
import {
  bytesPayload,
  codeMatrix,
  drawCode,
  smudge,
  textPayload,
  zxingWasm,
  type DrawCodeOptions,
} from '../fixtures/codes';
import { asCanvasLike, napiFactory, newCanvas } from '../fixtures/napi';

const URL = 'https://example.com/p/123?ref=abc';
const ACCENTS = 'Ñandú café 😀';
const UNKNOWN = { status: 'unknown', decoded: null, method: 'none', minReadablePx: null };
/** Tipo y contenido que le cabe. */
const TYPES: readonly [SymbologyId, string][] = [
  ['qr', URL],
  ['microqr', 'ABC-12'],
  ['rmqr', URL],
  ['datamatrix', URL],
  ['dmre', URL],
  ['aztec', URL],
  ['aztec-compact', URL],
  ['pdf417', URL],
  ['micropdf417', URL],
];
const NON_QR = TYPES.filter(([id]) => id !== 'qr');

const wasm = zxingWasm();

/** Dibuja `m` y lo verifica con la misma quiet zone; `as` cambia lo que se espera leer. */
function check(m: CodeMatrix, opts: DrawCodeOptions = {}, as: Partial<CodeMatrix> = {}) {
  return verifyCode(asCanvasLike(drawCode(m, opts)), { ...m, ...as }, opts.quietZone ?? 4);
}

type Detect = (src: unknown) => Promise<{ rawValue: string }[]>;

function installDetector(detect: Detect) {
  const spy = vi.fn(detect);
  class FakeBarcodeDetector {
    static getSupportedFormats = () => Promise.resolve(['qr_code']);
    detect = spy;
  }
  (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector = FakeBarcodeDetector;
  return spy;
}

beforeAll(() => setZxingWasm(wasm));

beforeEach(() => {
  setVerifyCanvasFactory(napiFactory);
  resetDecoderCache();
});

afterEach(() => {
  delete (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('lectura exacta por tipo', () => {
  it.each(TYPES)("%s → 'ok' hasta 5 px por módulo", async (id, text) => {
    const m = codeMatrix(id, textPayload(text));
    const r = await check(m);
    expect(r).toEqual({
      status: 'ok',
      decoded: text,
      method: id === 'qr' ? 'jsqr' : 'zxing',
      minReadablePx: 5 * (Math.max(m.width, m.height) + 8),
    });
  });

  it.each(TYPES.filter(([id]) => id !== 'microqr'))('%s: acentos y emoji', async (id) => {
    const r = await check(codeMatrix(id, textPayload(ACCENTS)));
    expect(r.status).toBe('ok');
    expect(r.decoded).toBe(ACCENTS);
  });

  it('saltos de línea y tabuladores se comparan tal cual', async () => {
    const text = 'BEGIN:VCARD\r\nFN:Ana\tRuiz\n';
    for (const id of ['qr', 'datamatrix', 'aztec', 'pdf417'] as const) {
      expect((await check(codeMatrix(id, textPayload(text)))).status).toBe('ok');
    }
  });

  it('fondo transparente: se lee sobre blanco', async () => {
    for (const id of ['qr', 'datamatrix'] as const) {
      const r = await check(codeMatrix(id, textPayload(URL)), { light: null });
      expect(r.status).toBe('ok');
    }
  });
});

describe('dato en bytes', () => {
  // Incluye 0, GS, salto de línea y secuencias que no son UTF-8 válido.
  const payload = bytesPayload(0, 255, 128, 10, 13, 65, 200, 29, 94);

  it.each(['qr', 'rmqr', 'datamatrix', 'aztec', 'pdf417', 'micropdf417'] as const)(
    "%s: bytes idénticos → 'ok' sin texto",
    async (id) => {
      const r = await check(codeMatrix(id, payload));
      expect(r.status).toBe('ok');
      expect(r.decoded).toBeNull();
    },
  );

  it("un byte distinto o de más → 'bad'", async () => {
    for (const id of ['qr', 'datamatrix'] as const) {
      const m = codeMatrix(id, payload);
      const other = bytesPayload(0, 255, 128, 10, 13, 65, 201, 29, 94);
      const longer = bytesPayload(0, 255, 128, 10, 13, 65, 200, 29, 94, 0);
      expect((await check(m, {}, { payload: other })).status).toBe('bad');
      expect((await check(m, {}, { payload: longer })).status).toBe('bad');
    }
  });

  it('BarcodeDetector no da bytes: se usa jsQR', async () => {
    const detect = installDetector(() => Promise.resolve([{ rawValue: 'x' }]));
    const r = await check(codeMatrix('qr', payload));
    expect(r).toMatchObject({ status: 'ok', method: 'jsqr' });
    expect(detect).not.toHaveBeenCalled();
  });
});

describe('lo que no debe darse por bueno', () => {
  it.each(TYPES)("%s: texto distinto → 'bad' con lo leído", async (id, text) => {
    const r = await check(codeMatrix(id, textPayload(text)), {}, { payload: textPayload(`${text} `) });
    expect(r).toMatchObject({ status: 'bad', decoded: text, minReadablePx: null });
  });

  it.each([
    ['datamatrix', 'qr'],
    ['qr', 'datamatrix'],
    ['microqr', 'qr'],
    ['qr', 'microqr'],
    ['rmqr', 'qr'],
    ['datamatrix', 'dmre'],
    ['dmre', 'datamatrix'],
    ['aztec', 'datamatrix'],
    ['pdf417', 'micropdf417'],
    ['micropdf417', 'pdf417'],
  ] as const)("hay un %s y se espera %s → 'bad'", async (drawn, expected) => {
    const m = codeMatrix(drawn, textPayload('ABC-12'));
    expect((await check(m)).status).toBe('ok');
    expect((await check(m, {}, { symbology: expected })).status).toBe('bad');
  });

  it.each(TYPES)("%s invertido (claro sobre oscuro) → 'bad'", async (id, text) => {
    const r = await check(codeMatrix(id, textPayload(text)), { dark: '#ffffff', light: '#000000' });
    expect(r.status).toBe('bad');
  });

  it.each(TYPES)("%s muy emborronado → 'bad'", async (id, text) => {
    const m = codeMatrix(id, textPayload(text));
    const across = Math.max(m.width, m.height) + 8;
    const c = smudge(drawCode(m), across, 0.6);
    expect((await verifyCode(asCanvasLike(c), m, 4)).status).toBe('bad');
  });

  it("solo legible en grande → 'warn' y minReadablePx del tamaño leído", async () => {
    // Medidas falsas a propósito: las reducciones salen a ~1 px por módulo.
    const m = codeMatrix('datamatrix', textPayload(URL));
    const canvas = drawCode(m);
    const r = await verifyCode(asCanvasLike(canvas), { ...m, width: 4, height: 4 }, 0);
    expect(r).toEqual({
      status: 'warn',
      decoded: URL,
      method: 'zxing',
      minReadablePx: canvas.width,
    });
  });

  it("lienzo en blanco → 'bad'", async () => {
    const c = newCanvas(400, 400);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 400, 400);
    for (const [id, text] of TYPES) {
      const r = await verifyCode(asCanvasLike(c), codeMatrix(id, textPayload(text)), 4);
      expect(r).toMatchObject({ status: 'bad', decoded: null, minReadablePx: null });
    }
  });
});

describe('tamaños de prueba', () => {
  const qr = codeMatrix('qr', textPayload(URL)); // 33 módulos, 41 con quiet zone

  /** Tamaños de las muestras que recibe el lector. */
  async function sizesFor(px: number): Promise<string[]> {
    const seen: string[] = [];
    installDetector((src) => {
      const { width, height } = src as ImageData;
      seen.push(`${width}x${height}`);
      return Promise.resolve([{ rawValue: URL }]);
    });
    await check(qr, { px });
    return seen;
  }

  it('completo y 10/7/5 px por módulo', async () => {
    expect(await sizesFor(20)).toEqual(['820x820', '410x410', '287x287', '205x205']);
  });

  it('no amplía: lo que no cabe se prueba desenfocado al tamaño del lienzo', async () => {
    expect(await sizesFor(6)).toEqual(['246x246', '246x246', '205x205']);
    expect(await sizesFor(4)).toEqual(['164x164', '164x164']);
  });

  it('un lienzo enorme se lee reducido', async () => {
    expect((await sizesFor(100))[0]).toBe('1440x1440');
  });

  it('los rectangulares conservan la proporción', async () => {
    const m = codeMatrix('rmqr', textPayload(URL)); // 43 × 17; 51 × 25 con quiet zone
    const read: string[] = [];
    setVerifyCanvasFactory((w, h) => {
      const c = newCanvas(w, h);
      const ctx = c.getContext('2d');
      const getImageData = ctx.getImageData.bind(ctx);
      vi.spyOn(ctx, 'getImageData').mockImplementation((x: number, y: number, sw: number, sh: number) => {
        read.push(`${sw}x${sh}`);
        return getImageData(x, y, sw, sh);
      });
      return asCanvasLike(c);
    });
    expect((await check(m)).status).toBe('ok');
    expect(read).toEqual(['612x300', '510x250', '357x175', '255x125']);
  });

  it('getVerifySize da el tamaño del archivo a 1×, con px enteros por módulo', () => {
    const px = (m: CodeMatrix, q: number) => getVerifySize(m, q) / (Math.max(m.width, m.height) + 2 * q);
    expect(px(qr, 4)).toBeGreaterThanOrEqual(18);
    expect(Number.isInteger(px(qr, 4))).toBe(true);
    // Los códigos muy anchos se quedan en el tope de lectura, nunca por debajo de 10 px por módulo.
    expect(px(codeMatrix('pdf417', textPayload(URL)), 2)).toBeGreaterThanOrEqual(10);
  });
});

describe('QR: primer lector y segunda opinión', () => {
  const m = codeMatrix('qr', textPayload(URL));

  it("BarcodeDetector lo lee todo → 'ok' sin más lectores", async () => {
    installDetector(() => Promise.resolve([{ rawValue: URL }]));
    expect(await check(m)).toMatchObject({ status: 'ok', method: 'barcode-detector' });
  });

  it("BarcodeDetector no lee y zxing sí → 'warn' con los datos de zxing", async () => {
    installDetector(() => Promise.resolve([]));
    expect(await check(m)).toEqual({
      status: 'warn',
      decoded: URL,
      method: 'zxing',
      minReadablePx: 205,
    });
  });

  it("BarcodeDetector falla en un tamaño y zxing los lee todos → 'warn', nunca 'ok'", async () => {
    installDetector((src) =>
      Promise.resolve((src as ImageData).width > 300 ? [{ rawValue: URL }] : []),
    );
    expect(await check(m)).toEqual({
      status: 'warn',
      decoded: URL,
      method: 'barcode-detector',
      minReadablePx: 410,
    });
  });

  it('BarcodeDetector lanza → jsQR', async () => {
    const detect = installDetector(() => Promise.reject(new Error('NotSupported')));
    expect(await check(m)).toMatchObject({ status: 'ok', method: 'jsqr' });
    expect(detect).toHaveBeenCalledTimes(1);
  });

  it("invertido: no se acepta aunque BarcodeDetector lo lea → 'bad'", async () => {
    const detect = installDetector(() => Promise.resolve([{ rawValue: URL }]));
    expect((await check(m, { dark: '#ffffff', light: '#000000' })).status).toBe('bad');
    expect(detect).not.toHaveBeenCalled();
  });
});

describe('carga del lector y fallos', () => {
  afterEach(() => setZxingWasm(wasm));

  /** Sin bytes inyectados y con la red simulada: devuelve las URL pedidas. */
  function offline(): string[] {
    const requests: string[] = [];
    vi.stubGlobal('fetch', (url: unknown) => {
      requests.push(String(url));
      return Promise.reject(new Error('sin red'));
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    setZxingWasm(null);
    return requests;
  }

  it("si el WASM no carga → 'unknown' / 'none', y solo se pide a nuestro origen", async () => {
    const requests = offline();
    for (const [id, text] of NON_QR) {
      expect(await check(codeMatrix(id, textPayload(text)))).toEqual(UNKNOWN);
    }
    expect(await preloadReader()).toBe(false);
    expect(requests.length).toBeGreaterThan(0);
    for (const url of requests) expect(url).toMatch(/^\/[^/].*zxing_reader\.wasm$/);
  });

  it('tras un fallo, la siguiente llamada lo reintenta', async () => {
    offline();
    const m = codeMatrix('datamatrix', textPayload(URL));
    expect((await check(m)).status).toBe('unknown');
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        new Response(new Uint8Array(wasm).buffer, {
          headers: { 'Content-Type': 'application/wasm' },
        }),
      ),
    );
    expect((await check(m)).status).toBe('ok');
    expect(await preloadReader()).toBe(true);
  });

  it("descarga colgada → 'unknown' al agotar la espera, y la siguiente llamada vuelve a pedirla", async () => {
    offline();
    const fetchMock = vi.fn((): Promise<Response> => new Promise(() => {}));
    vi.stubGlobal('fetch', fetchMock);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      for (const calls of [1, 2]) {
        const pending = preloadReader();
        await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(calls));
        await vi.advanceTimersByTimeAsync(20_000);
        expect(await pending).toBe(false);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it('QR no necesita zxing si jsQR lo lee; si no lo lee, vale su negativa', async () => {
    const requests = offline();
    const m = codeMatrix('qr', textPayload(URL));
    expect((await check(m)).status).toBe('ok');
    expect(requests).toEqual([]);
    const inverted = await check(m, { dark: '#ffffff', light: '#000000' });
    expect(inverted).toMatchObject({ status: 'bad', method: 'jsqr' });
    expect(requests.length).toBeGreaterThan(0);
  });

  it('llamadas simultáneas comparten la carga y no se mezclan', async () => {
    setZxingWasm(wasm);
    const payloads = TYPES.flatMap(([id, text]): [SymbologyId, CodePayload][] => [
      [id, textPayload(text)],
      [id, textPayload('12345')],
    ]);
    const results = await Promise.all(payloads.map(([id, p]) => check(codeMatrix(id, p))));
    results.forEach((r, i) => {
      const payload = payloads[i][1];
      expect(r.status).toBe('ok');
      expect(r.decoded).toBe(payload.kind === 'text' ? payload.text : null);
    });
  });

  it('instantánea síncrona: se puede repintar el lienzo nada más llamar', async () => {
    const m = codeMatrix('datamatrix', textPayload(URL));
    const c = drawCode(m);
    const pending = verifyCode(asCanvasLike(c), m, 4);
    c.getContext('2d').fillRect(0, 0, c.width, c.height);
    expect((await pending).status).toBe('ok');
  });

  it("lienzo vacío o ilegible → 'unknown', sin rechazar", async () => {
    const m = codeMatrix('qr', textPayload(URL));
    expect(await verifyCode(asCanvasLike(newCanvas(0, 0)), m, 4)).toEqual(UNKNOWN);
    expect(await verifyCode({ width: 10, height: 10 } as HTMLCanvasElement, m, 4)).toEqual(UNKNOWN);
    setVerifyCanvasFactory(null);
    expect(await check(m)).toEqual(UNKNOWN);
  });
});
