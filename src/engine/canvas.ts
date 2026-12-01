// Lienzos auxiliares del motor: factoría inyectable, contexto 2D y codificación PNG.
import type { CanvasFactory, CanvasLike } from '../types';

/** Contexto 2D tal como lo usa el motor (DOM, OffscreenCanvas o @napi-rs/canvas con cast). */
export type Ctx2D = CanvasRenderingContext2D;

/** Mensaje para el usuario si el navegador no da un contexto 2D. */
export const MSG_NO_CONTEXT =
  'Tu navegador no ha podido preparar la imagen. Recarga la página o prueba con otro navegador.';

const defaultFactory: CanvasFactory = (width, height) => {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c;
  }
  throw new Error('engine: no hay Canvas disponible; usa setCanvasFactory()');
};

let factory: CanvasFactory = defaultFactory;

/** Sustituye la factoría de lienzos auxiliares (tests en Node con @napi-rs/canvas). */
export function setFactory(next: CanvasFactory): void {
  factory = next;
}

/** Crea un lienzo auxiliar con la factoría actual. */
export function createCanvas(width: number, height: number): CanvasLike {
  const c = factory(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
  return c;
}

/** Contexto 2D de un lienzo; `willRead` pide un backing optimizado para getImageData. */
export function ctx2d(canvas: CanvasLike, willRead = false): Ctx2D {
  const getContext = (canvas as unknown as {
    getContext(id: '2d', opts?: CanvasRenderingContext2DSettings): Ctx2D | null;
  }).getContext.bind(canvas);
  const ctx = willRead ? getContext('2d', { willReadFrequently: true }) : getContext('2d');
  if (!ctx) throw new Error(MSG_NO_CONTEXT);
  return ctx;
}

type BlobCapable = {
  convertToBlob?: (opts?: { type?: string }) => Promise<Blob>;
  toBlob?: (cb: (b: Blob | null) => void, type?: string) => void;
  encode?: (format: 'png') => Promise<Uint8Array> | Uint8Array;
  toBuffer?: (mime: 'image/png') => Uint8Array;
};

/**
 * Codifica un lienzo a PNG. Soporta OffscreenCanvas.convertToBlob, HTMLCanvasElement.toBlob
 * y, en Node, @napi-rs/canvas (encode('png') / toBuffer('image/png')).
 */
export async function canvasToPngBlob(canvas: CanvasLike): Promise<Blob> {
  const c = canvas as unknown as BlobCapable;
  if (typeof c.convertToBlob === 'function') {
    try {
      return await c.convertToBlob({ type: 'image/png' });
    } catch {
      /* algunas implementaciones (napi) lo exponen pero fallan: seguimos probando */
    }
  }
  if (typeof c.toBlob === 'function' && typeof document !== 'undefined') {
    const blob = await new Promise<Blob | null>((resolve) => c.toBlob!(resolve, 'image/png'));
    if (blob) return blob;
  }
  let bytes: Uint8Array | null = null;
  if (typeof c.encode === 'function') bytes = await c.encode('png');
  else if (typeof c.toBuffer === 'function') bytes = c.toBuffer('image/png');
  if (bytes) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return new Blob([copy.buffer], { type: 'image/png' });
  }
  throw new Error('No se ha podido generar el PNG en este navegador.');
}
