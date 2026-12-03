// Matrices y dibujo mínimos para probar verifyCode sin depender de los módulos del motor.
import bwipjs from 'bwip-js/node';
import qrcode from 'qrcode-generator';
import type { Canvas } from '@napi-rs/canvas';
import wasmDataUrl from 'zxing-wasm/reader/zxing_reader.wasm?url&inline';
import type { CodeMatrix, CodePayload, SymbologyId } from '../../src/types';
import { newCanvas } from './napi';

/** Bytes del lector zxing instalado, para setZxingWasm. */
export const zxingWasm = (): Uint8Array =>
  Uint8Array.from(atob(wasmDataUrl.slice(wasmDataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));

export const textPayload = (text: string): CodePayload => ({ kind: 'text', text });
export const bytesPayload = (...bytes: number[]): CodePayload => ({
  kind: 'bytes',
  bytes: Uint8Array.from(bytes),
});

const BWIP: Record<Exclude<SymbologyId, 'qr'>, Record<string, string>> = {
  microqr: { bcid: 'microqrcode' },
  rmqr: { bcid: 'rectangularmicroqrcode', version: 'R17x43' },
  datamatrix: { bcid: 'datamatrix' },
  dmre: { bcid: 'datamatrixrectangularextension', version: '20x36' },
  aztec: { bcid: 'azteccode', format: 'full' },
  'aztec-compact': { bcid: 'azteccodecompact' },
  pdf417: { bcid: 'pdf417' },
  micropdf417: { bcid: 'micropdf417' },
};

const payloadBytes = (p: CodePayload): Uint8Array =>
  p.kind === 'bytes' ? p.bytes : new TextEncoder().encode(p.text);

function matrix(
  symbology: SymbologyId,
  payload: CodePayload,
  width: number,
  height: number,
  isDark: (row: number, col: number) => boolean,
): CodeMatrix {
  const modules = new Uint8Array(width * height);
  for (let i = 0; i < modules.length; i++) {
    modules[i] = isDark(Math.floor(i / width), i % width) ? 1 : 0;
  }
  return {
    symbology,
    width,
    height,
    modules,
    roles: new Uint8Array(width * height),
    patterns: [],
    payload,
    variant: `${width} × ${height}`,
    ecc: null,
  };
}

/** Matriz real del tipo pedido (QR con qrcode-generator nivel H; el resto con bwip-js). */
export function codeMatrix(symbology: SymbologyId, payload: CodePayload): CodeMatrix {
  const binary = String.fromCharCode(...payloadBytes(payload));
  if (symbology === 'qr') {
    const qr = qrcode(0, 'H');
    const toBytes = qrcode.stringToBytes;
    qrcode.stringToBytes = (s) => [...s].map((c) => c.charCodeAt(0));
    try {
      qr.addData(binary, 'Byte');
      qr.make();
    } finally {
      qrcode.stringToBytes = toBytes;
    }
    const n = qr.getModuleCount();
    return { ...matrix('qr', payload, n, n, (r, c) => qr.isDark(r, c)), ecc: 'H' };
  }
  const raw = bwipjs.raw as unknown as (
    options: Record<string, unknown>,
  ) => { pixs: number[]; pixx: number; pixy: number }[];
  const [{ pixs, pixx, pixy }] = raw({ ...BWIP[symbology], text: binary, binarytext: true });
  // PDF417 y MicroPDF417 traen cada fila una sola vez, aunque pixy cuente la altura real.
  const repeat = (pixx * pixy) / pixs.length;
  return matrix(symbology, payload, pixx, pixy, (r, c) => pixs[Math.floor(r / repeat) * pixx + c] === 1);
}

export interface DrawCodeOptions {
  /** Px por módulo. Defecto 12. */
  px?: number;
  quietZone?: number;
  dark?: string;
  /** null = transparente. */
  light?: string | null;
}

/** Dibuja la matriz con módulos llenos. */
export function drawCode(m: CodeMatrix, opts: DrawCodeOptions = {}): Canvas {
  const { px = 12, quietZone = 4, dark = '#000000', light = '#ffffff' } = opts;
  const c = newCanvas((m.width + 2 * quietZone) * px, (m.height + 2 * quietZone) * px);
  const ctx = c.getContext('2d');
  if (light) {
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.fillStyle = dark;
  m.modules.forEach((on, i) => {
    if (!on) return;
    const col = i % m.width;
    const row = Math.floor(i / m.width);
    ctx.fillRect((col + quietZone) * px, (row + quietZone) * px, px, px);
  });
  return c;
}

/** Pierde detalle: reduce a `px` por módulo y vuelve al tamaño original. */
export function smudge(src: Canvas, modulesAcross: number, px: number): Canvas {
  const k = (modulesAcross * px) / Math.max(src.width, src.height);
  const small = newCanvas(Math.round(src.width * k), Math.round(src.height * k));
  const sctx = small.getContext('2d');
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(src, 0, 0, small.width, small.height);
  const out = newCanvas(src.width, src.height);
  const octx = out.getContext('2d');
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(small, 0, 0, out.width, out.height);
  return out;
}
