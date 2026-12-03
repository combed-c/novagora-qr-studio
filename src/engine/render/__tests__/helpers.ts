// Matrices, entradas y lectores para los tests del renderer (Node). No se importa desde la app.
import { createCanvas, loadImage, type Canvas } from '@napi-rs/canvas';
import jsQR from 'jsqr';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import {
  DEFAULT_ADJUST,
  DEFAULT_DESIGN,
  DEFAULT_SUBJECT,
  ModuleRole,
  type CanvasLike,
  type CodeMatrix,
  type CodePattern,
  type DesignSettings,
  type LoadedImage,
  type RenderInput,
  type SymbologyCapabilities,
} from '../../../types';
import { buildMatrix } from '../../__tests__/qrReference';
import { alignmentCenters, classifyModules, ModuleKind, setCanvasFactory } from '../../index';
import { renderCode, resolveDesign } from '../index';

/**
 * Módulos de Node sin @types/node (el proyecto no lo instala): el especificador variable evita
 * que tsc los busque.
 */
async function nodeRequire(): Promise<{ (id: string): unknown; resolve(id: string): string }> {
  const id = 'node:module';
  const { createRequire } = await import(/* @vite-ignore */ id);
  return createRequire(import.meta.url);
}

export function useNapiCanvas(): void {
  setCanvasFactory((w, h) => createCanvas(w, h) as unknown as CanvasLike);
}
export const newCanvas = (w = 1, h = 1): CanvasLike => createCanvas(w, h) as unknown as CanvasLike;

/* ---------- Matrices ---------- */

const ROLE_OF: Record<number, number> = {
  [ModuleKind.Dot]: ModuleRole.Data,
  [ModuleKind.Full]: ModuleRole.Solid,
  [ModuleKind.Fixed]: ModuleRole.Format,
  [ModuleKind.Skip]: ModuleRole.Pattern,
};

/** QR nivel H de referencia, con los roles calculados aquí. */
export function qrMatrix(text: string): CodeMatrix {
  const qr = buildMatrix(text);
  if (!qr) throw new Error('no cabe');
  const n = qr.size;
  const patterns: CodePattern[] = [
    { kind: 'eye', x: 0, y: 0, size: 7 },
    { kind: 'eye', x: n - 7, y: 0, size: 7 },
    { kind: 'eye', x: 0, y: n - 7, size: 7 },
    ...alignmentCenters(qr.version).map(([r, c]) => ({ kind: 'alignment' as const, x: c - 2, y: r - 2, size: 5 })),
  ];
  return {
    symbology: 'qr',
    width: n,
    height: n,
    modules: Uint8Array.from({ length: n * n }, (_, i) => (qr.isDark((i / n) | 0, i % n) ? 1 : 0)),
    roles: Uint8Array.from(classifyModules(n), (k) => ROLE_OF[k]),
    patterns,
    payload: { kind: 'text', text },
    variant: `Versión ${qr.version}`,
    ecc: 'H',
  };
}

/** Texto que llena la versión pedida (la capacidad crece con la longitud: búsqueda binaria). */
export function textForVersion(version: number): string {
  const source = 'https://example.com/abcdefghij0123456789/'.repeat(40);
  let lo = 1;
  let hi = 1273;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((buildMatrix(source.slice(0, mid))?.version ?? 99) <= version) lo = mid;
    else hi = mid - 1;
  }
  const text = source.slice(0, lo);
  if (buildMatrix(text)?.version !== version) throw new Error(`sin texto para la versión ${version}`);
  return text;
}

/** Rectangular sintética: marco de módulos Solid y datos pseudoaleatorios. No es un código real. */
export function rectMatrix(width: number, height: number): CodeMatrix {
  const modules = new Uint8Array(width * height);
  const roles = new Uint8Array(width * height);
  let seed = 7;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const edge = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      roles[i] = edge ? ModuleRole.Solid : ModuleRole.Data;
      modules[i] = edge ? (x + y + 1) & 1 : (seed >>> 16) & 1;
    }
  }
  return {
    symbology: 'rmqr',
    width,
    height,
    modules,
    roles,
    patterns: [],
    payload: { kind: 'text', text: '' },
    variant: `${width} × ${height}`,
    ecc: null,
  };
}

