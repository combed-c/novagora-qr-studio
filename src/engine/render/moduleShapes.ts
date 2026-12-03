// Trazado de los módulos estilizables (Data y Format) según la forma elegida.
import type { Box, ModuleShape } from '../../types';
import { traceContour, type Cells } from './contour';
import { diamond, roundRect, type PathSink } from './path';

export interface ShapeStyle {
  shape: ModuleShape;
  /** Fracción del módulo, 0–1. */
  size: number;
  /** 0–1, solo 'rounded'. */
  cornerRadius: number;
}

/** Un punto aislado de lado `side` centrado en (cx, cy). Las formas unidas caen en cuadrado. */
export function traceDot(
  s: PathSink,
  shape: ModuleShape,
  cx: number,
  cy: number,
  side: number,
  cornerRadius: number,
): void {
  const x = cx - side / 2;
  const y = cy - side / 2;
  if (shape === 'circle') roundRect(s, x, y, side, side, side / 2);
  else if (shape === 'diamond') diamond(s, cx, cy, side);
  else if (shape === 'rounded') roundRect(s, x, y, side, side, (side / 2) * cornerRadius);
  else s.rect(x, y, side, side);
}

/** Área de la forma respecto al cuadrado del mismo lado. */
export function shapeArea(shape: ModuleShape, cornerRadius: number): number {
  if (shape === 'circle') return Math.PI / 4;
  if (shape === 'diamond') return 0.5;
  if (shape === 'rounded') return 1 - (1 - Math.PI / 4) * cornerRadius * cornerRadius;
  return 1;
}

/** Traza todas las celdas activas. */
export function traceModules(s: PathSink, cells: Cells, style: ShapeStyle, area: Box): void {
  const { shape, size } = style;
  const mod = area.width / cells.width;
  if (shape === 'liquid') {
    traceContour(s, cells, area.x, area.y, mod, {
      inset: (1 - size) / 2,
      convex: size / 2,
      // Deja sitio al arco convexo vecino en una arista de un módulo (size/2 + 1/2 ≤ 1).
      concave: 0.5,
    });
    return;
  }
  if (shape === 'vertical' || shape === 'horizontal') {
    traceBars(s, cells, size, area, mod, shape === 'vertical');
    return;
  }
  const side = size * mod;
  for (let y = 0; y < cells.height; y++) {
    for (let x = 0; x < cells.width; x++) {
      if (!cells.on[y * cells.width + x]) continue;
      traceDot(s, shape, area.x + (x + 0.5) * mod, area.y + (y + 0.5) * mod, side, style.cornerRadius);
    }
  }
}

/** Barras: cada racha de celdas seguidas es una pieza con los extremos redondos. */
function traceBars(
  s: PathSink,
  cells: Cells,
  size: number,
  area: Box,
  mod: number,
  vertical: boolean,
): void {
  const { width: w, height: h, on } = cells;
  const lines = vertical ? w : h;
  const length = vertical ? h : w;
  const at = (line: number, i: number) => (vertical ? on[i * w + line] : on[line * w + i]);
  const gap = ((1 - size) / 2) * mod;
  const thick = size * mod;
  for (let line = 0; line < lines; line++) {
    for (let i = 0; i < length; i++) {
      if (!at(line, i)) continue;
      let end = i + 1;
      while (end < length && at(line, end)) end++;
      const along = i * mod + gap;
      const across = line * mod + gap;
      const run = (end - i) * mod - 2 * gap;
      if (vertical) roundRect(s, area.x + across, area.y + along, thick, run, thick / 2);
      else roundRect(s, area.x + along, area.y + across, run, thick, thick / 2);
      i = end;
    }
  }
}
