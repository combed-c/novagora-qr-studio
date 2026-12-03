// Matriz de integración: tipo × estilo × contenido, exportado a PNG y SVG y leído de vuelta.
// Los fallos se acumulan por caso para ver de una vez todas las combinaciones que no se leen.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { beforeAll, describe, expect, it } from 'vitest';
import { setCanvasFactory } from '../../src/engine';
import { checkDesign, DESIGN_PRESETS, exportCode, resolveDesign } from '../../src/engine/render';
import { SYMBOLOGIES } from '../../src/engine/symbologies';
import {
  DEFAULT_ADJUST,
  DEFAULT_DESIGN,
  DEFAULT_SUBJECT,
  type CodeMatrix,
  type CodePayload,
  type DesignSettings,
  type EncodeResult,
  type ExportFormat,
  type LoadedImage,
  type OutputFormat,
  type RenderInput,
  type Symbology,
  type SymbologyId,
} from '../../src/types';
import { setVerifyCanvasFactory, setZxingWasm, verifyCode } from '../../src/verify/code';
import { bytesPayload, textPayload, zxingWasm } from '../fixtures/codes';
import { FIXTURES, flatIllustration } from '../fixtures/images';
import { asCanvasLike, napiFactory } from '../fixtures/napi';

const FORMATS: readonly ExportFormat[] = ['png', 'svg'];

/** Caracteres del contenido largo: cerca del límite, sin llegar, con la corrección por defecto. */
const LONG_LENGTH: Record<SymbologyId, number> = {
  qr: 600,
  microqr: 12,
  rmqr: 130,
  datamatrix: 800,
  dmre: 100,
  aztec: 800,
  'aztec-compact': 45,
  pdf417: 600,
  micropdf417: 130,
};

const longText = (id: SymbologyId): string =>
  'https://example.com/a1-b2-c3/'.repeat(30).slice(0, LONG_LENGTH[id]);

const contentsFor = (id: SymbologyId): Record<string, CodePayload> => ({
  url: textPayload('https://example.com/p/123?ref=abc'),
  acentos: textPayload('Ñandú café, año nuevo 😀'),
  numérico: textPayload('1234567890128'),
  largo: textPayload(longText(id)),
  bytes: bytesPayload(0, 255, 128, 10, 13, 65, 200, 29),
});

/** Únicas combinaciones que `encode` debe rechazar. Una de más o de menos es un fallo. */
const EXPECTED_SKIPS = [
  'microqr/url: tooLong',
  'microqr/acentos: tooLong',
  'microqr/bytes: unsupported',
];
/** Con imagen la corrección sube al máximo y cabe menos. */
const EXPECTED_IMAGE_SKIPS = ['aztec-compact/largo: tooLong'];

interface Encoded {
  name: string;
  matrix: CodeMatrix;
}

/** Matrices de un tipo con la corrección del diseño resuelto, más lo que se salta y por qué. */
async function encodeAll(symbology: Symbology, ecc: string | null) {
  const encoded: Encoded[] = [];
  const skipped: string[] = [];
  for (const [name, payload] of Object.entries(contentsFor(symbology.id))) {
    const result: EncodeResult = await symbology.encode(payload, { ecc });
    if (result.ok) encoded.push({ name, matrix: result.matrix });
    else skipped.push(`${symbology.id}/${name}: ${result.reason}`);
  }
  return { encoded, skipped };
}

const inputFor = (
  symbology: Symbology,
  design: Partial<DesignSettings>,
  image: LoadedImage | null = null,
  format: OutputFormat = 'card',
): RenderInput => ({
  design: resolveDesign({ ...DEFAULT_DESIGN, ...design }, symbology.capabilities, image !== null),
  image,
  adjust: DEFAULT_ADJUST,
  subject: DEFAULT_SUBJECT,
  format,
});

/** Exporta y lee el archivo. null si todo va bien; si no, qué ha pasado. */
async function roundTrip(
  { name, matrix }: Encoded,
  input: RenderInput,
  format: ExportFormat,
): Promise<string | null> {
  const blob = await exportCode(matrix, input, format, 1);
  const picture = await loadImage(new Uint8Array(await blob.arrayBuffer()));
  const canvas = createCanvas(picture.width, picture.height);
  canvas.getContext('2d').drawImage(picture, 0, 0);
  const quietZone =
    input.format === 'stamp' ? Math.max(4, input.design.quietZone) : input.design.quietZone;
  const r = await verifyCode(asCanvasLike(canvas), matrix, quietZone);
  const expected = matrix.payload.kind === 'text' ? matrix.payload.text : null;
  if (r.status === 'ok' && r.decoded === expected) return null;
  const size = `${canvas.width}x${canvas.height}`;
  return `${name} ${matrix.variant} ${format} ${size}: ${r.status} (${r.method}, mín. ${r.minReadablePx})`;
}

