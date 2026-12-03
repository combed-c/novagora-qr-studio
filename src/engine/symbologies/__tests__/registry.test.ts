import { createCanvas } from '@napi-rs/canvas';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CanvasLike } from '../../../types';
import { setVerifyCanvasFactory, setZxingWasm } from '../../../verify/code';
import { SYMBOLOGIES, getSymbology, suggestSymbologies } from '../index';
import { bytes, draw, encodeOk, text, zxingWasm } from './helpers';

const URL_TEXT = 'https://ejemplo.es/p/123?ref=abc';

describe('registro', () => {
  it('tiene los 9 tipos aprobados, con el QR primero', () => {
    expect(SYMBOLOGIES.map((s) => s.id)).toEqual([
      'qr',
      'datamatrix',
      'aztec',
      'pdf417',
      'rmqr',
      'dmre',
      'aztec-compact',
      'microqr',
      'micropdf417',
    ]);
    for (const s of SYMBOLOGIES) expect(getSymbology(s.id)).toBe(s);
  });

  it('declara capacidades coherentes', () => {
    for (const { id, capabilities: c } of SYMBOLOGIES) {
      const recoveries = c.eccLevels.map((l) => l.recovery);
      expect(recoveries).toEqual([...recoveries].sort((a, b) => a - b));
      expect(c.eccLevels.length ? c.eccLevels.map((l) => l.id) : [null]).toContain(c.defaultEcc);
      expect(c.quietZone.min).toBeLessThanOrEqual(c.quietZone.default);
      expect(c.quietZone.default).toBeLessThanOrEqual(c.quietZone.max);
      expect(c.phoneReadable).toBe(id === 'qr');
      expect(c.inverted).toBe(false); // verifyCode no intenta invertidos
      expect(c.binary).toBe(c.contents.includes('data'));
      if (c.image) expect(c.square).toBe(true);
      expect(c.logo).toEqual(id === 'qr' ? { ecc: 'H', maxSize: 25 } : null);
      expect(c.eyeFrames).toEqual(id === 'qr' ? ['square', 'rounded', 'circle', 'leaf'] : ['square']);
    }
  });
});

describe('suggestSymbologies', () => {
  it('filtra por contenido, capacidad y tipo excluido', () => {
    const others = ['datamatrix', 'aztec', 'pdf417', 'rmqr', 'dmre', 'aztec-compact', 'micropdf417'];
    expect(suggestSymbologies(text(URL_TEXT), 'url', 'qr')).toEqual(others);
    expect(suggestSymbologies(text('WIFI:T:WPA;S:casa;P:x;;'), 'wifi', 'aztec')).toEqual(['qr']);
    expect(suggestSymbologies(text('a'.repeat(1400)), 'text', 'qr')).toEqual(['datamatrix', 'aztec']);
    expect(suggestSymbologies(bytes([0, 1]), 'data', 'qr')).toEqual(others);
    expect(suggestSymbologies(text('12'), 'text', 'qr')).toContain('microqr');
  });

  it('con logo mide al nivel forzado y descarta los tipos sin logo', () => {
    const big = text('a'.repeat(2000));
    expect(suggestSymbologies(text(URL_TEXT), 'url', 'aztec', { logo: true })).toEqual(['qr']);
    expect(suggestSymbologies(big, 'text', 'datamatrix', { ecc: 'L' })).toEqual(['qr']);
    expect(suggestSymbologies(big, 'text', 'datamatrix', { ecc: 'L', logo: true })).toEqual([]);
  });

  it('trata un nivel que no existe en el candidato como su predeterminado', () => {
    const value = text('a'.repeat(1800));
    expect(suggestSymbologies(value, 'text', 'qr', { ecc: '50' })).toEqual([]);
    expect(suggestSymbologies(value, 'text', 'qr', { ecc: 'L' })).toEqual(['aztec']);
    expect(suggestSymbologies(value, 'text', 'qr')).toEqual(['aztec']);
  });
});

