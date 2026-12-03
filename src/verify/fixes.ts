// Qué cambiar cuando un código no se lee bien. Heurística pura, sin volver a leer nada.
import { fragileEyes, MATCHING_CENTER } from '../engine/render/check';
import type {
  CodeMatrix,
  DesignSettings,
  Paint,
  RenderInput,
  ScanFix,
  ScanStatus,
  SuggestFixes,
  SymbologyCapabilities,
} from '../types';

const MAX_FIXES = 3;
/** Diferencia de luma (0–1) entre fondo y módulos por debajo de la cual se propone contraste. */
const MIN_CONTRAST = 0.6;
/** Luma que se busca al corregir: módulos por debajo, fondo por encima. */
const DARK_LUMA = 0.2;
const LIGHT_LUMA = 0.9;
/** Caracteres o bytes a partir de los cuales conviene acortar. */
const LONG_CONTENT = 80;
/** Por debajo de este tamaño (%) ya no se reduce el logo: se quita. */
const MIN_LOGO_SIZE = 10;
/** Por debajo de esta opacidad (%) la imagen apenas se ve. */
const MIN_OPACITY = 30;

interface Context {
  status: ScanStatus;
  matrix: CodeMatrix;
  input: RenderInput;
  caps: SymbologyCapabilities;
}

type Rule = (ctx: Context) => ScanFix | null;

/* ---------- Color ---------- */

const channels = (hex: string): number[] =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

