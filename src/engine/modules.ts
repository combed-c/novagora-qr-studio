// Clasificación de módulos QR: patrones funcionales vs. datos.

/** Tipo de cada módulo. */
export const ModuleKind = {
  /** Módulo de datos/ECC: punto cuyo tamaño depende de máscara y protección. */
  Dot: 0,
  /** Zona de finder (7×7 + separador, 8×8) o patrón de alineación 5×5: se dibuja aparte, sólido. */
  Skip: 1,
  /** Timing (fila 6 / columna 6): cuadrado completo. */
  Full: 2,
  /** Información de formato o de versión: punto de tamaño máximo, sin máscara. */
  Fixed: 3,
} as const;
export type ModuleKind = (typeof ModuleKind)[keyof typeof ModuleKind];

/** Centros de los patrones de alineación por versión (ISO/IEC 18004, anexo E). */
const ALIGNMENT_TABLE: readonly (readonly number[])[] = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
  [6, 34, 62],
  [6, 26, 46, 66],
  [6, 26, 48, 70],
  [6, 26, 50, 74],
  [6, 30, 54, 78],
  [6, 30, 56, 82],
  [6, 30, 58, 86],
  [6, 34, 62, 90],
  [6, 28, 50, 72, 94],
  [6, 26, 50, 74, 98],
  [6, 30, 54, 78, 102],
  [6, 28, 54, 80, 106],
  [6, 32, 58, 84, 110],
  [6, 30, 58, 86, 114],
  [6, 34, 62, 90, 118],
  [6, 26, 50, 74, 98, 122],
  [6, 30, 54, 78, 102, 126],
  [6, 26, 52, 78, 104, 130],
  [6, 30, 56, 82, 108, 134],
  [6, 34, 60, 86, 112, 138],
  [6, 30, 58, 86, 114, 142],
  [6, 34, 62, 90, 118, 146],
  [6, 30, 54, 78, 102, 126, 150],
  [6, 24, 50, 76, 102, 128, 154],
  [6, 28, 54, 80, 106, 132, 158],
  [6, 32, 58, 84, 110, 136, 162],
  [6, 26, 54, 82, 110, 138, 166],
  [6, 30, 58, 86, 114, 142, 170],
];

export function versionFromSize(size: number): number {
  return (size - 17) / 4;
}

/** Centros [fila, col] de los patrones de alineación (excluye los que pisan finders). */
export function alignmentCenters(version: number): Array<[number, number]> {
  const pos = ALIGNMENT_TABLE[version - 1] ?? [];
  const size = version * 4 + 17;
  const out: Array<[number, number]> = [];
  for (const r of pos) {
    for (const c of pos) {
      const nearTL = r <= 8 && c <= 8;
      const nearTR = r <= 8 && c >= size - 9;
      const nearBL = r >= size - 9 && c <= 8;
      if (nearTL || nearTR || nearBL) continue;
      out.push([r, c]);
    }
  }
  return out;
}

const classCache = new Map<number, Uint8Array>();

/** Clasifica cada módulo de una matriz de `size` módulos por lado. Indexado r·size + c. */
export function classifyModules(size: number): Uint8Array {
  const cached = classCache.get(size);
  if (cached) return cached;
  const version = versionFromSize(size);
  const kinds = new Uint8Array(size * size); // Dot por defecto
  const set = (r: number, c: number, k: ModuleKind) => {
    if (r >= 0 && c >= 0 && r < size && c < size) kinds[r * size + c] = k;
  };

  // Formato: fila 8 y columna 8 junto a los finders (incluye el módulo oscuro fijo).
  for (let i = 0; i <= 8; i++) {
    set(8, i, ModuleKind.Fixed);
    set(i, 8, ModuleKind.Fixed);
  }
  for (let i = 0; i < 8; i++) {
    set(8, size - 1 - i, ModuleKind.Fixed);
    set(size - 1 - i, 8, ModuleKind.Fixed);
  }
  // Versión (v ≥ 7): bloques 6×3 junto a los finders TR y BL.
  if (version >= 7) {
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 3; j++) {
        set(i, size - 11 + j, ModuleKind.Fixed);
        set(size - 11 + j, i, ModuleKind.Fixed);
      }
    }
  }
  // Timing.
  for (let i = 0; i < size; i++) {
    set(6, i, ModuleKind.Full);
    set(i, 6, ModuleKind.Full);
  }
  // Finders + separadores (8×8).
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      set(r, c, ModuleKind.Skip);
      set(r, size - 1 - c, ModuleKind.Skip);
      set(size - 1 - r, c, ModuleKind.Skip);
    }
  }
  // Alineación 5×5.
  for (const [ar, ac] of alignmentCenters(version)) {
    for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) set(ar + r, ac + c, ModuleKind.Skip);
  }
  classCache.set(size, kinds);
  return kinds;
}
