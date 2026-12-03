// Medidas del lienzo: quiet zone efectiva, px por módulo y área del código.
import type { Box, CodeMatrix, GetCodeSize, RenderInput } from '../../types';
import { clamp } from '../mask';

/** Lado máximo de exportación en px. */
export const MAX_SIDE = 10_000;
/** La perforación de Stamp se come parte del margen: nunca menos de 4 módulos. */
export const STAMP_QUIET_ZONE = 4;

export interface Layout {
  width: number;
  height: number;
  /** Px por módulo. */
  mod: number;
  quietZone: number;
  /** Código sin quiet zone. */
  code: Box;
}

export function effectiveQuietZone(input: Pick<RenderInput, 'design' | 'format'>): number {
  const q = Math.max(0, input.design.quietZone);
  return input.format === 'stamp' ? Math.max(STAMP_QUIET_ZONE, q) : q;
}

/** Reparte `size` px (lado mayor) entre código y quiet zone. */
export function layoutFor(matrix: CodeMatrix, input: RenderInput, size: number): Layout {
  const q = effectiveQuietZone(input);
  const ew = matrix.width + 2 * q;
  const eh = matrix.height + 2 * q;
  const major = Math.max(1, Math.round(size));
  const mod = major / Math.max(ew, eh);
  const width = ew >= eh ? major : Math.max(1, Math.round(ew * mod));
  const height = eh >= ew ? major : Math.max(1, Math.round(eh * mod));
  // El lado menor se redondea a px: el sobrante (≤ 0,5 px) se reparte.
  const dx = ew >= eh ? 0 : (width - ew * mod) / 2;
  const dy = eh >= ew ? 0 : (height - eh * mod) / 2;
  return {
    width,
    height,
    mod,
    quietZone: q,
    code: { x: q * mod + dx, y: q * mod + dy, width: matrix.width * mod, height: matrix.height * mod },
  };
}

/** objetivo = max(720, módulos·18)·escala, con módulo entero y 10.000 px como tope. */
export const getCodeSize: GetCodeSize = (matrix, input, scale) => {
  const q = effectiveQuietZone(input);
  const ew = matrix.width + 2 * q;
  const eh = matrix.height + 2 * q;
  const e = Math.max(ew, eh);
  const target = Math.max(720, e * 18) * scale;
  const px = clamp(Math.round(target / e), 1, Math.max(1, Math.floor(MAX_SIDE / e)));
  return { width: ew * px, height: eh * px };
};
