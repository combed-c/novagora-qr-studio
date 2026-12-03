// Lee el código renderizado y lo compara con el dato exacto.
import type {
  CanvasLike,
  CodeMatrix,
  CodePayload,
  CodeScanResult,
  SymbologyId,
  VerifyCode,
} from '../types';
import { VERIFY_SIZE } from '../types';
import type { Pixels } from './pixels';
import { getJsQRReader, getNativeReader, getZxingReader, type Read, type Reader } from './readers';
import { resample, SCAN_PX_PER_MODULE, type Sample } from './samples';

export { setVerifyCanvasFactory } from './canvas';
export { suggestFixes } from './fixes';
export { resetDecoderCache } from './native';
export { preloadReader, setZxingWasm } from './readers';

/** Un lienzo mayor se lee reducido a este lado (o a 10 px por módulo, si es más). */
const MAX_FULL_PX = 1440;

/** Tipos que leen jsQR y BarcodeDetector; en el resto solo se usa zxing. */
const QUICK_READ: ReadonlySet<SymbologyId> = new Set(['qr']);

const unknown = (): CodeScanResult => ({
  status: 'unknown',
  decoded: null,
  method: 'none',
  minReadablePx: null,
});

/** Lado mayor en módulos, quiet zone incluida. */
const modulesAcross = (matrix: CodeMatrix, quietZone: number): number =>
  Math.max(matrix.width, matrix.height) + 2 * quietZone;

/** Px por módulo del archivo a 1× (ver getCodeSize). */
const EXPORT_PX_PER_MODULE = 18;

/** Lado al que se lee la muestra nítida de un lienzo de `side` px. */
const fullSize = (side: number, modules: number): number =>
  Math.min(side, Math.max(MAX_FULL_PX, SCAN_PX_PER_MODULE[0] * modules));

/**
 * Lado mayor (px) del render que se pasa a verifyCode: el del archivo a 1×, hasta el tope de lectura.
 * Con poco contraste un lector puede acertar a un tamaño y fallar a otro: hay que probar el que se descarga.
 * `quietZone` es la EFECTIVA (en Stamp, mínimo 4).
 */
export function getVerifySize(matrix: CodeMatrix, quietZone: number): number {
  const modules = modulesAcross(matrix, quietZone);
  const px = Math.round(Math.max(VERIFY_SIZE, modules * EXPORT_PX_PER_MODULE) / modules);
  return fullSize(px * modules, modules);
}

/**
 * Instantánea SÍNCRONA: a tamaño completo, nítida, y a 10/7/5 px por módulo con desenfoque.
 * Nunca se amplía: lo que no quepa se prueba desenfocado al tamaño disponible.
 */
function takeSamples(src: CanvasLike, modules: number): Sample[] {
  const side = Math.max(src.width, src.height);
  const full = fullSize(side, modules);
  const reduced = new Set(SCAN_PX_PER_MODULE.map((p) => Math.min(full, Math.round(p * modules))));
  return [resample(src, full, false), ...[...reduced].map((size) => resample(src, size, true))];
}

/** Claro sobre oscuro: los módulos oscuros son, de media, más claros que los claros. */
function isInverted(px: Pixels, matrix: CodeMatrix, quietZone: number): boolean {
  const sum = [0, 0];
  const count = [0, 0];
  for (let row = 0; row < matrix.height; row++) {
    const y = Math.floor(((row + quietZone + 0.5) * px.height) / (matrix.height + 2 * quietZone));
    for (let col = 0; col < matrix.width; col++) {
      const x = Math.floor(((col + quietZone + 0.5) * px.width) / (matrix.width + 2 * quietZone));
      const i = (y * px.width + x) * 4;
      const dark = matrix.modules[row * matrix.width + col];
      sum[dark] += 0.299 * px.data[i] + 0.587 * px.data[i + 1] + 0.114 * px.data[i + 2];
      count[dark]++;
    }
  }
  return sum[1] / count[1] > sum[0] / count[0];
}

function matches(read: Read, payload: CodePayload): boolean {
  if (payload.kind === 'text') return read.text === payload.text;
  const { bytes } = payload;
  return read.bytes?.length === bytes.length && read.bytes.every((b, i) => b === bytes[i]);
}

/** Pasa todas las muestras por un lector. null si el lector no está o se rompe. */
async function readAll(
  getReader: () => Promise<Reader | null>,
  method: CodeScanResult['method'],
  samples: readonly Sample[],
  payload: CodePayload,
): Promise<CodeScanResult | null> {
  try {
    const reader = await getReader();
    if (!reader) return null;
    const okSizes: number[] = [];
    let wrongText: string | null = null;
    for (const { px, size } of samples) {
      const reads = await reader(px);
      if (reads.some((r) => matches(r, payload))) okSizes.push(size);
      else wrongText ??= reads[0]?.text ?? null;
    }
    const readable = okSizes.length > 0;
    return {
      status: okSizes.length === samples.length ? 'ok' : readable ? 'warn' : 'bad',
      decoded: payload.kind === 'bytes' ? null : readable ? payload.text : wrongText,
      method,
      minReadablePx: readable ? Math.min(...okSizes) : null,
    };
  } catch {
    return null;
  }
}

async function verify(
  canvas: CanvasLike,
  matrix: CodeMatrix,
  quietZone: number,
): Promise<CodeScanResult> {
  if (!canvas.width || !canvas.height) return unknown();
  const samples = takeSamples(canvas, modulesAcross(matrix, quietZone));
  const { payload, symbology } = matrix;

  let quick: CodeScanResult | null = null;
  if (QUICK_READ.has(symbology)) {
    // BarcodeDetector no da bytes y, según el sistema, acepta códigos invertidos.
    if (payload.kind === 'text' && !isInverted(samples[0].px, matrix, quietZone)) {
      quick = await readAll(getNativeReader, 'barcode-detector', samples, payload);
    }
    quick ??= await readAll(getJsQRReader, 'jsqr', samples, payload);
    if (quick?.status === 'ok') return quick;
  }

  const zxing = await readAll(() => getZxingReader(symbology), 'zxing', samples, payload);
  if (!quick || !zxing) return quick ?? zxing ?? unknown();
  // Segunda opinión: si no coinciden, 'warn'. Nunca convierte una negativa en 'ok'.
  const best = quick.minReadablePx === null && zxing.minReadablePx !== null ? zxing : quick;
  return { ...best, status: quick.status === zxing.status ? quick.status : 'warn' };
}

export const verifyCode: VerifyCode = async (canvas, matrix, quietZone) => {
  try {
    return await verify(canvas, matrix, quietZone);
  } catch {
    return unknown();
  }
};
