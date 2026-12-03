import { describe, expect, it } from 'vitest';
import { DEFAULT_DESIGN, type DesignSettings, type DesignWarning, type SymbologyCapabilities } from '../../../types';
import { checkDesign, DESIGN_PRESETS, resolveDesign } from '../index';
import { QR_CAPS, testLogo } from './helpers';

const design = (patch: Partial<DesignSettings> = {}): DesignSettings => ({ ...DEFAULT_DESIGN, ...patch });
const PLAIN_CAPS: SymbologyCapabilities = {
  ...QR_CAPS,
  eccLevels: [],
  defaultEcc: null,
  quietZone: { min: 2, default: 2, max: 8 },
  moduleShapes: ['square'],
  minModuleSize: 100,
  eyes: false,
  color: false,
  image: false,
  logo: null,
};

describe('resolveDesign', () => {
  it('reduce a lo que admite un tipo sin estilo', () => {
    const r = resolveDesign(
      design({
        moduleShape: 'liquid',
        moduleSize: 40,
        eyeFrame: 'leaf',
        eyeCenter: 'diamond',
        eyeFrameColor: '#ff0000',
        foreground: { kind: 'linear', from: '#ff0000', to: '#00ff00', angle: 0 },
        background: { kind: 'solid', color: '#000000' },
        transparent: true,
        logo: testLogo(),
        quietZone: 99,
        ecc: 'H',
      }),
      PLAIN_CAPS,
    );
    expect(r).toMatchObject({
      moduleShape: 'square',
      moduleSize: 100,
      eyeFrame: 'square',
      eyeCenter: 'square',
      eyeFrameColor: null,
      foreground: { kind: 'solid', color: '#000000' },
      background: { kind: 'solid', color: '#ffffff' },
      transparent: false,
      logo: null,
      quietZone: 8,
      ecc: null,
    });
  });

  it('marco de ojo que el tipo no admite: cuadrado', () => {
    const caps: SymbologyCapabilities = { ...QR_CAPS, eyeFrames: ['square', 'rounded'] };
    const r = resolveDesign(design({ eyeFrame: 'leaf', eyeCenter: 'circle', eyeFrameColor: '#112233' }), caps);
    expect(r).toMatchObject({ eyeFrame: 'square', eyeCenter: 'circle', eyeFrameColor: '#112233' });
    expect(resolveDesign(design({ eyeFrame: 'rounded' }), caps).eyeFrame).toBe('rounded');
  });

  it('sube el módulo al mínimo, resuelve la quiet zone y no toca la entrada', () => {
    const input = design({ moduleSize: 40 });
    const copy = structuredClone(input);
    const r = resolveDesign(input, QR_CAPS);
    expect(r.moduleSize).toBe(50);
    expect(r.quietZone).toBe(4);
    expect(resolveDesign(design({ quietZone: 0 }), QR_CAPS).quietZone).toBe(2);
    expect(input).toEqual(copy);
  });

  it('logo: tamaño entre 10 y el máximo, margen en módulos enteros 0–2', () => {
    const logo = testLogo();
    const size = (logoSize: number) => resolveDesign(design({ logo, logoSize }), QR_CAPS).logoSize;
    const margin = (logoMargin: number) => resolveDesign(design({ logo, logoMargin }), QR_CAPS).logoMargin;
    expect([size(1), size(18), size(90)]).toEqual([10, 18, 25]);
    expect([margin(-1), margin(0.4), margin(1.5), margin(7)]).toEqual([0, 0, 2, 2]);
  });

  describe('corrección de errores', () => {
    const caps: SymbologyCapabilities = {
      ...QR_CAPS,
      eccLevels: [
        { id: 'L', label: 'Baja', recovery: 7 },
        { id: 'Q', label: 'Alta', recovery: 25 },
        { id: 'H', label: 'Máxima', recovery: 30 },
      ],
      defaultEcc: 'L',
      logo: { ecc: 'Q', maxSize: 25 },
    };
    const logo = testLogo();

    it('sin logo ni imagen: la elegida, o la de serie si no existe', () => {
      expect(resolveDesign(design({ ecc: 'Q' }), caps).ecc).toBe('Q');
      expect(resolveDesign(design({ ecc: 'X' }), caps).ecc).toBe('L');
      expect(resolveDesign(design(), caps).ecc).toBe('L');
    });
    it('con imagen: el nivel más alto; null si es fija; nada si el tipo no admite imagen', () => {
      expect(resolveDesign(design({ ecc: 'L' }), caps, true).ecc).toBe('H');
      expect(resolveDesign(design(), { ...caps, eccLevels: [], defaultEcc: null }, true).ecc).toBeNull();
      expect(resolveDesign(design({ ecc: 'L' }), { ...caps, image: false }, true).ecc).toBe('L');
    });
    it('con logo: caps.logo.ecc', () => {
      expect(resolveDesign(design({ ecc: 'L', logo }), caps).ecc).toBe('Q');
      expect(resolveDesign(design({ ecc: 'L', logo }), caps, false).ecc).toBe('Q');
    });
    it('con logo e imagen: gana el más alto', () => {
      expect(resolveDesign(design({ ecc: 'L', logo }), caps, true).ecc).toBe('H');
    });
  });

  it('descarta colores que no son #rrggbb (acaban dentro del SVG)', () => {
    const r = resolveDesign(
      design({
        foreground: { kind: 'solid', color: '"/><script>' },
        background: { kind: 'radial', from: 'red', to: '#ffffff' },
        eyeFrameColor: 'url(x)',
      }),
      QR_CAPS,
    );
    expect(r.foreground).toEqual({ kind: 'solid', color: '#000000' });
    expect(r.background).toEqual({ kind: 'solid', color: '#ffffff' });
    expect(r.eyeFrameColor).toBeNull();
  });
});

