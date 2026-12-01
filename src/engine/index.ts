// Motor de render del QR visual — API pública (ver contrato en src/types.ts).
import type {
  BuildMatrix,
  ExportPNG,
  GetOutputSize,
  LoadImageFile,
  NormalizeContent,
  RenderQR,
  SetCanvasFactory,
} from '../types';
import { setFactory } from './canvas';
import { buildMatrix as buildMatrixImpl, clearMatrixCache, normalizeContent as normalizeImpl } from './content';
import { clearImageCaches, loadImageFile as loadImageFileImpl } from './image';
import { exportPNG as exportImpl, getOutputSize as outputSizeImpl, renderQR as renderImpl } from './render';

export const normalizeContent: NormalizeContent = normalizeImpl;
export const buildMatrix: BuildMatrix = buildMatrixImpl;
export const getOutputSize: GetOutputSize = outputSizeImpl;
export const renderQR: RenderQR = renderImpl;
export const exportPNG: ExportPNG = exportImpl;
export const loadImageFile: LoadImageFile = loadImageFileImpl;
export const setCanvasFactory: SetCanvasFactory = (factory) => {
  setFactory(factory);
  clearImageCaches();
};

/** Vacía todas las cachés del motor (matrices, imagen filtrada, luminancia). */
export function clearEngineCaches(): void {
  clearMatrixCache();
  clearImageCaches();
}

// Helpers extra para la UI y los tests.
export {
  subjectMask,
  makeSubjectMask,
  isInsideSubject,
  subjectGeometry,
  subjectDistance,
  baseDotFraction,
  dotSidePx,
  smoothstep,
} from './mask';
export type { SubjectGeometry } from './mask';
export { classifyModules, alignmentCenters, ModuleKind } from './modules';
export { protectCell, effectiveLuma, minContrastFraction, veilFor, isRisky, RISK_LIMIT } from './protection';
export type { CellResult } from './protection';
export { outputSizeForModules, stampGeometry, OUTLINE_ACCENT } from './render';
export {
  coverRect,
  applyFilters,
  resolveImageMime,
  SUPPORTED_MIME,
  MAX_FILE_BYTES,
  IMAGE_MESSAGES,
  USER_IMAGE_MESSAGES,
} from './image';
export { canvasToPngBlob } from './canvas';
