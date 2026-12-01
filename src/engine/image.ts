// Imagen: filtros por píxel, caché, transformación "cover" y muestreo de luminancia.
import type { CanvasLike, ImageAdjust, LoadedImage, Rect } from '../types';
import { MSG_NO_CONTEXT, createCanvas, ctx2d } from './canvas';
import { clamp } from './mask';

/* ------------------------------------------------------------------ */
/* Filtros                                                             */
/* ------------------------------------------------------------------ */

type FilterParams = Pick<ImageAdjust, 'brightness' | 'contrast' | 'saturation'>;

export function isIdentityFilter(a: FilterParams): boolean {
  return a.brightness === 1 && a.contrast === 1 && a.saturation === 1;
}

/**
 * Filtro por píxel (research §10.4), in situ sobre RGBA:
 *   v' = (v·brillo − 127.5)·contraste + 127.5
 *   saturación: interpola hacia la luma Rec.709 (.2126/.7152/.0722); clamp 0–255.
 */
export function applyFilters(data: Uint8ClampedArray, a: FilterParams): void {
  const b = a.brightness;
  const c = a.contrast;
  const s = a.saturation;
  // Tabla para brillo+contraste (depende solo del canal).
  const lut = new Float32Array(256);
  for (let v = 0; v < 256; v++) lut[v] = (v * b - 127.5) * c + 127.5;
  const satIdentity = s === 1;
  for (let i = 0; i < data.length; i += 4) {
    let r = lut[data[i]];
    let g = lut[data[i + 1]];
    let bl = lut[data[i + 2]];
    if (!satIdentity) {
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
      r = y + (r - y) * s;
      g = y + (g - y) * s;
      bl = y + (bl - y) * s;
    }
    data[i] = r; // Uint8ClampedArray hace clamp y redondeo
    data[i + 1] = g;
    data[i + 2] = bl;
  }
}

/* ------------------------------------------------------------------ */
/* Caché de imagen filtrada                                            */
/* ------------------------------------------------------------------ */

const sourceIds = new WeakMap<object, number>();
let nextSourceId = 1;
function sourceId(src: CanvasImageSource): number {
  const key = src as unknown as object;
  let id = sourceIds.get(key);
  if (id === undefined) {
    id = nextSourceId++;
    sourceIds.set(key, id);
  }
  return id;
}

export interface Drawable {
  source: CanvasImageSource;
  width: number;
  height: number;
  /** Identificador estable para claves de caché. */
  key: string;
}

const FILTER_CACHE_MAX = 4;
const filterCache = new Map<string, Drawable>();

function nextPow2(x: number): number {
  return 2 ** Math.ceil(Math.log2(Math.max(1, x)));
}

/**
 * Fuente dibujable con los filtros aplicados. Se filtra a una resolución suficiente para
 * `neededShortSide` px en el lado corto (escalones potencia de 2, 256–4096) y se cachea
 * por (imagen, brillo, contraste, saturación, resolución).
 */
export function getFilteredImage(img: LoadedImage, adjust: FilterParams, neededShortSide: number): Drawable {
  const id = sourceId(img.source);
  if (isIdentityFilter(adjust)) {
    return { source: img.source, width: img.width, height: img.height, key: `${id}|id` };
  }
  const tier = clamp(nextPow2(neededShortSide), 256, 4096);
  const f = Math.min(1, tier / Math.max(1, Math.min(img.width, img.height)));
  const w = Math.max(1, Math.round(img.width * f));
  const h = Math.max(1, Math.round(img.height * f));
  const key = `${id}|${adjust.brightness}|${adjust.contrast}|${adjust.saturation}|${w}x${h}`;
  const hit = filterCache.get(key);
  if (hit) {
    filterCache.delete(key);
    filterCache.set(key, hit);
    return hit;
  }
  const canvas = createCanvas(w, h);
  const ctx = ctx2d(canvas, true);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img.source, 0, 0, w, h);
  try {
    const data = ctx.getImageData(0, 0, w, h);
    applyFilters(data.data, adjust);
    ctx.putImageData(data, 0, 0);
  } catch {
    /* lienzo contaminado (SVG exótico): se usa sin filtros */
  }
  const entry: Drawable = { source: canvas as unknown as CanvasImageSource, width: w, height: h, key };
  filterCache.set(key, entry);
  if (filterCache.size > FILTER_CACHE_MAX) {
    const oldest = filterCache.keys().next().value;
    if (oldest !== undefined) filterCache.delete(oldest);
  }
  return entry;
}

