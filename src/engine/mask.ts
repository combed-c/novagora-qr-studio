// Máscara del sujeto e interpolación del tamaño de punto.
import { DOT_MAX_FRACTION, type SubjectSettings } from '../types';

type MaskParams = Pick<SubjectSettings, 'shape' | 'x' | 'y' | 'width' | 'height' | 'feather'>;

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function smoothstep(e0: number, e1: number, x: number): number {
  if (e1 <= e0) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Geometría del sujeto en coordenadas normalizadas del área QR (0–1, sin quiet zone). */
export interface SubjectGeometry {
  cx: number;
  cy: number;
  /** Semiejes. */
  rx: number;
  ry: number;
}

export function subjectGeometry(s: MaskParams): SubjectGeometry {
  return {
    cx: 0.5 + s.x / 100,
    cy: 0.5 + s.y / 100,
    rx: Math.max(1e-6, s.width / 200),
    ry: Math.max(1e-6, s.height / 200),
  };
}

/** Distancia normalizada al centro del sujeto (1 = borde). Elipse: hypot; rect: máx. */
export function subjectDistance(s: MaskParams, u: number, v: number): number {
  const g = subjectGeometry(s);
  const dx = Math.abs(u - g.cx) / g.rx;
  const dy = Math.abs(v - g.cy) / g.ry;
  return s.shape === 'rect' ? Math.max(dx, dy) : Math.hypot(dx, dy);
}

/**
 * Máscara m ∈ [0,1] en (u, v) normalizados al área QR (research §10.7):
 * interior = 1 − feather/100; d ≤ interior → 1; d ≥ 1 → 0; entre medias smoothstep.
 * Forma 'off' → 0.
 */
export function subjectMask(s: MaskParams, u: number, v: number): number {
  return makeSubjectMask(s)(u, v);
}

/** Versión precalculada de subjectMask para evaluar muchos módulos. */
export function makeSubjectMask(s: MaskParams): (u: number, v: number) => number {
  if (s.shape === 'off') return () => 0;
  const g = subjectGeometry(s);
  const inner = 1 - clamp(s.feather, 0, 100) / 100;
  const rect = s.shape === 'rect';
  const irx = 1 / g.rx;
  const iry = 1 / g.ry;
  return (u, v) => {
    const dx = Math.abs(u - g.cx) * irx;
    const dy = Math.abs(v - g.cy) * iry;
    const d = rect ? Math.max(dx, dy) : Math.hypot(dx, dy);
    if (d <= inner) return 1;
    if (d >= 1) return 0;
    return 1 - smoothstep(inner, 1, d);
  };
}

/**
 * ¿(u, v) está dentro del contorno del sujeto? `margin` amplía el contorno en unidades
 * normalizadas del área QR (p. ej. 8px / qrRect.size para la tolerancia de arrastre).
 */
export function isInsideSubject(s: MaskParams, u: number, v: number, margin = 0): boolean {
  if (s.shape === 'off') return false;
  const g = subjectGeometry(s);
  const dx = Math.abs(u - g.cx) / (g.rx + margin);
  const dy = Math.abs(v - g.cy) / (g.ry + margin);
  return (s.shape === 'rect' ? Math.max(dx, dy) : Math.hypot(dx, dy)) <= 1;
}

/**
 * Tamaño base del punto como fracción 0–1 de DOT_MAX_FRACTION:
 * lerp(backgroundDot, subjectDot, m) / 100.
 */
export function baseDotFraction(subjectDot: number, backgroundDot: number, m: number): number {
  return clamp(lerp(backgroundDot, subjectDot, m) / 100, 0, 1);
}

/** Lado del punto en px: DOT_MAX_FRACTION · módulo · fracción. */
export function dotSidePx(modulePx: number, fraction: number): number {
  return DOT_MAX_FRACTION * modulePx * clamp(fraction, 0, 1);
}
