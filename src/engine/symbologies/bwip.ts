// Carga diferida de bwip-js y matriz de módulos en crudo.
import type { RawOptions } from 'bwip-js/browser';

type Bwip = typeof import('bwip-js/browser');

let loading: Promise<Bwip> | null = null;

/**
 * Hay que usar `raw` del export por defecto: el `raw` con nombre de esta compilación dibuja en un
 * canvas. La variante /browser también funciona en Node, así que los tests usan el mismo código.
 */
export function loadBwip(): Promise<Bwip> {
  loading ??= import('bwip-js/browser').then(
    (module) => module.default,
    (error: unknown) => {
      loading = null; // sin red: el siguiente intento vuelve a probar
      throw error;
    },
  );
  return loading;
}

export interface RawMatrix {
  width: number;
  height: number;
  /** 1 = oscuro, por filas. */
  modules: Uint8Array;
}

/** Opciones de BWIPP propias de cada tipo (bwip-js no las declara). */
export type BwipOptions = Record<string, string | number | boolean>;

/** El dato no cabe en el tamaño pedido. Cualquier otro error se propaga. */
const NO_FIT = /NoValidSymbol|TooLong|TooLarge|TooMuchData|insufficientCapacity/i;

/** Matriz del símbolo, o null si el dato no cabe. `text` es una cadena de bytes. */
export function rawMatrix(bwip: Bwip, bcid: string, text: string, options: BwipOptions): RawMatrix | null {
  try {
    const rawOptions: RawOptions = { bcid, text, binarytext: true, ...options };
    const [symbol] = bwip.raw(rawOptions);
    if (!symbol || !('pixs' in symbol)) throw new Error('bwip-js no ha devuelto una matriz');
    const { pixx: width, pixy: height, pixs } = symbol;
    // PDF417 y MicroPDF417 traen cada fila una sola vez, aunque `height` cuente su altura real.
    const repeat = (width * height) / pixs.length;
    const modules = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      const row = Math.floor(y / repeat) * width;
      modules.set(pixs.slice(row, row + width), y * width);
    }
    return { width, height, modules };
  } catch (error) {
    if (NO_FIT.test(String(error))) return null;
    throw error;
  }
}

/** Declara el texto como UTF-8 con ECI 26. En este modo `^` es un carácter de control y va duplicado. */
export function withUtf8Eci(bytes: string): { text: string; options: BwipOptions } {
  return { text: `^ECI000026${bytes.replaceAll('^', '^^')}`, options: { parsefnc: true } };
}
