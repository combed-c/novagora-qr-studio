// Tipos generados con bwip-js: todos menos QR Model 2.
import type { CodeMatrix, ContentTypeId, Symbology, SymbologyCapabilities, SymbologyId } from '../../types';
import { loadBwip, rawMatrix, withUtf8Eci, type BwipOptions, type RawMatrix } from './bwip';
import { aztecRoles, dataMatrixRoles, microQrRoles, rmqrRoles, solidRoles } from './roles';
import {
  GRID_SHAPES,
  cached,
  checkPayload,
  fail,
  payloadBytes,
  resolveEcc,
  toByteString,
  tooLong,
  verify,
  type Roles,
} from './shared';

/* ---------- Definición de un tipo ---------- */

/** Dibuja el mismo dato con otro símbolo u otras opciones; null si no cabe. */
type Draw = (bcid: string, options: BwipOptions) => RawMatrix | null;

/** Capacidad del símbolo mayor, por clase de dato. Medida con bwip-js y limitada a lo documentado. */
interface Capacity {
  digits: number;
  chars: number;
  bytes: number;
}

interface BwipSpec {
  id: SymbologyId;
  name: string;
  description: string;
  capabilities: SymbologyCapabilities;
  /** Por nivel de corrección; clave '' si es fija. */
  capacity: Record<string, Capacity>;
  /** Texto que cuenta como `chars`: el que ocupa lo mínimo tras los dígitos. */
  chars: RegExp;
  /** Bytes que gasta declarar UTF-8 con ECI 26; null = el tipo va sin ECI. */
  eciBytes: number | null;
  /** Elige versión o tamaño. */
  draw(draw: Draw, ecc: string): RawMatrix | null;
  roles(width: number, height: number): Roles;
  variant(width: number, height: number): string;
}

const DIGITS = /^\d+$/;
const ASCII = /^\p{ASCII}*$/u;
const LIBRARY_ERROR =
  'No se ha podido cargar el generador de este tipo de código. Revisa la conexión y reinténtalo; si sigue igual, recarga la página.';

function createSymbology(spec: BwipSpec): Symbology {
  const { id, name, capabilities, eciBytes } = spec;
  const usesEci = (text: string) => eciBytes !== null && !ASCII.test(text);
  return {
    id,
    name,
    description: spec.description,
    capabilities,
    encode(payload, options) {
      const ecc = resolveEcc(capabilities, options);
      return cached(id, ecc, payload, async () => {
        const invalid = checkPayload(payload, name, capabilities);
        if (invalid) return invalid;
        const bytes = payloadBytes(payload);
        // Ningún byte ocupa menos que un dígito: evita cargar la librería y cálculos largos.
        if (bytes.length > spec.capacity[ecc ?? ''].digits) return tooLong(name, capabilities, ecc);
        try {
          const bwip = await loadBwip();
          const data = toByteString(bytes);
          const input = payload.kind === 'text' && usesEci(payload.text) ? withUtf8Eci(data) : { text: data, options: {} };
          const draw: Draw = (bcid, extra) => rawMatrix(bwip, bcid, input.text, { ...input.options, ...extra });
          const raw = spec.draw(draw, ecc ?? '');
          if (!raw) return tooLong(name, capabilities, ecc);
          const matrix: CodeMatrix = {
            symbology: id,
            ...raw,
            ...spec.roles(raw.width, raw.height),
            payload,
            variant: spec.variant(raw.width, raw.height),
            ecc,
          };
          return { ok: true, matrix };
        } catch {
          return fail('library', LIBRARY_ERROR);
        }
      });
    },
    measure(payload, options) {
      const capacity = spec.capacity[resolveEcc(capabilities, options) ?? ''];
      if (payload.kind === 'text' && payload.text !== '') {
        const used = payload.text.length;
        if (DIGITS.test(payload.text)) return { used, max: capacity.digits, unit: 'digits' };
        if (spec.chars.test(payload.text)) return { used, max: capacity.chars, unit: 'chars' };
      }
      const eci = payload.kind === 'text' && usesEci(payload.text) ? (eciBytes ?? 0) : 0;
      return { used: payloadBytes(payload).length, max: capacity.bytes - eci, unit: 'bytes' };
    },
    verify,
  };
}

/* ---------- Piezas comunes ---------- */

/** Contenidos con sentido en un código que lee un lector específico, no la cámara del móvil. */
const READER_CONTENTS: readonly ContentTypeId[] = ['url', 'text', 'document', 'data'];
/** Ídem en tipos con capacidad de sobra para una vCard (acreditaciones, documentos). */
const LARGE_CONTENTS: readonly ContentTypeId[] = ['url', 'text', 'contact', 'document', 'data'];

