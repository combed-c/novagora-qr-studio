// Contenido → matriz QR (nivel H, modo Byte UTF-8), con caché por texto.
import qrcode from 'qrcode-generator';
import { ECC_LEVEL, type QRMatrix } from '../types';

const encoder = new TextEncoder();

/** qrcode-generator trunca a Latin-1 por defecto: lo sustituimos por UTF-8 real. */
qrcode.stringToBytes = (s: string): number[] => Array.from(encoder.encode(s));

/** Esquema URI (`https:`, `mailto:`, `tel:`, `WIFI:`…), sin confundir `host:puerto`. */
const SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;
const HOST_PORT_RE = /^[^\s:/]+:\d+(?:[/?#]|$)/;

/** trim; vacío → ' '; sin esquema → antepone 'https://'. */
export function normalizeContent(raw: string): string {
  const t = (raw ?? '').trim();
  if (t === '') return ' ';
  if (SCHEME_RE.test(t) && !HOST_PORT_RE.test(t)) return t;
  return `https://${t}`;
}

const MATRIX_CACHE_MAX = 32;
const matrixCache = new Map<string, QRMatrix | null>();

/** Matriz QR nivel H (versión automática). null si el contenido no cabe en la versión 40. */
export function buildMatrix(text: string): QRMatrix | null {
  const hit = matrixCache.get(text);
  if (hit !== undefined) {
    // refresco LRU
    matrixCache.delete(text);
    matrixCache.set(text, hit);
    return hit;
  }
  let result: QRMatrix | null = null;
  try {
    const qr = qrcode(0, ECC_LEVEL);
    qr.addData(text, 'Byte');
    qr.make();
    const size = qr.getModuleCount();
    const bits = new Uint8Array(size * size);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) bits[r * size + c] = qr.isDark(r, c) ? 1 : 0;
    }
    result = {
      size,
      version: (size - 17) / 4,
      text,
      isDark: (row: number, col: number) => bits[row * size + col] === 1,
    };
  } catch {
    result = null; // 'code length overflow' → demasiado largo para nivel H
  }
  matrixCache.set(text, result);
  if (matrixCache.size > MATRIX_CACHE_MAX) {
    const oldest = matrixCache.keys().next().value;
    if (oldest !== undefined) matrixCache.delete(oldest);
  }
  return result;
}

export function clearMatrixCache(): void {
  matrixCache.clear();
}
