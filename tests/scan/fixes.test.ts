// suggestFixes: orden, límite y parches que corrigen de verdad lo que señalan.
import { beforeAll, describe, expect, it } from 'vitest';
import {
  DEFAULT_ADJUST,
  DEFAULT_DESIGN,
  DEFAULT_SUBJECT,
  type DesignSettings,
  type RenderInput,
  type ScanFix,
  type SymbologyCapabilities,
} from '../../src/types';
import { setVerifyCanvasFactory, setZxingWasm, suggestFixes, verifyCode } from '../../src/verify/code';
import { codeMatrix, drawCode, textPayload, zxingWasm } from '../fixtures/codes';
import { flatIllustration } from '../fixtures/images';
import { asCanvasLike, napiFactory } from '../fixtures/napi';

const CAPS: SymbologyCapabilities = {
  contents: ['url'],
  binary: true,
  eccLevels: [
    { id: 'L', label: 'Baja', recovery: 7 },
    { id: 'M', label: 'Media', recovery: 15 },
    { id: 'H', label: 'Máxima', recovery: 30 },
  ],
  defaultEcc: 'M',
  quietZone: { min: 2, default: 4, max: 8 },
  phoneReadable: true,
  square: true,
  moduleShapes: ['square', 'circle'],
  minModuleSize: 40,
  eyes: true,
  eyeFrames: ['square', 'rounded', 'circle'],
  color: true,
  inverted: false,
  image: true,
  logo: { ecc: 'H', maxSize: 25 },
};

const image = flatIllustration(64);
const matrix = { ...codeMatrix('qr', textPayload('https://example.com')), ecc: 'M' };
const longMatrix = { ...matrix, payload: textPayload('x'.repeat(300)) };

const inputWith = (design: Partial<DesignSettings>, rest: Partial<RenderInput> = {}): RenderInput => ({
  design: { ...DEFAULT_DESIGN, ...design, quietZone: design.quietZone ?? 4 },
  image: null,
  adjust: DEFAULT_ADJUST,
  subject: DEFAULT_SUBJECT,
  format: 'card',
  ...rest,
});

const apply = (input: RenderInput, fix: ScanFix): RenderInput => {
  const design = { ...input.design, ...fix.design };
  return {
    ...input,
    design: { ...design, quietZone: design.quietZone ?? 4 },
    adjust: { ...input.adjust, ...fix.adjust },
    subject: { ...input.subject, ...fix.subject },
  };
};

const ids = (input: RenderInput, m = matrix, status: 'warn' | 'bad' = 'bad') =>
  suggestFixes(status, m, input, CAPS).map((f) => f.id);

beforeAll(() => {
  setZxingWasm(zxingWasm());
  setVerifyCanvasFactory(napiFactory);
});

