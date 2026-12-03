/** Lo que la interfaz necesita saber de un diseño. Puro: todo sale de `capabilities` y de los presets. */
import { DESIGN_PRESETS } from '../engine/render/index';
import {
  DEFAULT_DESIGN,
  type DesignPreset,
  type DesignSettings,
  type DesignWarning,
  type ModuleShape,
  type ResolvedDesign,
  type SymbologyCapabilities,
} from '../types';

const isPaint = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && ['solid', 'linear', 'radial'].includes((v as { kind?: string }).kind ?? '');

/** Los `Paint` se comparan por valor; lo demás (imágenes incluidas), por identidad. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!isPaint(a) || !isPaint(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}

function matches(design: DesignSettings, patch: Partial<DesignSettings>): boolean {
  return (Object.keys(patch) as (keyof DesignSettings)[]).every((k) => sameValue(design[k], patch[k]));
}

/** Preset cuyo aspecto coincide exactamente; null = «Personalizado». */
export function presetOf(design: DesignSettings): DesignPreset | null {
  return DESIGN_PRESETS.find((p) => matches(design, p.patch)) ?? null;
}

/** Sin contar el logo, que los restablecimientos conservan. */
export function isDefaultDesign(design: DesignSettings): boolean {
  return matches(design, { ...DEFAULT_DESIGN, logo: design.logo });
}

/** Con imagen solo se conservan las formas de punto suelto (contrato de RenderInput). */
const IMAGE_SHAPES: readonly ModuleShape[] = ['square', 'rounded', 'circle', 'diamond'];

export function shapesFor(caps: SymbologyCapabilities, hasImage: boolean): readonly ModuleShape[] {
  return hasImage ? caps.moduleShapes.filter((s) => IMAGE_SHAPES.includes(s)) : caps.moduleShapes;
}

/** El diseño con el que se dibuja de verdad: con imagen mandan negro y blanco y el punto suelto. */
export function drawnDesign(design: ResolvedDesign, hasImage: boolean): ResolvedDesign {
  if (!hasImage) return design;
  const { foreground, background, moduleSize, transparent } = DEFAULT_DESIGN;
  const moduleShape = IMAGE_SHAPES.includes(design.moduleShape) ? design.moduleShape : 'square';
  return { ...design, foreground, background, moduleSize, transparent, moduleShape };
}

/** Plegable de Diseño que contiene el control de cada aviso (null = siempre a la vista). */
export const WARNING_GROUP: Record<DesignWarning['id'], string | null> = {
  contrast: null,
  inverted: null,
  'logo-size': null,
  'eye-contrast': 'eyes',
  eyes: 'eyes',
  'module-size': 'size',
  transparent: 'paint',
  'quiet-zone': 'margin',
};

/** joinList(['a', 'b', 'c'], 'ni') → «a, b ni c» */
export function joinList(items: readonly string[], last: string): string {
  return items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} ${last} ${items[items.length - 1]}`;
}

/** Una frase con lo que el tipo no deja cambiar; null si lo admite todo. */
export function designLimits(name: string, caps: SymbologyCapabilities): string | null {
  const missing = [
    caps.moduleShapes.length > 1 ? '' : 'otras formas',
    caps.color ? '' : 'color',
    caps.logo ? '' : 'logo',
    caps.eyes ? '' : 'ojos propios',
  ].filter(Boolean);
  return missing.length ? `${name} no admite ${joinList(missing, 'ni')}.` : null;
}
