import { describe, expect, it } from 'vitest';
import { DEFAULT_SUBJECT, DOT_MAX_FRACTION, type ExportScale } from '../../types';
import {
  alignmentCenters,
  applyFilters,
  baseDotFraction,
  buildMatrix,
  classifyModules,
  coverRect,
  dotSidePx,
  effectiveLuma,
  getOutputSize,
  isInsideSubject,
  ModuleKind,
  normalizeContent,
  protectCell,
  resolveImageMime,
  stampGeometry,
  subjectMask,
} from '../index';
import { stateWith } from './helpers';

describe('normalizeContent', () => {
  it('trim, vacío y esquema', () => {
    expect(normalizeContent('  https://a.b/c  ')).toBe('https://a.b/c');
    expect(normalizeContent('')).toBe(' ');
    expect(normalizeContent('   ')).toBe(' ');
    expect(normalizeContent('example.com')).toBe('https://example.com');
    expect(normalizeContent('mailto:a@b.c')).toBe('mailto:a@b.c');
    expect(normalizeContent('HTTP://X.Y')).toBe('HTTP://X.Y');
    expect(normalizeContent('localhost:3000/x')).toBe('https://localhost:3000/x');
  });
});

describe('buildMatrix', () => {
  it('nivel H: example.com → 29 módulos (v3) y caché por texto', () => {
    const m = buildMatrix('https://example.com');
    expect(m?.size).toBe(29);
    expect(m?.version).toBe(3);
    expect(m?.text).toBe('https://example.com');
    expect(buildMatrix('https://example.com')).toBe(m);
  });
  it('demasiado largo → null', () => {
    expect(buildMatrix('x'.repeat(1300))).toBeNull();
  });
});

describe('getOutputSize', () => {
  it('fórmula del contrato (research §6.7): 703/1443/2886/4329/5772', () => {
    const s = stateWith({});
    const sizes = ([1, 2, 4, 6, 8] as ExportScale[]).map((k) => getOutputSize(s, k));
    expect(sizes).toEqual([703, 1443, 2886, 4329, 5772]);
    for (const n of sizes) expect(n! % 37).toBe(0);
  });
  it('enlace largo 57×57 → 4680 a 4×', () => {
    const url = 'https://example.com/' + 'a'.repeat(85);
    expect(buildMatrix(normalizeContent(url))?.size).toBe(57);
    expect(getOutputSize(stateWith({ url }), 4)).toBe(4680);
  });
  it('null si no cabe', () => {
    expect(getOutputSize(stateWith({ url: 'x'.repeat(2000) }), 4)).toBeNull();
  });
});

describe('classifyModules', () => {
  it('v3: finders, timing, formato, alineación y datos', () => {
    const n = 29;
    const k = classifyModules(n);
    const at = (r: number, c: number) => k[r * n + c];
    expect(at(0, 0)).toBe(ModuleKind.Skip);
    expect(at(7, 7)).toBe(ModuleKind.Skip);
    expect(at(0, n - 8)).toBe(ModuleKind.Skip);
    expect(at(n - 8, 0)).toBe(ModuleKind.Skip);
    expect(at(6, 10)).toBe(ModuleKind.Full);
    expect(at(12, 6)).toBe(ModuleKind.Full);
    expect(at(8, 6)).toBe(ModuleKind.Full);
    expect(at(8, 0)).toBe(ModuleKind.Fixed);
    expect(at(8, 8)).toBe(ModuleKind.Fixed);
    expect(at(0, 8)).toBe(ModuleKind.Fixed);
    expect(at(8, n - 1)).toBe(ModuleKind.Fixed);
    expect(at(n - 8, 8)).toBe(ModuleKind.Fixed);
    expect(alignmentCenters(3)).toEqual([[22, 22]]);
    expect(at(20, 20)).toBe(ModuleKind.Skip);
    expect(at(24, 24)).toBe(ModuleKind.Skip);
    expect(at(14, 14)).toBe(ModuleKind.Dot);
    expect(at(9, 9)).toBe(ModuleKind.Dot);
  });
  it('v7+: bloques de versión y alineaciones múltiples', () => {
    const n = 45;
    const k = classifyModules(n);
    expect(k[0 * n + (n - 11)]).toBe(ModuleKind.Fixed);
    expect(k[(n - 9) * n + 5]).toBe(ModuleKind.Fixed);
    expect(alignmentCenters(7)).toHaveLength(6);
    expect(k[6 * n + 22]).toBe(ModuleKind.Skip);
  });
  it('coincide con la matriz real: los finders son oscuros donde deben', () => {
    const m = buildMatrix('https://example.com')!;
    expect(m.isDark(0, 0)).toBe(true);
    expect(m.isDark(7, 7)).toBe(false);
    expect(m.isDark(m.size - 8, 8)).toBe(true);
  });
});