describe('suggestFixes', () => {
  const everything = inputWith({
    foreground: { kind: 'solid', color: '#aaaaaa' },
    moduleSize: 50,
    logo: image,
    quietZone: 2,
  });

  it("nada que proponer si es 'ok' o 'unknown', ni con un diseño sin defectos", () => {
    expect(suggestFixes('ok', matrix, everything, CAPS)).toEqual([]);
    expect(suggestFixes('unknown', matrix, everything, CAPS)).toEqual([]);
    expect(ids(inputWith({}))).toEqual([]);
  });

  it('como mucho tres, lo más probable primero', () => {
    expect(ids(everything, longMatrix)).toEqual(['contrast', 'module-size', 'logo']);
    expect(ids(inputWith({ quietZone: 2 }), longMatrix)).toEqual(['quiet-zone', 'shorten']);
  });

  it('con imagen: protección y opacidad; nunca corrección, que ya va al máximo', () => {
    const input = inputWith({ moduleShape: 'circle' }, { image });
    expect(ids(input)).toEqual(['protection', 'opacity', 'module-size']);
    const [protection, opacity] = suggestFixes('warn', matrix, input, CAPS);
    expect(protection.subject).toEqual({ protection: 75 });
    expect(opacity.adjust).toEqual({ opacity: 80 });
  });

  it('corrección: solo con módulos estilizados, sin logo y si queda un nivel', () => {
    const styled = inputWith({ moduleShape: 'circle' });
    expect(suggestFixes('bad', matrix, styled, CAPS).find((f) => f.id === 'ecc')?.design).toEqual({
      ecc: 'H',
    });
    expect(ids(styled, { ...matrix, ecc: 'H' })).not.toContain('ecc');
    expect(ids(inputWith({ moduleShape: 'circle', logo: image }))).not.toContain('ecc');
    expect(ids(styled, longMatrix)).not.toContain('ecc');
  });

  it('marco de ojo no cuadrado: se propone el cuadrado', () => {
    for (const rest of [{}, { image, subject: { ...DEFAULT_SUBJECT, subjectDot: 100 } }]) {
      const fixes = suggestFixes('bad', matrix, inputWith({ eyeFrame: 'circle' }, rest), CAPS);
      expect(fixes.at(-1)?.design).toEqual({ moduleShape: 'square', eyeFrame: 'square' });
    }
  });

  it('pareja de ojos frágil: propone el centro que acompaña al marco y no insiste', () => {
    const input = inputWith({ eyeFrame: 'rounded', eyeCenter: 'diamond', moduleShape: 'circle' });
    const [fix] = suggestFixes('warn', matrix, input, CAPS);
    expect(fix).toMatchObject({ id: 'eyes', design: { eyeCenter: 'rounded' } });
    expect(ids(apply(input, fix))).not.toContain('eyes');
  });

  it('sello: la quiet zone efectiva ya es 4', () => {
    expect(ids(inputWith({ quietZone: 2 }, { format: 'stamp' }))).toEqual([]);
  });

  it('aplicar las propuestas una y otra vez termina y no deja defectos', () => {
    for (const start of [everything, inputWith({ moduleShape: 'circle', logo: image }, { image })]) {
      let input = start;
      let steps = 0;
      for (let fix = first(input); fix; fix = first(input)) {
        const next = apply(input, fix);
        expect(next).not.toEqual(input);
        input = next;
        expect(++steps).toBeLessThan(30);
      }
      expect(ids(input)).toEqual([]);
    }
    function first(input: RenderInput) {
      return suggestFixes('bad', matrix, input, CAPS)[0];
    }
  });

  it.each([
    ['contrast', '#e4e4e4', '#f0f0f0'],
    ['contrast', '#1a1a1a', '#202020'],
    ['invert', '#ffffff', '#000000'],
    ['invert', '#ffd400', '#0b3d91'],
  ])('%s (%s sobre %s): el parche deja un código que se lee', async (id, dark, light) => {
    const input = inputWith({
      foreground: { kind: 'solid', color: dark },
      background: { kind: 'solid', color: light },
    });
    const [fix] = suggestFixes('bad', matrix, input, CAPS);
    expect(fix.id).toBe(id);
    const { foreground, background } = apply(input, fix).design;
    if (foreground.kind !== 'solid' || background.kind !== 'solid') throw new Error('color liso');
    const canvas = drawCode(matrix, { dark: foreground.color, light: background.color });
    expect((await verifyCode(asCanvasLike(canvas), matrix, 4)).status).toBe('ok');
    expect(ids(apply(input, fix))).toEqual([]);
  });

  it('degradado con un extremo claro y ojos claros: se oscurecen conservando el tipo', () => {
    const input = inputWith({
      foreground: { kind: 'linear', from: '#000000', to: '#ffee88', angle: 45 },
      eyeFrameColor: '#ffcc00',
    });
    const [fix] = suggestFixes('warn', matrix, input, CAPS);
    expect(fix.design?.foreground).toMatchObject({ kind: 'linear', from: '#000000', angle: 45 });
    expect(ids(apply(input, fix))).toEqual([]);
  });
});
