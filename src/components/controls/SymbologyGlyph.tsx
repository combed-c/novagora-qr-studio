/** Dibujo esquemático de cada tipo: proporción y rasgo que lo identifica. No son códigos legibles. */
import type { SymbologyId } from '../../types';

/** ¿Hay módulo oscuro en (x, y)? null = relleno de datos. */
type Cell = (x: number, y: number) => boolean | null;

interface Glyph {
  w: number;
  h: number;
  cell: Cell;
}

const noise = (x: number, y: number): boolean => (Math.imul(x * 73 + y * 151 + 7, 2654435761) >>> 16) % 2 === 0;

/** Ojo concéntrico: oscuro en las distancias pares (Chebyshev) al centro. */
function rings(cx: number, cy: number, radius: number, dark: (d: number) => boolean): Cell {
  return (x, y) => {
    const d = Math.max(Math.abs(x - cx), Math.abs(y - cy));
    return d > radius ? null : dark(d);
  };
}

/** Localizador 7×7 con su separador. */
const eye = (cx: number, cy: number): Cell => rings(cx, cy, 4, (d) => d <= 1 || d === 3);
/** Subojo 5×5. */
const subEye = (cx: number, cy: number): Cell => rings(cx, cy, 2, (d) => d !== 1);
const bullseye = (c: number, radius: number): Cell => rings(c, c, radius, (d) => d % 2 === 0);

const first =
  (...cells: Cell[]): Cell =>
  (x, y) => {
    for (const cell of cells) {
      const on = cell(x, y);
      if (on !== null) return on;
    }
    return null;
  };

/** Data Matrix: «L» sólida a la izquierda y abajo, punteado arriba y a la derecha, por regiones. */
const matrixL =
  (region: number, h: number): Cell =>
  (x, y) => {
    const rx = x % region;
    if (rx === 0 || y === h - 1) return true;
    if (y === 0) return rx % 2 === 0;
    return rx === region - 1 ? y % 2 === 1 : null;
  };

/** Barras apiladas entre un inicio y un fin de barras anchas. */
const stacked =
  (w: number, rowH: number, edge: string): Cell =>
  (x, y) => {
    const side = Math.min(x, w - 1 - x);
    return side < edge.length ? edge[side] === '1' : noise(x >> 1, Math.floor(y / rowH) * 5);
  };

const GLYPHS: Partial<Record<SymbologyId, Glyph>> = {
  qr: { w: 21, h: 21, cell: first(eye(3, 3), eye(17, 3), eye(3, 17)) },
  microqr: { w: 14, h: 14, cell: first(eye(3, 3), (x, y) => (x === 0 || y === 0 ? (x + y) % 2 === 0 : null)) },
  rmqr: { w: 42, h: 13, cell: first(eye(3, 3), subEye(39, 10)) },
  datamatrix: { w: 14, h: 14, cell: matrixL(14, 14) },
  dmre: { w: 22, h: 8, cell: matrixL(11, 8) },
  aztec: { w: 21, h: 21, cell: bullseye(10, 7) },
  'aztec-compact': { w: 15, h: 15, cell: bullseye(7, 5) },
  pdf417: { w: 44, h: 27, cell: stacked(44, 3, '11111100110') },
  micropdf417: { w: 30, h: 27, cell: stacked(30, 3, '1101') },
};

const generic = (square: boolean): Glyph => ({ w: square ? 14 : 22, h: square ? 14 : 8, cell: () => null });

function pathOf({ w, h, cell }: Glyph): string {
  let d = '';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (cell(x, y) ?? noise(x, y)) d += `M${x} ${y}h1v1h-1z`;
  return d;
}

const BOX = 48;
const INNER = 44;
/** Los compactos se dibujan más pequeños que su versión completa. */
const MAX_SCALE = 3;

export function SymbologyGlyph({ id, square }: { id: SymbologyId; square: boolean }) {
  const glyph = GLYPHS[id] ?? generic(square);
  const scale = Math.min(MAX_SCALE, Math.floor(INNER / Math.max(glyph.w, glyph.h)));
  const x = Math.round((BOX - glyph.w * scale) / 2);
  const y = Math.round((BOX - glyph.h * scale) / 2);
  return (
    <svg className="glyph" viewBox={`0 0 ${BOX} ${BOX}`} width={BOX} height={BOX} aria-hidden="true">
      <path
        transform={`translate(${x} ${y}) scale(${scale})`}
        d={pathOf(glyph)}
        fill="currentColor"
        shapeRendering="crispEdges"
      />
    </svg>
  );
}