/**
 * Ojos (Micro QR, rMQR): con un solo localizador, los marcos que no son cuadrados no se leen.
 * Sin logo: en Aztec taparía la diana, en Micro QR no queda margen, y en Data Matrix, DMRE y rMQR
 * falla con contenidos cortos o el centro es funcional en los demás tamaños.
 */
const GRID: Omit<SymbologyCapabilities, 'contents' | 'eccLevels' | 'defaultEcc' | 'quietZone'> = {
  binary: true,
  phoneReadable: false,
  square: true,
  moduleShapes: GRID_SHAPES,
  minModuleSize: 60,
  eyes: false,
  eyeFrames: ['square'],
  color: true,
  inverted: false,
  image: false,
  logo: null,
};

const STACKED: typeof GRID = { ...GRID, square: false, moduleShapes: ['square'], minModuleSize: 100 };

/** Texto que Data Matrix empaqueta de tres en tres (C40). */
const C40 = /^[A-Z0-9 ]+$/;
/** Texto que Aztec y PDF417 codifican sin cambiar de modo. */
const UPPERCASE = /^[A-Z ]+$/;
/** Modo alfanumérico de la familia QR. */
const QR_ALPHANUMERIC = /^[0-9A-Z $%*+\-./:]+$/;

type Size = readonly [height: number, width: number];

/**
 * Tamaños en orden de preferencia: primero los de proporción razonable y, dentro de cada grupo,
 * los de menor área con su quiet zone. El primero que quepa es el elegido.
 */
function preferred(sizes: readonly Size[], maxRatio: number, quiet: number): readonly Size[] {
  const tall = ([h, w]: Size) => w < h || w > h * maxRatio;
  const area = ([h, w]: Size) => (h + 2 * quiet) * (w + 2 * quiet);
  return [...sizes].sort((a, b) => Number(tall(a)) - Number(tall(b)) || area(a) - area(b));
}

function firstFit<T>(items: readonly T[], draw: (item: T) => RawMatrix | null): RawMatrix | null {
  for (const item of items) {
    const raw = draw(item);
    if (raw) return raw;
  }
  return null;
}

const rowsByColumns = (width: number, height: number) => `${height} × ${width}`;

/* ---------- Familia QR ---------- */

const microqr = createSymbology({
  id: 'microqr',
  name: 'Micro QR',
  description: 'Para piezas muy pequeñas y referencias de pocos caracteres.',
  capabilities: {
    ...GRID,
    contents: ['text', 'phone'],
    binary: false,
    eccLevels: [
      { id: 'L', label: 'Baja (L)', recovery: 7 },
      { id: 'M', label: 'Media (M)', recovery: 15 },
      { id: 'Q', label: 'Alta (Q)', recovery: 25 },
    ],
    defaultEcc: 'M',
    quietZone: { min: 2, default: 4, max: 10 },
    // Con puntos al 40 % ya fallan lecturas; el resto de tipos de rejilla las aguanta.
    minModuleSize: 70,
    eyes: true,
  },
  capacity: {
    L: { digits: 35, chars: 21, bytes: 15 },
    M: { digits: 30, chars: 18, bytes: 13 },
    Q: { digits: 21, chars: 13, bytes: 9 },
  },
  chars: QR_ALPHANUMERIC,
  eciBytes: null,
  // M1 se descarta: solo detecta errores, no los corrige.
  draw: (draw, ecc) =>
    firstFit(['M2', 'M3', 'M4'], (version) =>
      draw('microqrcode', { version, eclevel: ecc, fixedeclevel: true }),
    ),
  roles: (size) => microQrRoles(size),
  variant: (size) => `M${(size - 9) / 2}`,
});

const RMQR_SIZES = preferred(
  [
    ...[7, 9, 11, 13, 15, 17].flatMap((h) => [43, 59, 77, 99, 139].map((w): Size => [h, w])),
    [11, 27],
    [13, 27],
  ],
  4.6,
  2,
);

const rmqr = createSymbology({
  id: 'rmqr',
  name: 'rMQR',
  description: 'QR rectangular para etiquetas estrechas.',
  capabilities: {
    ...GRID,
    contents: READER_CONTENTS,
    eccLevels: [
      { id: 'M', label: 'Media (M)', recovery: 15 },
      { id: 'H', label: 'Máxima (H)', recovery: 30 },
    ],
    defaultEcc: 'M',
    quietZone: { min: 2, default: 4, max: 10 },
    square: false,
    eyes: true,
  },
  capacity: {
    M: { digits: 361, chars: 219, bytes: 150 },
    H: { digits: 178, chars: 108, bytes: 74 },
  },
  chars: QR_ALPHANUMERIC,
  eciBytes: 1,
  draw: (draw, ecc) =>
    firstFit(RMQR_SIZES, ([h, w]) =>
      draw('rectangularmicroqrcode', { version: `R${h}x${w}`, eclevel: ecc, fixedeclevel: true }),
    ),
  roles: rmqrRoles,
  variant: (w, h) => `R${h}x${w}`,
});

