// resolveDesign: la única puerta entre lo que pide el usuario y lo que admite el tipo de código.
import {
  DEFAULT_DESIGN,
  type DesignSettings,
  type Paint,
  type ResolveDesign,
  type SymbologyCapabilities,
} from '../../types';
import { clamp } from '../mask';
import { BLACK, normalizeHex, WHITE } from './paint';

const MIN_LOGO_SIZE = 10;
const MIN_MODULE_SIZE = 40;

const D = DEFAULT_DESIGN;

const finite = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

/** Colores en '#rrggbb' válidos: acaban dentro del SVG exportado. */
function safePaint(p: Paint, fallback: Paint): Paint {
  if (p.kind === 'solid') {
    const color = normalizeHex(p.color);
    return color ? { kind: 'solid', color } : fallback;
  }
  const from = normalizeHex(p.from);
  const to = normalizeHex(p.to);
  if (!from || !to) return fallback;
  return p.kind === 'linear'
    ? { kind: 'linear', from, to, angle: finite(p.angle, 0) }
    : { kind: 'radial', from, to };
}

/** Nivel con más recuperación; null si la corrección es fija. */
function highestEcc({ eccLevels }: SymbologyCapabilities): string | null {
  if (eccLevels.length === 0) return null;
  return eccLevels.reduce((best, l) => (l.recovery > best.recovery ? l : best)).id;
}

/** Con imagen manda el nivel más alto (cubre también al logo); con logo, el suyo; si no, el elegido. */
function resolveEcc(
  wanted: string | null,
  caps: SymbologyCapabilities,
  hasLogo: boolean,
  hasImage: boolean,
): string | null {
  if (hasImage && caps.image) return highestEcc(caps);
  if (hasLogo && caps.logo) return caps.logo.ecc;
  return caps.eccLevels.some((l) => l.id === wanted) ? wanted : caps.defaultEcc;
}

export const resolveDesign: ResolveDesign = (design, caps, hasImage = false) => {
  const minSize = clamp(caps.minModuleSize, MIN_MODULE_SIZE, 100);
  const logo = caps.logo ? design.logo : null;

  const colors: Pick<
    DesignSettings,
    'foreground' | 'background' | 'transparent' | 'eyeFrameColor' | 'eyeCenterColor'
  > = caps.color
    ? {
        foreground: safePaint(design.foreground, BLACK),
        background: safePaint(design.background, WHITE),
        transparent: design.transparent,
        eyeFrameColor: caps.eyes ? normalizeHex(design.eyeFrameColor) : null,
        eyeCenterColor: caps.eyes ? normalizeHex(design.eyeCenterColor) : null,
      }
    : {
        foreground: BLACK,
        background: WHITE,
        transparent: false,
        eyeFrameColor: null,
        eyeCenterColor: null,
      };

  return {
    moduleShape: caps.moduleShapes.includes(design.moduleShape) ? design.moduleShape : 'square',
    moduleSize: clamp(finite(design.moduleSize, D.moduleSize), minSize, 100),
    cornerRadius: clamp(finite(design.cornerRadius, D.cornerRadius), 0, 100),
    eyeFrame: caps.eyes && caps.eyeFrames.includes(design.eyeFrame) ? design.eyeFrame : 'square',
    eyeCenter: caps.eyes ? design.eyeCenter : D.eyeCenter,
    ...colors,
    logo,
    logoSize: caps.logo
      ? clamp(finite(design.logoSize, D.logoSize), Math.min(MIN_LOGO_SIZE, caps.logo.maxSize), caps.logo.maxSize)
      : D.logoSize,
    logoClear: design.logoClear,
    logoMargin: Math.round(clamp(finite(design.logoMargin, D.logoMargin), 0, 2)),
    // Módulos enteros: la exportación necesita un número exacto de px por módulo.
    quietZone: Math.round(
      clamp(finite(design.quietZone, caps.quietZone.default), caps.quietZone.min, caps.quietZone.max),
    ),
    ecc: resolveEcc(design.ecc, caps, logo !== null, hasImage),
  };
};
