// Utilidades de Canvas en Node (@napi-rs/canvas) para los tests de escaneo.
import { createCanvas, loadImage, type Canvas } from '@napi-rs/canvas';
import jsQR from 'jsqr';
import type { CanvasFactory, CanvasLike } from '../../src/types';

/** Factoría de lienzos para el motor y para verify en Node. */
export const napiFactory: CanvasFactory = (w, h) => createCanvas(w, h) as unknown as CanvasLike;

export const asCanvasLike = (c: Canvas): CanvasLike => c as unknown as CanvasLike;

export const newCanvas = (w: number, h: number): Canvas => createCanvas(w, h);

/** Lee píxeles de un lienzo @napi-rs, compuestos sobre blanco, y los decodifica con jsQR. */
export function decodeCanvasWithJsQR(src: Canvas | CanvasLike): string | null {
  const c = src as unknown as Canvas;
  const flat = createCanvas(c.width, c.height);
  const ctx = flat.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(c, 0, 0);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const res = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
  return res ? res.data : null;
}

export interface DecodedPng {
  text: string | null;
  width: number;
  height: number;
}

/** Decodifica un PNG (Blob de exportPNG): loadImage → getImageData → jsQR. */
export async function decodePngBlob(blob: Blob): Promise<DecodedPng> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  const img = await loadImage(buf);
  const c = createCanvas(img.width, img.height);
  const ctx = c.getContext('2d');
  // Las perforaciones de Stamp son transparentes: un lector las ve como papel blanco.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, img.width, img.height);
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, img.width, img.height);
  const res = jsQR(data.data, data.width, data.height, { inversionAttempts: 'dontInvert' });
  return { text: res ? res.data : null, width: img.width, height: img.height };
}