function luma(hex: string): number {
  const [r, g, b] = channels(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

const toHex = (rgb: number[]): string =>
  `#${rgb.map((c) => Math.floor(c * 255).toString(16).padStart(2, '0')).join('')}`;

/** Oscurece conservando el tono. */
function darken(hex: string): string {
  const l = luma(hex);
  return l <= DARK_LUMA ? hex : toHex(channels(hex).map((c) => (c * DARK_LUMA) / l));
}

/** Aclara mezclando con blanco. */
function lighten(hex: string): string {
  const l = luma(hex);
  if (l >= LIGHT_LUMA) return hex;
  const k = (1 - LIGHT_LUMA) / (1 - l);
  return toHex(channels(hex).map((c) => 1 - (1 - c) * k));
}

const colorsOf = (paint: Paint): string[] =>
  paint.kind === 'solid' ? [paint.color] : [paint.from, paint.to];

const mapPaint = (paint: Paint, fn: (hex: string) => string): Paint =>
  paint.kind === 'solid'
    ? { ...paint, color: fn(paint.color) }
    : { ...paint, from: fn(paint.from), to: fn(paint.to) };

/** Colores con los que se dibuja de verdad: con imagen mandan negro y blanco. */
function effectiveColors({ design, image }: RenderInput) {
  const foreground = image ? ['#000000'] : colorsOf(design.foreground);
  const background = image || design.transparent ? ['#ffffff'] : colorsOf(design.background);
  const eyes = [design.eyeFrameColor, design.eyeCenterColor].filter((c) => c !== null);
  return { foreground, background, eyes };
}

const average = (hexes: string[]): number =>
  hexes.reduce((sum, hex) => sum + luma(hex), 0) / hexes.length;

/* ---------- Reglas ---------- */

const isInverted = (input: RenderInput): boolean => {
  const { foreground, background } = effectiveColors(input);
  return average(foreground) > average(background);
};

const invert: Rule = ({ input }) => {
  if (!isInverted(input)) return null;
  const { foreground, background } = input.design;
  return {
    id: 'invert',
    message: 'Usa módulos oscuros sobre fondo claro.',
    design: {
      foreground: mapPaint(background, darken),
      background: mapPaint(foreground, lighten),
      eyeFrameColor: null,
      eyeCenterColor: null,
    },
  };
};

const contrast: Rule = ({ input }) => {
  if (isInverted(input)) return null;
  const { foreground, background, eyes } = effectiveColors(input);
  const darkest = Math.min(...background.map(luma));
  const lightest = Math.max(...foreground.concat(eyes).map(luma));
  if (darkest - lightest >= MIN_CONTRAST) return null;
  const { design, image } = input;
  const patch: Partial<DesignSettings> = {
    eyeFrameColor: design.eyeFrameColor && darken(design.eyeFrameColor),
    eyeCenterColor: design.eyeCenterColor && darken(design.eyeCenterColor),
  };
  if (!image) {
    patch.foreground = mapPaint(design.foreground, darken);
    if (!design.transparent) patch.background = mapPaint(design.background, lighten);
  }
  return {
    id: 'contrast',
    message: image ? 'Oscurece el color de los ojos.' : 'Aumenta el contraste entre módulos y fondo.',
    design: patch,
  };
};

const moduleSize: Rule = ({ input: { design, image, subject } }) => {
  if (image && (subject.subjectDot < 100 || subject.backgroundDot < 100)) {
    return {
      id: 'module-size',
      message: 'Agranda los puntos.',
      subject: { subjectDot: Math.min(100, subject.subjectDot + 30), backgroundDot: 100 },
    };
  }
  if (!image && design.moduleSize < 100) {
    const size = Math.min(100, Math.max(85, design.moduleSize + 20));
    return { id: 'module-size', message: 'Agranda los módulos.', design: { moduleSize: size } };
  }
  // Un marco de ojo redondeado también impide localizar el código en los tipos de un solo ojo.
  if (design.moduleShape === 'square' && design.eyeFrame === 'square') return null;
  return {
    id: 'module-size',
    message: 'Usa módulos y ojos cuadrados.',
    design: { moduleShape: 'square', eyeFrame: 'square' },
  };
};

const eyes: Rule = ({ input: { design }, caps }) =>
  caps.eyes && fragileEyes(design)
    ? {
        id: 'eyes',
        message: 'Usa un centro de ojo con la forma del marco.',
        design: { eyeCenter: MATCHING_CENTER[design.eyeFrame] },
      }
    : null;

const logo: Rule = ({ input: { design } }) => {
  if (!design.logo) return null;
  if (design.logoSize <= MIN_LOGO_SIZE) {
    return { id: 'logo', message: 'Quita el logo.', design: { logo: null } };
  }
  const size = Math.max(MIN_LOGO_SIZE, Math.round(design.logoSize * 0.7));
  return { id: 'logo', message: `Reduce el logo al ${size} %.`, design: { logoSize: size } };
};

const payloadLength = ({ payload }: CodeMatrix): number =>
  payload.kind === 'text' ? payload.text.length : payload.bytes.length;

/**
 * Solo compensa módulos con forma: en un código denso lo empeora. Con logo o imagen no se
 * propone: resolveDesign ya fija el nivel.
 */
const ecc: Rule = ({ matrix, input: { design }, caps }) => {
  const damaged = design.moduleShape !== 'square' || design.moduleSize < 100;
  if (!damaged || design.logo || payloadLength(matrix) >= LONG_CONTENT) return null;
  const current = caps.eccLevels.findIndex((level) => level.id === matrix.ecc);
  const next = current < 0 ? undefined : caps.eccLevels[current + 1];
  if (!next) return null;
  return {
    id: 'ecc',
    message: `Sube la corrección de errores a «${next.label}».`,
    design: { ecc: next.id },
  };
};

const quietZone: Rule = ({ input: { design, format }, caps }) => {
  const effective = format === 'stamp' ? Math.max(4, design.quietZone) : design.quietZone;
  if (effective >= caps.quietZone.default) return null;
  return {
    id: 'quiet-zone',
    message: `Amplía el margen a ${caps.quietZone.default} módulos.`,
    design: { quietZone: caps.quietZone.default },
  };
};

const protection: Rule = ({ status, input: { image, subject } }) => {
  if (!image || subject.protection >= 100) return null;
  const value = status === 'bad' ? 100 : Math.min(100, subject.protection + 25);
  return {
    id: 'protection',
    message: `Sube la protección de escaneo al ${value} %.`,
    subject: { protection: value },
  };
};

const opacity: Rule = ({ status, input: { image, adjust } }) => {
  if (!image || adjust.opacity <= MIN_OPACITY) return null;
  const value = Math.max(MIN_OPACITY, adjust.opacity - (status === 'bad' ? 40 : 20));
  return {
    id: 'opacity',
    message: `Baja la opacidad de la imagen al ${value} %.`,
    adjust: { opacity: value },
  };
};

const shorten: Rule = ({ matrix }) =>
  payloadLength(matrix) < LONG_CONTENT
    ? null
    : { id: 'shorten', message: 'Acorta el contenido: los módulos serán más grandes.' };

/** De más a menos probable. Con imagen, la imagen suele ser la causa. */
const RULES: readonly Rule[] = [invert, contrast, eyes, moduleSize, logo, ecc, quietZone, shorten];
const IMAGE_RULES: readonly Rule[] = [
  contrast,
  eyes,
  protection,
  opacity,
  logo,
  moduleSize,
  quietZone,
  shorten,
];

/** Sin propuestas si se lee bien o si no se ha podido comprobar. */
export const suggestFixes: SuggestFixes = (status, matrix, input, caps) => {
  if (status === 'ok' || status === 'unknown') return [];
  return (input.image ? IMAGE_RULES : RULES)
    .map((rule) => rule({ status, matrix, input, caps }))
    .filter((fix) => fix !== null)
    .slice(0, MAX_FIXES);
};
