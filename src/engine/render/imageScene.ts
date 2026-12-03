// Código sobre imagen: puntos con máscara del sujeto, velo y protección.
import {
  ModuleRole,
  type Box,
  type CodeMatrix,
  type ImageAdjust,
  type LoadedImage,
  type ModuleShape,
  type Paint,
  type ResolvedDesign,
  type SubjectSettings,
} from '../../types';
import { moduleLumaGrid } from '../image';
import { baseDotFraction, clamp, dotSidePx, makeSubjectMask } from '../mask';
import { protectCell } from '../protection';
import { traceContour } from './contour';
import type { Layer } from './layer';
import type { Layout } from './layout';
import type { LogoPlacement } from './logo';
import { shapeArea, traceDot } from './moduleShapes';
import { BLACK, WHITE } from './paint';
import type { Trace } from './path';
import { addEyeColors, eyeTraces } from './patterns';

/** Niveles de cuantización del velo (para agrupar rectángulos en pocos rellenos). */
const VEIL_LEVELS = 16;
/** Solape en px de los cuadrados completos: tapa la costura entre módulos fuera de px enteros. */
const OVERLAP = 0.3;
/** Cerco claro alrededor de la alineación, en módulos. */
const ALIGNMENT_HALO = 0.35;

/** Formas que conservan el punto suelto que necesita la máscara; el resto pasa a cuadrado. */
const DOT_SHAPES: readonly ModuleShape[] = ['square', 'rounded', 'circle', 'diamond'];

export interface ImageSceneInput {
  matrix: CodeMatrix;
  layout: Layout;
  design: ResolvedDesign;
  image: LoadedImage;
  adjust: ImageAdjust;
  subject: SubjectSettings;
  logo: LogoPlacement | null;
  canvasBox: Box;
}

/** Añade las capas y devuelve el riesgo (fracción de puntos de datos con contraste insuficiente). */
export function addImageLayers(layers: Layer[], input: ImageSceneInput): number {
  const { matrix: m, layout, design, image, adjust, subject, logo, canvasBox } = input;
  const { code, mod } = layout;
  const n = m.width;
  const fill = (paint: Paint, trace: Trace, alpha = 1) =>
    layers.push({ kind: 'fill', paint, box: canvasBox, alpha, trace });

  fill(WHITE, (s) => s.rect(0, 0, layout.width, layout.height));
  layers.push({ kind: 'picture', image, adjust, box: code });

  const luma = moduleLumaGrid(image, adjust, n);
  const mask = makeSubjectMask(subject);
  const p = clamp(subject.protection, 0, 100) / 100;
  const allowVeil = adjust.opacity > 0;
  const shape = DOT_SHAPES.includes(design.moduleShape) ? design.moduleShape : 'square';
  const cornerRadius = design.cornerRadius / 100;
  // El modelo de protección razona por área: círculos y rombos se agrandan hasta igualar la del
  // cuadrado (como mucho ×√2, así que el punto máximo sigue dentro de su módulo).
  const areaScale = 1 / Math.sqrt(shapeArea(shape, cornerRadius));

  /** Ternas (centro x, centro y, lado) y cuartetos (x, y, ancho, alto). Índice 0 = claro, 1 = oscuro. */
  const dots: [number[], number[]] = [[], []];
  const full: [number[], number[]] = [[], []];
  const veils: Array<[number[], number[]]> = Array.from({ length: VEIL_LEVELS + 1 }, () => [[], []]);
  let dataDots = 0;
  let risky = 0;

  for (let r = 0; r < n; r++) {
    const y0 = code.y + r * mod;
    for (let c = 0; c < n; c++) {
      const idx = r * n + c;
      const role = m.roles[idx];
      if (role === ModuleRole.Pattern || logo?.cleared[idx]) continue;
      const dark = m.modules[idx] ? 1 : 0;
      const x0 = code.x + c * mod;
      if (role === ModuleRole.Solid) {
        full[dark].push(x0 - OVERLAP / 2, y0 - OVERLAP / 2, mod + OVERLAP, mod + OVERLAP);
        continue;
      }
      let side = dotSidePx(mod, 1);
      if (role === ModuleRole.Data) {
        const inside = mask((c + 0.5) / n, (r + 0.5) / n);
        const base = baseDotFraction(subject.subjectDot, subject.backgroundDot, inside);
        const cell = protectCell(dark === 1, base, luma[idx], p, allowVeil);
        dataDots++;
        if (cell.risky) risky++;
        if (cell.veil > 0.004) {
          const level = Math.min(VEIL_LEVELS, Math.ceil(cell.veil * VEIL_LEVELS));
          veils[level][dark].push(x0, y0, mod, mod);
        }
        side = dotSidePx(mod, cell.frac);
      }
      if (side > 0) dots[dark].push(x0 + mod / 2, y0 + mod / 2, side * areaScale);
    }
  }

  const paints = [WHITE, BLACK] as const;
  const rects = (list: number[]): Trace => (s) => {
    for (let i = 0; i < list.length; i += 4) s.rect(list[i], list[i + 1], list[i + 2], list[i + 3]);
  };
  for (let level = 1; level <= VEIL_LEVELS; level++) {
    for (const d of [1, 0]) {
      const list = veils[level][d];
      if (list.length) fill(paints[d], rects(list), level / VEIL_LEVELS);
    }
  }
  for (const d of [0, 1]) if (full[d].length) fill(paints[d], rects(full[d]));
  for (const d of [0, 1]) {
    const list = dots[d];
    if (!list.length) continue;
    fill(paints[d], (s) => {
      for (let i = 0; i < list.length; i += 3) {
        traceDot(s, shape, list[i], list[i + 1], list[i + 2], cornerRadius);
      }
    });
  }

  // Cercos claros de alineación y ojos (con su separador), y encima las piezas.
  fill(WHITE, (s) => {
    for (const pt of m.patterns) {
      if (pt === logo?.dropped) continue;
      const halo = pt.kind === 'eye' ? 1 : ALIGNMENT_HALO;
      const side = (pt.size + 2 * halo) * mod;
      s.rect(code.x + (pt.x - halo) * mod, code.y + (pt.y - halo) * mod, side, side);
    }
  });
  const eyes = eyeTraces(m, design, code, logo);
  fill(BLACK, (s) => {
    for (const t of eyes.foreground) t(s);
  });
  addEyeColors(layers, eyes, code);

  if (logo && design.logoClear) {
    fill(WHITE, (s) => traceContour(s, { width: n, height: n, on: logo.cleared }, code.x, code.y, mod));
  }
  return dataDots > 0 ? risky / dataDots : 0;
}
