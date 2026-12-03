/**
 * CONTRATO DEL PROYECTO. Los módulos solo se hablan a través de este archivo.
 *
 * Flujo:  ContentState → CodePayload → Symbology.encode → CodeMatrix → renderCode → verifyCode
 *
 *   src/content/             CONTENT_TYPES, getContentType
 *   src/engine/symbologies/  SYMBOLOGIES, getSymbology, suggestSymbologies
 *   src/engine/render/       renderCode, exportCode, getCodeSize, resolveDesign, checkDesign, DESIGN_PRESETS
 *   src/engine/              imagen del usuario, máscara del sujeto, protección, lienzos auxiliares
 *   src/verify/              verifyCode, suggestFixes
 *   src/components/, state/  interfaz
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

/* ------------------------------------------------------------------ */
/* Valores por defecto y rangos                                        */
/* ------------------------------------------------------------------ */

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

export interface Rect {
  x: number;
  y: number;
  size: number;
}

export type ScanStatus = 'ok' | 'warn' | 'bad';

/** Lee un File local (PNG, JPG, SVG, WebP) a LoadedImage sin red. Rechaza con Error legible si no es soportado. */
export type LoadImageFile = (file: File) => Promise<LoadedImage>;

/** Sustituye la factoría de lienzos auxiliares (tests en Node). */
export type SetCanvasFactory = (factory: CanvasFactory) => void;

/* ---------- Datos a codificar ---------- */

/** Texto Unicode o bytes en crudo (contenido «Datos»). */
export type CodePayload =
  | { kind: 'text'; text: string }
  | { kind: 'bytes'; bytes: Uint8Array };

/* ---------- Tipos de código ---------- */

export type SymbologyId =
  | 'qr'
  | 'microqr'
  | 'rmqr'
  | 'datamatrix'
  | 'dmre'
  | 'aztec'
  | 'aztec-compact'
  | 'pdf417'
  | 'micropdf417';

/** Papel de cada módulo. Solo `Data` admite forma, tamaño y máscara. */
export const ModuleRole = {
  /** Datos/corrección: se estiliza. */
  Data: 0,
  /** Reloj, «L», diana, rejilla…: se dibuja siempre como cuadrado completo, claro u oscuro. */
  Solid: 1,
  /** Información de formato/versión: tamaño máximo, sin máscara del sujeto. */
  Format: 2,
  /** Cubierto por un `CodePattern` (incluye su separador): lo dibuja el patrón. */
  Pattern: 3,
} as const;
export type ModuleRole = (typeof ModuleRole)[keyof typeof ModuleRole];

/** Patrón que el renderer dibuja como una pieza. Coordenadas en módulos, esquina superior izquierda. */
export interface CodePattern {
  /** 'eye' = localizador 7×7 (marco + centro 3×3) estilizable; 'alignment' = 5×5 siempre sólido. */
  kind: 'eye' | 'alignment';
  x: number;
  y: number;
  size: number;
}

export interface CodeMatrix {
  symbology: SymbologyId;
  /** Módulos, sin quiet zone. */
  width: number;
  height: number;
  /** 1 = oscuro. Indexado fila·width + columna. */
  modules: Uint8Array;
  /** ModuleRole por módulo, mismo índice. */
  roles: Uint8Array;
  patterns: readonly CodePattern[];
  /** Lo que debe devolver el lector. */
  payload: CodePayload;
  /** Variante legible: «Versión 4», «22 × 22», «R17x43»… */
  variant: string;
  /** Nivel de corrección aplicado (EccLevel.id) o null si es fijo. */
  ecc: string | null;
}

export interface EccLevel {
  id: string;
  label: string;
  /** Recuperación aproximada en %, para ordenar y explicar. */
  recovery: number;
}

export interface CapacityUsage {
  used: number;
  max: number;
  unit: 'digits' | 'chars' | 'bytes';
}

