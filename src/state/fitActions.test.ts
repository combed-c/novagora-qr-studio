import { describe, expect, it } from 'vitest';
import { getSymbology } from '../engine/symbologies/index';
import { DEFAULT_DESIGN, type CodePayload, type LoadedImage } from '../types';
import { designLimits, presetOf } from './designInfo';
import { fitActions } from './fitActions';
import { DEFAULT_CODE_STATE, type StudioState } from './studioReducer';

const picture = { width: 10, height: 10, name: 'a.png', mimeType: 'image/png', sizeBytes: 1 } as LoadedImage;
/** `n` bytes en UTF-8. */
const text = (n: number): CodePayload => ({ kind: 'text', text: 'ñ'.repeat(n / 2) });
const app: StudioState['app'] = {
  ...DEFAULT_CODE_STATE,
  content: { ...DEFAULT_CODE_STATE.content, type: 'text' },
};

describe('fitActions', () => {
  it('propone la corrección más alta con la que cabe', () => {
    expect(fitActions('tooLong', text(1500), app)[0].change.design).toEqual({ ecc: 'Q' });
    expect(fitActions('tooLong', text(2900), app)[0].change.design).toEqual({ ecc: 'L' });
  });

  it('con logo o imagen, que fuerzan la corrección, propone quitarlos', () => {
    const withLogo = { ...app, design: { ...DEFAULT_DESIGN, logo: picture } };
    expect(fitActions('tooLong', text(1500), withLogo)[0].change).toEqual({ design: { logo: null, ecc: 'Q' } });
    const lowered = { ...withLogo, design: { ...withLogo.design, ecc: 'L' } };
    expect(fitActions('tooLong', text(1500), lowered)[0].label).toBe('Quitar el logo');
    expect(fitActions('tooLong', text(1500), { ...app, image: picture })[0].change).toEqual({
      design: { ecc: 'Q' },
      image: null,
    });
  });

  it('nunca más de 3, y avisa de los que necesitan lector', () => {
    const found = fitActions('tooLong', text(1000), { ...app, symbology: 'microqr' });
    expect(found.length).toBeLessThanOrEqual(3);
    expect(found[0]).toEqual({ label: 'Cambiar a QR', change: { symbology: 'qr' } });
    expect(found.slice(1).every((a) => a.label.endsWith('lector específico'))).toBe(true);
  });

  it('sin datos todavía, solo tipos que admiten el contenido', () => {
    const wifi = { ...app, content: { ...app.content, type: 'wifi' as const }, symbology: 'aztec' as const };
    const found = fitActions('content', null, wifi);
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((a) => getSymbology(a.change.symbology!).capabilities.contents.includes('wifi'))).toBe(true);
  });

  it('si nada admite tanto, lista vacía', () => {
    expect(fitActions('tooLong', text(9000), app)).toEqual([]);
  });
});

describe('designInfo', () => {
  it('reconoce el preset por valor', () => {
    expect(presetOf(DEFAULT_DESIGN)?.id).toBe('classic');
    expect(presetOf({ ...DEFAULT_DESIGN, logo: picture, ecc: 'L' })?.id).toBe('classic');
    expect(presetOf({ ...DEFAULT_DESIGN, moduleSize: 55 })).toBeNull();
  });

  it('resume los límites solo si los hay', () => {
    const { capabilities } = getSymbology('qr');
    expect(designLimits('QR', capabilities)).toBeNull();
    expect(designLimits('X', { ...capabilities, logo: null, eyes: false })).toBe('X no admite logo ni ojos propios.');
  });
});