describe('checkDesign', () => {
  const ids = (patch: Partial<DesignSettings>, caps = QR_CAPS): DesignWarning['id'][] =>
    checkDesign(resolveDesign(design(patch), caps), caps).map((w) => w.id);
  const solid = (color: string) => ({ kind: 'solid', color }) as const;

  it('sin avisos por defecto ni en los presets', () => {
    expect(ids({})).toEqual([]);
    for (const p of DESIGN_PRESETS) expect(ids(p.patch), p.id).toEqual([]);
  });
  it('contraste: sólido, extremo y mezcla intermedia de un degradado', () => {
    expect(ids({ foreground: solid('#aaaaaa') })).toContain('contrast');
    expect(ids({ foreground: { kind: 'linear', from: '#000000', to: '#dddddd', angle: 0 } })).toContain('contrast');
    // Los extremos se separan entre sí, pero el fondo pasa por el gris del código.
    expect(
      ids({ foreground: solid('#808080'), background: { kind: 'linear', from: '#000000', to: '#ffffff', angle: 0 } }),
    ).toContain('contrast');
  });
  it('ojos, invertido, transparente, módulo, logo y margen', () => {
    expect(ids({ eyeCenterColor: '#ffe600' })).toEqual(['eye-contrast']);
    const inverted = { foreground: solid('#ffffff'), background: solid('#000000') };
    expect(ids(inverted)).toEqual(['inverted']);
    expect(ids(inverted, { ...QR_CAPS, inverted: true })).toEqual([]);
    expect(ids({ transparent: true })).toEqual(['transparent']);
    expect(ids({ transparent: true, foreground: solid('#ffffff') })).toContain('contrast');
    expect(ids({ moduleSize: 50 })).toEqual(['module-size']);
    expect(ids({ moduleSize: 75, moduleShape: 'diamond' })).toEqual(['module-size']);
    expect(ids({ logo: testLogo(), logoSize: 25 })).toEqual(['logo-size']);
    expect(ids({ quietZone: 2 })).toEqual(['quiet-zone']);
  });
});

describe('parejas de ojos', () => {
  const eyes = (patch: Partial<DesignSettings>, caps = QR_CAPS) =>
    checkDesign(resolveDesign(design(patch), caps), caps).some((w) => w.id === 'eyes');
  it('avisa solo de las parejas que fallan al medirlas', () => {
    expect(eyes({ eyeCenter: 'diamond' })).toBe(true);
    expect(eyes({ eyeFrame: 'leaf', eyeCenter: 'diamond' })).toBe(true);
    expect(eyes({ eyeFrame: 'rounded', eyeCenter: 'diamond' })).toBe(false);
    expect(eyes({ eyeFrame: 'rounded', eyeCenter: 'diamond', moduleShape: 'circle' })).toBe(true);
    expect(eyes({ eyeFrame: 'circle', eyeCenter: 'diamond', moduleSize: 80 })).toBe(false);
    expect(eyes({ eyeCenter: 'circle' })).toBe(false);
    expect(eyes({ eyeCenter: 'circle', moduleSize: 80 })).toBe(true);
    expect(eyes({ eyeFrame: 'leaf', eyeCenter: 'square', moduleShape: 'circle' })).toBe(false);
    expect(eyes({ eyeCenter: 'diamond' }, { ...QR_CAPS, eyes: false })).toBe(false);
  });
});

describe('DESIGN_PRESETS', () => {
  it('cinco estilos que no tocan logo, quietZone ni ecc', () => {
    expect(DESIGN_PRESETS.map((p) => [p.id, p.label])).toEqual([
      ['classic', 'Clásico'],
      ['rounded', 'Redondeado'],
      ['dots', 'Puntos'],
      ['liquid', 'Líquido'],
      ['minimal', 'Minimal'],
    ]);
    for (const p of DESIGN_PRESETS) {
      expect(Object.keys(p.patch).filter((k) => /^logo|quietZone|ecc$/.test(k))).toEqual([]);
    }
  });
});