export interface SymbologyCapabilities {
  /** Contenidos con sentido en este tipo. La UI filtra con esto. */
  contents: readonly ContentTypeId[];
  /** Admite CodePayload 'bytes'. */
  binary: boolean;
  /** Corrección elegible; vacío = fija. Ordenada de menor a mayor recuperación. */
  eccLevels: readonly EccLevel[];
  defaultEcc: string | null;
  quietZone: { min: number; default: number; max: number };
  /** true solo si la cámara de serie de iOS y Android lo lee. false → «Necesita un lector específico». */
  phoneReadable: boolean;
  /** Código cuadrado (la imagen de fondo lo exige). */
  square: boolean;
  /** Formas de módulo admitidas (['square'] = sin estilo de módulo). */
  moduleShapes: readonly ModuleShape[];
  /** Tamaño mínimo seguro del módulo en %. 100 = no ajustable. */
  minModuleSize: number;
  /** Tiene ojos estilizables (centro y colores). */
  eyes: boolean;
  /** Marcos de ojo que se leen al menos con módulos cuadrados; ['square'] = marco fijo. Otro → 'square' en resolveDesign. Las parejas frágiles las avisa checkDesign ('eyes'). */
  eyeFrames: readonly EyeFrameShape[];
  /** Color y degradado elegibles. */
  color: boolean;
  /** Admite colores invertidos (claro sobre oscuro) con lectura fiable. */
  inverted: boolean;
  /** Imagen de fondo con máscara del sujeto. */
  image: boolean;
  /** null = sin logo. `ecc` es el nivel que se fuerza (null = fija); `maxSize` % del lado menor. */
  logo: { ecc: string | null; maxSize: number } | null;
}

export interface EncodeOptions {
  /** EccLevel.id; null = capabilities.defaultEcc. */
  ecc: string | null;
}

export type EncodeResult =
  | { ok: true; matrix: CodeMatrix }
  | {
      ok: false;
      /** 'tooLong' no cabe · 'unsupported' carácter o dato no admitido · 'library' no cargó o falló. */
      reason: 'tooLong' | 'unsupported' | 'library';
      /** Mensaje en español listo para mostrar. */
      message: string;
    };

export interface Symbology {
  id: SymbologyId;
  name: string;
  /** Una frase: para qué se usa. */
  description: string;
  capabilities: SymbologyCapabilities;
  /** Asíncrono porque la librería se carga bajo demanda. No rechaza nunca ni cachea fallos 'library' (la UI ofrece «Reintentar»). */
  encode(payload: CodePayload, options: EncodeOptions): Promise<EncodeResult>;
  /** Uso orientativo e inmediato, sin cargar librerías. `encode` decide de verdad si cabe. */
  measure(payload: CodePayload, options: EncodeOptions): CapacityUsage;
  /** Delega en verifyCode de src/verify. */
  verify: VerifyCode;
}

export type GetSymbology = (id: SymbologyId) => Symbology;
/** Tipos donde el dato cabe y tiene sentido (mejor primero), sin contar `exclude`. */
export type SuggestSymbologies = (
  payload: CodePayload,
  content: ContentTypeId,
  exclude: SymbologyId,
  /** `logo`: mide con el nivel que fuerza capabilities.logo y descarta los tipos sin logo. */
  options?: { ecc?: string | null; logo?: boolean },
) => SymbologyId[];

/* ---------- Contenidos ---------- */

export type ContentTypeId =
  | 'url'
  | 'text'
  | 'contact'
  | 'wifi'
  | 'email'
  | 'sms'
  | 'phone'
  | 'whatsapp'
  | 'location'
  | 'event'
  | 'document'
  | 'data';

/** Casillas: 'true' o ''. */
export type FieldValues = Readonly<Record<string, string>>;
export type FieldErrors = Readonly<Record<string, string>>;

/** Archivo pequeño leído en local (solo contenido 'data'). */
export interface SmallFile {
  name: string;
  bytes: Uint8Array;
}

export interface FieldSpec {
  name: string;
  label: string;
  kind:
    | 'text'
    | 'textarea'
    | 'url'
    | 'email'
    | 'tel'
    | 'number'
    | 'password'
    | 'select'
    | 'checkbox'
    | 'datetime-local'
    | 'date'
    | 'file';
  required?: boolean;
  placeholder?: string;
  help?: string;
  options?: readonly { value: string; label: string }[];
  /** Campo secundario: va plegado en «Más datos». */
  advanced?: boolean;
  /** Se muestra solo si devuelve true. */
  visible?: (values: FieldValues) => boolean;
}

