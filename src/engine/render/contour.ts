// Contorno de un conjunto de celdas: elimina las aristas interiores (sin costuras) y permite
// redondear esquinas convexas y cóncavas.
import { corner, type PathSink } from './path';

/** Direcciones 0 derecha, 1 abajo, 2 izquierda, 3 arriba. El interior queda a la derecha del avance. */
const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];
/** Normal hacia el interior de cada dirección (= dirección siguiente en sentido horario). */
const NX = [0, -1, 0, 1];
const NY = [1, 0, -1, 0];

/** Rejilla de celdas activas (1) de `width` × `height`. */
export interface Cells {
  width: number;
  height: number;
  on: Uint8Array;
}

export interface ContourStyle {
  /** Recorte hacia dentro, en celdas. */
  inset: number;
  /** Radios en celdas. */
  convex: number;
  concave: number;
}

/**
 * Traza el borde de las celdas activas. Dos celdas que solo se tocan por la esquina quedan
 * separadas (vecindad 4). `ox`, `oy` y `mod` llevan de celdas a px.
 */
export function traceContour(
  s: PathSink,
  cells: Cells,
  ox: number,
  oy: number,
  mod: number,
  style: ContourStyle = { inset: 0, convex: 0, concave: 0 },
): void {
  const { width: w, height: h, on } = cells;
  const W = w + 1;
  // Bit d = sale una arista desde ese vértice en la dirección d.
  const out = new Uint8Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!on[i]) continue;
      const v = y * W + x;
      if (y === 0 || !on[i - w]) out[v] |= 1;
      if (x === w - 1 || !on[i + 1]) out[v + 1] |= 2;
      if (y === h - 1 || !on[i + w]) out[v + W + 1] |= 4;
      if (x === 0 || !on[i - 1]) out[v + W] |= 8;
    }
  }
  const inset = style.inset * mod;
  const rConvex = style.convex * mod;
  const rConcave = style.concave * mod;
  const loop: number[] = [];
  for (let start = 0; start < out.length; start++) {
    // La primera arista «derecha» libre en orden de lectura empieza siempre en una esquina.
    if (out[start] & 1) {
      loop.length = 0;
      let x = start % W;
      let y = (start / W) | 0;
      let d = 0;
      for (;;) {
        const v = y * W + x;
        let next = -1;
        if (loop.length === 0) next = 0;
        else if (v !== start || d !== 3) {
          // Gira a la derecha primero: mantiene separadas las celdas en diagonal.
          for (const t of [1, 0, 3]) {
            const nd = (d + t) & 3;
            if (out[v] & (1 << nd)) {
              next = nd;
              break;
            }
          }
        }
        if (next < 0) break; // de vuelta en el inicio
        if (next !== d || loop.length === 0) loop.push(x, y, next);
        out[v] &= ~(1 << next);
        d = next;
        x += DX[d];
        y += DY[d];
      }
      emitLoop(s, loop, d, ox, oy, mod, inset, rConvex, rConcave);
    }
  }
}

function emitLoop(
  s: PathSink,
  loop: readonly number[],
  lastDir: number,
  ox: number,
  oy: number,
  mod: number,
  inset: number,
  rConvex: number,
  rConcave: number,
): void {
  let din = lastDir;
  for (let i = 0; i < loop.length; i += 3) {
    const dout = loop[i + 2];
    const vx = ox + loop[i] * mod + inset * (NX[din] + NX[dout]);
    const vy = oy + loop[i + 1] * mod + inset * (NY[din] + NY[dout]);
    const r = ((dout - din) & 3) === 1 ? rConvex : rConcave;
    if (i === 0) {
      s.moveTo(vx - DX[din] * r, vy - DY[din] * r);
    }
    corner(s, vx, vy, DX[din], DY[din], DX[dout], DY[dout], r);
    din = dout;
  }
  s.closePath();
}
