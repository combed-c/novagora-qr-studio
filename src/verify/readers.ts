// Lectores cargados bajo demanda y siempre desde nuestro origen.
import type { ReaderOptions, ReadResult } from 'zxing-wasm/reader';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';
import type { SymbologyId } from '../types';
import { getNativeDecoder, markNativeBroken } from './native';
import type { Pixels } from './pixels';

/** Una lectura. `bytes` es null si el lector no los da (BarcodeDetector). */
export interface Read {
  text: string;
  bytes: Uint8Array | null;
}

/** Lecturas del tipo pedido en una imagen. Si lanza, el lector ha quedado inservible. */
export type Reader = (px: Pixels) => Promise<Read[]>;

type ZxingModule = typeof import('zxing-wasm/reader');

interface ZxingType {
  /** Formato que se busca y que debe devolver el lector. */
  format: 'QRCode' | 'MicroQRCode' | 'RMQRCode' | 'DataMatrix' | 'Aztec' | 'PDF417' | 'MicroPDF417';
  /** Identificador exigido, donde el formato no basta para distinguir la variante. */
  identifier?: ReadResult['symbologyIdentifier'];
}

/** Aztec y Aztec compacto no se pueden distinguir: el lector da el mismo formato y versión. */
const ZXING_TYPES: Record<SymbologyId, ZxingType> = {
  qr: { format: 'QRCode' },
  microqr: { format: 'MicroQRCode' },
  rmqr: { format: 'RMQRCode' },
  datamatrix: { format: 'DataMatrix', identifier: ']d1' },
  dmre: { format: 'DataMatrix', identifier: ']d7' },
  aztec: { format: 'Aztec' },
  'aztec-compact': { format: 'Aztec' },
  pdf417: { format: 'PDF417' },
  micropdf417: { format: 'MicroPDF417' },
};

/**
 * Lector deliberadamente poco indulgente, para no dar por bueno lo que otro no leería:
 *   tryInvert: un código invertido no cuenta (muchos lectores no lo intentan).
 *   tryHarder / tryRotate / tryDownscale: ayudas que nuestras muestras, rectas y ya reducidas,
 *     no necesitan. Sin ellas se leyeron los mismos símbolos en todos los tipos y tamaños.
 *   textMode 'Plain': el texto tal cual, sin la versión «legible» de zxing.
 */
const READ_OPTIONS: ReaderOptions = {
  tryInvert: false,
  tryHarder: false,
  tryRotate: false,
  tryDownscale: false,
  tryDenoise: false,
  textMode: 'Plain',
  maxNumberOfSymbols: 4,
};

/** Espera máxima a que llegue un lector. */
const READER_TIMEOUT_MS = 20_000;

let wasmBytes: ArrayBuffer | null = null;
let zxing: Promise<ZxingModule> | null = null;

async function startZxing(): Promise<ZxingModule> {
  const mod = await import('zxing-wasm/reader');
  await mod.prepareZXingModule({
    overrides: {
      // Sin esto zxing-wasm descarga el .wasm de un CDN.
      locateFile: (path: string, prefix: string) =>
        path.endsWith('.wasm') ? wasmUrl : prefix + path,
      ...(wasmBytes ? { wasmBinary: wasmBytes } : {}),
    },
    // Siempre una instancia nueva: zxing-wasm guarda también las promesas rechazadas.
    equalityFn: () => false,
    fireImmediately: true,
  });
  return mod;
}

async function withTimeout<T>(promise: Promise<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), READER_TIMEOUT_MS);
  });
  try {
    return await Promise.race([promise, timeout]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Carga compartida entre llamadas simultáneas. null si falla o tarda demasiado; no se guarda el
 * fallo: la siguiente llamada vuelve a pedir el módulo y el WASM.
 */
async function loadZxing(): Promise<{ mod: ZxingModule; discard: () => void } | null> {
  const loading = (zxing ??= startZxing());
  const discard = () => {
    if (zxing === loading) zxing = null;
  };
  const mod = await withTimeout(loading);
  if (mod) return { mod, discard };
  discard();
  return null;
}

/** Descarga y prepara el lector zxing. false si no se pudo (se puede reintentar). */
export async function preloadReader(): Promise<boolean> {
  return (await loadZxing()) !== null;
}

/**
 * Usa estos bytes del .wasm en vez de pedirlo por URL (tests en Node). `null` vuelve a la URL.
 * Descarta el lector ya cargado.
 */
export function setZxingWasm(bytes: Uint8Array | null): void {
  wasmBytes = bytes ? new Uint8Array(bytes).buffer : null;
  zxing = null;
}

/** Lector zxing para un tipo de código; null si no se pudo cargar. */
export async function getZxingReader(symbology: SymbologyId): Promise<Reader | null> {
  const loaded = await loadZxing();
  if (!loaded) return null;
  const { mod, discard } = loaded;
  const { format, identifier } = ZXING_TYPES[symbology];
  return async (px) => {
    try {
      const found = await mod.readBarcodes(px as ImageData, { ...READ_OPTIONS, formats: [format] });
      return found.filter(
        (r) =>
          r.isValid && r.format === format && (!identifier || r.symbologyIdentifier === identifier),
      );
    } catch (error) {
      // Un fallo del WASM puede dejar la instancia corrupta: la próxima vez, una nueva.
      discard();
      throw error;
    }
  };
}

/** jsQR (solo QR Model 2); null si no se pudo cargar. */
export async function getJsQRReader(): Promise<Reader | null> {
  const mod = await withTimeout(import('jsqr'));
  if (!mod) return null;
  return async (px) => {
    try {
      const r = mod.default(px.data, px.width, px.height, { inversionAttempts: 'dontInvert' });
      return r ? [{ text: r.data, bytes: Uint8Array.from(r.binaryData) }] : [];
    } catch {
      return []; // jsQR lanza con algunas imágenes: para él, ilegible.
    }
  };
}

/** BarcodeDetector del navegador (solo QR Model 2 y solo texto); null si no existe. */
export async function getNativeReader(): Promise<Reader | null> {
  const decode = await getNativeDecoder();
  if (!decode) return null;
  return async (px) => {
    try {
      return (await decode(px)).map((text) => ({ text, bytes: null }));
    } catch (error) {
      markNativeBroken();
      throw error;
    }
  };
}
