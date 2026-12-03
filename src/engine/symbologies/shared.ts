// Piezas comunes de los adaptadores: validación del dato, caché de resultados y mensajes.
import type {
  CodePattern,
  CodePayload,
  CodeScanResult,
  EncodeOptions,
  EncodeResult,
  ModuleShape,
  SymbologyCapabilities,
  SymbologyId,
  VerifyCode,
} from '../../types';

/** Formas para los tipos de rejilla. */
export const GRID_SHAPES: readonly ModuleShape[] = [
  'square',
  'rounded',
  'circle',
  'diamond',
  'liquid',
  'vertical',
  'horizontal',
];

export interface Roles {
  roles: Uint8Array;
  patterns: readonly CodePattern[];
}

const utf8 = new TextEncoder();

/** Bytes que se codifican: UTF-8 del texto o los bytes en crudo. */
export function payloadBytes(payload: CodePayload): Uint8Array {
  return payload.kind === 'bytes' ? payload.bytes : utf8.encode(payload.text);
}

/** Cadena donde cada carácter es un byte (0–255). */
export function toByteString(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return out;
}

export function fail(reason: 'tooLong' | 'unsupported' | 'library', message: string): EncodeResult {
  return { ok: false, reason, message };
}

/** Mitades sueltas de un emoji: UTF-8 no puede representarlas y el lector devolvería otra cosa. */
const LONE_SURROGATE = /\p{Surrogate}/u;

/** Error común a todos los tipos, o null si el dato es codificable. */
export function checkPayload(
  payload: CodePayload,
  name: string,
  caps: SymbologyCapabilities,
): EncodeResult | null {
  if (payload.kind === 'bytes') {
    if (!caps.binary) {
      return fail('unsupported', `${name} no admite archivos ni datos binarios. Elige otro tipo de código.`);
    }
    return payload.bytes.length > 0
      ? null
      : fail('unsupported', 'No hay datos que codificar. Elige un archivo que no esté vacío.');
  }
  if (payload.text === '') {
    return fail('unsupported', 'No hay nada que codificar. Escribe el contenido del código.');
  }
  return LONE_SURROGATE.test(payload.text)
    ? fail('unsupported', 'El texto tiene un carácter dañado (un emoji incompleto). Bórralo y vuelve a escribirlo.')
    : null;
}

/** Mensaje de «no cabe», con la salida concreta que tiene el usuario. */
export function tooLong(name: string, caps: SymbologyCapabilities, ecc: string | null): EncodeResult {
  const canLower = caps.eccLevels.length > 0 && ecc !== caps.eccLevels[0].id;
  return fail(
    'tooLong',
    canLower
      ? `El contenido no cabe en ${name} con esta corrección de errores. Acórtalo, baja la corrección o elige un tipo con más capacidad.`
      : `El contenido no cabe en ${name}. Acórtalo o elige un tipo con más capacidad.`,
  );
}

/** Nivel pedido si existe en el tipo; si no, el predeterminado. */
export function resolveEcc(caps: SymbologyCapabilities, options: EncodeOptions): string | null {
  return caps.eccLevels.some((level) => level.id === options.ecc) ? options.ecc : caps.defaultEcc;
}

const CACHE_MAX = 32;
const cache = new Map<string, EncodeResult>();

/** Resultado guardado (LRU) o recién calculado. Los fallos de librería no se guardan: se reintentan. */
export async function cached(
  id: SymbologyId,
  ecc: string | null,
  payload: CodePayload,
  make: () => Promise<EncodeResult>,
): Promise<EncodeResult> {
  const data = payload.kind === 'text' ? payload.text : toByteString(payload.bytes);
  const key = `${id}|${ecc}|${payload.kind}|${data}`;
  const result = cache.get(key) ?? (await make());
  cache.delete(key);
  if (result.ok || result.reason !== 'library') cache.set(key, result);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
  return result;
}

const UNVERIFIED: CodeScanResult = { status: 'unknown', decoded: null, method: 'none', minReadablePx: null };

/** El lector se carga solo al verificar. */
export const verify: VerifyCode = async (canvas, matrix, quietZone) => {
  try {
    const { verifyCode } = await import('../../verify/code');
    return await verifyCode(canvas, matrix, quietZone);
  } catch {
    return UNVERIFIED;
  }
};
