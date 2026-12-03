import { describe, expect, it } from 'vitest';
import { ModuleRole, type CodeMatrix, type SymbologyId } from '../../../types';
import { SYMBOLOGIES, getSymbology } from '../index';
import { draw, encodeOk, mismatch, random, text } from './helpers';

const { Data, Solid, Format, Pattern } = ModuleRole;
const URL_TEXT = 'https://ejemplo.es/producto/Ref-48213?color=azul&talla=XL#detalle';
const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_~';
const GRIDS = SYMBOLOGIES.filter((s) => s.capabilities.moduleShapes.length > 1).map((s) => s.id);

describe('mapa de módulos funcionales', () => {
  // Lo que cambia con el dato no puede ser fijo, y lo estilizable sí tiene que cambiar.
  it.each(GRIDS)('%s: solo los datos dependen del contenido', { timeout: 120_000 }, async (id) => {
    const next = random(3);
    const { max } = getSymbology(id).measure(text('a!'), { ecc: null });
    const variants = new Set<string>();
    for (const fill of [0.1, 0.25, 0.4, 0.6, 1]) {
      const length = Math.max(2, Math.floor(Math.min(max, 500) * fill));
      const matrices: CodeMatrix[] = [];
      while (matrices.length < 24) {
        const letters = Array.from({ length }, () => LETTERS[Math.floor(next() * LETTERS.length)]);
        matrices.push(await encodeOk(id, text(letters.join(''))));
      }
      const [first] = matrices;
      const same = matrices.filter((m) => m.variant === first.variant);
      variants.add(first.variant);
      let changingFixed = 0;
      let constantData = 0;
      first.roles.forEach((role, i) => {
        const changes = same.some((m) => m.modules[i] !== first.modules[i]);
        if (changes && (role === Solid || role === Pattern)) changingFixed++;
        if (!changes && role === Data) constantData++;
      });
      // En Aztec el mensaje de modo (40 módulos) es Solid aunque dependa del dato.
      expect(changingFixed).toBeLessThanOrEqual(id.startsWith('aztec') ? 40 : 0);
      // Con el símbolo lleno apenas queda relleno constante.
      if (fill === 1) expect(constantData / first.modules.length).toBeLessThan(0.2);
    }
    expect(variants.size).toBeGreaterThanOrEqual(2);
  });

  it.each(GRIDS)('%s: se lee con los datos al tamaño mínimo a 10, 7 y 5 px por módulo', async (id) => {
    const { capabilities, measure } = getSymbology(id);
    const errors: (string | null)[] = [];
    for (const ecc of capabilities.eccLevels.length ? capabilities.eccLevels.map((l) => l.id) : [null]) {
      for (const value of ['12345', 'A-12', 'Ñandú 1', URL_TEXT, URL_TEXT.repeat(2), URL_TEXT.repeat(8)]) {
        const { used, max } = measure(text(value), { ecc });
        if (used > max) continue;
        const matrix = await encodeOk(id, text(value), ecc);
        for (const px of [10, 7, 5]) errors.push(await mismatch(matrix, draw(matrix, px, capabilities.minModuleSize)));
      }
    }
    expect(errors.filter(Boolean)).toEqual([]);
    expect(errors.length).toBeGreaterThanOrEqual(12);
  });

  it('QR: ojos con separador y alineación como patrones, reloj sólido, formato y versión', async () => {
    const matrix = await encodeOk('qr', text(URL_TEXT.repeat(3)));
    const n = matrix.width;
    const role = (x: number, y: number) => matrix.roles[y * n + x];
    expect(n).toBeGreaterThanOrEqual(45); // versión 7 o mayor
    expect([role(0, 0), role(7, 7), role(n - 8, 0), role(0, n - 8)]).toEqual(Array(4).fill(Pattern));
    expect([role(6, 8), role(8, 6), role(9, 6)]).toEqual(Array(3).fill(Solid));
    expect([role(8, 0), role(8, n - 8), role(n - 11, 0), role(0, n - 11)]).toEqual(Array(4).fill(Format));
    const eyes = matrix.patterns.filter((p) => p.kind === 'eye').map((p) => [p.x, p.y, p.size]);
    expect(eyes).toEqual([
      [0, 0, 7],
      [n - 7, 0, 7],
      [0, n - 7, 7],
    ]);
  });

  it('los patrones están donde dicen sus coordenadas', async () => {
    const kinds: Partial<Record<SymbologyId, string[]>> = { microqr: ['eye'], rmqr: ['eye', 'alignment'] };
    for (const { id, capabilities, measure } of SYMBOLOGIES) {
      for (const value of ['123', 'abc123', URL_TEXT, URL_TEXT.repeat(4)]) {
        const { used, max } = measure(text(value), { ecc: null });
        if (used > max) continue;
        const matrix = await encodeOk(id, text(value));
        if (kinds[id]) expect(matrix.patterns.map((p) => p.kind)).toEqual(kinds[id]);
        expect(matrix.patterns.some((p) => p.kind === 'eye')).toBe(capabilities.eyes);
        for (const p of matrix.patterns) {
          for (let i = 0; i < p.size * p.size; i++) {
            const [dx, dy] = [i % p.size, Math.floor(i / p.size)];
            const ring = Math.min(dx, dy, p.size - 1 - dx, p.size - 1 - dy);
            const at = (p.y + dy) * matrix.width + p.x + dx;
            expect([matrix.modules[at], matrix.roles[at]]).toEqual([ring === 1 ? 0 : 1, Pattern]);
          }
        }
      }
    }
  });

  it('PDF417 y MicroPDF417: todo sólido', async () => {
    for (const id of ['pdf417', 'micropdf417'] as const) {
      const matrix = await encodeOk(id, text('hola'));
      expect(matrix.roles.every((r) => r === Solid)).toBe(true);
    }
  });
});
