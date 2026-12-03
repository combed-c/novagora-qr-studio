// Colocación segura del logo: centrado, sin pisar módulos funcionales y con un tope de datos tapados.
import { ModuleRole, type CodeMatrix, type CodePattern, type DesignSettings } from '../../types';

/** Caja del logo en módulos (coordenadas del código) y módulos que se quitan debajo. */
export interface LogoPlacement {
  x: number;
  y: number;
  width: number;
  height: number;
  /** 1 = módulo que no se dibuja. Todo a 0 si logoClear es false. */
  cleared: Uint8Array;
  /** Alineación central que el hueco sustituye (códigos grandes con patrón en el centro). */
  dropped: CodePattern | null;
}

type LogoDesign = Pick<DesignSettings, 'logo' | 'logoSize' | 'logoClear' | 'logoMargin'>;

/**
 * Fracción máxima de datos que puede dañar el logo. Lo que se corrige son palabras de código
 * de 8 módulos vecinos (2×4 en QR): un hueco de W×H módulos toca unas (W+1)(H+3)/8 palabras.
 */
export const LOGO_DAMAGE_BUDGET = 0.235;
/** Por debajo de este lado (módulos) el logo no se distingue: no se dibuja. */
export const LOGO_MIN_MODULES = 2;
const EPS = 1e-6;

/** Alineación que contiene el centro exacto del código: es la única pieza que el logo puede tapar. */
function centralAlignment(m: CodeMatrix): CodePattern | null {
  const cx = m.width / 2;
  const cy = m.height / 2;
  return (
    m.patterns.find(
      (p) => p.kind === 'alignment' && p.x < cx && p.x + p.size > cx && p.y < cy && p.y + p.size > cy,
    ) ?? null
  );
}

/** null si no hay logo o no cabe ninguno sin tapar módulos funcionales. */
export function placeLogo(m: CodeMatrix, design: LogoDesign): LogoPlacement | null {
  const { logo } = design;
  if (!logo || logo.width <= 0 || logo.height <= 0 || design.logoSize <= 0) return null;
  const side = (Math.min(m.width, m.height) * design.logoSize) / 100;
  const k = side / Math.max(logo.width, logo.height);
  const w = logo.width * k;
  const h = logo.height * k;
  const cx = m.width / 2;
  const cy = m.height / 2;
  const central = centralAlignment(m);
  const inCentral = (x: number, y: number) =>
    !!central && x >= central.x && x < central.x + central.size && y >= central.y && y < central.y + central.size;

  // Mayor escala que no pisa ningún módulo funcional.
  let t = 1;
  let data = 0;
  for (let y = 0; y < m.height; y++) {
    for (let x = 0; x < m.width; x++) {
      if (m.roles[y * m.width + x] === ModuleRole.Data) {
        data++;
        continue;
      }
      if (inCentral(x, y)) continue;
      const dx = Math.max(0, Math.abs(x + 0.5 - cx) - 0.5);
      const dy = Math.max(0, Math.abs(y + 0.5 - cy) - 0.5);
      t = Math.min(t, Math.max(dx / (w / 2), dy / (h / 2)));
    }
  }

  // Tope de datos dañados: se reduce poco a poco hasta cumplirlo.
  const margin = design.logoClear ? design.logoMargin : 0;
  let span = coveredSpan(m, w * t, h * t, margin);
  while (t > 0 && (span.cols + 1) * (span.rows + 3) > data * LOGO_DAMAGE_BUDGET) {
    t = t > 0.02 ? t - 0.01 : 0;
    span = coveredSpan(m, w * t, h * t, margin);
  }
  if (Math.max(w, h) * t < LOGO_MIN_MODULES) return null;

  const cleared = new Uint8Array(m.width * m.height);
  let dropped: CodePattern | null = null;
  if (design.logoClear) {
    for (let y = span.y0; y < span.y0 + span.rows; y++) {
      for (let x = span.x0; x < span.x0 + span.cols; x++) {
        if (m.roles[y * m.width + x] === ModuleRole.Data) cleared[y * m.width + x] = 1;
        else if (inCentral(x, y)) dropped = central;
      }
    }
    // Media alineación asomando confunde más que ninguna: si el hueco la toca, se quita entera.
    if (dropped) {
      for (let y = dropped.y; y < dropped.y + dropped.size; y++) {
        for (let x = dropped.x; x < dropped.x + dropped.size; x++) cleared[y * m.width + x] = 1;
      }
    }
  }
  return { x: cx - (w * t) / 2, y: cy - (h * t) / 2, width: w * t, height: h * t, cleared, dropped };
}

/**
 * Módulos enteros bajo el logo + margen. Con margen se conserva el módulo al que el margen
 * muerde medio módulo o menos; sin margen, basta con que el logo lo toque para quitarlo.
 */
function coveredSpan(
  m: CodeMatrix,
  w: number,
  h: number,
  margin: number,
): { x0: number; y0: number; cols: number; rows: number } {
  const slack = Math.min(0.5, margin) + EPS;
  const axis = (n: number, size: number): [number, number] => {
    const half = size / 2 + margin - slack;
    const first = Math.max(0, Math.floor(n / 2 - half));
    const last = Math.min(n, Math.ceil(n / 2 + half));
    return [first, Math.max(0, last - first)];
  };
  const [x0, cols] = axis(m.width, w);
  const [y0, rows] = axis(m.height, h);
  return { x0, y0, cols, rows };
}
