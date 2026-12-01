// QR "limpio" (negro sobre blanco, sin imagen) dibujado directamente con qrcode-generator,
// para probar verifyScan sin depender del motor.
import qrcode from 'qrcode-generator';
import type { Canvas } from '@napi-rs/canvas';
import { newCanvas } from './napi';

export interface CleanQROptions {
  /** Lado del canvas en px. Defecto 720. */
  size?: number;
  /** Quiet zone en módulos. Defecto 4. */
  quiet?: number;
  ecc?: 'L' | 'M' | 'Q' | 'H';
  /** Fondo transparente (solo se pintan los módulos oscuros). */
  transparent?: boolean;
}

export function cleanQRModules(text: string, ecc: CleanQROptions['ecc'] = 'H') {
  const qr = qrcode(0, ecc);
  qr.addData(text, 'Byte');
  qr.make();
  return qr;
}

export function drawCleanQR(text: string, opts: CleanQROptions = {}): Canvas {
  const size = opts.size ?? 720;
  const quiet = opts.quiet ?? 4;
  const qr = cleanQRModules(text, opts.ecc ?? 'H');
  const n = qr.getModuleCount();
  const m = size / (n + 2 * quiet);
  const c = newCanvas(size, size);
  const ctx = c.getContext('2d');
  if (!opts.transparent) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
  }
  ctx.fillStyle = '#000000';
  for (let r = 0; r < n; r++) {
    for (let col = 0; col < n; col++) {
      if (!qr.isDark(r, col)) continue;
      const x0 = Math.round((col + quiet) * m);
      const y0 = Math.round((r + quiet) * m);
      const x1 = Math.round((col + quiet + 1) * m);
      const y1 = Math.round((r + quiet + 1) * m);
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
  }
  return c;
}

/** Perfora el borde como el formato Stamp (círculos transparentes en la quiet zone). */
export function punchStampEdges(c: Canvas, moduleCount: number, quiet = 4): void {
  const size = c.width;
  const mod = size / (moduleCount + 2 * quiet);
  const holes = Math.max(8, Math.round(size / (mod * 2.2)));
  const step = size / holes;
  const radius = step * 0.3;
  const ctx = c.getContext('2d');
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  for (let k = 0; k <= holes; k++) {
    const t = k * step;
    for (const [x, y] of [
      [t, 0],
      [t, size],
      [0, t],
      [size, t],
    ] as const) {
      ctx.moveTo(x + radius, y);
      ctx.arc(x, y, radius, 0, Math.PI * 2);
    }
  }
  ctx.fill();
  ctx.restore();
}
