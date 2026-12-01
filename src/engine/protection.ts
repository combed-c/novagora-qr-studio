/**
 * Protección de escaneo y estimación de riesgo.
 *
 * MODELO DE LUMINANCIA EFECTIVA DE UNA CELDA (módulo)
 * ---------------------------------------------------
 * Notación (todo en 0–1):
 *   L     luma de la imagen bajo la celda (imagen filtrada con su opacidad sobre blanco).
 *   Ld    luma del color del punto: 0 (módulo oscuro, negro) o 1 (módulo claro, blanco).
 *   f     tamaño del punto como fracción de DOT_MAX_FRACTION (lado = DOT_MAX·f·módulo).
 *   v     "velo": opacidad de un cuadrado del color Ld que cubre la celda bajo el punto.
 *   L'    = L·(1−v) + Ld·v   (fondo de la celda tras el velo).
 *
 * Un lector ve la celda a dos escalas: cerca del centro (ventana de lado DOT_MAX·módulo,
 * lo que muestrea un lector a buena resolución) y la celda entera promediada (lo que queda
 * cuando el código se ve pequeño o desenfocado). El punto cubre r = f² de la ventana y
 * A = f²·DOT_MAX² de la celda. La luma efectiva mezcla ambas al 50 %:
 *
 *   Le = k·Ld + (1 − k)·L'      con  k = f² · K,   K = ½ + ½·DOT_MAX²  (= 0.625)
 *
 * "Desacuerdo" = lo lejos que está el fondo del color del módulo: |L' − Ld|.
 *
 * REGLA DE PROTECCIÓN (p = protection/100)
 * ----------------------------------------
 * 1. Velo (solo con imagen, solo si p > ½): con g = clamp((p − ½)/½, 0, 1), el promedio de
 *    la celda completa debe quedar del lado correcto con un límite Bc = 1 − 0.35·g:
 *      oscuro: A·0 + (1−A)·L' ≤ Bc        claro: A + (1−A)·L' ≥ 1 − Bc
 *    (con A del punto de tamaño máximo). v es el mínimo que lo cumple. Con p ≤ 50 % no hay velo.
 * 2. Tamaño mínimo absoluto: f ≥ 0.3·p (los puntos no desaparecen con protección).
 * 3. Contraste mínimo: la luma efectiva debe quedar del lado correcto con un límite
 *      B(p) = 1 − 0.7·p          oscuro: Le ≤ B        claro: Le ≥ 1 − B
 *    ⇒ k ≥ 1 − B/L' (oscuro)  ó  k ≥ (1 − B − L')/(1 − L') (claro)  ⇒  f ≥ √(k/K).
 *    El mínimo crece con p y con el desacuerdo; los módulos "a favor" (oscuro sobre
 *    oscuro, claro sobre claro) ya cumplen y no crecen.
 * f final = min(1, max(f_base, f_abs, f_contraste)).
 *
 * RIESGO
 * ------
 * Un punto de datos es "de riesgo" si su luma efectiva final queda del lado equivocado más
 * allá de RISK_LIMIT (oscuro: Le > 0.68; claro: Le < 0.32), es decir contraste efectivo
 * < ~0.32 frente al umbral medio. risk = puntos de riesgo / puntos de datos.
 */
import { DOT_MAX_FRACTION } from '../types';
import { clamp } from './mask';

/** Peso de la ventana central frente a la celda completa. */
export const WINDOW_WEIGHT = 0.5;
/** k por unidad de f²: K = λ + (1−λ)·DOT_MAX². */
export const K_MAX = WINDOW_WEIGHT + (1 - WINDOW_WEIGHT) * DOT_MAX_FRACTION * DOT_MAX_FRACTION;
/** Pendiente del límite de contraste: B(p) = 1 − CONTRAST_SLOPE·p. */
export const CONTRAST_SLOPE = 0.7;
/** Tamaño mínimo absoluto por unidad de protección (fracción de DOT_MAX). */
export const MIN_SIZE_SLOPE = 0.3;
/** Fuerza máxima del límite de promedio de celda para el velo. */
export const VEIL_SLOPE = 0.35;
/** Umbral de riesgo sobre la luma efectiva (lado equivocado). */
export const RISK_LIMIT = 0.68;

/** Luma efectiva de la celda. */
export function effectiveLuma(isDark: boolean, frac: number, bg: number): number {
  const k = frac * frac * K_MAX;
  const ld = isDark ? 0 : 1;
  return k * ld + (1 - k) * bg;
}

/** ¿La luma efectiva está del lado equivocado más allá del límite de riesgo? */
export function isRisky(isDark: boolean, effLuma: number): boolean {
  return isDark ? effLuma > RISK_LIMIT : effLuma < 1 - RISK_LIMIT;
}

/** Velo necesario (0–1) para que el promedio de la celda quede del lado correcto. */
export function veilFor(isDark: boolean, bg: number, p: number): number {
  const g = clamp((p - 0.5) / 0.5, 0, 1);
  if (g <= 0) return 0;
  const bound = 1 - VEIL_SLOPE * g;
  const area = DOT_MAX_FRACTION * DOT_MAX_FRACTION; // punto máximo
  if (isDark) {
    // (1−A)·L' ≤ bound, L' = L(1−v)
    const maxBg = bound / (1 - area);
    if (bg <= maxBg) return 0;
    return clamp(1 - maxBg / bg, 0, 1);
  }
  // A + (1−A)·L' ≥ 1 − bound, L' = L + (1−L)v
  const minBg = (1 - bound - area) / (1 - area);
  if (bg >= minBg) return 0;
  return clamp((minBg - bg) / (1 - bg), 0, 1);
}

/** Fracción mínima de tamaño para el contraste exigido con protección p sobre fondo bg (tras velo). */
export function minContrastFraction(isDark: boolean, bg: number, p: number): number {
  if (p <= 0) return 0;
  const bound = 1 - CONTRAST_SLOPE * clamp(p, 0, 1);
  let k: number;
  if (isDark) {
    if (bg <= bound) return 0;
    k = 1 - bound / bg;
  } else {
    const lo = 1 - bound;
    if (bg >= lo) return 0;
    k = (lo - bg) / (1 - bg);
  }
  return Math.min(1, Math.sqrt(Math.max(0, k) / K_MAX));
}

export interface CellResult {
  /** Fracción final de tamaño (0–1 de DOT_MAX_FRACTION). */
  frac: number;
  /** Opacidad del velo (0–1) del color del módulo bajo la celda. */
  veil: number;
  /** Luma efectiva final. */
  effLuma: number;
  risky: boolean;
}

/**
 * Aplica la protección a un punto de datos.
 * @param baseFrac tamaño pedido por la máscara (0–1)
 * @param bg luma de la imagen bajo la celda (0–1)
 * @param p protección 0–1
 * @param allowVeil false sin imagen (no hay nada que atenuar)
 */
export function protectCell(
  isDark: boolean,
  baseFrac: number,
  bg: number,
  p: number,
  allowVeil: boolean,
): CellResult {
  const veil = allowVeil ? veilFor(isDark, bg, p) : 0;
  const bg2 = isDark ? bg * (1 - veil) : bg + (1 - bg) * veil;
  const frac = Math.min(
    1,
    Math.max(baseFrac, MIN_SIZE_SLOPE * p, minContrastFraction(isDark, bg2, p)),
  );
  const effLuma = effectiveLuma(isDark, frac, bg2);
  return { frac, veil, effLuma, risky: isRisky(isDark, effLuma) };
}
