// Comprobación real de escaneo (docs/research.md §8, "Lógica del indicador de escaneo").
//
// 1. Se toma una instantánea SÍNCRONA de los píxeles: tamaño completo (sin blur) y
//    reducciones RELATIVAS A LA DENSIDAD del código (SCAN_PX_PER_MODULE px por módulo,
//    contando la quiet zone; suavizado + blur gaussiano 0.7 px hecho a mano). Con tamaños
//    fijos un código de 45 módulos se probaba a ~3 px/módulo y fallaba por densidad aunque
//    la configuración fuese buena (QA-003).
//    Al ser síncrona, la UI puede volver a pintar el canvas mientras se decodifica.
// 2. Se decodifica cada muestra con BarcodeDetector (qr_code) si existe; si no existe,
//    no soporta qr_code o lanza, con jsQR (inversionAttempts 'dontInvert').
// 3. Todas leen el texto exacto → 'ok'; alguna → 'warn'; ninguna → 'bad'.
import type { CanvasLike, ScanResult, VerifyScan } from '../types';
import { QUIET_ZONE, VERIFY_SIZE } from '../types';
import { auxCanvas, get2d } from './canvas';
import {
  decodeWithJsQR,
  getNativeDecoder,
  jsQRSync,
  markNativeBroken,
  type Decoder,
} from './decoders';
import { blurInPlace, flattenOnWhite, type Pixels } from './pixels';

export { setVerifyCanvasFactory } from './canvas';
export { blurInPlace, flattenOnWhite, gaussian3 } from './pixels';
export { resetDecoderCache } from './decoders';

/**
 * Px por módulo (quiet zone incluida) de las reducciones que simulan un móvil a distancia.
 * Para 29 módulos (e = 37): 370 / 259 / 185 px.
 */
export const SCAN_PX_PER_MODULE: readonly number[] = [10, 7, 5];
/** Lado mínimo (px) de una reducción, para códigos muy pequeños (versión 1). */
export const SCAN_MIN_PX = 120;
/** Módulos supuestos si no se indican y jsQR no lee la muestra completa (versión 3, URL corta). */
const FALLBACK_MODULES = 29;
/** Desviación del blur aplicado a las reducciones (equivale a CSS blur(0.7px)). */
export const SCAN_BLUR_PX = 0.7;
/** Por encima de este lado no se lee a tamaño completo: se reduce antes a VERIFY_SIZE. */
const MAX_DIRECT_PX = 1440;

/** Lados (px) de las reducciones para un código de `moduleCount` módulos (sin quiet zone). */
export function scanSizesFor(moduleCount: number): number[] {
  const e = Math.max(1, Math.round(moduleCount)) + 2 * QUIET_ZONE;
  const sizes = SCAN_PX_PER_MODULE.map((p) => Math.max(SCAN_MIN_PX, Math.round(e * p)));
  return [...new Set(sizes)];
}

export interface VerifyOptions {
  /**
   * Módulos por lado (sin quiet zone), p. ej. RenderResult.moduleCount. Si se omite se
   * deduce de la versión que devuelve jsQR al leer la muestra a tamaño completo.
   */
  moduleCount?: number;
}

export interface ScanAttempt {
  /** Lado mayor (px) de la muestra. */
  size: number;
  ok: boolean;
  /** Texto leído (o null). */
  decoded: string | null;
}

export interface DetailedScanResult extends ScanResult {
  attempts: ScanAttempt[];
  /** Milisegundos totales de la comprobación. */
  ms: number;
}

interface Sample {
  size: number;
  px: Pixels;
  /** Resultado de jsQR ya calculado (muestra completa), para no decodificarla dos veces. */
  jsqr?: string[];
}

const now = (): number =>
  typeof performance !== 'undefined' ? performance.now() : Date.now();

function resample(src: CanvasLike, target: number, blur: boolean): Sample {
  const w = src.width;
  const h = src.height;
  const k = target / Math.max(w, h);
  const tw = Math.max(1, Math.round(w * k));
  const th = Math.max(1, Math.round(h * k));
  const aux = auxCanvas(tw, th);
  const ctx = get2d(aux, true);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, tw, th);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src as unknown as CanvasImageSource, 0, 0, tw, th);
  const px = ctx.getImageData(0, 0, tw, th);
  if (blur) blurInPlace(px, SCAN_BLUR_PX);
  return { size: Math.max(tw, th), px };
}