/** Casos que no se leen, entre todos los contenidos que caben y los dos formatos. */
async function failuresOf(symbology: Symbology, input: RenderInput): Promise<string[]> {
  const { encoded, skipped } = await encodeAll(symbology, input.design.ecc);
  const expected = input.image ? [...EXPECTED_SKIPS, ...EXPECTED_IMAGE_SKIPS] : EXPECTED_SKIPS;
  expect(skipped).toEqual(expected.filter((s) => s.startsWith(`${symbology.id}/`)));
  expect(encoded.length).toBeGreaterThan(0);
  const failures: string[] = [];
  for (const item of encoded) {
    for (const format of FORMATS) {
      const failure = await roundTrip(item, input, format);
      if (failure) failures.push(failure);
    }
  }
  return failures;
}

beforeAll(() => {
  setCanvasFactory(napiFactory);
  setVerifyCanvasFactory(napiFactory);
  setZxingWasm(zxingWasm());
});

describe('lo que no cabe', () => {
  it('encode solo rechaza las combinaciones previstas, con su motivo', async () => {
    const skipped: string[] = [];
    for (const symbology of SYMBOLOGIES) {
      const { ecc } = inputFor(symbology, {}).design;
      skipped.push(...(await encodeAll(symbology, ecc)).skipped);
    }
    expect(skipped.sort()).toEqual([...EXPECTED_SKIPS].sort());
  });

  it('están los nueve tipos del contrato', () => {
    expect(SYMBOLOGIES.map((s) => s.id).sort()).toEqual(Object.keys(LONG_LENGTH).sort());
  });
});

describe.each(SYMBOLOGIES.map((s) => [s.id, s] as const))('%s', (_id, symbology) => {
  it.each(DESIGN_PRESETS.map((p) => [p.id, p] as const))('estilo %s', async (_preset, preset) => {
    expect(await failuresOf(symbology, inputFor(symbology, preset.patch))).toEqual([]);
  }, 120_000);
});

/** Color, degradado en código y fondo, y sin fondo: combinaciones sin aviso de checkDesign. */
const COLORS: Record<string, Partial<DesignSettings>> = {
  'color sobre color': {
    foreground: { kind: 'solid', color: '#6b1d2f' },
    background: { kind: 'solid', color: '#f3e9d2' },
  },
  degradados: {
    foreground: { kind: 'linear', from: '#0b3d91', to: '#4a1f5c', angle: 45 },
    background: { kind: 'radial', from: '#ffffff', to: '#dfeee6' },
  },
  'sin fondo': { foreground: { kind: 'radial', from: '#1e5b4a', to: '#101820' }, transparent: true },
};

describe.each(SYMBOLOGIES.filter((s) => s.capabilities.color).map((s) => [s.id, s] as const))(
  '%s en color',
  (_id, symbology) => {
    it.each(Object.entries(COLORS))('%s', async (_name, patch) => {
      const input = inputFor(symbology, patch);
      expect(checkDesign(input.design, symbology.capabilities).map((w) => w.id)).toEqual(
        patch.transparent ? ['transparent'] : [],
      );
      expect(await failuresOf(symbology, input)).toEqual([]);
    }, 120_000);
  },
);

describe.each(SYMBOLOGIES.filter((s) => s.capabilities.logo).map((s) => [s.id, s] as const))(
  '%s con logo',
  (_id, symbology) => {
    const logo = flatIllustration(256);
    it.each(DESIGN_PRESETS.map((p) => [p.id, p] as const))('estilo %s', async (_preset, preset) => {
      const input = inputFor(symbology, { ...preset.patch, logo });
      expect(input.design.logo).not.toBeNull();
      expect(await failuresOf(symbology, input)).toEqual([]);
    }, 120_000);
  },
);

describe.each(SYMBOLOGIES.filter((s) => s.capabilities.image).map((s) => [s.id, s] as const))(
  '%s con imagen de fondo',
  (_id, symbology) => {
    it.each(Object.entries(FIXTURES))('imagen %s', async (_name, make) => {
      expect(await failuresOf(symbology, inputFor(symbology, {}, make()))).toEqual([]);
    }, 120_000);

    it('formato sello', async () => {
      const input = inputFor(symbology, {}, FIXTURES.retrato(), 'stamp');
      expect(await failuresOf(symbology, input)).toEqual([]);
    }, 120_000);
  },
);
