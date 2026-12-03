// Salida canvas de la escena: vista previa, verificación y PNG.
import type { Box, LoadedImage, RenderCode } from '../../types';
import { ctx2d } from '../canvas';
import { drawImageLayer } from '../image';
import type { Layer } from './layer';
import { drawOutline } from './outline';
import { canvasFill } from './paint';
import { buildScene, usesImage, type Scene } from './scene';

type Ctx = CanvasRenderingContext2D;

function reset(ctx: Ctx): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.setLineDash([]);
}

/** Logo con suavizado de alta calidad. */
export function drawLogo(ctx: Ctx, logo: LoadedImage, box: Box): void {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(logo.source, box.x, box.y, box.width, box.height);
}

function paintLayer(ctx: Ctx, layer: Layer): void {
  if (layer.kind === 'picture') {
    const { x, y, width } = layer.box; // área siempre cuadrada
    drawImageLayer(ctx, layer.image, layer.adjust, { x, y, size: width });
  } else if (layer.kind === 'logo') {
    drawLogo(ctx, layer.image, layer.box);
  } else {
    ctx.globalAlpha = layer.alpha;
    ctx.fillStyle = canvasFill(ctx, layer.paint, layer.box);
    ctx.beginPath();
    layer.trace(ctx);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function paintScene(ctx: Ctx, scene: Scene): void {
  for (const layer of scene.layers) paintLayer(ctx, layer);
  if (!scene.holes) return;
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  scene.holes(ctx);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}

export const renderCode: RenderCode = (canvas, matrix, input, options) => {
  const scene = buildScene(matrix, input, options.size);
  const { width, height, mod, quietZone, code } = scene.layout;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = ctx2d(canvas);
  reset(ctx);
  ctx.clearRect(0, 0, width, height);
  paintScene(ctx, scene);
  const { subject } = input;
  if (options.preview && usesImage(matrix, input) && subject.showOutline && subject.shape !== 'off') {
    drawOutline(ctx, subject, code, width, options.activeDrag);
  }
  reset(ctx);
  return { width, height, modulePx: mod, codeRect: code, quietZone, risk: scene.risk };
};