function fullSample(src: CanvasLike): Sample {
  const w = src.width;
  const h = src.height;
  if (Math.max(w, h) > MAX_DIRECT_PX) return resample(src, VERIFY_SIZE, false);
  let px: ImageData;
  try {
    px = get2d(src, true).getImageData(0, 0, w, h);
  } catch {
    // Canvas sin contexto 2D legible (p. ej. WebGL): se copia a un auxiliar.
    return resample(src, Math.max(w, h), false);
  }
  flattenOnWhite(px);
  return { size: Math.max(w, h), px };
}

/** Instantánea síncrona de todas las muestras (tamaño completo primero). */
function takeSamples(src: CanvasLike, moduleCount?: number): Sample[] {
  if (!src.width || !src.height) return [];
  const first = fullSample(src);
  let n = moduleCount;
  if (!n || n <= 0) {
    const read = jsQRSync(first.px);
    first.jsqr = read ? [read.text] : [];
    n = read ? 17 + 4 * read.version : FALLBACK_MODULES;
  }
  const samples = [first];
  for (const s of scanSizesFor(n)) {
    if (s < first.size) samples.push(resample(src, s, true));
  }
  return samples;
}

async function decodeAll(
  samples: Sample[],
  decoder: Decoder,
  expected: string,
): Promise<ScanAttempt[]> {
  const out: ScanAttempt[] = [];
  for (const { size, px, jsqr } of samples) {
    const texts = decoder === decodeWithJsQR && jsqr ? jsqr : await decoder(px);
    const ok = texts.includes(expected);
    out.push({ size, ok, decoded: ok ? expected : (texts[0] ?? null) });
  }
  return out;
}

/** Como verifyScan, pero con el detalle por tamaño y el tiempo empleado (tests y depuración). */
export async function verifyScanDetailed(
  canvas: CanvasLike,
  expectedText: string,
  options: VerifyOptions = {},
): Promise<DetailedScanResult> {
  const t0 = now();
  const none = (): DetailedScanResult => ({
    status: 'bad',
    decoded: null,
    method: 'none',
    minReadablePx: null,
    attempts: [],
    ms: now() - t0,
  });

  let samples: Sample[];
  try {
    samples = takeSamples(canvas, options.moduleCount);
  } catch {
    return none();
  }
  if (samples.length === 0) return none();

  let method: ScanResult['method'] = 'jsqr';
  let attempts: ScanAttempt[] | null = null;
  const native = await getNativeDecoder();
  if (native) {
    try {
      attempts = await decodeAll(samples, native, expectedText);
      method = 'barcode-detector';
    } catch {
      markNativeBroken();
      attempts = null;
    }
  }
  if (!attempts) {
    try {
      attempts = await decodeAll(samples, decodeWithJsQR, expectedText);
      method = 'jsqr';
    } catch {
      return none();
    }
  }

  const okSizes = attempts.filter((a) => a.ok).map((a) => a.size);
  const status: ScanResult['status'] =
    okSizes.length === attempts.length ? 'ok' : okSizes.length > 0 ? 'warn' : 'bad';
  const best = attempts.find((a) => a.ok) ?? attempts.find((a) => a.decoded !== null);
  return {
    status,
    decoded: best?.decoded ?? null,
    method,
    minReadablePx: okSizes.length > 0 ? Math.min(...okSizes) : null,
    attempts,
    ms: now() - t0,
  };
}

/**
 * verifyScan con el número de módulos ya conocido (la UI pasa RenderResult.moduleCount):
 * evita deducirlo con una decodificación previa.
 */
export async function verifyScanForModules(
  canvas: CanvasLike,
  expectedText: string,
  moduleCount: number,
): Promise<ScanResult> {
  const { status, decoded, method, minReadablePx } = await verifyScanDetailed(canvas, expectedText, {
    moduleCount,
  });
  return { status, decoded, method, minReadablePx };
}

/** Firma del contrato: los módulos se deducen de la versión que lee jsQR a tamaño completo. */
export const verifyScan: VerifyScan = async (canvas, expectedText) => {
  const { status, decoded, method, minReadablePx } = await verifyScanDetailed(canvas, expectedText);
  return { status, decoded, method, minReadablePx };
};
