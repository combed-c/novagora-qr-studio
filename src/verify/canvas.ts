// Lienzos auxiliares de la verificación de escaneo (factoría inyectable).
import type { CanvasFactory, CanvasLike } from '../types';

/** Contexto 2D tal como lo usamos (DOM, OffscreenCanvas o @napi-rs/canvas con cast). */
export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

type HasGetContext = {
  getContext(id: '2d', settings?: CanvasRenderingContext2DSettings): Ctx2D | null;
};

const defaultFactory: CanvasFactory = (width, height) => {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c;
  }
  throw new Error('verify: no hay Canvas disponible; usa setVerifyCanvasFactory()');
};

let factory: CanvasFactory = defaultFactory;
/** Un único lienzo auxiliar que se redimensiona: los tamaños cambian con cada contenido. */
let aux: CanvasLike | null = null;

/**
 * Sustituye la factoría de lienzos auxiliares de verify (p. ej. @napi-rs/canvas en Node).
 * `null` restaura la factoría por defecto (OffscreenCanvas o document.createElement).
 */
export function setVerifyCanvasFactory(next: CanvasFactory | null): void {
  factory = next ?? defaultFactory;
  aux = null;
}

/** Lienzo auxiliar de w×h. Se reutiliza: leer los píxeles antes de volver a pedirlo. */
export function auxCanvas(width: number, height: number): CanvasLike {
  aux ??= factory(width, height);
  if (aux.width !== width) aux.width = width;
  if (aux.height !== height) aux.height = height;
  return aux;
}

export function get2d(canvas: CanvasLike, readFrequently = false): Ctx2D {
  const ctx = (canvas as unknown as HasGetContext).getContext(
    '2d',
    readFrequently ? { willReadFrequently: true } : undefined,
  );
  if (!ctx) throw new Error('verify: getContext("2d") devolvió null');
  return ctx;
}
