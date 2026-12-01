/**
 * CONTRATO DEL PROYECTO — propiedad del orquestador.
 * Ningún agente puede modificar este archivo. Si necesitas un cambio,
 * descríbelo en tu informe final y el orquestador decidirá.
 *
 * Módulos:
 *   src/engine/index.ts  → implementa RenderQR, ExportPNG, GetOutputSize, BuildMatrix,
 *                          NormalizeContent, LoadImageFile, SetCanvasFactory
 *   src/verify/index.ts  → implementa VerifyScan
 *   src/state/           → usa AppState, DEFAULT_STATE, SLIDERS
 */

/* ------------------------------------------------------------------ */
/* Estado                                                              */
/* ------------------------------------------------------------------ */

export type SubjectShape = 'ellipse' | 'rect' | 'off';
export type OutputFormat = 'card' | 'stamp';
export type ExportScale = 1 | 2 | 4 | 6 | 8;

/** Imagen ya decodificada en memoria. Nunca sale del navegador. */
export interface LoadedImage {
  /** Fuente dibujable con drawImage (HTMLImageElement, ImageBitmap, canvas…). */
  source: CanvasImageSource;
  /** Dimensiones naturales en px. */
  width: number;
  height: number;
  /** Metadatos para la UI (dropzone). */
  name: string;
  mimeType: string;
  sizeBytes: number;
}

export interface ImageAdjust {
  /** 0.5 – 3, paso 0.01, defecto 1 (× sobre el ajuste cover). */
  zoom: number;
  /** −100 – 100 %, defecto 0. ±100 % = ±medio lado del área QR. */
  posX: number;
  posY: number;
  /** 0.2 – 2, defecto 1. */
  brightness: number;
  /** 0.2 – 2, defecto 1. */
  contrast: number;
  /** 0 – 2, defecto 1. */
  saturation: number;
  /** 0 – 100 %, defecto 100. Opacidad de la imagen. */
  opacity: number;
}

export interface SubjectSettings {
  /** Defecto 'ellipse'. 'off' = sin máscara (todos los puntos usan backgroundDot). */
  shape: SubjectShape;
  /** Mostrar el contorno del sujeto en la VISTA PREVIA (nunca se exporta). Defecto true. */
  showOutline: boolean;
  /** Centro del sujeto, −50 – 50 % del área QR (sin quiet zone). Defectos 0 / 8. */
  x: number;
  y: number;
  /** Tamaño, 10 – 100 % del área QR. Defectos 58 / 80. */
  width: number;
  height: number;
  /** Borde suave 0 – 100 %. Defecto 35. */
  feather: number;
  /** TAMAÑO de punto dentro del sujeto, 0 – 100 % de DOT_MAX_FRACTION. Defecto 40. */
  subjectDot: number;
  /** TAMAÑO de punto fuera del sujeto, 0 – 100 % de DOT_MAX_FRACTION. Defecto 100. */
  backgroundDot: number;
  /** Protección de escaneo 0 – 100 %. Defecto 50. Ver reglas del motor. */
  protection: number;
}

export interface OutputSettings {
  /** Defecto 'card'. */
  format: OutputFormat;
  /** Defecto 4. */
  scale: ExportScale;
}

export interface AppState {
  /** Texto del campo Link tal cual lo escribe el usuario. Defecto 'https://example.com'. */
  url: string;
  image: LoadedImage | null;
  adjust: ImageAdjust;
  subject: SubjectSettings;
  output: OutputSettings;
}

/* ------------------------------------------------------------------ */
/* Valores por defecto y rangos                                        */
/* ------------------------------------------------------------------ */

export const DEFAULT_URL = 'https://example.com';

export const DEFAULT_ADJUST: ImageAdjust = {
  zoom: 1,
  posX: 0,
  posY: 0,
  brightness: 1,
  contrast: 1,
  saturation: 1,
  opacity: 100,
};