describe('máscara del sujeto', () => {
  const s = { ...DEFAULT_SUBJECT, x: 0, y: 0, width: 60, height: 40, feather: 50 };
  it('centro = 1, fuera = 0, borde suave intermedio (smoothstep)', () => {
    expect(subjectMask(s, 0.5, 0.5)).toBe(1);
    expect(subjectMask(s, 0.95, 0.5)).toBe(0);
    const mid = subjectMask(s, 0.5 + 0.3 * 0.75, 0.5);
    expect(mid).toBeCloseTo(0.5, 5);
    const outer = subjectMask(s, 0.5 + 0.3 * 0.9, 0.5);
    expect(outer).toBeGreaterThan(0);
    expect(outer).toBeLessThan(mid);
  });
  it('feather 0 → borde duro; off → 0', () => {
    const hard = { ...s, feather: 0 };
    expect(subjectMask(hard, 0.5 + 0.29, 0.5)).toBe(1);
    expect(subjectMask(hard, 0.5 + 0.31, 0.5)).toBe(0);
    expect(subjectMask({ ...s, shape: 'off' }, 0.5, 0.5)).toBe(0);
  });
  it('posición: centro desplazado por x/y', () => {
    const moved = { ...s, x: 20, y: -10, feather: 0 };
    expect(subjectMask(moved, 0.7, 0.4)).toBe(1);
    expect(subjectMask(moved, 0.3, 0.5)).toBe(0);
  });
  it('rect usa distancia máxima (las esquinas quedan dentro)', () => {
    const r = { ...s, shape: 'rect' as const, feather: 0 };
    expect(subjectMask(r, 0.5 + 0.28, 0.5 + 0.18)).toBe(1);
    expect(subjectMask({ ...r, shape: 'ellipse' }, 0.5 + 0.28, 0.5 + 0.18)).toBe(0);
  });
  it('isInsideSubject con margen', () => {
    expect(isInsideSubject(s, 0.5 + 0.31, 0.5)).toBe(false);
    expect(isInsideSubject(s, 0.5 + 0.31, 0.5, 0.02)).toBe(true);
    expect(isInsideSubject({ ...s, shape: 'off' }, 0.5, 0.5)).toBe(false);
  });
});

describe('tamaño de punto', () => {
  it('interpola el TAMAÑO entre fondo y sujeto', () => {
    expect(baseDotFraction(40, 100, 0)).toBe(1);
    expect(baseDotFraction(40, 100, 1)).toBeCloseTo(0.4);
    expect(baseDotFraction(40, 100, 0.5)).toBeCloseTo(0.7);
    expect(dotSidePx(20, 1)).toBe(20 * DOT_MAX_FRACTION);
    expect(dotSidePx(20, 0.4)).toBeCloseTo(4);
  });
});