interface BwipRaw {
  pixs: ArrayLike<number>;
  pixx: number;
  pixy: number;
}

/**
 * Códigos reales de otros tipos con bwip-js y un mapa de módulos funcionales mínimo (el bueno es
 * el de src/engine/symbologies). `solid` decide qué celdas van sólidas.
 */
export async function bwipMatrix(
  symbology: CodeMatrix['symbology'],
  bcid: string,
  text: string,
  options: Record<string, unknown>,
  solid: (x: number, y: number, w: number, h: number) => boolean,
): Promise<CodeMatrix> {
  const bwip = (await nodeRequire())('bwip-js') as {
    raw(o: Record<string, unknown>): BwipRaw[];
  };
  const { pixs, pixx: w, pixy: h } = bwip.raw({ bcid, text, ...options })[0];
  return {
    symbology,
    width: w,
    height: h,
    modules: Uint8Array.from({ length: w * h }, (_, i) => (pixs[i] ? 1 : 0)),
    roles: Uint8Array.from({ length: w * h }, (_, i) =>
      solid(i % w, (i / w) | 0, w, h) ? ModuleRole.Solid : ModuleRole.Data,
    ),
    patterns: [],
    payload: { kind: 'text', text },
    variant: `${w} × ${h}`,
    ecc: null,
  };
}

/* ---------- Entradas ---------- */

export const QR_CAPS: SymbologyCapabilities = {
  contents: ['url'],
  binary: true,
  eccLevels: [
    { id: 'L', label: 'Baja', recovery: 7 },
    { id: 'H', label: 'Máxima', recovery: 30 },
  ],
  defaultEcc: 'H',
  quietZone: { min: 2, default: 4, max: 10 },
  phoneReadable: true,
  square: true,
  moduleShapes: ['square', 'rounded', 'circle', 'diamond', 'liquid', 'vertical', 'horizontal'],
  minModuleSize: 50,
  eyes: true,
  eyeFrames: ['square', 'rounded', 'circle', 'leaf'],
  color: true,
  inverted: false,
  image: true,
  logo: { ecc: 'H', maxSize: 25 },
};

export function inputWith(
  design: Partial<DesignSettings> = {},
  rest: Partial<Omit<RenderInput, 'design'>> = {},
  caps: SymbologyCapabilities = QR_CAPS,
): RenderInput {
  return {
    design: resolveDesign({ ...DEFAULT_DESIGN, ...design }, caps),
    image: null,
    adjust: DEFAULT_ADJUST,
    subject: DEFAULT_SUBJECT,
    format: 'card',
    ...rest,
  };
}

export function loaded(c: Canvas): LoadedImage {
  return {
    source: c as unknown as CanvasImageSource,
    width: c.width,
    height: c.height,
    name: 'test.png',
    mimeType: 'image/png',
    sizeBytes: 1,
  };
}

/** Logo opaco oscuro con un aspa clara: lo peor para el lector, porque ocupa como módulos negros. */
export function testLogo(w = 200, h = 200): LoadedImage {
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0b5d4a';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#f2c230';
  ctx.lineWidth = Math.min(w, h) / 6;
  ctx.beginPath();
  ctx.moveTo(w * 0.2, h * 0.2);
  ctx.lineTo(w * 0.8, h * 0.8);
  ctx.moveTo(w * 0.8, h * 0.2);
  ctx.lineTo(w * 0.2, h * 0.8);
  ctx.stroke();
  return loaded(c);
}

export function render(matrix: CodeMatrix, input: RenderInput, size = 720): CanvasLike {
  const c = newCanvas();
  renderCode(c, matrix, input, { size });
  return c;
}

/* ---------- Lectura y comparación ---------- */

export function pixels(c: CanvasLike): Uint8ClampedArray {
  const ctx = (c as unknown as Canvas).getContext('2d');
  return ctx.getImageData(0, 0, c.width, c.height).data as unknown as Uint8ClampedArray;
}

