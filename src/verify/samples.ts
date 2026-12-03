// Muestras de un lienzo: copias reducidas, aplanadas sobre blanco y, si procede, desenfocadas.
import type { CanvasLike } from '../types';
import { auxCanvas, get2d } from './canvas';
import { blurInPlace, type Pixels } from './pixels';

/**
 * Px por módulo (quiet zone incluida) de las reducciones que simulan un móvil a distancia.
 * Para un QR de 29 módulos (e = 37): 370 / 259 / 185 px.
 */
export const SCAN_PX_PER_MODULE: readonly number[] = [10, 7, 5];
/** Desviación del blur aplicado a las reducciones (equivale a CSS blur(0.7px)). */
export const SCAN_BLUR_PX = 0.7;

export interface Sample {
  /** Lado mayor en px. */
  size: number;
  px: Pixels;
}

/** Copia de `src` con lado mayor `target`, sobre blanco. Síncrona; conserva la proporción. */
export function resample(src: CanvasLike, target: number, blur: boolean): Sample {
  const w = src.width;
  const h = src.height;
  const k = target / Math.max(w, h);
  const tw = Math.max(1, Math.round(w * k));
  const th = Math.max(1, Math.round(h * k));
  const ctx = get2d(auxCanvas(tw, th), true);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, tw, th);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src as unknown as CanvasImageSource, 0, 0, tw, th);
  const px = ctx.getImageData(0, 0, tw, th);
  if (blur) blurInPlace(px, SCAN_BLUR_PX);
  return { size: Math.max(tw, th), px };
}
