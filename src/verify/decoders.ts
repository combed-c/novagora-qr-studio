// Decodificadores: BarcodeDetector nativo (si existe y soporta qr_code) y jsQR como alternativa.
import jsQR from 'jsqr';
import type { Pixels } from './pixels';

/** Devuelve los textos leídos en la imagen (vacío si no lee nada). Puede lanzar. */
export type Decoder = (px: Pixels) => Promise<string[]>;

interface DetectedBarcodeLike {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<DetectedBarcodeLike[]>;
}
interface BarcodeDetectorCtor {
  new (options: { formats: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

/** jsQR síncrono: texto leído y versión QR (null si no lee nada). */
export function jsQRSync(px: Pixels): { text: string; version: number } | null {
  const res = jsQR(px.data, px.width, px.height, { inversionAttempts: 'dontInvert' });
  return res ? { text: res.data, version: res.version } : null;
}

export const decodeWithJsQR: Decoder = (px) => {
  const res = jsQRSync(px);
  return Promise.resolve(res ? [res.text] : []);
};

let cachedCtor: unknown = undefined;
let cachedDetector: Promise<Decoder | null> | null = null;
/** Constructor que ya lanzó alguna vez: no se vuelve a intentar con él. */
let brokenCtor: unknown = undefined;

async function createNativeDecoder(Ctor: BarcodeDetectorCtor): Promise<Decoder | null> {
  try {
    if (typeof Ctor.getSupportedFormats === 'function') {
      const formats = await Ctor.getSupportedFormats();
      if (!formats.includes('qr_code')) return null;
    }
    const detector = new Ctor({ formats: ['qr_code'] });
    return async (px) => {
      const found = await detector.detect(px as unknown as ImageData);
      return found.map((b) => b.rawValue);
    };
  } catch {
    return null;
  }
}

/** BarcodeDetector si el entorno lo ofrece con qr_code; null si no. Cacheado por constructor. */
export function getNativeDecoder(): Promise<Decoder | null> {
  const Ctor = (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector;
  if (typeof Ctor !== 'function' || Ctor === brokenCtor) return Promise.resolve(null);
  if (Ctor !== cachedCtor || !cachedDetector) {
    cachedCtor = Ctor;
    cachedDetector = createNativeDecoder(Ctor as BarcodeDetectorCtor);
  }
  return cachedDetector;
}

/** Marca el BarcodeDetector actual como inservible (lanzó al decodificar). */
export function markNativeBroken(): void {
  brokenCtor = (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector;
  cachedDetector = null;
  cachedCtor = undefined;
}

/** Solo para tests: olvida la caché y los fallos registrados. */
export function resetDecoderCache(): void {
  cachedCtor = undefined;
  cachedDetector = null;
  brokenCtor = undefined;
}
