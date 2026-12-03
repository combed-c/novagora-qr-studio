// Contorno del sujeto: solo en la vista previa con imagen. Nunca se exporta.
import { PREVIEW_SIZE, type Box, type CodeRenderOptions, type SubjectSettings } from '../../types';
import { subjectGeometry } from '../mask';

/** design.md: amarillo regla sobre subrayado oscuro. */
export const OUTLINE_ACCENT = '#F2C230';
const OUTLINE_UNDERLAY = 'rgba(23, 33, 43, 0.6)';
/** Acento al 12 %: solo mientras se arrastra el sujeto (en reposo no tiñe el código). */
const OUTLINE_FILL = 'rgba(242, 194, 48, 0.12)';

function subjectPath(ctx: CanvasRenderingContext2D, subject: SubjectSettings, area: Box, cornerMax: number): void {
  const g = subjectGeometry(subject);
  const cx = area.x + g.cx * area.width;
  const cy = area.y + g.cy * area.height;
  const rx = g.rx * area.width;
  const ry = g.ry * area.height;
  ctx.beginPath();
  if (subject.shape !== 'rect') {
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    return;
  }
  const rad = Math.max(0, Math.min(rx, ry, cornerMax));
  const x0 = cx - rx;
  const y0 = cy - ry;
  const x1 = cx + rx;
  const y1 = cy + ry;
  ctx.moveTo(x0 + rad, y0);
  ctx.arcTo(x1, y0, x1, y1, rad);
  ctx.arcTo(x1, y1, x0, y1, rad);
  ctx.arcTo(x0, y1, x0, y0, rad);
  ctx.arcTo(x0, y0, x1, y0, rad);
  ctx.closePath();
}

export function drawOutline(
  ctx: CanvasRenderingContext2D,
  subject: SubjectSettings,
  area: Box,
  canvasSide: number,
  activeDrag: CodeRenderOptions['activeDrag'],
): void {
  const s = canvasSide / PREVIEW_SIZE;
  const active = activeDrag === 'subject';
  const lw = (active ? 4 : 3) * s;
  ctx.save();
  ctx.globalAlpha = activeDrag === 'image' ? 0.45 : 1;
  subjectPath(ctx, subject, area, 28 * s);
  if (active) {
    ctx.fillStyle = OUTLINE_FILL;
    ctx.fill();
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.setLineDash([]);
  ctx.strokeStyle = OUTLINE_UNDERLAY;
  ctx.lineWidth = lw + 2 * s;
  ctx.stroke();
  // Discontinuo 12/9 en reposo; continuo mientras se arrastra el sujeto.
  ctx.setLineDash(active ? [] : [12 * s, 9 * s]);
  ctx.strokeStyle = OUTLINE_ACCENT;
  ctx.lineWidth = lw;
  ctx.stroke();
  ctx.restore();
}
