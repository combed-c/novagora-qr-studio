// Primitivas de trazado comunes a canvas y SVG. Todo son rectas y cúbicas: las dos salidas
// reciben exactamente los mismos puntos.

/** Subconjunto de CanvasRenderingContext2D que usan los trazados (lo cumple también SvgPath). */
export interface PathSink {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  bezierCurveTo(x1: number, y1: number, x2: number, y2: number, x: number, y: number): void;
  closePath(): void;
  /** Rectángulo cerrado, en sentido horario. */
  rect(x: number, y: number, w: number, h: number): void;
}

/** Un trazado es una función que se dibuja sobre cualquier salida. Regla de relleno: nonzero. */
export type Trace = (sink: PathSink) => void;

/** Cuarto de círculo con una cúbica: distancia del tirador al vértice, en radios. */
const KAPPA = 0.5522847498;
const EPS = 1e-6;

/**
 * Esquina redondeada: de `v − in·r` a `v + out·r` (in/out: direcciones unitarias). `line` = false si
 * el trazado ya está en el punto de partida.
 */
export function corner(
  s: PathSink,
  vx: number,
  vy: number,
  inX: number,
  inY: number,
  outX: number,
  outY: number,
  r: number,
  line = true,
): void {
  if (r <= 0) {
    s.lineTo(vx, vy);
    return;
  }
  const h = r * (1 - KAPPA);
  if (line) s.lineTo(vx - inX * r, vy - inY * r);
  s.bezierCurveTo(vx - inX * h, vy - inY * h, vx + outX * h, vy + outY * h, vx + outX * r, vy + outY * r);
}

/** Radios por esquina: arriba-izquierda, arriba-derecha, abajo-derecha, abajo-izquierda. */
export type Radii = readonly [number, number, number, number];

/**
 * Rectángulo con radios por esquina (un círculo es un cuadrado con radio w/2).
 * `hole` invierte el sentido: con nonzero recorta el trazado que lo contiene.
 */
export function roundRect(
  s: PathSink,
  x: number,
  y: number,
  w: number,
  h: number,
  radii: number | Radii,
  hole = false,
): void {
  const max = Math.min(w, h) / 2;
  const [tl, tr, br, bl] = (typeof radii === 'number' ? [radii, radii, radii, radii] : radii).map((r) =>
    Math.max(0, Math.min(r, max)),
  );
  const x1 = x + w;
  const y1 = y + h;
  if (!hole && tl + tr + br + bl === 0) {
    s.rect(x, y, w, h);
    return;
  }
  // Lado recto de longitud cero (círculos): sobra la recta que lleva a la esquina.
  const top = w - tl - tr > EPS;
  const right = h - tr - br > EPS;
  const bottom = w - br - bl > EPS;
  const left = h - bl - tl > EPS;
  if (!hole) {
    s.moveTo(x + tl, y);
    corner(s, x1, y, 1, 0, 0, 1, tr, top);
    corner(s, x1, y1, 0, 1, -1, 0, br, right);
    corner(s, x, y1, -1, 0, 0, -1, bl, bottom);
    corner(s, x, y, 0, -1, 1, 0, tl, left);
  } else {
    s.moveTo(x, y + tl);
    corner(s, x, y1, 0, 1, 1, 0, bl, left);
    corner(s, x1, y1, 1, 0, 0, -1, br, bottom);
    corner(s, x1, y, 0, -1, -1, 0, tr, right);
    corner(s, x, y, -1, 0, 0, 1, tl, top);
  }
  s.closePath();
}

/**
 * Rombo de diagonal `side` centrado en (cx, cy). `blunt` (0–1) redondea las puntas: la curva
 * empieza a esa fracción de la semidiagonal y recorta la punta la mitad.
 */
export function diamond(s: PathSink, cx: number, cy: number, side: number, blunt = 0): void {
  const r = side / 2;
  if (blunt > 0) {
    const c = r * blunt;
    const k = r - c;
    // Cuadrática con tirador en la punta, escrita como cúbica.
    const h = r - c / 3;
    const q = c / 3;
    s.moveTo(cx - c, cy - k);
    s.bezierCurveTo(cx - q, cy - h, cx + q, cy - h, cx + c, cy - k);
    s.lineTo(cx + k, cy - c);
    s.bezierCurveTo(cx + h, cy - q, cx + h, cy + q, cx + k, cy + c);
    s.lineTo(cx + c, cy + k);
    s.bezierCurveTo(cx + q, cy + h, cx - q, cy + h, cx - c, cy + k);
    s.lineTo(cx - k, cy + c);
    s.bezierCurveTo(cx - h, cy + q, cx - h, cy - q, cx - k, cy - c);
    s.closePath();
    return;
  }
  s.moveTo(cx, cy - r);
  s.lineTo(cx + r, cy);
  s.lineTo(cx, cy + r);
  s.lineTo(cx - r, cy);
  s.closePath();
}

/** Salida SVG: acumula el atributo `d` con coordenadas relativas al lienzo, a centésimas de px. */
export class SvgPath implements PathSink {
  private parts: string[] = [];
  moveTo(x: number, y: number): void {
    this.parts.push(`M${num(x)} ${num(y)}`);
  }
  lineTo(x: number, y: number): void {
    this.parts.push(`L${num(x)} ${num(y)}`);
  }
  bezierCurveTo(x1: number, y1: number, x2: number, y2: number, x: number, y: number): void {
    this.parts.push(`C${num(x1)} ${num(y1)} ${num(x2)} ${num(y2)} ${num(x)} ${num(y)}`);
  }
  closePath(): void {
    this.parts.push('Z');
  }
  rect(x: number, y: number, w: number, h: number): void {
    // Coordenadas absolutas: redondear ancho y alto por separado abriría rendijas.
    this.parts.push(`M${num(x)} ${num(y)}H${num(x + w)}V${num(y + h)}H${num(x)}Z`);
  }
  toString(): string {
    return this.parts.join('');
  }
}

/** Número corto para SVG (2 decimales, sin ceros sobrantes ni notación exponencial). */
export function num(v: number): string {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? '0' : String(r);
}
