// checkDesign: avisos inmediatos, sin renderizar. La verificación con lector tiene la última palabra.
import type { CheckDesign, DesignWarning, EyeCenterShape, EyeFrameShape, Paint, ResolvedDesign } from '../../types';
import { shapeArea } from './moduleShapes';
import { samplePaint, WHITE, type Rgb } from './paint';

/** Contraste WCAG mínimo entre el peor punto del código y el peor del fondo. */
export const MIN_CONTRAST = 3;
/** Diferencia mínima de luma (0–1): es lo que ve un lector, que trabaja en gris. */
export const MIN_LUMA_GAP = 0.4;
/** Lado equivalente (√área) del módulo por debajo del cual se avisa, en fracción del módulo. */
const SMALL_MODULE = 0.6;
/** Fracción del máximo del logo a partir de la cual se avisa. */
const BIG_LOGO = 0.85;

/** Luma Rec.601 en 0–1: la conversión a gris de los lectores. */
export function luma([r, g, b]: Rgb): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** Luminancia relativa WCAG 2. */
function luminance(c: Rgb): number {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function wcagContrast(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const mean = (cs: readonly Rgb[]) => cs.reduce((acc, c) => acc + luma(c), 0) / cs.length;

/**
 * ¿Se distinguen en cualquier punto? `darkInk` fija qué lado debe ser el oscuro. Se comparan todas
 * las parejas porque los degradados de código y fondo no tienen por qué coincidir.
 */
function readable(ink: readonly Rgb[], paper: readonly Rgb[], darkInk: boolean): boolean {
  return ink.every((i) =>
    paper.every((p) => {
      const gap = darkInk ? luma(p) - luma(i) : luma(i) - luma(p);
      return gap >= MIN_LUMA_GAP && wcagContrast(i, p) >= MIN_CONTRAST;
    }),
  );
}

/** Centro que acompaña a cada marco: con él se leen todas las formas de módulo probadas. */
export const MATCHING_CENTER: Record<EyeFrameShape, EyeCenterShape> = {
  square: 'square',
  leaf: 'square',
  rounded: 'rounded',
  circle: 'circle',
};

/**
 * Parejas de marco y centro que jsQR pierde a menudo (medido: 10 QR × 7 estilos × 16 parejas; zxing
 * las lee todas). El rombo solo aguanta en marco circular; un centro redondo en un marco con esquina
 * necesita módulos que llenen su celda.
 */
export function fragileEyes(
  d: Pick<ResolvedDesign, 'eyeFrame' | 'eyeCenter' | 'moduleShape' | 'moduleSize'>,
): boolean {
  if (d.eyeFrame === 'circle') return false;
  const loose = d.moduleSize < 100 || d.moduleShape === 'circle' || d.moduleShape === 'diamond';
  if (d.eyeCenter === 'diamond') return loose || d.eyeFrame !== 'rounded';
  return loose && d.eyeFrame !== 'rounded' && d.eyeCenter !== 'square';
}

export const checkDesign: CheckDesign = (design, caps) => {
  const out: DesignWarning[] = [];
  const background: Paint = design.transparent ? WHITE : design.background;
  const ink = samplePaint(design.foreground);
  const paper = samplePaint(background);
  const darkInk = mean(ink) <= mean(paper);

  if (!readable(ink, paper, darkInk)) {
    out.push({
      id: 'contrast',
      message: design.transparent
        ? 'Poco contraste sobre blanco. Oscurece el color del código.'
        : darkInk
          ? 'Poco contraste. Oscurece el código o aclara el fondo.'
          : 'Poco contraste. Aclara el código u oscurece el fondo.',
    });
  }
  if (caps.eyes) {
    const eyes = [design.eyeFrameColor, design.eyeCenterColor].filter((c): c is string => c !== null);
    if (eyes.some((color) => !readable(samplePaint({ kind: 'solid', color }), paper, darkInk))) {
      out.push({
        id: 'eye-contrast',
        message: darkInk
          ? 'Los ojos se confunden con el fondo. Elige un color más oscuro.'
          : 'Los ojos se confunden con el fondo. Elige un color más claro.',
      });
    }
  }
  if (caps.eyes && fragileEyes(design)) {
    out.push({
      id: 'eyes',
      message: 'Algunos lectores no reconocen esta pareja de marco y centro. Usa un centro con la forma del marco.',
    });
  }
  if (!darkInk && !caps.inverted) {
    out.push({
      id: 'inverted',
      message: 'Código claro sobre fondo oscuro: muchos lectores no lo leen. Intercambia los colores.',
    });
  }
  if (design.transparent) {
    out.push({
      id: 'transparent',
      message: 'Sin fondo: colócalo sobre una superficie clara y lisa.',
    });
  }
  const side = (design.moduleSize / 100) * Math.sqrt(shapeArea(design.moduleShape, design.cornerRadius / 100));
  if (side < SMALL_MODULE) {
    out.push({
      id: 'module-size',
      message: 'Módulos pequeños: costará leerlo de lejos o impreso en pequeño. Aumenta su tamaño.',
    });
  }
  if (design.logo && caps.logo && design.logoSize > caps.logo.maxSize * BIG_LOGO) {
    out.push({
      id: 'logo-size',
      message: 'El logo está cerca del límite. Redúcelo si la lectura falla.',
    });
  }
  if (design.quietZone < caps.quietZone.default) {
    out.push({
      id: 'quiet-zone',
      message: `Margen justo. Sube a ${caps.quietZone.default} módulos o deja espacio libre alrededor.`,
    });
  }
  return out;
};
