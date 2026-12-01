// Render completo del QR en un lienzo 2D (preview, verificación y exportación).
import {
  PREVIEW_SIZE,
  QUIET_ZONE,
  VERIFY_SIZE,
  type AppState,
  type CanvasLike,
  type ExportScale,
  type Rect,
  type RenderOptions,
  type RenderResult,
  type SubjectSettings,
} from '../types';
import { canvasToPngBlob, createCanvas, ctx2d, type Ctx2D } from './canvas';
import { buildMatrix, normalizeContent } from './content';
import { drawImageLayer, moduleLumaGrid } from './image';
import { baseDotFraction, clamp, dotSidePx, makeSubjectMask, subjectGeometry } from './mask';
import { alignmentCenters, classifyModules, ModuleKind } from './modules';
import { protectCell } from './protection';

export const QR_DARK = '#000000';
export const QR_LIGHT = '#ffffff';
/** Contorno del sujeto (design.md: amarillo regla sobre subrayado oscuro). */
export const OUTLINE_ACCENT = '#F2C230';
export const OUTLINE_UNDERLAY = 'rgba(23, 33, 43, 0.6)';

/* ------------------------------------------------------------------ */
/* Tamaños                                                             */
/* ------------------------------------------------------------------ */

/** Lado de exportación para `n` módulos (fórmula exacta del contrato / research §6.7). */
export function outputSizeForModules(n: number, scale: number): number {
  const e = n + 2 * QUIET_ZONE;
  const target = Math.max(720, e * 18) * scale;
  const pxMod = clamp(Math.round(target / e), 1, Math.floor(10000 / e));
  return e * pxMod;
}

export function getOutputSize(state: AppState, scale: ExportScale): number | null {
  const m = buildMatrix(normalizeContent(state.url));
  return m ? outputSizeForModules(m.size, scale) : null;
}

/* ------------------------------------------------------------------ */
/* Stamp                                                               */
/* ------------------------------------------------------------------ */

export interface StampGeometry {
  holes: number;
  step: number;
  radius: number;
}

/** research §7: huecos = max(8, round(N/(módulo·2.2))); paso = N/huecos; radio = paso·0.3. */
export function stampGeometry(size: number, modulePx: number): StampGeometry {
  const holes = Math.max(8, Math.round(size / (modulePx * 2.2)));
  const step = size / holes;
  return { holes, step, radius: step * 0.3 };
}

