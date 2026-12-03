// Dibujo mínimo de una CodeMatrix y lectura con zxing-wasm (opciones por defecto), sin red.
import { createCanvas, type Canvas } from '@napi-rs/canvas';
import { prepareZXingModule, readBarcodes, type ReadResult } from 'zxing-wasm/reader';
import wasmDataUrl from 'zxing-wasm/reader/zxing_reader.wasm?url&inline';
import { ModuleRole, type CodeMatrix, type CodePayload, type SymbologyId } from '../../../types';
import { getSymbology } from '../index';

const base64 = wasmDataUrl.slice(wasmDataUrl.indexOf(',') + 1);
export const zxingWasm = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

prepareZXingModule({ overrides: { wasmBinary: zxingWasm.buffer } });

export const text = (value: string): CodePayload => ({ kind: 'text', text: value });
export const bytes = (value: ArrayLike<number>): CodePayload => ({ kind: 'bytes', bytes: Uint8Array.from(value) });

export async function encodeOk(id: SymbologyId, payload: CodePayload, ecc: string | null = null): Promise<CodeMatrix> {
  const result = await getSymbology(id).encode(payload, { ecc });
  if (!result.ok) throw new Error(`${id}: ${result.message}`);
  return result.matrix;
}

/** Módulos Data como círculos de `dot` % de diámetro (100 = cuadrados); el resto, cuadrados completos. */
export function draw(matrix: CodeMatrix, px: number, dot = 100, quiet?: number): Canvas {
  const q = quiet ?? getSymbology(matrix.symbology).capabilities.quietZone.default;
  const canvas = createCanvas((matrix.width + 2 * q) * px, (matrix.height + 2 * q) * px);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000';
  matrix.modules.forEach((dark, i) => {
    if (!dark) return;
    const x = ((i % matrix.width) + q) * px;
    const y = (Math.floor(i / matrix.width) + q) * px;
    if (dot === 100 || matrix.roles[i] !== ModuleRole.Data) {
      ctx.fillRect(x, y, px, px);
      return;
    }
    ctx.beginPath();
    ctx.arc(x + px / 2, y + px / 2, (px * dot) / 200, 0, Math.PI * 2);
    ctx.fill();
  });
  return canvas;
}

export async function read(canvas: Canvas): Promise<ReadResult | undefined> {
  const image = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  const [result] = await readBarcodes(image as unknown as ImageData, { textMode: 'Plain' });
  return result;
}

/** Qué ha fallado si la lectura no devuelve exactamente el dato; null si es correcta. */
export async function mismatch(matrix: CodeMatrix, canvas: Canvas): Promise<string | null> {
  const label = `${matrix.symbology} ${matrix.variant} ${matrix.ecc} ${canvas.width} px`;
  const found = await read(canvas);
  if (!found) return `${label}: sin lectura`;
  const { payload } = matrix;
  const same =
    payload.kind === 'text'
      ? found.text === payload.text
      : found.bytes.length === payload.bytes.length && found.bytes.every((b, i) => b === payload.bytes[i]);
  return same ? null : `${label}: se leyó ${JSON.stringify(found.text.slice(0, 60))}`;
}

/** Generador determinista (0–1): los tests no dependen del azar. */
export function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}
