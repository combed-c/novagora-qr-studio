/**
 * Combinación pura de las dos señales de lectura:
 *   - estimación inmediata a partir de CodeRenderResult.risk (solo con imagen);
 *   - comprobación real con el lector.
 *
 * Regla: manda la comprobación real. La estimación solo puede rebajar 'ok' a 'warn': mide si
 * el promedio de cada celda cae del lado correcto, que es lo que ve una cámara desenfocada, y
 * los lectores sobre un render limpio son más optimistas (QA-001). 'bad' bloquea la descarga,
 * así que exige siempre un fallo de lectura real.
 */
import type { CodePayload, CodeScanStatus, SymbologyId } from '../types';

/** Fracción de puntos de datos con contraste insuficiente a partir de la cual se avisa. */
const RISK_OK = 0.03;

export function estimateStatus(risk: number): 'ok' | 'warn' {
  return risk > RISK_OK ? 'warn' : 'ok';
}

export function combineScanStatus(estimate: 'ok' | 'warn', check: CodeScanStatus): CodeScanStatus {
  return check === 'ok' ? estimate : check;
}

/**
 * A qué pertenece una comprobación: si cambia algo de esto, la anterior se descarta (QA-012).
 * Los sliders no lo cambian: durante un arrastre se conserva el último estado (QA-002).
 */
export interface CheckContext {
  symbology: SymbologyId;
  payload: CodePayload;
  /** Por identidad. */
  image: unknown;
  logo: unknown;
}

function samePayload(a: CodePayload, b: CodePayload): boolean {
  if (a.kind === 'text') return b.kind === 'text' && a.text === b.text;
  return b.kind === 'bytes' && a.bytes.length === b.bytes.length && a.bytes.every((v, i) => v === b.bytes[i]);
}

/** ¿Se puede conservar en pantalla una comprobación hecha con `prev` mientras se comprueba `next`? */
export function sameCheckContext(prev: CheckContext | null, next: CheckContext): boolean {
  return (
    prev !== null &&
    prev.symbology === next.symbology &&
    prev.image === next.image &&
    prev.logo === next.logo &&
    samePayload(prev.payload, next.payload)
  );
}