export interface ContentType {
  id: ContentTypeId;
  label: string;
  /** Explicación breve bajo el selector (p. ej. Documento: el código apunta al enlace). */
  note?: string;
  fields: readonly FieldSpec[];
  defaults: FieldValues;
  /** Vacío = válido. Clave = FieldSpec.name (también el campo 'file'). Mensajes accionables en español. */
  validate(values: FieldValues, file: SmallFile | null): FieldErrors;
  /** Puro. Solo se llama con valores válidos. */
  encode(values: FieldValues, file: SmallFile | null): CodePayload;
}

export interface ContentState {
  type: ContentTypeId;
  /** Se conservan los valores de cada tipo al cambiar de uno a otro. Solo en memoria. */
  values: Readonly<Record<ContentTypeId, FieldValues>>;
  file: SmallFile | null;
}

/* ---------- Diseño ---------- */

export type ModuleShape =
  | 'square'
  | 'rounded'
  | 'circle'
  | 'diamond'
  | 'liquid'
  | 'vertical'
  | 'horizontal';
export type EyeFrameShape = 'square' | 'rounded' | 'circle' | 'leaf';
export type EyeCenterShape = 'square' | 'rounded' | 'circle' | 'diamond';

/** Colores en '#rrggbb'. Ángulo en grados, 0 = izquierda→derecha, 90 = arriba→abajo. */
export type Paint =
  | { kind: 'solid'; color: string }
  | { kind: 'linear'; from: string; to: string; angle: number }
  | { kind: 'radial'; from: string; to: string };

export interface DesignSettings {
  moduleShape: ModuleShape;
  /** % del módulo, 40–100; resolveDesign lo sube a capabilities.minModuleSize. */
  moduleSize: number;
  /** Radio 0–100 % (solo 'rounded'). */
  cornerRadius: number;
  eyeFrame: EyeFrameShape;
  eyeCenter: EyeCenterShape;
  /** null = sigue a foreground. */
  eyeFrameColor: string | null;
  eyeCenterColor: string | null;
  foreground: Paint;
  background: Paint;
  /** Exporta sin fondo. Se verifica sobre blanco. */
  transparent: boolean;
  logo: LoadedImage | null;
  /** % del lado menor del código, mínimo 10; resolveDesign lo limita a capabilities.logo.maxSize. */
  logoSize: number;
  /** Quita los módulos de datos bajo el logo. Nunca toca módulos funcionales. */
  logoClear: boolean;
  /** Margen del hueco en módulos enteros, 0–2. */
  logoMargin: number;
  /** null = capabilities.quietZone.default. */
  quietZone: number | null;
  /** null = capabilities.defaultEcc. Con logo se ignora y manda capabilities.logo.ecc. */
  ecc: string | null;
}

export const DEFAULT_DESIGN: DesignSettings = {
  moduleShape: 'square',
  moduleSize: 100,
  cornerRadius: 50,
  eyeFrame: 'square',
  eyeCenter: 'square',
  eyeFrameColor: null,
  eyeCenterColor: null,
  foreground: { kind: 'solid', color: '#000000' },
  background: { kind: 'solid', color: '#ffffff' },
  transparent: false,
  logo: null,
  logoSize: 20,
  logoClear: true,
  logoMargin: 1,
  quietZone: null,
  ecc: null,
};

export type DesignPresetId = 'classic' | 'rounded' | 'dots' | 'liquid' | 'minimal';
export interface DesignPreset {
  id: DesignPresetId;
  label: string;
  /** No toca logo, quietZone ni ecc. */
  patch: Partial<DesignSettings>;
}

export interface DesignWarning {
  id: 'contrast' | 'eye-contrast' | 'eyes' | 'inverted' | 'module-size' | 'logo-size' | 'transparent' | 'quiet-zone';
  message: string;
}

/**
 * Ajusta el diseño a lo que admite el tipo (formas, tamaños, colores, logo, quiet zone, ecc).
 * Puro. Es la ÚNICA puerta: encode y renderCode reciben siempre un diseño resuelto.
 * Con `hasImage` (y caps.image) se fuerza el nivel de corrección más alto del tipo.
 */
export type ResolveDesign = (
  design: DesignSettings,
  caps: SymbologyCapabilities,
  hasImage?: boolean,
) => ResolvedDesign;
export type ResolvedDesign = Omit<DesignSettings, 'quietZone'> & { quietZone: number };
/** Avisos inmediatos sobre el diseño resuelto, antes de verificar. */
export type CheckDesign = (design: ResolvedDesign, caps: SymbologyCapabilities) => DesignWarning[];

