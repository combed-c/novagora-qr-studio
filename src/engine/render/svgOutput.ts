// Salida SVG de la escena: un path por capa; logo e imagen incrustados como PNG. Sin scripts ni enlaces.
import type { Box, CodeMatrix, RenderInput } from '../../types';
import { canvasToPngBlob, createCanvas, ctx2d } from '../canvas';
import { drawImageLayer } from '../image';
import { drawLogo } from './canvasOutput';
import type { Layer } from './layer';
import { svgGradient } from './paint';
import { num, SvgPath, type Trace } from './path';
import { buildScene } from './scene';

/** Lado máximo en px de los PNG incrustados: más resolución solo engorda el archivo. */
const EMBED_MAX = 2048;
/** El logo se incrusta con resolución de sobra para ampliar el SVG, sin pasar de la suya propia. */
const LOGO_MIN_EMBED = 1024;

export function escapeXml(s: string): string {
  return (
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      // Los caracteres de control no son XML válido ni escapados.
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
  );
}

function pathData(trace: Trace): string {
  const p = new SvgPath();
  trace(p);
  return p.toString();
}

async function pngDataUrl(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): Promise<string> {
  const canvas = createCanvas(w, h);
  draw(ctx2d(canvas));
  const bytes = new Uint8Array(await (await canvasToPngBlob(canvas)).arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return `data:image/png;base64,${btoa(binary)}`;
}

const boxAttrs = (b: Box) =>
  `x="${num(b.x)}" y="${num(b.y)}" width="${num(b.width)}" height="${num(b.height)}"`;

/** Imagen filtrada y con su opacidad, ya sobre blanco, recortada al área del código. */
async function pictureElement(layer: Extract<Layer, { kind: 'picture' }>): Promise<string> {
  const side = Math.max(1, Math.min(EMBED_MAX, Math.round(layer.box.width)));
  const href = await pngDataUrl(side, side, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, side, side);
    drawImageLayer(ctx, layer.image, layer.adjust, { x: 0, y: 0, size: side });
  });
  return `<image ${boxAttrs(layer.box)} preserveAspectRatio="none" href="${href}"/>`;
}

async function logoElement(layer: Extract<Layer, { kind: 'logo' }>): Promise<string> {
  const { image, box } = layer;
  const boxMajor = Math.max(box.width, box.height);
  const own = Math.max(image.width, image.height);
  const major = Math.min(EMBED_MAX, Math.max(boxMajor, Math.min(own, LOGO_MIN_EMBED)));
  const w = Math.max(1, Math.round((box.width / boxMajor) * major));
  const h = Math.max(1, Math.round((box.height / boxMajor) * major));
  const href = await pngDataUrl(w, h, (ctx) => drawLogo(ctx, image, { x: 0, y: 0, width: w, height: h }));
  return `<image ${boxAttrs(box)} preserveAspectRatio="none" href="${href}"/>`;
}

/** Hash corto del contenido: evita choques de id si se pegan varios SVG en la misma página. */
function shortHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/** SVG a `size` px de lado mayor: misma escena, mismos trazados y mismos px que el canvas. */
export async function codeToSvg(matrix: CodeMatrix, input: RenderInput, size: number): Promise<string> {
  const scene = buildScene(matrix, input, size);
  const { width, height } = scene.layout;
  const traced = scene.layers.map((l) => (l.kind === 'fill' ? pathData(l.trace) : ''));
  const prefix = `q${shortHash(JSON.stringify(input.design.foreground) + width + traced.join(''))}`;

  const defs: string[] = [];
  const body: string[] = [];
  for (let i = 0; i < scene.layers.length; i++) {
    const layer = scene.layers[i];
    if (layer.kind === 'picture') {
      body.push(await pictureElement(layer));
    } else if (layer.kind === 'logo') {
      body.push(await logoElement(layer));
    } else if (traced[i]) {
      const id = `${prefix}-${i}`;
      const gradient = svgGradient(layer.paint, layer.box, id);
      if (gradient) defs.push(gradient);
      const fill = layer.paint.kind === 'solid' ? escapeXml(layer.paint.color) : `url(#${id})`;
      const alpha = layer.alpha < 1 ? ` fill-opacity="${layer.alpha}"` : '';
      body.push(`<path fill="${fill}"${alpha} d="${traced[i]}"/>`);
    }
  }

  let content = body.join('\n');
  if (scene.holes) {
    const id = `${prefix}-stamp`;
    defs.push(
      `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}">` +
        `<path fill="#ffffff" d="M0 0H${width}V${height}H0Z"/>` +
        `<path fill="#000000" d="${pathData(scene.holes)}"/></mask>`,
    );
    content = `<g mask="url(#${id})">\n${content}\n</g>`;
  }
  // El título lleva la variante, nunca el contenido: puede ser una contraseña de wifi.
  const title = escapeXml(`Código ${matrix.variant}`.trim());
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">`,
    `<title>${title}</title>`,
    ...(defs.length ? [`<defs>${defs.join('')}</defs>`] : []),
    content,
    '</svg>',
    '',
  ].join('\n');
}