describe('encode: casos límite', () => {
  it('explica lo que no puede codificar, sin rechazar', async () => {
    for (const s of SYMBOLOGIES) {
      for (const payload of [text(''), bytes([]), text('a\ud83d')]) {
        expect(await s.encode(payload, { ecc: null })).toMatchObject({ ok: false, reason: 'unsupported' });
      }
      const huge = await s.encode(text('ñ'.repeat(500_000)), { ecc: null });
      expect(huge).toMatchObject({ ok: false, reason: 'tooLong' });
    }
    expect(await getSymbology('microqr').encode(bytes([1]), { ecc: null })).toMatchObject({ reason: 'unsupported' });
    // Micro QR nunca se cambia por otro tipo.
    const micro = await getSymbology('microqr').encode(text(URL_TEXT), { ecc: null });
    expect(micro).toMatchObject({ ok: false, reason: 'tooLong', message: expect.stringContaining('Micro QR') });
  });

  it('reutiliza el resultado del mismo dato y nivel', async () => {
    const first = await encodeOk('datamatrix', text('caché'));
    expect(await encodeOk('datamatrix', text('caché'))).toBe(first);
    expect(await encodeOk('aztec', text('caché'), '50')).not.toBe(await encodeOk('aztec', text('caché'), '23'));
    const byDefault = await encodeOk('qr', text('caché'), 'no-existe');
    expect(byDefault.ecc).toBe('H');
  });
});

describe('elección de tamaño', () => {
  it('rMQR y DMRE: proporción razonable y DMRE de verdad', async () => {
    const plainDataMatrix = ['8 × 18', '8 × 32', '12 × 26', '12 × 36', '16 × 36', '16 × 48'];
    for (const value of ['1', '12345678', 'Ñandú', URL_TEXT, URL_TEXT.repeat(2)]) {
      const rmqr = await encodeOk('rmqr', text(value));
      const dmre = await encodeOk('dmre', text(value));
      expect(rmqr.width / rmqr.height).toBeLessThan(4.6);
      expect(dmre.width / dmre.height).toBeLessThanOrEqual(4);
      expect(plainDataMatrix).not.toContain(dmre.variant);
    }
    expect((await encodeOk('rmqr', text('12345678'))).variant).toBe('R11x27');
  });

  it('PDF417: nunca pasa de 928 codewords ni de 90 filas', async () => {
    for (const ecc of ['std', 'high', 'max']) {
      for (const n of [1, 50, 400, 900, 1300]) {
        const { width, height } = await encodeOk('pdf417', text('A'.repeat(n)), ecc);
        const [rows, columns] = [height / 3, (width - 69) / 17];
        expect(rows * columns).toBeLessThanOrEqual(928);
        expect(rows).toBeLessThanOrEqual(90);
        expect(width).toBeGreaterThan(height);
      }
    }
  });
});

it('verify delega en verifyCode para todos los tipos', async () => {
  setZxingWasm(zxingWasm);
  setVerifyCanvasFactory((w, h) => createCanvas(w, h) as unknown as CanvasLike);
  for (const { id, capabilities, verify } of SYMBOLOGIES) {
    const payloads = [text('A123'), text('Ñ é'), ...(capabilities.binary ? [bytes([0, 255, 94])] : [])];
    for (const payload of payloads) {
      const matrix = await encodeOk(id, payload);
      const canvas = draw(matrix, 16) as unknown as CanvasLike;
      const { status } = await verify(canvas, matrix, capabilities.quietZone.default);
      expect([id, payload, status]).toEqual([id, payload, 'ok']);
    }
  }
});

describe('carga de la librería', () => {
  afterEach(() => {
    vi.doUnmock('bwip-js/browser');
    vi.resetModules();
  });

  // Va al final: resetModules crearía otro verifyCode sin la configuración de este archivo.
  it('un fallo no se guarda: el siguiente intento vuelve a cargarla', async () => {
    vi.resetModules();
    vi.doMock('bwip-js/browser', () => {
      throw new Error('sin red');
    });
    const { getSymbology: freshSymbology } = await import('../index');
    const encode = () => freshSymbology('aztec').encode(text('reintento'), { ecc: null });
    expect(await encode()).toMatchObject({ ok: false, reason: 'library' });
    expect(await encode()).toMatchObject({ ok: false, reason: 'library' });
    vi.doUnmock('bwip-js/browser');
    expect(await encode()).toMatchObject({ ok: true });
  });
});