/* ---------- Data Matrix ---------- */

const datamatrix = createSymbology({
  id: 'datamatrix',
  name: 'Data Matrix',
  description: 'Compacto y fiable: industria, sanidad y marcado de piezas.',
  capabilities: {
    ...GRID,
    contents: LARGE_CONTENTS,
    eccLevels: [],
    defaultEcc: null,
    quietZone: { min: 1, default: 4, max: 10 },
    image: true,
  },
  capacity: { '': { digits: 3116, chars: 2335, bytes: 1555 } },
  chars: C40,
  eciBytes: 2,
  draw: (draw) => draw('datamatrix', { format: 'square' }),
  roles: dataMatrixRoles,
  variant: rowsByColumns,
});

/** Los 18 tamaños de DMRE (ISO/IEC 21471). Sin `version`, bwip-js devolvería un 8×18 normal. */
const DMRE_SIZES = preferred(
  [
    [8, 48],
    [8, 64],
    [8, 80],
    [8, 96],
    [8, 120],
    [8, 144],
    [12, 64],
    [12, 88],
    [16, 64],
    [20, 36],
    [20, 44],
    [20, 64],
    [22, 48],
    [24, 48],
    [24, 64],
    [26, 40],
    [26, 48],
    [26, 64],
  ],
  4,
  1,
);

const dmre = createSymbology({
  id: 'dmre',
  name: 'Data Matrix rectangular (DMRE)',
  description: 'Data Matrix alargado para tubos, cables y piezas estrechas.',
  capabilities: {
    ...GRID,
    contents: READER_CONTENTS,
    eccLevels: [],
    defaultEcc: null,
    quietZone: { min: 1, default: 4, max: 10 },
    square: false,
  },
  capacity: { '': { digits: 236, chars: 175, bytes: 116 } },
  chars: C40,
  eciBytes: 2,
  draw: (draw) =>
    firstFit(DMRE_SIZES, ([h, w]) => draw('datamatrixrectangularextension', { version: `${h}x${w}` })),
  roles: dataMatrixRoles,
  variant: rowsByColumns,
});

/* ---------- Aztec ---------- */

const AZTEC: Pick<SymbologyCapabilities, 'eccLevels' | 'defaultEcc' | 'quietZone' | 'image'> = {
  // Recuperación = la mitad de los módulos de corrección (id).
  eccLevels: [
    { id: '23', label: 'Normal (23 %)', recovery: 11 },
    { id: '36', label: 'Alta (36 %)', recovery: 18 },
    { id: '50', label: 'Máxima (50 %)', recovery: 25 },
  ],
  defaultEcc: '23',
  // La norma pide 0; 1 evita que el borde toque el fondo.
  quietZone: { min: 1, default: 4, max: 10 },
  image: true,
};

const aztec = createSymbology({
  id: 'aztec',
  name: 'Aztec',
  description: 'El de los billetes de tren y avión: mucha capacidad en poco espacio.',
  capabilities: { ...GRID, ...AZTEC, contents: LARGE_CONTENTS },
  capacity: {
    23: { digits: 3832, chars: 3067, bytes: 1914 },
    36: { digits: 3181, chars: 2546, bytes: 1588 },
    50: { digits: 2485, chars: 1989, bytes: 1240 },
  },
  chars: UPPERCASE,
  eciBytes: 3,
  draw: (draw, ecc) => draw('azteccode', { format: 'full', eclevel: Number(ecc) }),
  roles: (size) => aztecRoles(size, false),
  variant: rowsByColumns,
});

const aztecCompact = createSymbology({
  id: 'aztec-compact',
  name: 'Aztec compacto',
  description: 'Aztec para etiquetas pequeñas y textos cortos.',
  capabilities: { ...GRID, ...AZTEC, contents: READER_CONTENTS },
  capacity: {
    23: { digits: 108, chars: 88, bytes: 52 },
    36: { digits: 88, chars: 72, bytes: 42 },
    50: { digits: 68, chars: 56, bytes: 32 },
  },
  chars: UPPERCASE,
  eciBytes: 3,
  draw: (draw, ecc) => draw('azteccodecompact', { eclevel: Number(ecc) }),
  roles: (size) => aztecRoles(size, true),
  variant: rowsByColumns,
});

/* ---------- Barras apiladas ---------- */

/** Codewords totales de un PDF417 según la norma. bwip-js no lo comprueba y genera símbolos mayores. */
const PDF417_MAX_CODEWORDS = 928;
const PDF417_ROW_HEIGHT = 3;
const pdf417Columns = (width: number) => (width - 69) / 17;
const pdf417Rows = (height: number) => height / PDF417_ROW_HEIGHT;