function perforate(ctx: Ctx2D, size: number, modulePx: number): void {
  const { holes, step, radius } = stampGeometry(size, modulePx);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  const circle = (x: number, y: number) => {
    ctx.moveTo(x + radius, y);
    ctx.arc(x, y, radius, 0, Math.PI * 2);
  };
  for (let k = 0; k <= holes; k++) {
    const t = k * step;
    circle(t, 0);
    circle(t, size);
    if (k > 0 && k < holes) {
      circle(0, t);
      circle(size, t);
    }
  }
  ctx.fill();
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Contorno del sujeto (solo preview)                                  */
/* ------------------------------------------------------------------ */

function subjectPath(ctx: Ctx2D, subject: SubjectSettings, area: Rect, cornerMax: number): void {
  const g = subjectGeometry(subject);
  const cx = area.x + g.cx * area.size;
  const cy = area.y + g.cy * area.size;
  const rx = g.rx * area.size;
  const ry = g.ry * area.size;
  ctx.beginPath();
  if (subject.shape === 'rect') {
    const rad = Math.max(0, Math.min(rx, ry, cornerMax));
    const x0 = cx - rx;
    const y0 = cy - ry;
    const x1 = cx + rx;
    const y1 = cy + ry;
    ctx.moveTo(x0 + rad, y0);
    ctx.lineTo(x1 - rad, y0);
    ctx.arcTo(x1, y0, x1, y0 + rad, rad);
    ctx.lineTo(x1, y1 - rad);
    ctx.arcTo(x1, y1, x1 - rad, y1, rad);
    ctx.lineTo(x0 + rad, y1);
    ctx.arcTo(x0, y1, x0, y1 - rad, rad);
    ctx.lineTo(x0, y0 + rad);
    ctx.arcTo(x0, y0, x0 + rad, y0, rad);
    ctx.closePath();
  } else {
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  }
}

function drawOutline(
  ctx: Ctx2D,
  subject: SubjectSettings,
  area: Rect,
  size: number,
  activeDrag: RenderOptions['activeDrag'],
): void {
  const s = size / PREVIEW_SIZE;
  const active = activeDrag === 'subject';
  const dimmed = activeDrag === 'image';
  const lw = (active ? 4 : 3) * s;
  ctx.save();
  ctx.globalAlpha = dimmed ? 0.45 : 1;
  subjectPath(ctx, subject, area, 28 * s);
  // Relleno acento 12 % solo mientras se arrastra el sujeto (en reposo no tiñe el QR).
  if (active) {
    ctx.fillStyle = 'rgba(242, 194, 48, 0.12)';
    ctx.fill();
  }
  // Subrayado oscuro continuo para que el amarillo se lea sobre blanco y sobre fotos claras.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.setLineDash([]);
  ctx.strokeStyle = OUTLINE_UNDERLAY;
  ctx.lineWidth = lw + 2 * s;
  ctx.stroke();
  // Trazo acento: discontinuo 12/9 (continuo mientras se arrastra el sujeto).
  ctx.setLineDash(active ? [] : [12 * s, 9 * s]);
  ctx.strokeStyle = OUTLINE_ACCENT;
  ctx.lineWidth = lw;
  ctx.stroke();
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Render                                                              */
/* ------------------------------------------------------------------ */

/** Niveles de cuantización del velo (para agrupar rectángulos en pocos fill()). */
const VEIL_LEVELS = 16;

function fillRects(ctx: Ctx2D, rects: number[], color: string): void {
  if (rects.length === 0) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < rects.length; i += 4) ctx.rect(rects[i], rects[i + 1], rects[i + 2], rects[i + 3]);
  ctx.fill();
}

function resetContext(ctx: Ctx2D): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.setLineDash([]);
}