/* ------------------------------------------------------------------ */
/* Transformación cover                                                */
/* ------------------------------------------------------------------ */

/**
 * Rectángulo destino de la imagen dentro del área QR (research §10.4):
 * escala = max(lado/ancho, lado/alto)·zoom; centrada y desplazada posX/100·lado/2.
 */
export function coverRect(
  imgW: number,
  imgH: number,
  area: Rect,
  adjust: Pick<ImageAdjust, 'zoom' | 'posX' | 'posY'>,
): { x: number; y: number; w: number; h: number } {
  const side = area.size;
  const scale = Math.max(side / imgW, side / imgH) * adjust.zoom;
  const w = imgW * scale;
  const h = imgH * scale;
  const cx = area.x + side / 2 + (adjust.posX / 100) * (side / 2);
  const cy = area.y + side / 2 + (adjust.posY / 100) * (side / 2);
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

/** Dibuja la imagen (filtrada, con opacidad) recortada al área. El fondo blanco ya debe estar pintado. */
export function drawImageLayer(
  ctx: CanvasRenderingContext2D,
  img: LoadedImage,
  adjust: ImageAdjust,
  area: Rect,
): void {
  const opacity = clamp(adjust.opacity, 0, 100) / 100;
  if (opacity <= 0) return;
  const d = getFilteredImage(img, adjust, area.size * adjust.zoom);
  const r = coverRect(img.width, img.height, area, adjust);
  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x, area.y, area.size, area.size);
  ctx.clip();
  ctx.globalAlpha = opacity;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(d.source, 0, 0, d.width, d.height, r.x, r.y, r.w, r.h);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Luminancia por módulo                                               */
/* ------------------------------------------------------------------ */

/** Px por módulo del muestreo de luminancia. */
export const LUMA_PX_PER_MODULE = 4;

const lumaCache = new Map<string, Float32Array>();
const LUMA_CACHE_MAX = 4;
let lumaCanvas: CanvasLike | null = null;

/**
 * Luma media (0–1, Rec.709 sobre valores sRGB) de la imagen renderizada —filtros y
 * opacidad sobre blanco— bajo cada módulo del área de datos. Indexado r·n + c.
 * Se calcula una vez por combinación de parámetros en una rejilla pequeña (n·4 px).
 */
export function moduleLumaGrid(img: LoadedImage | null, adjust: ImageAdjust, n: number): Float32Array {
  const opacity = clamp(adjust.opacity, 0, 100) / 100;
  if (!img || opacity <= 0) return whiteGrid(n);
  const k = LUMA_PX_PER_MODULE;
  const side = n * k;
  const d = getFilteredImage(img, adjust, 256);
  const key = `${d.key}|${adjust.zoom}|${adjust.posX}|${adjust.posY}|${opacity}|${n}`;
  const hit = lumaCache.get(key);
  if (hit) return hit;

  if (!lumaCanvas) lumaCanvas = createCanvas(side, side);
  if (lumaCanvas.width !== side || lumaCanvas.height !== side) {
    lumaCanvas.width = side;
    lumaCanvas.height = side;
  }
  const ctx = ctx2d(lumaCanvas, true);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, side, side);
  const r = coverRect(img.width, img.height, { x: 0, y: 0, size: side }, adjust);
  ctx.globalAlpha = opacity;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(d.source, 0, 0, d.width, d.height, r.x, r.y, r.w, r.h);
  ctx.globalAlpha = 1;

  const grid = new Float32Array(n * n);
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, side, side).data;
  } catch {
    return whiteGrid(n);
  }
  const inv = 1 / (255 * k * k);
  for (let mr = 0; mr < n; mr++) {
    for (let mc = 0; mc < n; mc++) {
      let acc = 0;
      for (let y = 0; y < k; y++) {
        let i = ((mr * k + y) * side + mc * k) * 4;
        for (let x = 0; x < k; x++, i += 4) {
          acc += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
        }
      }
      grid[mr * n + mc] = acc * inv;
    }
  }
  lumaCache.set(key, grid);
  if (lumaCache.size > LUMA_CACHE_MAX) {
    const oldest = lumaCache.keys().next().value;
    if (oldest !== undefined) lumaCache.delete(oldest);
  }
  return grid;
}

