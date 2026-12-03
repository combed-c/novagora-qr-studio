// Mapas de módulos funcionales por tipo. Lo que no se marca aquí es Data.
import { ModuleRole, type CodePattern } from '../../types';
import { ModuleKind, alignmentCenters, classifyModules, versionFromSize } from '../modules';
import type { Roles } from './shared';

const { Data, Solid, Format, Pattern } = ModuleRole;

const EYE: CodePattern = { kind: 'eye', x: 0, y: 0, size: 7 };

type Fill = (x: number, y: number, w: number, h: number, role: ModuleRole) => void;

/** Rejilla de roles con relleno de rectángulos recortado por la derecha y por abajo. */
function grid(width: number, height: number): { roles: Uint8Array; fill: Fill } {
  const roles = new Uint8Array(width * height); // Data
  const fill: Fill = (x, y, w, h, role) => {
    for (let r = y; r < Math.min(height, y + h); r++) {
      roles.fill(role, r * width + x, r * width + Math.min(width, x + w));
    }
  };
  return { roles, fill };
}

/** PDF417 y MicroPDF417: barras apiladas, nada es estilizable. */
export function solidRoles(width: number, height: number): Roles {
  return { roles: new Uint8Array(width * height).fill(Solid), patterns: [] };
}

const QR_ROLE: Record<ModuleKind, ModuleRole> = {
  [ModuleKind.Dot]: Data,
  [ModuleKind.Skip]: Pattern,
  [ModuleKind.Full]: Solid,
  [ModuleKind.Fixed]: Format,
};

/** QR Model 2: la clasificación del motor, traducida a ModuleRole. */
export function qrRoles(size: number): Roles {
  return {
    roles: classifyModules(size).map((kind) => QR_ROLE[kind as ModuleKind]),
    patterns: [
      EYE,
      { ...EYE, x: size - 7 },
      { ...EYE, y: size - 7 },
      ...alignmentCenters(versionFromSize(size)).map(
        ([row, col]): CodePattern => ({ kind: 'alignment', x: col - 2, y: row - 2, size: 5 }),
      ),
    ],
  };
}

/** Micro QR: un ojo, reloj en la fila y la columna 0, formato en L alrededor del ojo. */
export function microQrRoles(size: number): Roles {
  const { roles, fill } = grid(size, size);
  fill(1, 8, 8, 1, Format);
  fill(8, 1, 1, 8, Format);
  fill(0, 0, size, 1, Solid);
  fill(0, 0, 1, size, Solid);
  fill(0, 0, 8, 8, Pattern);
  return { roles, patterns: [EYE] };
}

/** Columna central de los patrones de alineación de rMQR, por ancho (ISO/IEC 23941). */
const RMQR_ALIGNMENT: Record<number, readonly number[]> = {
  43: [21],
  59: [19, 39],
  77: [25, 51],
  99: [23, 49, 75],
  139: [27, 55, 83, 111],
};

/** rMQR: ojo, sublocalizador 5×5, reloj de los bordes, columnas de alineación, esquinas y formato. */
export function rmqrRoles(width: number, height: number): Roles {
  const { roles, fill } = grid(width, height);
  // Formato junto al ojo y junto al sublocalizador.
  fill(8, 1, 3, 5, Format);
  fill(11, 1, 1, 3, Format);
  fill(width - 8, height - 6, 3, 5, Format);
  fill(width - 5, height - 6, 3, 1, Format);
  // Ojo con su separador y reloj de los cuatro bordes.
  fill(0, 0, 8, 8, Pattern);
  fill(8, 0, width, 1, Solid);
  fill(8, height - 1, width, 1, Solid);
  fill(width - 1, 0, 1, height, Solid);
  fill(0, 8, 1, height, Solid);
  // Alineación: 3×3 arriba y abajo, unidos por un reloj vertical.
  for (const col of RMQR_ALIGNMENT[width] ?? []) {
    fill(col, 0, 1, height, Solid);
    fill(col - 1, 0, 3, 3, Solid);
    fill(col - 1, height - 3, 3, 3, Solid);
  }
  // Esquinas superior derecha e inferior izquierda. En R9 la inferior pisa el separador del ojo.
  fill(width - 2, 1, 1, 1, Solid);
  if (height > 7) {
    fill(0, height - 1, 8, 1, Solid);
    fill(0, height - 2, 2, 1, Solid);
  }
  fill(width - 5, height - 5, 5, 5, Pattern);
  return { roles, patterns: [EYE, { kind: 'alignment', x: width - 5, y: height - 5, size: 5 }] };
}

/** Regiones de datos por lado de un Data Matrix o DMRE: [por filas, por columnas]. */
function dataMatrixRegions(width: number, height: number): [number, number] {
  if (width === height) {
    const n = width <= 26 ? 1 : width <= 52 ? 2 : width <= 104 ? 4 : 6;
    return [n, n];
  }
  return [1, width <= 48 ? 2 : width <= 96 ? 4 : 6];
}

/** Data Matrix y DMRE: «L» (izquierda y abajo) y reloj (arriba y derecha) de cada región. */
export function dataMatrixRoles(width: number, height: number): Roles {
  const { roles, fill } = grid(width, height);
  const [rows, cols] = dataMatrixRegions(width, height);
  for (let r = 0; r < rows; r++) {
    fill(0, (r * height) / rows, width, 1, Solid);
    fill(0, ((r + 1) * height) / rows - 1, width, 1, Solid);
  }
  for (let c = 0; c < cols; c++) {
    fill((c * width) / cols, 0, 1, height, Solid);
    fill(((c + 1) * width) / cols - 1, 0, 1, height, Solid);
  }
  return { roles, patterns: [] };
}

/**
 * Aztec: el cuadrado central (diana, orientación y mensaje de modo) y, en el formato completo,
 * la rejilla de referencia: líneas enteras cada 16 módulos desde el centro.
 */
export function aztecRoles(size: number, compact: boolean): Roles {
  const { roles, fill } = grid(size, size);
  const mid = (size - 1) / 2;
  const core = compact ? 5 : 7;
  for (let i = mid % 16; !compact && i < size; i += 16) {
    fill(0, i, size, 1, Solid);
    fill(i, 0, 1, size, Solid);
  }
  fill(mid - core, mid - core, 2 * core + 1, 2 * core + 1, Solid);
  return { roles, patterns: [] };
}