export const DEFAULT_SUBJECT: SubjectSettings = {
  shape: 'ellipse',
  showOutline: true,
  x: 0,
  y: 8,
  width: 58,
  height: 80,
  feather: 35,
  subjectDot: 40,
  backgroundDot: 100,
  protection: 50,
};

export const DEFAULT_OUTPUT: OutputSettings = { format: 'card', scale: 4 };

export const DEFAULT_STATE: AppState = {
  url: DEFAULT_URL,
  image: null,
  adjust: DEFAULT_ADJUST,
  subject: DEFAULT_SUBJECT,
  output: DEFAULT_OUTPUT,
};

export const EXPORT_SCALES: readonly ExportScale[] = [1, 2, 4, 6, 8];

export type SliderFormat = 'x' | '%';

export interface SliderSpec<K extends string> {
  key: K;
  min: number;
  max: number;
  step: number;
  format: SliderFormat;
}

export const ADJUST_SLIDERS: readonly SliderSpec<keyof ImageAdjust>[] = [
  { key: 'zoom', min: 0.5, max: 3, step: 0.01, format: 'x' },
  { key: 'posX', min: -100, max: 100, step: 1, format: '%' },
  { key: 'posY', min: -100, max: 100, step: 1, format: '%' },
  { key: 'brightness', min: 0.2, max: 2, step: 0.01, format: 'x' },
  { key: 'contrast', min: 0.2, max: 2, step: 0.01, format: 'x' },
  { key: 'saturation', min: 0, max: 2, step: 0.01, format: 'x' },
  { key: 'opacity', min: 0, max: 100, step: 1, format: '%' },
];

type SubjectNumericKey = Exclude<keyof SubjectSettings, 'shape' | 'showOutline'>;

export const SUBJECT_SLIDERS: readonly SliderSpec<SubjectNumericKey>[] = [
  { key: 'x', min: -50, max: 50, step: 1, format: '%' },
  { key: 'y', min: -50, max: 50, step: 1, format: '%' },
  { key: 'width', min: 10, max: 100, step: 1, format: '%' },
  { key: 'height', min: 10, max: 100, step: 1, format: '%' },
  { key: 'feather', min: 0, max: 100, step: 1, format: '%' },
  { key: 'subjectDot', min: 0, max: 100, step: 1, format: '%' },
  { key: 'backgroundDot', min: 0, max: 100, step: 1, format: '%' },
  { key: 'protection', min: 0, max: 100, step: 1, format: '%' },
];

/* ------------------------------------------------------------------ */
/* Constantes del motor                                                */
/* ------------------------------------------------------------------ */

/** Quiet zone fija en módulos (Card y Stamp). */
export const QUIET_ZONE = 4;
/** Corrección de errores, siempre H. */
export const ECC_LEVEL = 'H' as const;
/** Lado del punto al 100 % de tamaño, como fracción del módulo. */
export const DOT_MAX_FRACTION = 0.5;
/** Lado interno del canvas de vista previa en px (se escala por CSS). */
export const PREVIEW_SIZE = 900;
/** Lado del render que se usa para verificar el escaneo (siempre Card, sin contorno). */
export const VERIFY_SIZE = 720;
/** Por encima de estos píxeles totales la UI pide confirmación antes de exportar. */
export const EXPORT_CONFIRM_PIXELS = 85_000_000;

/* ------------------------------------------------------------------ */
/* Firmas públicas                                                     */
/* ------------------------------------------------------------------ */

/** Lienzo 2D aceptado por el motor (en Node los tests pasan @napi-rs/canvas con cast). */
export type CanvasLike = HTMLCanvasElement | OffscreenCanvas;

/** Crea lienzos auxiliares. Por defecto el motor usa document/OffscreenCanvas; los tests en Node la sustituyen. */
export type CanvasFactory = (width: number, height: number) => CanvasLike;

export interface QRMatrix {
  /** Módulos por lado (sin quiet zone). */
  size: number;
  /** true = oscuro. Indexado [fila][columna]. */
  isDark(row: number, col: number): boolean;
  /** Versión QR (1–40). */
  version: number;
  /** Contenido exacto codificado (tras normalizar). */
  text: string;
}

