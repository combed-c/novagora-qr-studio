// Colores y degradados: lectura, mezcla y geometría (una sola para canvas y SVG).
import type { Box, Paint } from '../../types';
import { num } from './path';

export type Rgb = readonly [number, number, number];

export const BLACK: Paint = { kind: 'solid', color: '#000000' };
export const WHITE: Paint = { kind: 'solid', color: '#ffffff' };

const HEX6 = /^#[0-9a-f]{6}$/i;
const HEX3 = /^#[0-9a-f]{3}$/i;

/** '#rrggbb' en minúsculas; admite '#rgb'. null si no es un color válido. */
export function normalizeHex(color: unknown): string | null {
  if (typeof color !== 'string') return null;
  if (HEX6.test(color)) return color.toLowerCase();
  if (HEX3.test(color)) return '#' + [...color.slice(1).toLowerCase()].map((c) => c + c).join('');
  return null;
}

export function parseHex(color: string): Rgb {
  const n = parseInt((normalizeHex(color) ?? '#000000').slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Colores que recorre la pintura (extremos y mezclas en sRGB, como canvas y SVG). */
export function samplePaint(p: Paint): Rgb[] {
  if (p.kind === 'solid') return [parseHex(p.color)];
  const a = parseHex(p.from);
  const b = parseHex(p.to);
  const out: Rgb[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
  }
  return out;
}

/** Extremos del degradado: cubre `box` entero, de esquina a esquina según el ángulo. */
function linearEnds(angle: number, box: Box): [number, number, number, number] {
  const a = (angle * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const half = (Math.abs(cos) * box.width + Math.abs(sin) * box.height) / 2;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  return [cx - cos * half, cy - sin * half, cx + cos * half, cy + sin * half];
}

export function canvasFill(ctx: CanvasRenderingContext2D, p: Paint, box: Box): string | CanvasGradient {
  if (p.kind === 'solid') return p.color;
  let g: CanvasGradient;
  if (p.kind === 'linear') {
    g = ctx.createLinearGradient(...linearEnds(p.angle, box));
  } else {
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(box.width, box.height) / 2);
  }
  g.addColorStop(0, p.from);
  g.addColorStop(1, p.to);
  return g;
}

/** Definición SVG del degradado; null si la pintura es sólida. */
export function svgGradient(p: Paint, box: Box, id: string): string | null {
  if (p.kind === 'solid') return null;
  // Va dentro de un atributo: solo colores válidos, venga de donde venga la pintura.
  const from = normalizeHex(p.from) ?? BLACK;
  const to = normalizeHex(p.to) ?? BLACK;
  const stops = `<stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/>`;
  if (p.kind === 'linear') {
    const [x1, y1, x2, y2] = linearEnds(p.angle, box).map(num);
    return (
      `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">` +
      `${stops}</linearGradient>`
    );
  }
  const cx = num(box.x + box.width / 2);
  const cy = num(box.y + box.height / 2);
  const r = num(Math.hypot(box.width, box.height) / 2);
  return (
    `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}">` +
    `${stops}</radialGradient>`
  );
}