/* ---------- Estado ---------- */

export interface CodeState {
  content: ContentState;
  symbology: SymbologyId;
  design: DesignSettings;
  image: LoadedImage | null;
  adjust: ImageAdjust;
  subject: SubjectSettings;
  output: OutputSettings;
}

/* ---------- Render y exportación ---------- */

/**
 * Lo que necesita el renderer además de la matriz.
 * Con `image` (solo si capabilities.image): puntos con máscara y protección como hasta ahora,
 * datos y fondo en negro/blanco; moduleSize, degradados, transparent, 'liquid', 'vertical' y
 * 'horizontal' se ignoran (→ 'square'). Ojos y logo sí se aplican.
 */
export interface RenderInput {
  design: ResolvedDesign;
  image: LoadedImage | null;
  adjust: ImageAdjust;
  subject: SubjectSettings;
  /** Con 'stamp' la quiet zone efectiva es como mínimo 4. */
  format: OutputFormat;
}

export interface CodeRenderOptions {
  /** Lado MAYOR del canvas en px. */
  size: number;
  /** Vista previa: permite el contorno del sujeto. */
  preview?: boolean;
  activeDrag?: 'subject' | 'image' | null;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CodeRenderResult {
  width: number;
  height: number;
  modulePx: number;
  /** Área del código sin quiet zone, en px del canvas. */
  codeRect: Box;
  /** Quiet zone efectiva en módulos. */
  quietZone: number;
  /** 0–1: puntos de datos con contraste insuficiente (solo con imagen; si no, 0). */
  risk: number;
}

export type RenderCode = (
  canvas: CanvasLike,
  matrix: CodeMatrix,
  input: RenderInput,
  options: CodeRenderOptions,
) => CodeRenderResult;

export type ExportFormat = 'png' | 'svg';
/** Píxeles finales; módulo siempre entero. */
export type GetCodeSize = (
  matrix: CodeMatrix,
  input: RenderInput,
  scale: ExportScale,
) => { width: number; height: number };
/** PNG a la escala pedida o SVG vectorial (logo e imagen van incrustados como data URL). */
export type ExportCode = (
  matrix: CodeMatrix,
  input: RenderInput,
  format: ExportFormat,
  scale: ExportScale,
) => Promise<Blob>;

/* ---------- Verificación ---------- */

/** 'unknown' = no se ha podido comprobar (el lector no cargó): descargar exige confirmación. */
export type CodeScanStatus = ScanStatus | 'unknown';

export interface CodeScanResult {
  status: CodeScanStatus;
  /** Texto leído en el mejor intento (null si nada o si el contenido son bytes). */
  decoded: string | null;
  method: 'barcode-detector' | 'jsqr' | 'zxing' | 'none';
  /** Lado mayor mínimo (px) al que se leyó; null si no se leyó. */
  minReadablePx: number | null;
}

/**
 * Lee `canvas` (aplanado sobre blanco) y compara con matrix.payload EXACTAMENTE, a tamaño
 * completo y a 10/7/5 px por módulo. Todas → 'ok'; alguna → 'warn'; ninguna → 'bad'.
 * En 'qr', si jsQR no lee todo se pide segunda opinión a zxing: si discrepan, 'warn'.
 * El resto de tipos, siempre zxing. No rechaza nunca ni cachea fallos de carga.
 */
export type VerifyCode = (
  canvas: CanvasLike,
  matrix: CodeMatrix,
  quietZone: number,
) => Promise<CodeScanResult>;

export interface ScanFix {
  id: 'contrast' | 'module-size' | 'eyes' | 'logo' | 'ecc' | 'protection' | 'opacity' | 'quiet-zone' | 'shorten' | 'invert';
  /** Instrucción breve en español. */
  message: string;
  /** Cambio aplicable con un clic. */
  design?: Partial<DesignSettings>;
  adjust?: Partial<ImageAdjust>;
  subject?: Partial<SubjectSettings>;
}
/** Qué cambiar, lo más eficaz primero (máx. 3). */
export type SuggestFixes = (
  status: CodeScanStatus,
  matrix: CodeMatrix,
  input: RenderInput,
  caps: SymbologyCapabilities,
) => ScanFix[];