const whiteGrids = new Map<number, Float32Array>();
function whiteGrid(n: number): Float32Array {
  let g = whiteGrids.get(n);
  if (!g) {
    g = new Float32Array(n * n).fill(1);
    whiteGrids.set(n, g);
  }
  return g;
}

export function clearImageCaches(): void {
  filterCache.clear();
  lumaCache.clear();
  lumaCanvas = null;
}

/* ------------------------------------------------------------------ */
/* Carga desde File                                                    */
/* ------------------------------------------------------------------ */

const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
};
export const SUPPORTED_MIME = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'] as const;
/** Límite de tamaño de archivo (bytes). */
export const MAX_FILE_BYTES = 40 * 1024 * 1024;

/** Mensajes de error de carga de imagen pensados para mostrarse al usuario tal cual. */
export const IMAGE_MESSAGES = {
  format: 'Este formato no se puede abrir. Usa PNG, JPG, WebP, GIF o SVG.',
  empty: 'El archivo está vacío. Elige otra imagen.',
  tooBig: `La imagen pesa más de ${Math.round(MAX_FILE_BYTES / (1024 * 1024))} MB. Redúcela o elige otra.`,
  noSize:
    'No se ha podido leer el tamaño de la imagen. Prueba con otra o guárdala de nuevo como PNG o JPG.',
  damaged:
    'No se ha podido abrir la imagen; puede que el archivo esté dañado. Prueba con otra o guárdala de nuevo como PNG o JPG.',
  unsupportedBrowser: 'Tu navegador no puede abrir imágenes aquí. Prueba con un navegador actualizado.',
  noContext: MSG_NO_CONTEXT,
} as const;

/** Lista blanca: solo estos textos se muestran al usuario; cualquier otro error → mensaje genérico. */
export const USER_IMAGE_MESSAGES: readonly string[] = Object.values(IMAGE_MESSAGES);

/** Tipo MIME efectivo (por `file.type` o, si falta, por extensión). null si no es soportado. */
export function resolveImageMime(name: string, type: string): string | null {
  const t = (type || '').toLowerCase();
  if ((SUPPORTED_MIME as readonly string[]).includes(t)) return t;
  if (t === 'image/jpg' || t === 'image/pjpeg') return 'image/jpeg';
  if (t && t !== 'application/octet-stream') return null;
  const ext = name.toLowerCase().split('.').pop() ?? '';
  return MIME_BY_EXT[ext] ?? null;
}

function loadViaImageElement(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined' || typeof URL === 'undefined') {
      reject(new Error(IMAGE_MESSAGES.unsupportedBrowser));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(IMAGE_MESSAGES.damaged));
    };
    img.src = url;
  });
}

/** Lee un File local a LoadedImage sin red. Rechaza con un Error en español si no es soportado. */
export async function loadImageFile(file: File): Promise<LoadedImage> {
  const mime = resolveImageMime(file.name, file.type);
  if (!mime) throw new Error(IMAGE_MESSAGES.format);
  if (file.size === 0) throw new Error(IMAGE_MESSAGES.empty);
  if (file.size > MAX_FILE_BYTES) throw new Error(IMAGE_MESSAGES.tooBig);

  let source: CanvasImageSource;
  let width = 0;
  let height = 0;
  if (mime !== 'image/svg+xml' && typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file);
      source = bmp;
      width = bmp.width;
      height = bmp.height;
    } catch {
      const el = await loadViaImageElement(file);
      source = el;
      width = el.naturalWidth;
      height = el.naturalHeight;
    }
  } else {
    const el = await loadViaImageElement(file);
    source = el;
    width = el.naturalWidth;
    height = el.naturalHeight;
    if (mime === 'image/svg+xml') {
      // SVG: se rasteriza a un mapa de bits (lado mayor 2048) para que drawImage con
      // recorte de origen y getImageData se comporten igual en todos los navegadores.
      const w0 = width || 1024;
      const h0 = height || 1024;
      const f = 2048 / Math.max(w0, h0);
      width = Math.max(1, Math.round(w0 * f));
      height = Math.max(1, Math.round(h0 * f));
      const raster = createCanvas(width, height);
      const rctx = ctx2d(raster);
      rctx.drawImage(el, 0, 0, width, height);
      source = raster as unknown as CanvasImageSource;
    }
  }
  if (!width || !height) throw new Error(IMAGE_MESSAGES.noSize);
  return { source, width, height, name: file.name, mimeType: mime, sizeBytes: file.size };
}
