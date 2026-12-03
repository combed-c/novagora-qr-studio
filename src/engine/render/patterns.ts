// Ojos y patrones de alineación: marco de un módulo y centro, cada uno como una pieza.
import type {
  Box,
  CodeMatrix,
  CodePattern,
  EyeCenterShape,
  EyeFrameShape,
  ResolvedDesign,
} from '../../types';
import type { Layer } from './layer';
import type { LogoPlacement } from './logo';
import { normalizeHex } from './paint';
import { diamond, roundRect, type PathSink, type Radii, type Trace } from './path';

interface CenterFit {
  /** Radio de esquina del centro 'square'. */
  square: number;
  /** Radio del centro 'circle'. */
  circle: number;
  /** Centro 'diamond': semidiagonal y cuánto se redondean las puntas (0–0,5). */
  diamond: number;
  blunt: number;
}

/**
 * Proporciones del centro según el marco, en módulos. Los lectores comprueban 1:1:3:1:1 también en
 * diagonal, donde un marco con esquinas es más largo que uno redondo: el centro tiene que acompañar.
 * Valores medidos con 15 QR × 4 tamaños y los dos lectores: zxing los lee todos; jsQR también, salvo
 * el rombo en marcos con esquina (falla en torno a 1 de cada 6: ahí solo lo arreglaría un círculo).
 */
const CENTER_FIT: Record<EyeFrameShape, CenterFit> = {
  square: { square: 0, circle: 1.77, diamond: 2.25, blunt: 0.4 },
  leaf: { square: 0.5, circle: 1.77, diamond: 2.25, blunt: 0.4 },
  rounded: { square: 0, circle: 1.58, diamond: 2.1, blunt: 0.38 },
  circle: { square: 0.8, circle: 1.5, diamond: 1.8, blunt: 0 },
};
/** Radio exterior de las esquinas redondas de la hoja: con 3 zxing pierde algún localizador. */
const LEAF_RADIUS = 2.5;

/** Hoja: esquina interior y su opuesta en punta, las otras dos redondas (simétrica respecto al código). */
function leafRadii(p: CodePattern, m: CodeMatrix, r: number): Radii {
  const right = p.x + p.size / 2 > m.width / 2;
  const bottom = p.y + p.size / 2 > m.height / 2;
  return right !== bottom ? [0, r, 0, r] : [r, 0, r, 0];
}

function frameRadii(shape: EyeFrameShape, p: CodePattern, m: CodeMatrix, side: number, inner: boolean): number | Radii {
  // Radios concéntricos: el interior es un módulo menor, así el grosor del marco es constante.
  const d = inner ? 1 : 0;
  if (shape === 'circle') return side / 2;
  if (shape === 'rounded') return 2 - d;
  if (shape === 'leaf') return leafRadii(p, m, LEAF_RADIUS - d);
  return 0;
}

const scaleRadii = (r: number | Radii, k: number): number | Radii =>
  typeof r === 'number' ? r * k : [r[0] * k, r[1] * k, r[2] * k, r[3] * k];

/** Marco: anillo de un módulo. */
export function traceFrame(s: PathSink, p: CodePattern, m: CodeMatrix, shape: EyeFrameShape, area: Box): void {
  const mod = area.width / m.width;
  const x = area.x + p.x * mod;
  const y = area.y + p.y * mod;
  const side = p.size;
  roundRect(s, x, y, side * mod, side * mod, scaleRadii(frameRadii(shape, p, m, side, false), mod));
  const inner = side - 2;
  roundRect(
    s,
    x + mod,
    y + mod,
    inner * mod,
    inner * mod,
    scaleRadii(frameRadii(shape, p, m, inner, true), mod),
    true,
  );
}

/** Centro: 3×3 en los ojos, 1×1 en la alineación (siempre cuadrado). */
export function traceCenter(
  s: PathSink,
  p: CodePattern,
  m: CodeMatrix,
  shape: EyeCenterShape,
  frame: EyeFrameShape,
  area: Box,
): void {
  const mod = area.width / m.width;
  const side = (p.size - 4) * mod;
  const cx = area.x + (p.x + p.size / 2) * mod;
  const cy = area.y + (p.y + p.size / 2) * mod;
  const fit = CENTER_FIT[frame];
  if (shape === 'diamond') {
    diamond(s, cx, cy, 2 * fit.diamond * mod, fit.blunt);
  } else if (shape === 'circle') {
    const r = fit.circle * mod;
    roundRect(s, cx - r, cy - r, 2 * r, 2 * r, r);
  } else {
    const r = (shape === 'rounded' ? 0.9 : fit.square) * mod;
    roundRect(s, cx - side / 2, cy - side / 2, side, side, r);
  }
}

export interface EyeTraces {
  /** Piezas con el color del primer plano (la alineación, siempre). */
  foreground: Trace[];
  frames: { color: string; traces: Trace[] } | null;
  centers: { color: string; traces: Trace[] } | null;
}

export function eyeTraces(
  m: CodeMatrix,
  design: Pick<ResolvedDesign, 'eyeFrame' | 'eyeCenter' | 'eyeFrameColor' | 'eyeCenterColor'>,
  area: Box,
  logo: LogoPlacement | null,
): EyeTraces {
  const frameColor = normalizeHex(design.eyeFrameColor);
  const centerColor = normalizeHex(design.eyeCenterColor);
  const out: EyeTraces = {
    foreground: [],
    frames: frameColor ? { color: frameColor, traces: [] } : null,
    centers: centerColor ? { color: centerColor, traces: [] } : null,
  };
  for (const p of m.patterns) {
    if (p === logo?.dropped) continue;
    const eye = p.kind === 'eye';
    const frame: EyeFrameShape = eye ? design.eyeFrame : 'square';
    const center: EyeCenterShape = eye ? design.eyeCenter : 'square';
    ((eye && out.frames?.traces) || out.foreground).push((s) => traceFrame(s, p, m, frame, area));
    ((eye && out.centers?.traces) || out.foreground).push((s) => traceCenter(s, p, m, center, frame, area));
  }
  return out;
}

export function addEyeColors(layers: Layer[], eyes: EyeTraces, area: Box): void {
  for (const group of [eyes.frames, eyes.centers]) {
    if (!group || group.traces.length === 0) continue;
    layers.push({
      kind: 'fill',
      paint: { kind: 'solid', color: group.color },
      box: area,
      alpha: 1,
      trace: (s) => {
        for (const t of group.traces) t(s);
      },
    });
  }
}
