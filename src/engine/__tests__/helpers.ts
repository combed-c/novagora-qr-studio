// Utilidades de test (Node + @napi-rs/canvas). No se importa desde la app.
import { createCanvas } from '@napi-rs/canvas';
import jsQR from 'jsqr';
import { DEFAULT_STATE, type AppState, type CanvasLike, type LoadedImage } from '../../types';
import { setCanvasFactory } from '../index';

export function useNapiCanvas(): void {
  setCanvasFactory((w, h) => createCanvas(w, h) as unknown as CanvasLike);
}

export function newCanvas(w: number, h: number): CanvasLike {
  return createCanvas(w, h) as unknown as CanvasLike;
}

export function ctxOf(c: CanvasLike): CanvasRenderingContext2D {
  return (c as unknown as { getContext(id: '2d'): CanvasRenderingContext2D }).getContext('2d');
}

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

/** Imagen muy contrastada: bandas diagonales negras y blancas. */
export function stripes(w = 640, h = 640, band = 40): LoadedImage {
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#000000';
  for (let x = -h; x < w + h; x += band * 2) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + band, 0);
    ctx.lineTo(x + band + h, h);
    ctx.lineTo(x + h, h);
    ctx.closePath();
    ctx.fill();
  }
  return {
    source: c as unknown as CanvasImageSource,
    width: w,
    height: h,
    name: 'stripes.png',
    mimeType: 'image/png',
    sizeBytes: 1,
  };
}

export function stateWith(patch: {
  url?: string;
  image?: LoadedImage | null;
  adjust?: Partial<AppState['adjust']>;
  subject?: Partial<AppState['subject']>;
  output?: Partial<AppState['output']>;
}): AppState {
  return {
    url: patch.url ?? DEFAULT_STATE.url,
    image: patch.image === undefined ? DEFAULT_STATE.image : patch.image,
    adjust: { ...DEFAULT_STATE.adjust, ...patch.adjust },
    subject: { ...DEFAULT_STATE.subject, ...patch.subject },
    output: { ...DEFAULT_STATE.output, ...patch.output },
  };
}

/** Decodifica con jsQR, opcionalmente reduciendo a `size` px (sobre blanco). */
export function decode(canvas: CanvasLike, size?: number): string | null {
  const w = size ?? canvas.width;
  const dst = createCanvas(w, w);
  const ctx = dst.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, w);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas as unknown as Parameters<typeof ctx.drawImage>[0], 0, 0, w, w);
  const data = ctx.getImageData(0, 0, w, w);
  const res = jsQR(data.data as unknown as Uint8ClampedArray, w, w, { inversionAttempts: 'dontInvert' });
  return res ? res.data : null;
}
