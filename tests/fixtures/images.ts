// Imágenes sintéticas deterministas generadas en código (sin binarios ni red).
import type { Canvas, SKRSContext2D } from '@napi-rs/canvas';
import type { LoadedImage } from '../../src/types';
import { newCanvas } from './napi';

/** PRNG determinista (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toLoaded(c: Canvas, name: string): LoadedImage {
  return {
    source: c as unknown as CanvasImageSource,
    width: c.width,
    height: c.height,
    name,
    mimeType: 'image/png',
    sizeBytes: 0,
  };
}

function addNoise(ctx: SKRSContext2D, w: number, h: number, amp: number, seed: number): void {
  const rand = rng(seed);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 2 * amp;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

function softBlob(
  ctx: SKRSContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  transparent: string,
): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, transparent);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Clara: fondo casi blanco con formas suaves en pastel. */
export function lightImage(size = 640): LoadedImage {
  const c = newCanvas(size, size);
  const ctx = c.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#fbfaf6');
  bg.addColorStop(1, '#efece4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);
  const rand = rng(11);
  const palette = ['rgba(255,200,180,', 'rgba(190,220,255,', 'rgba(210,240,200,', 'rgba(250,230,160,'];
  for (let i = 0; i < 9; i++) {
    const base = palette[i % palette.length];
    softBlob(ctx, rand() * size, rand() * size, size * (0.12 + rand() * 0.25), `${base}0.85)`, `${base}0)`);
  }
  ctx.strokeStyle = 'rgba(180,170,160,0.5)';
  ctx.lineWidth = size / 80;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.7);
  ctx.bezierCurveTo(size * 0.3, size * 0.55, size * 0.6, size * 0.9, size, size * 0.65);
  ctx.stroke();
  addNoise(ctx, size, size, 4, 12);
  return toLoaded(c, 'clara.png');
}

/** Oscura: fondo casi negro con formas oscuras y algún brillo medio. */
export function darkImage(size = 640): LoadedImage {
  const c = newCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(0, 0, size, size);
  const rand = rng(21);
  const palette = ['rgba(40,50,90,', 'rgba(70,30,60,', 'rgba(20,70,70,', 'rgba(110,90,60,'];
  for (let i = 0; i < 10; i++) {
    const base = palette[i % palette.length];
    softBlob(ctx, rand() * size, rand() * size, size * (0.1 + rand() * 0.25), `${base}0.9)`, `${base}0)`);
  }
  ctx.fillStyle = 'rgba(60,64,80,0.9)';
  ctx.beginPath();
  ctx.moveTo(0, size);
  ctx.lineTo(size * 0.35, size * 0.55);
  ctx.lineTo(size * 0.6, size * 0.75);
  ctx.lineTo(size * 0.85, size * 0.5);
  ctx.lineTo(size, size * 0.62);
  ctx.lineTo(size, size);
  ctx.closePath();
  ctx.fill();
  addNoise(ctx, size, size, 5, 22);
  return toLoaded(c, 'oscura.png');
}

/** Retrato: fondo medio, cabeza y hombros con degradados y algo de ruido (vertical 3:4). */
export function portraitImage(width = 600, height = 800): LoadedImage {
  const c = newCanvas(width, height);
  const ctx = c.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#8a93a3');
  bg.addColorStop(1, '#5f6776');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  const cx = width / 2;
  // Hombros / torso.
  const torso = ctx.createLinearGradient(0, height * 0.62, 0, height);
  torso.addColorStop(0, '#3b4a6b');
  torso.addColorStop(1, '#1f2840');
  ctx.fillStyle = torso;
  ctx.beginPath();
  ctx.ellipse(cx, height * 1.02, width * 0.52, height * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cuello.
  ctx.fillStyle = '#c99a7c';
  ctx.fillRect(cx - width * 0.07, height * 0.5, width * 0.14, height * 0.16);
  // Cabeza.
  const head = ctx.createRadialGradient(
    cx - width * 0.05, height * 0.33, width * 0.02, cx, height * 0.38, width * 0.24,
  );
  head.addColorStop(0, '#f0c8a8');
  head.addColorStop(1, '#b98466');
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.ellipse(cx, height * 0.38, width * 0.18, height * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  // Pelo.
  ctx.fillStyle = '#2a1d16';
  ctx.beginPath();
  ctx.ellipse(cx, height * 0.27, width * 0.19, height * 0.09, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  // Ojos.
  ctx.fillStyle = '#2b2b2b';
  for (const dx of [-0.065, 0.065]) {
    ctx.beginPath();
    ctx.ellipse(cx + width * dx, height * 0.37, width * 0.02, height * 0.01, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  addNoise(ctx, width, height, 10, 33);
  return toLoaded(c, 'retrato.png');
}

/** Ilustración plana: bloques de color saturados con bordes duros. */
export function flatIllustration(size = 640): LoadedImage {
  const c = newCanvas(size, size);
  const ctx = c.getContext('2d');
  const colors = ['#e63946', '#ffd60a', '#1d4ed8', '#16a34a', '#111111', '#ffffff', '#f97316', '#7c3aed'];
  const rand = rng(41);
  const cells = 5;
  const s = size / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
      ctx.fillRect(Math.floor(x * s), Math.floor(y * s), Math.ceil(s), Math.ceil(s));
    }
  }
  // Formas duras encima.
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    ctx.beginPath();
    ctx.moveTo(rand() * size, rand() * size);
    ctx.lineTo(rand() * size, rand() * size);
    ctx.lineTo(rand() * size, rand() * size);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#111111';
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.45, size * 0.18, 0, Math.PI * 2);
  ctx.fill();
  return toLoaded(c, 'ilustracion-plana.png');
}

/** Tablero blanco/negro de bloques grandes (máximo contraste, caso negativo). */
export function checkerboard(size = 640, cells = 4): LoadedImage {
  const c = newCanvas(size, size);
  const ctx = c.getContext('2d');
  const s = size / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#000000' : '#ffffff';
      ctx.fillRect(Math.floor(x * s), Math.floor(y * s), Math.ceil(s), Math.ceil(s));
    }
  }
  return toLoaded(c, 'tablero.png');
}

export const FIXTURES = {
  clara: lightImage,
  oscura: darkImage,
  retrato: portraitImage,
  plana: flatIllustration,
} as const;