describe('protección', () => {
  it('protección 0 no cambia nada', () => {
    const c = protectCell(true, 0.2, 1, 0, true);
    expect(c.frac).toBe(0.2);
    expect(c.veil).toBe(0);
    expect(c.risky).toBe(true);
  });
  it('a favor no crece; en desacuerdo crece con p y con el desacuerdo', () => {
    expect(protectCell(true, 0.4, 0.1, 0.5, true).frac).toBe(0.4);
    const mild = protectCell(true, 0.4, 0.75, 0.5, true).frac;
    const strong = protectCell(true, 0.4, 1, 0.5, true).frac;
    const stronger = protectCell(true, 0.4, 1, 0.9, true).frac;
    expect(mild).toBeGreaterThan(0.4);
    expect(strong).toBeGreaterThan(mild);
    expect(stronger).toBeGreaterThan(strong);
    expect(protectCell(false, 0.4, 0, 0.5, true).frac).toBeCloseTo(strong, 6);
  });
  it('con la protección por defecto la luma efectiva queda del lado correcto', () => {
    for (const bg of [0, 0.25, 0.5, 0.75, 1]) {
      for (const dark of [true, false]) {
        const c = protectCell(dark, 0.1, bg, 0.5, true);
        expect(c.risky).toBe(false);
        const bg2 = dark ? bg * (1 - c.veil) : bg + (1 - bg) * c.veil;
        expect(c.effLuma).toBeCloseTo(effectiveLuma(dark, c.frac, bg2), 9);
      }
    }
  });
  it('velo solo por encima del 50 % y solo con imagen', () => {
    expect(protectCell(true, 1, 1, 0.5, true).veil).toBe(0);
    expect(protectCell(true, 1, 1, 1, true).veil).toBeGreaterThan(0);
    expect(protectCell(false, 1, 0, 1, true).veil).toBeGreaterThan(0);
    expect(protectCell(true, 1, 1, 1, false).veil).toBe(0);
  });
  it('tamaño mínimo absoluto crece con la protección', () => {
    expect(protectCell(true, 0, 0, 1, false).frac).toBeCloseTo(0.3);
    expect(protectCell(true, 0, 0, 0.5, false).frac).toBeCloseTo(0.15);
  });
});

describe('imagen', () => {
  it('cover centrado y desplazado ±medio lado', () => {
    const area = { x: 10, y: 10, size: 100 };
    expect(coverRect(200, 100, area, { zoom: 1, posX: 0, posY: 0 })).toEqual({ x: -40, y: 10, w: 200, h: 100 });
    const moved = coverRect(200, 100, area, { zoom: 2, posX: 100, posY: -100 });
    expect(moved.w).toBe(400);
    expect(moved.x + moved.w / 2).toBe(110);
    expect(moved.y + moved.h / 2).toBe(10);
  });
  it('filtros por píxel (contraste y saturación)', () => {
    const px = new Uint8ClampedArray([100, 150, 200, 255]);
    applyFilters(px, { brightness: 1, contrast: 2, saturation: 1 });
    expect(Array.from(px)).toEqual([72, 172, 255, 255]) // 72.5 → 72 (redondeo a par de Uint8ClampedArray);
    const red = new Uint8ClampedArray([255, 0, 0, 255]);
    applyFilters(red, { brightness: 1, contrast: 1, saturation: 0 });
    expect(red[0]).toBe(54);
    expect(red[1]).toBe(54);
    expect(red[2]).toBe(54);
  });
  it('tipos admitidos', () => {
    expect(resolveImageMime('a.png', 'image/png')).toBe('image/png');
    expect(resolveImageMime('a.svg', '')).toBe('image/svg+xml');
    expect(resolveImageMime('a.JPG', '')).toBe('image/jpeg');
    expect(resolveImageMime('a.pdf', 'application/pdf')).toBeNull();
    expect(resolveImageMime('a.bmp', '')).toBeNull();
  });
});

describe('stamp', () => {
  it('geometría §7 (17 huecos para 29×29 a 1×)', () => {
    const g = stampGeometry(703, 19);
    expect(g.holes).toBe(17);
    expect(g.radius).toBeCloseTo((703 / 17) * 0.3);
    expect(g.radius).toBeLessThan(4 * 19);
  });
});
