// Piezas comunes a los tipos de contenido. Todo puro: ni reloj, ni azar, ni red.
import type { FieldErrors, FieldValues } from '../types';

const utf8 = new TextEncoder();

export const byteLength = (s: string): number => utf8.encode(s).length;

/**
 * Valor de un campo tal cual. Solo sustituye los sustitutos UTF-16 sueltos (medio emoji cortado
 * al pegar): no existen en UTF-8 y harían fallar a encodeURIComponent.
 */
export const raw = (values: FieldValues, name: string): string =>
  (values[name] ?? '').replace(/\p{Surrogate}/gu, '\uFFFD');

/** Campo de una línea: sin espacios en los extremos ni saltos pegados por accidente. */
export const line = (values: FieldValues, name: string): string =>
  raw(values, name).replace(/\s*[\r\n\v\f\u0085\u2028\u2029]+\s*/g, ' ').trim();

/** Campo de varias líneas: saltos unificados a \n y extremos recortados. */
export const block = (values: FieldValues, name: string): string =>
  raw(values, name).replace(/\r\n?/g, '\n').trim();

export const checked = (values: FieldValues, name: string): boolean => values[name] === 'true';

/** Errores de un solo campo; sin mensaje, ninguno. */
export const errorIn = (name: string, message: string | null): FieldErrors =>
  message ? { [name]: message } : {};

/**
 * Valor de texto de vCard 3.0 (RFC 2426 §4) e iCalendar (RFC 5545 §3.3.11). Cuenta como salto
 * cualquier separador de línea, para que un valor pegado no pueda abrir otro campo.
 */
export const escapeVText = (s: string): string =>
  s.replace(/[\\;,]/g, '\\$&').replace(/\r\n?|[\n\v\f\u0085\u2028\u2029]/g, '\\n');

/* ---------- Teléfonos ---------- */

export type PhoneResult =
  | { ok: true; number: string; international: boolean }
  | { ok: false; error: string };

// Espacios, puntos, guiones, paréntesis y las marcas invisibles que arrastran las agendas al copiar.
const PHONE_NOISE = /[\s().\-\u2010-\u2015\u200B-\u200F\u202A-\u202E\u2060-\u2069]/g;

/** Deja solo cifras y, si lo hay, el + inicial («00» equivale a +). */
export function parsePhone(input: string): PhoneResult {
  if (/^\s*(?:\+|00).*\(\s*0\s*\)/.test(input)) {
    return { ok: false, error: 'Quita el «(0)»: escribe el número como se marca desde otro país.' };
  }
  const number = input.replace(PHONE_NOISE, '').replace(/^00/, '+');
  const international = number.startsWith('+');
  const digits = international ? number.slice(1) : number;
  if (!/^\d+$/.test(digits)) {
    return { ok: false, error: 'Escribe un solo número, con cifras y, si quieres, un + delante.' };
  }
  if (international && digits.startsWith('0')) {
    return { ok: false, error: 'Después del + va el prefijo del país, que no empieza por 0 (España es +34).' };
  }
  if (digits.length > 15) {
    return { ok: false, error: 'Sobran cifras: un teléfono tiene 15 como máximo.' };
  }
  if (digits.length < (international ? 7 : 3)) {
    return { ok: false, error: 'Faltan cifras. Comprueba que has escrito el número entero.' };
  }
  return { ok: true, number, international };
}

/** Número limpio de un campo ya validado ('' si está vacío). */
export function phoneOf(values: FieldValues, name: string): string {
  const p = parsePhone(raw(values, name));
  return p.ok ? p.number : '';
}

/* ---------- Correo ---------- */

const EMAIL_RE = /^[^\s@,;:<>()[\]\\"]+@[^\s@,;:<>()[\]\\"/]+\.[^\s@,;:<>()[\]\\"/.]{2,}$/;

export const isEmail = (s: string): boolean => EMAIL_RE.test(s) && !s.includes('..');

/* ---------- Enlaces ---------- */

const SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;
/** `host:puerto` no es un esquema; `tel:112` sí, aunque se le parezca. */
const HOST_PORT_RE = /^(?!(?:tel|sms|smsto):)[^\s:/]+:\d+(?:[/?#]|$)/i;
const LOCAL_PATH_RE = /^(?:[a-z]:[\\/]|file:|blob:|\\\\|~?\/(?!\/))/i;

/** Ejecutan código o abren partes del sistema en vez de una página. */
const UNSAFE_SCHEME_RE =
  /^(?:javascript|vbscript|data|about|view-source|intent|android-app|search-ms|shell|ms-[a-z-]+):/i;

const hasScheme = (s: string): boolean => SCHEME_RE.test(s) && !HOST_PORT_RE.test(s);

function isParsable(url: string): boolean {
  try {
    return Boolean(new URL(url));
  } catch {
    return false;
  }
}

/**
 * Como normalizeContent del motor (copiada para no arrastrar el generador de QR): trim y
 * https:// si falta el esquema. Además entiende «//dominio» y no confunde `tel:112` con host:puerto.
 */
export function normalizeUrl(input: string): string {
  const t = input.trim();
  if (hasScheme(t)) return t;
  return t.startsWith('//') ? `https:${t}` : `https://${t}`;
}

/** Mensaje de error de un enlace no vacío, o null si sirve. `webOnly` exige http(s). */
export function urlError(input: string, webOnly: boolean): string | null {
  const t = input.trim();
  if (LOCAL_PATH_RE.test(t)) {
    return 'Esa ruta solo existe en tu equipo. Sube el archivo a internet y pega aquí su enlace.';
  }
  if (/\s/.test(t)) {
    return 'El enlace tiene espacios. Quítalos o cópialo otra vez desde la barra del navegador.';
  }
  if (UNSAFE_SCHEME_RE.test(t)) {
    return 'Los móviles no abren ese tipo de enlace. Usa uno que empiece por https://.';
  }
  const url = normalizeUrl(t);
  if (!/^https?:/i.test(url)) {
    return webOnly ? 'Usa un enlace web que empiece por https://.' : null;
  }
  if (/^https?:\/*https?(?::|\/\/)/i.test(url)) {
    return 'El principio del enlace está repetido o mal escrito. Deja un solo https://.';
  }
  const host = /^https?:\/\/(?:[^/?#]*@)?([^/?#]+)/i.exec(url)?.[1];
  if (!host || !isParsable(url)) {
    return 'Este enlace no es válido. Debe parecerse a https://tudominio.com/pagina.';
  }
  // Sin esquema, «hola» es casi seguro un despiste; «http://intranet» es deliberado.
  const name = host.replace(/:\d*$/, '');
  if (!hasScheme(t) && !/.\.[^.]+\.?$/.test(name) && name.toLowerCase() !== 'localhost') {
    return 'Falta la terminación del dominio, por ejemplo .com o .es.';
  }
  return null;
}
