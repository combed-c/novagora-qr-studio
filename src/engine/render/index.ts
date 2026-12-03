// Renderer único para cualquier CodeMatrix.
import type { ExportCode } from '../../types';
import { canvasToPngBlob, createCanvas } from '../canvas';
import { renderCode } from './canvasOutput';
import { getCodeSize } from './layout';
import { codeToSvg } from './svgOutput';

export const exportCode: ExportCode = async (matrix, input, format, scale) => {
  const { width, height } = getCodeSize(matrix, input, scale);
  const size = Math.max(width, height);
  if (format === 'svg') {
    return new Blob([await codeToSvg(matrix, input, size)], { type: 'image/svg+xml' });
  }
  const canvas = createCanvas(width, height);
  renderCode(canvas, matrix, input, { size });
  return canvasToPngBlob(canvas);
};

export { renderCode, getCodeSize };
export { resolveDesign } from './design';
export { checkDesign } from './check';
export { DESIGN_PRESETS } from './presets';
/** Dónde queda el logo en una matriz concreta; null si no cabe sin tapar módulos funcionales. */
export { placeLogo, type LogoPlacement } from './logo';
