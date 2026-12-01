/**
 * Combinación pura de las dos señales de escaneo (research §8):
 *   - estimación inmediata a partir de RenderResult.risk;
 *   - comprobación real con verifyScan (la última que haya terminado).
 *
 * Regla: estado final = peor(estimación, última comprobación real), con ok < warn < bad.
 * La comprobación real puede EMPEORAR la estimación, pero nunca mejorarla.
 * Motivo: la estimación mide si el promedio de cada celda cae del lado correcto del umbral,
 * que es lo que ve una cámara desenfocada o a distancia; jsQR sobre un render limpio con
 * blur de 0,7 px es más optimista que un móvil real (lee puntos de fondo al 100 % aunque
 * la celda, promediada, quede del lado equivocado). Ver QA-001.
 */
import type { ScanStatus } from '../types';

/** Umbrales de research §8 (fracción de puntos de datos con contraste insuficiente). */
export const RISK_OK = 0.03;
export const RISK_WARN = 0.1;
/**
 * Por encima de estos módulos el código es denso: no cambia el estado (la comprobación
 * real ya prueba a tamaños proporcionales), pero la UI aconseja acortar el enlace.
 */
export const MODULES_OK_MAX = 41;

const RANK: Record<ScanStatus, number> = { ok: 0, warn: 1, bad: 2 };

/** El peor de dos estados (ok < warn < bad). */
export function worstStatus(a: ScanStatus, b: ScanStatus): ScanStatus {
  return RANK[a] >= RANK[b] ? a : b;
}

/** Estimación inmediata a partir de la fracción de puntos en riesgo. */
export function estimateStatus(risk: number): ScanStatus {
  if (risk <= RISK_OK) return 'ok';
  if (risk <= RISK_WARN) return 'warn';
  return 'bad';
}

/**
 * Estado que se muestra: peor(estimación, última comprobación real).
 * `check` es null mientras no haya ninguna comprobación terminada. Mientras se
 * recomprueba se sigue usando la última (anti-parpadeo, QA-002).
 */
export function combineScanStatus(estimate: ScanStatus, check: ScanStatus | null): ScanStatus {
  return check ? worstStatus(estimate, check) : estimate;
}

/**
 * Contenido al que pertenece una comprobación real: la imagen (por identidad) y el texto
 * codificado. Si cambia cualquiera de los dos, la comprobación anterior ya no vale y se
 * descarta (QA-012). Los sliders no cambian este contexto, así que durante un arrastre se
 * conserva la última comprobación (anti-parpadeo, QA-002).
 */
export interface CheckContext {
  image: unknown;
  text: string;
}

/** ¿Se puede reutilizar una comprobación hecha con `prev` para el render `next`? */
export function sameCheckContext(prev: CheckContext | null, next: CheckContext): boolean {
  return prev !== null && prev.image === next.image && prev.text === next.text;
}

/**
 * Por qué el estado no es 'ok':
 *   'config' → la estimación ya ve riesgo (protección baja, opacidad alta…);
 *   'size'   → la estimación es buena pero la comprobación no lee a todos los tamaños
 *              (código denso o detalle fino: acortar el enlace o imprimir más grande).
 *   null     → el estado es 'ok'.
 */
export type ScanCause = 'config' | 'size' | null;

export function scanCause(estimate: ScanStatus, check: ScanStatus | null): ScanCause {
  if (estimate !== 'ok') return 'config';
  if (check && check !== 'ok') return 'size';
  return null;
}
