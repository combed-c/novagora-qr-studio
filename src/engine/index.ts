// Base común del motor: lienzos auxiliares, imagen del usuario, máscara del sujeto y protección.
// Los códigos están en ./symbologies y el dibujo en ./render.
import type { LoadImageFile, SetCanvasFactory } from '../types';
import { setFactory } from './canvas';
import { clearImageCaches, loadImageFile as loadImageFileImpl } from './image';

export const loadImageFile: LoadImageFile = loadImageFileImpl;
export const setCanvasFactory: SetCanvasFactory = (factory) => {
  setFactory(factory);
  clearImageCaches();
};

export { subjectMask, isInsideSubject, baseDotFraction, dotSidePx } from './mask';
export { classifyModules, alignmentCenters, ModuleKind } from './modules';
export { protectCell, effectiveLuma } from './protection';
export { coverRect, applyFilters, resolveImageMime } from './image';
