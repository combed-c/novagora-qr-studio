import jsQR from 'jsqr';
import qrcode from 'qrcode-generator';
import { describe, expect, it } from 'vitest';
import type { CodePayload, Symbology } from '../../../types';
import { buildMatrix } from '../../__tests__/qrReference';
import { SYMBOLOGIES, getSymbology } from '../index';
import { bytes, draw, encodeOk, mismatch, random, read, text } from './helpers';

const URL_TEXT = 'https://ejemplo.es/p/123?ref=abc&talla=XL#inicio';
const CONTENTS = [
  '12345678',
  'AB-12',
  URL_TEXT,
  'Ñandú café 😀',
  'Ñ é',
  '日本語',
  'línea 1\nlínea 2\r\n\tfin',
  'a^b^^c^ECI000003d',
  '^ECI000026ñ^^^',
  '^ñ^',
  '[)>\u001e05\u001dabc\u001e\u0004',
].map(text);

const eccIds = ({ capabilities }: Symbology) =>
  capabilities.eccLevels.length ? capabilities.eccLevels.map((level) => level.id) : [null];

const fits = (symbology: Symbology, payload: CodePayload, ecc: string | null) => {
  const { used, max } = symbology.measure(payload, { ecc });
  return used <= max;
};

describe.each(SYMBOLOGIES.map((s) => [s.id, s] as const))('ida y vuelta: %s', (id, symbology) => {
  it('devuelve el texto exacto en todos los niveles', async () => {
    const errors: (string | null)[] = [];
    for (const ecc of eccIds(symbology)) {
      for (const payload of CONTENTS.filter((p) => fits(symbology, p, ecc))) {
        const matrix = await encodeOk(id, payload, ecc);
        expect(matrix).toMatchObject({ symbology: id, ecc, payload });
        expect([matrix.modules.length, matrix.roles.length]).toEqual(Array(2).fill(matrix.width * matrix.height));
        if (symbology.capabilities.square) expect(matrix.width).toBe(matrix.height);
        expect(matrix.modules.subarray(-matrix.width)).toContain(1); // sin filas vacías al final
        errors.push(await mismatch(matrix, draw(matrix, 6)));
      }
    }
    expect(errors.filter(Boolean)).toEqual([]);
    expect(errors.length).toBeGreaterThan(8);
  });

  it('cumple la capacidad que anuncia measure y avisa al pasarse', { timeout: 120_000 }, async () => {
    const next = random(7);
    const pick = (alphabet: string) => (n: number) =>
      text(Array.from({ length: n }, () => alphabet[Math.floor(next() * alphabet.length)]).join(''));
    const samples: ((n: number) => CodePayload)[] = [pick('0123456789'), pick('ABCDEFGHIJKLMNOPQRSTUVWXYZ')];
    if (symbology.capabilities.binary) {
      samples.push((n) => bytes(Array.from({ length: n }, () => 128 + Math.floor(next() * 128))));
    }
    const errors: (string | null)[] = [];
    for (const ecc of eccIds(symbology)) {
      for (const sample of samples) {
        const { max } = symbology.measure(sample(1), { ecc });
        const matrix = await encodeOk(id, sample(max), ecc);
        errors.push(await mismatch(matrix, draw(matrix, 4)));
        const over = await symbology.encode(sample(Math.ceil(max * 1.02) + 3), { ecc });
        expect(over).toMatchObject({ ok: false, reason: 'tooLong' });
      }
    }
    expect(errors.filter(Boolean)).toEqual([]);
  });

  it('texto no ASCII hasta el límite de measure', async () => {
    const { max } = symbology.measure(text('ñ'), { ecc: null });
    const matrix = await encodeOk(id, text('ñ'.repeat(Math.floor(max / 2))));
    expect(await mismatch(matrix, draw(matrix, 4))).toBeNull();
  });

  it.runIf(symbology.capabilities.binary)('devuelve los bytes exactos, 0x00 y 0xFF incluidos', async () => {
    const all = Array.from({ length: 256 }, (_, i) => i);
    const cases = [
      [0],
      [255],
      [0, 255, 0, 94, 94, 0],
      [0xc3, 0x28, 0xff, 0],
      [0xef, 0xbb, 0xbf, 65],
      all.slice(0, 40),
      all.slice(216),
      all,
    ].map(bytes);
    const errors: (string | null)[] = [];
    for (const payload of cases.filter((p) => fits(symbology, p, null))) {
      const matrix = await encodeOk(id, payload);
      errors.push(await mismatch(matrix, draw(matrix, 6)));
    }
    expect(errors.filter(Boolean)).toEqual([]);
    expect(errors.length).toBeGreaterThanOrEqual(7);
  });

  it('se lee con la quiet zone mínima sobre fondo negro', async () => {
    const { min } = symbology.capabilities.quietZone;
    const matrix = await encodeOk(id, text('A1234'));
    const inner = draw(matrix, 8, 100, min);
    const outer = draw(matrix, 8, 100, min + 4);
    const ctx = outer.getContext('2d');
    ctx.fillRect(0, 0, outer.width, outer.height);
    ctx.drawImage(inner, 32, 32);
    expect(await mismatch(matrix, outer)).toBeNull();
  });
});

describe('QR', () => {
  it('da la misma matriz que qrcode-generator en nivel H', async () => {
    for (const value of ['https://example.com', '12345678', 'Ñandú café 😀', URL_TEXT.repeat(20)]) {
      const matrix = await encodeOk('qr', text(value));
      const ref = buildMatrix(value)!;
      const expected = matrix.modules.map((_, i) => Number(ref.isDark(Math.floor(i / ref.size), i % ref.size)));
      expect(matrix.width).toBe(ref.size);
      expect(matrix.modules).toEqual(expected);
    }
  });

  it('aplica el nivel pedido, va sin ECI y lo lee jsQR', async () => {
    for (const ecc of ['L', 'M', 'Q', 'H']) {
      const canvas = draw(await encodeOk('qr', text('Ñandú café 😀'), ecc), 6);
      expect(await read(canvas)).toMatchObject({ ecLevel: ecc, hasECI: false });
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      expect(jsQR(data, canvas.width, canvas.height)?.data).toBe('Ñandú café 😀');
    }
  });

  it('no altera la conversión global de qrcode-generator', async () => {
    const before = qrcode.stringToBytes;
    await encodeOk('qr', bytes([0, 200, 255, 1]));
    await getSymbology('qr').encode(text('x'.repeat(3000)), { ecc: 'L' });
    expect(qrcode.stringToBytes).toBe(before);
  });
});

it('ECI 26 en el texto no ASCII de todos los tipos salvo QR y Micro QR', async () => {
  for (const { id } of SYMBOLOGIES) {
    const result = await read(draw(await encodeOk(id, text('Ñ é')), 6));
    expect([id, result?.hasECI]).toEqual([id, id !== 'qr' && id !== 'microqr']);
    expect((await read(draw(await encodeOk(id, text('abc')), 6)))?.hasECI).toBe(false);
  }
});