export function renderQR(
  canvas: CanvasLike,
  state: AppState,
  scale: ExportScale,
  options: RenderOptions = {},
): RenderResult {
  const format = options.format ?? state.output.format;
  const text = normalizeContent(state.url);
  const matrix = buildMatrix(text);
  const requested = options.size ?? (matrix ? outputSizeForModules(matrix.size, scale) : VERIFY_SIZE);
  const size = Math.max(1, Math.round(requested));
  if (canvas.width !== size || canvas.height !== size) {
    canvas.width = size;
    canvas.height = size;
  }
  const ctx = ctx2d(canvas);
  resetContext(ctx);
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = QR_LIGHT;
  ctx.fillRect(0, 0, size, size);

  if (!matrix) {
    return {
      size,
      moduleCount: 0,
      modulePx: 0,
      qrRect: { x: 0, y: 0, size },
      tooLong: true,
      risk: 0,
      encodedText: text,
    };
  }

  const n = matrix.size;
  const mod = size / (n + 2 * QUIET_ZONE);
  const q0 = QUIET_ZONE * mod;
  const area: Rect = { x: q0, y: q0, size: n * mod };
  const { image, adjust, subject } = state;

  // 1. Imagen (solo en el área de datos), sobre el blanco.
  if (image) drawImageLayer(ctx, image, adjust, area);

  // 2. Puntos, velos y timing.
  const luma = moduleLumaGrid(image, adjust, n);
  const kinds = classifyModules(n);
  const mask = makeSubjectMask(subject);
  const p = clamp(subject.protection, 0, 100) / 100;
  const allowVeil = !!image && adjust.opacity > 0;
  const sd = subject.subjectDot;
  const bd = subject.backgroundDot;

  const darkDots: number[] = [];
  const lightDots: number[] = [];
  const darkFull: number[] = [];
  const lightFull: number[] = [];
  const veils: Array<{ dark: number[]; light: number[] }> = [];
  for (let i = 0; i <= VEIL_LEVELS; i++) veils.push({ dark: [], light: [] });
  const fixedSide = dotSidePx(mod, 1);
  const overlap = 0.3;
  let dataDots = 0;
  let risky = 0;

  for (let r = 0; r < n; r++) {
    const y0 = q0 + r * mod;
    for (let c = 0; c < n; c++) {
      const idx = r * n + c;
      const kind = kinds[idx];
      if (kind === ModuleKind.Skip) continue;
      const dark = matrix.isDark(r, c);
      const x0 = q0 + c * mod;
      if (kind === ModuleKind.Full) {
        (dark ? darkFull : lightFull).push(x0 - overlap / 2, y0 - overlap / 2, mod + overlap, mod + overlap);
        continue;
      }
      let side = fixedSide;
      if (kind === ModuleKind.Dot) {
        const m = mask((c + 0.5) / n, (r + 0.5) / n);
        const cell = protectCell(dark, baseDotFraction(sd, bd, m), luma[idx], p, allowVeil);
        dataDots++;
        if (cell.risky) risky++;
        if (cell.veil > 0.004) {
          const level = Math.min(VEIL_LEVELS, Math.ceil(cell.veil * VEIL_LEVELS));
          const bucket = veils[level];
          (dark ? bucket.dark : bucket.light).push(x0, y0, mod, mod);
        }
        side = dotSidePx(mod, cell.frac);
      }
      if (side <= 0) continue;
      const off = (mod - side) / 2;
      (dark ? darkDots : lightDots).push(x0 + off, y0 + off, side, side);
    }
  }

  for (let level = 1; level <= VEIL_LEVELS; level++) {
    const bucket = veils[level];
    if (bucket.dark.length === 0 && bucket.light.length === 0) continue;
    ctx.globalAlpha = level / VEIL_LEVELS;
    fillRects(ctx, bucket.dark, QR_DARK);
    fillRects(ctx, bucket.light, QR_LIGHT);
  }
  ctx.globalAlpha = 1;
  fillRects(ctx, lightFull, QR_LIGHT);
  fillRects(ctx, darkFull, QR_DARK);
  fillRects(ctx, lightDots, QR_LIGHT);
  fillRects(ctx, darkDots, QR_DARK);

  // 3. Patrones de alineación (encima, sólidos).
  const sq = (row: number, col: number, w: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(q0 + col * mod, q0 + row * mod, w * mod, w * mod);
  };
  for (const [ar, ac] of alignmentCenters(matrix.version)) {
    sq(ar - 2.35, ac - 2.35, 5.7, QR_LIGHT);
    sq(ar - 2, ac - 2, 5, QR_DARK);
    sq(ar - 1, ac - 1, 3, QR_LIGHT);
    sq(ar, ac, 1, QR_DARK);
  }
  // 4. Finders con separador (encima, sólidos).
  for (const [fr, fc] of [
    [0, 0],
    [0, n - 7],
    [n - 7, 0],
  ] as const) {
    sq(fr - 1, fc - 1, 9, QR_LIGHT);
    sq(fr, fc, 7, QR_DARK);
    sq(fr + 1, fc + 1, 5, QR_LIGHT);
    sq(fr + 2, fc + 2, 3, QR_DARK);
  }

  // 5. Stamp: perforación del borde.
  if (format === 'stamp') perforate(ctx, size, mod);

  // 6. Contorno del sujeto (solo vista previa).
  if (options.preview && subject.showOutline && subject.shape !== 'off') {
    drawOutline(ctx, subject, area, size, options.activeDrag ?? null);
  }
  resetContext(ctx);

  return {
    size,
    moduleCount: n,
    modulePx: mod,
    qrRect: area,
    tooLong: false,
    risk: dataDots > 0 ? risky / dataDots : 0,
    encodedText: text,
  };
}

/** Renderiza a la escala pedida en un lienzo aparte (sin contorno) y devuelve el PNG. */
export async function exportPNG(state: AppState, scale: ExportScale): Promise<Blob> {
  const size = getOutputSize(state, scale);
  if (size === null) throw new Error('El enlace es demasiado largo para un código QR.');
  const canvas = createCanvas(size, size);
  renderQR(canvas, state, scale, { size, preview: false });
  return canvasToPngBlob(canvas);
}
