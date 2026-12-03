// Imagen sintética para los tests (Node + @napi-rs/canvas). No se importa desde la app.
import { createCanvas } from '@napi-rs/canvas';
import type { LoadedImage } from '../../types';

/** Imagen sintética: degradado vertical claro→medio + elipse oscura central (un "sujeto"). */
export function syntheticPortrait(w = 600, h = 800): LoadedImage {
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#f4efe6');
  g.addColorStop(0.5, '#b9c4cf');
  g.addColorStop(1, '#5d6b7a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#1d1a1a';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.56, w * 0.27, h * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  return {
    source: c as unknown as CanvasImageSource,
    width: w,
    height: h,
    name: 'synthetic.png',
    mimeType: 'image/png',
    sizeBytes: 1,
  };
}