/** Niveles por encima del mínimo que recomienda la norma para esa cantidad de datos. */
const PDF417_EXTRA: Record<string, number> = { std: 0, high: 1, max: 2 };

function drawPdf417(draw: Draw, ecc: string): RawMatrix | null {
  const build = (eclevel: number, columns: number) => {
    const raw = draw('pdf417', { eclevel, columns, fixedeclevel: true });
    return raw && columns * pdf417Rows(raw.height) <= PDF417_MAX_CODEWORDS ? raw : null;
  };
  // Con el nivel 0 (2 codewords) y 29 columnas, el símbolo acota por arriba los codewords de datos.
  const probe = draw('pdf417', { eclevel: 0, columns: 29, fixedeclevel: true });
  if (!probe) return null;
  const rows = pdf417Rows(probe.height);
  // Más fino con pocas filas: el mínimo de 3 filas escondería un dato corto.
  const small = rows <= 3 ? draw('pdf417', { eclevel: 0, columns: 1, fixedeclevel: true }) : null;
  const data = small ? pdf417Rows(small.height) - 3 : rows * 29 - 3;
  const recommended = data <= 40 ? 2 : data <= 160 ? 3 : data <= 320 ? 4 : 5;
  const level = Math.min(8, recommended + PDF417_EXTRA[ecc]);
  const ideal = Math.max(1, Math.round(Math.sqrt((data + 2 ** (level + 1)) / 3)));
  // Casi lleno no valen todas las anchuras: se prueba de la ideal a las más lejanas.
  const columns = Array.from({ length: 30 }, (_, i) => i + 1);
  columns.sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal));
  return firstFit(columns, (c) => build(level, c));
}

const pdf417 = createSymbology({
  id: 'pdf417',
  name: 'PDF417',
  description: 'Barras apiladas de documentos de identidad, tarjetas de embarque y logística.',
  capabilities: {
    ...STACKED,
    contents: LARGE_CONTENTS,
    eccLevels: [
      { id: 'std', label: 'Recomendada', recovery: 5 },
      { id: 'high', label: 'Alta', recovery: 10 },
      { id: 'max', label: 'Máxima', recovery: 15 },
    ],
    defaultEcc: 'std',
    quietZone: { min: 2, default: 4, max: 10 },
  },
  capacity: {
    std: { digits: 2528, chars: 1726, bytes: 1034 },
    high: { digits: 2340, chars: 1598, bytes: 957 },
    max: { digits: 1965, chars: 1342, bytes: 804 },
  },
  chars: UPPERCASE,
  eciBytes: 3,
  draw: drawPdf417,
  roles: solidRoles,
  variant: (w, h) => `${pdf417Rows(h)} filas × ${pdf417Columns(w)} columnas`,
});

/** Filas posibles por número de columnas, y ancho en módulos de cada columna (dos módulos por fila). */
const MICROPDF_ROWS: Record<number, readonly number[]> = {
  1: [11, 14, 17, 20, 24, 28],
  2: [8, 11, 14, 17, 20, 23, 26],
  3: [6, 8, 10, 12, 15, 20, 26, 32, 38, 44],
  4: [4, 6, 8, 10, 12, 15, 20, 26, 32, 38, 44],
};
const MICROPDF_WIDTH: Record<number, number> = { 1: 38, 2: 55, 3: 82, 4: 99 };
const MICROPDF_SIZES = preferred(
  Object.entries(MICROPDF_ROWS).flatMap(([c, rows]) => rows.map((r): Size => [r * 2, MICROPDF_WIDTH[Number(c)]])),
  4.5,
  1,
);
const micropdfColumns = (width: number) => Object.values(MICROPDF_WIDTH).indexOf(width) + 1;

const micropdf417 = createSymbology({
  id: 'micropdf417',
  name: 'MicroPDF417',
  description: 'Barras apiladas para etiquetas pequeñas. Pocos lectores lo admiten.',
  capabilities: {
    ...STACKED,
    contents: READER_CONTENTS,
    eccLevels: [],
    defaultEcc: null,
    quietZone: { min: 2, default: 4, max: 10 },
  },
  capacity: { '': { digits: 366, chars: 250, bytes: 150 } },
  chars: UPPERCASE,
  eciBytes: 3,
  draw: (draw) =>
    firstFit(MICROPDF_SIZES, ([h, w]) => draw('micropdf417', { version: `${h / 2}x${micropdfColumns(w)}` })),
  roles: solidRoles,
  variant: (w, h) => `${h / 2} filas × ${micropdfColumns(w)} columnas`,
});

/** Por utilidad: así los ordena la interfaz. */
export const BWIP_SYMBOLOGIES: readonly Symbology[] = [
  datamatrix,
  aztec,
  pdf417,
  rmqr,
  dmre,
  aztecCompact,
  microqr,
  micropdf417,
];