/** Copia sobre blanco, reducida a `size` px de lado mayor, como llega a un lector. */
export function flatten(c: CanvasLike, size = Math.max(c.width, c.height)): CanvasLike {
  const k = size / Math.max(c.width, c.height);
  const dst = createCanvas(Math.round(c.width * k), Math.round(c.height * k));
  const ctx = dst.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, dst.width, dst.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(c as unknown as Canvas, 0, 0, dst.width, dst.height);
  return dst as unknown as CanvasLike;
}

export function readJsQR(c: CanvasLike): string | null {
  return jsQR(pixels(c), c.width, c.height, { inversionAttempts: 'dontInvert' })?.data ?? null;
}

let zxingReady: Promise<unknown> | null = null;
function loadZXing(): Promise<unknown> {
  zxingReady ??= (async () => {
    const require = await nodeRequire();
    const { readFileSync } = require('node:fs') as { readFileSync(p: string): Uint8Array<ArrayBuffer> };
    const bytes = readFileSync(require.resolve('zxing-wasm/reader/zxing_reader.wasm'));
    const wasmBinary = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    await prepareZXingModule({ overrides: { wasmBinary }, fireImmediately: true });
  })();
  return zxingReady;
}

export async function readZXing(c: CanvasLike): Promise<string | null> {
  await loadZXing();
  const found = await readBarcodes(
    { data: pixels(c), width: c.width, height: c.height, colorSpace: 'srgb' } as ImageData,
    { formats: [], tryInvert: false },
  );
  return found[0]?.text ?? null;
}

/** Fallos de lectura a tamaño completo y a 10/7/5 px por módulo (mismos pasos que src/verify). */
export async function readFailures(
  c: CanvasLike,
  matrix: CodeMatrix,
  quietZone = 4,
  readers: ReadonlyArray<'jsqr' | 'zxing'> = ['jsqr', 'zxing'],
): Promise<string[]> {
  const expected = matrix.payload.kind === 'text' ? matrix.payload.text : '';
  const e = Math.max(matrix.width, matrix.height) + 2 * quietZone;
  const fails: string[] = [];
  for (const size of [Math.max(c.width, c.height), e * 10, e * 7, e * 5]) {
    const flat = flatten(c, size);
    if (readers.includes('jsqr') && readJsQR(flat) !== expected) fails.push(`jsqr@${size}`);
    if (readers.includes('zxing') && (await readZXing(flat)) !== expected) fails.push(`zxing@${size}`);
  }
  return fails;
}

export interface PixelDiff {
  /** Mayor diferencia de un canal (0–255). */
  max: number;
  /** Diferencia media por píxel (0–255). */
  mean: number;
  /** Fracción de píxeles con algún canal por encima de `over`. */
  share: number;
}

/** Compara color premultiplicado y alfa: con alfa casi 0 el color guardado no se ve. */
export function diff(a: CanvasLike, b: CanvasLike, over = 0): PixelDiff {
  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(`tamaños distintos: ${a.width}×${a.height} y ${b.width}×${b.height}`);
  }
  const pa = pixels(a);
  const pb = pixels(b);
  let max = 0;
  let count = 0;
  let sum = 0;
  for (let i = 0; i < pa.length; i += 4) {
    let d = 0;
    const aa = pa[i + 3];
    const ab = pb[i + 3];
    d = Math.abs(aa - ab);
    for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(pa[i + k] * aa - pb[i + k] * ab) / 255);
    max = Math.max(max, d);
    sum += d;
    if (d > over) count++;
  }
  return { max, mean: sum / (pa.length / 4), share: count / (pa.length / 4) };
}

/** Rasteriza un SVG a su tamaño natural. */
export async function rasterSvg(svg: string): Promise<CanvasLike> {
  const img = await loadImage(new TextEncoder().encode(svg));
  const c = createCanvas(img.width, img.height);
  c.getContext('2d').drawImage(img, 0, 0);
  return c as unknown as CanvasLike;
}
