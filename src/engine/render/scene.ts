// Escena: lista ordenada de capas, independiente de la salida. La pintan canvasOutput y svgOutput.
import {
  ModuleRole,
  type Box,
  type CodeMatrix,
  type ResolvedDesign,
  type RenderInput,
} from '../../types';
import { traceContour, type Cells } from './contour';
import { addImageLayers } from './imageScene';
import type { Layer } from './layer';
import { layoutFor, type Layout } from './layout';
import { placeLogo, type LogoPlacement } from './logo';
import { traceModules } from './moduleShapes';
import type { Trace } from './path';
import { addEyeColors, eyeTraces } from './patterns';
import { traceHoles } from './stamp';

export interface Scene {
  layout: Layout;
  layers: Layer[];
  /** Perforación de Stamp (se recorta de todo lo anterior). */
  holes: Trace | null;
  risk: number;
}

/** La imagen de fondo solo se admite en códigos cuadrados. */
export function usesImage(matrix: CodeMatrix, input: RenderInput): boolean {
  return input.image !== null && matrix.width === matrix.height;
}

/** Tamaño mínimo de los módulos de formato sin imagen. */
export const MIN_FORMAT_SIZE = 0.8;

export function buildScene(matrix: CodeMatrix, input: RenderInput, size: number): Scene {
  const layout = layoutFor(matrix, input, size);
  const { design, image, adjust, subject } = input;
  const canvasBox: Box = { x: 0, y: 0, width: layout.width, height: layout.height };
  const logo = placeLogo(matrix, design);
  const layers: Layer[] = [];
  let risk = 0;

  if (image && usesImage(matrix, input)) {
    risk = addImageLayers(layers, { matrix, layout, design, image, adjust, subject, logo, canvasBox });
  } else {
    if (!design.transparent) {
      layers.push({
        kind: 'fill',
        paint: design.background,
        box: canvasBox,
        alpha: 1,
        trace: (s) => s.rect(0, 0, layout.width, layout.height),
      });
    }
    addCodeLayers(layers, matrix, design, layout.code, logo);
  }

  if (logo && design.logo) layers.push({ kind: 'logo', image: design.logo, box: logoBox(logo, layout) });
  return {
    layout,
    layers,
    holes: input.format === 'stamp' ? (s) => traceHoles(s, layout.width, layout.height, layout.mod) : null,
    risk,
  };
}

/** Caja del logo en px enteros, para que se dibuje nítido. */
function logoBox(logo: LogoPlacement, { code, mod }: Layout): Box {
  const x = Math.round(code.x + logo.x * mod);
  const y = Math.round(code.y + logo.y * mod);
  return {
    x,
    y,
    width: Math.max(1, Math.round(code.x + (logo.x + logo.width) * mod) - x),
    height: Math.max(1, Math.round(code.y + (logo.y + logo.height) * mod) - y),
  };
}

/**
 * Código sin imagen. Todo lo que lleva el color del primer plano va en un único trazado: los
 * módulos contiguos comparten arista dentro del mismo relleno y no dejan costura.
 */
function addCodeLayers(
  layers: Layer[],
  m: CodeMatrix,
  design: ResolvedDesign,
  area: Box,
  logo: LogoPlacement | null,
): void {
  const grid = (): Cells => ({ width: m.width, height: m.height, on: new Uint8Array(m.width * m.height) });
  const solid = grid();
  const data = grid();
  const format = grid();
  const dataSize = design.moduleSize / 100;
  const formatSize = Math.max(MIN_FORMAT_SIZE, dataSize);
  const filled = (size: number) => design.moduleShape === 'square' && size >= 1;
  for (let i = 0; i < m.modules.length; i++) {
    if (!m.modules[i] || logo?.cleared[i]) continue;
    const role = m.roles[i];
    if (role === ModuleRole.Solid) solid.on[i] = 1;
    else if (role === ModuleRole.Data) (filled(dataSize) ? solid : data).on[i] = 1;
    else if (role === ModuleRole.Format) {
      (filled(formatSize) ? solid : formatSize === dataSize ? data : format).on[i] = 1;
    }
  }
  const style = { shape: design.moduleShape, cornerRadius: design.cornerRadius / 100 };
  const eyes = eyeTraces(m, design, area, logo);
  layers.push({
    kind: 'fill',
    paint: design.foreground,
    box: area,
    alpha: 1,
    trace: (s) => {
      traceContour(s, solid, area.x, area.y, area.width / m.width);
      traceModules(s, data, { ...style, size: dataSize }, area);
      traceModules(s, format, { ...style, size: formatSize }, area);
      for (const t of eyes.foreground) t(s);
    },
  });
  addEyeColors(layers, eyes, area);
}