export interface RenderOptions {
  /**
   * Lado en px del canvas. Si se omite, se usa getOutputSize(state, scale).
   * La vista previa pasa PREVIEW_SIZE; la verificación pasa VERIFY_SIZE.
   */
  size?: number;
  /** Vista previa: permite dibujar el contorno del sujeto (si state.subject.showOutline y shape ≠ 'off'). Defecto false. */
  preview?: boolean;
  /** Fuerza el formato (la verificación usa 'card'). Defecto state.output.format. */
  format?: OutputFormat;
  /** Resalta el contorno mientras se arrastra el sujeto (trazo continuo). Solo preview. */
  activeDrag?: 'subject' | 'image' | null;
}

export interface Rect {
  x: number;
  y: number;
  size: number;
}

export interface RenderResult {
  /** Lado final del canvas en px. */
  size: number;
  /** Módulos por lado (sin quiet zone); 0 si tooLong. */
  moduleCount: number;
  /** Px por módulo. */
  modulePx: number;
  /** Área de datos del QR (sin quiet zone) en px del canvas: la UI la usa para mapear el arrastre. */
  qrRect: Rect;
  /** Contenido demasiado largo para un QR nivel H: el canvas muestra blanco y la UI muestra el error. */
  tooLong: boolean;
  /** Fracción 0–1 de puntos de datos con contraste efectivo insuficiente (estimación inmediata). */
  risk: number;
  /** Texto exacto codificado (para comparar en verifyScan). */
  encodedText: string;
}

export type ScanStatus = 'ok' | 'warn' | 'bad';

export interface ScanResult {
  status: ScanStatus;
  /** Texto decodificado en el mejor intento (o null). */
  decoded: string | null;
  /** Método usado. */
  method: 'barcode-detector' | 'jsqr' | 'none';
  /** Lado mínimo (px) al que se pudo leer; null si no se pudo. */
  minReadablePx: number | null;
}

/** Normaliza el contenido: trim; vacío → ' '; sin esquema → antepone 'https://'. */
export type NormalizeContent = (raw: string) => string;

/** Construye la matriz QR nivel H. null si no cabe (demasiado largo). Cacheada por texto. */
export type BuildMatrix = (text: string) => QRMatrix | null;

/**
 * Lado de exportación en px (múltiplo exacto del módulo):
 *   e = n + 2·QUIET_ZONE; objetivo = max(720, e·18)·scale;
 *   pxMod = clamp(round(objetivo / e), 1, floor(10000 / e)); N = e·pxMod.
 * null si el contenido no cabe.
 */
export type GetOutputSize = (state: AppState, scale: ExportScale) => number | null;

/**
 * Dibuja el QR completo en `canvas` (redimensiona el canvas a options.size ?? getOutputSize).
 * Misma función para preview, verificación y exportación.
 */
export type RenderQR = (
  canvas: CanvasLike,
  state: AppState,
  scale: ExportScale,
  options?: RenderOptions,
) => RenderResult;

/** Renderiza en un canvas aparte a la escala pedida (sin contorno) y devuelve el PNG. */
export type ExportPNG = (state: AppState, scale: ExportScale) => Promise<Blob>;

/** Lee un File local (PNG, JPG, SVG, WebP) a LoadedImage sin red. Rechaza con Error legible si no es soportado. */
export type LoadImageFile = (file: File) => Promise<LoadedImage>;

/** Sustituye la factoría de lienzos auxiliares (tests en Node). */
export type SetCanvasFactory = (factory: CanvasFactory) => void;

/**
 * Decodifica `canvas` y compara con `expectedText` (usar RenderResult.encodedText).
 * BarcodeDetector si existe; si no, jsQR. Prueba a VERIFY_SIZE y reducciones relativas a la densidad
 * (10/7/5 px por módulo, quiet zone incluida):
 *   todas OK → 'ok'; alguna → 'warn'; ninguna → 'bad'.
 */
export type VerifyScan = (canvas: CanvasLike, expectedText: string) => Promise<ScanResult>;
