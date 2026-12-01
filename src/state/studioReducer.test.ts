import { describe, expect, it } from 'vitest';
import { DEFAULT_ADJUST, DEFAULT_STATE, DEFAULT_SUBJECT, type LoadedImage } from '../types';
import { downloadFileName, formatSliderValue, formatThousands } from './format';
import { INITIAL_STUDIO_STATE, isDefaultTunables, studioReducer, type StudioState } from './studioReducer';

const fakeImage = { width: 10, height: 10, name: 'a.png', mimeType: 'image/png', sizeBytes: 1 } as LoadedImage;

const run = (...actions: Parameters<typeof studioReducer>[1][]): StudioState =>
  actions.reduce(studioReducer, INITIAL_STUDIO_STATE);

describe('studioReducer', () => {
  it('empieza con los defectos del contrato', () => {
    expect(INITIAL_STUDIO_STATE.app).toEqual(DEFAULT_STATE);
    expect(INITIAL_STUDIO_STATE.dragMode).toBe('auto');
    expect(isDefaultTunables(INITIAL_STUDIO_STATE)).toBe(true);
  });

  it('clampa y redondea al paso del slider', () => {
    const s = run(
      { type: 'setAdjust', key: 'zoom', value: 9 },
      { type: 'setAdjust', key: 'brightness', value: 1.234 },
      { type: 'setSubjectValue', key: 'x', value: -80 },
      { type: 'setSubjectValue', key: 'width', value: 33.6 },
    );
    expect(s.app.adjust.zoom).toBe(3);
    expect(s.app.adjust.brightness).toBe(1.23);
    expect(s.app.subject.x).toBe(-50);
    expect(s.app.subject.width).toBe(34);
  });

  it('devuelve el mismo objeto si nada cambia', () => {
    const s = studioReducer(INITIAL_STUDIO_STATE, { type: 'setAdjust', key: 'zoom', value: 1 });
    expect(s).toBe(INITIAL_STUDIO_STATE);
  });

  it('restablecer conserva enlace, imagen, formato y escala; deshacer recupera los ajustes', () => {
    const before = run(
      { type: 'setUrl', url: 'https://a.b' },
      { type: 'setImage', image: fakeImage },
      { type: 'setFormat', format: 'stamp' },
      { type: 'setScale', scale: 8 },
      { type: 'setAdjust', key: 'opacity', value: 40 },
      { type: 'setShape', shape: 'rect' },
      { type: 'setShowOutline', value: false },
      { type: 'setDragMode', mode: 'image' },
    );
    const reset = studioReducer(before, { type: 'resetAll' });
    expect(reset.app.adjust).toEqual(DEFAULT_ADJUST);
    expect(reset.app.subject).toEqual(DEFAULT_SUBJECT);
    expect(reset.dragMode).toBe('auto');
    expect(reset.app.url).toBe('https://a.b');
    expect(reset.app.image).toBe(fakeImage);
    expect(reset.app.output).toEqual({ format: 'stamp', scale: 8 });
    expect(isDefaultTunables(reset)).toBe(true);

    const undone = studioReducer(reset, { type: 'undoReset' });
    expect(undone.app.adjust.opacity).toBe(40);
    expect(undone.app.subject.shape).toBe('rect');
    expect(undone.app.subject.showOutline).toBe(false);
    expect(undone.dragMode).toBe('image');
    expect(undone.undo).toBeNull();
  });

  it('un ajuste posterior invalida el deshacer', () => {
    const s = run(
      { type: 'setAdjust', key: 'zoom', value: 2 },
      { type: 'resetAll' },
      { type: 'setAdjust', key: 'zoom', value: 1.5 },
    );
    expect(s.undo).toBeNull();
    expect(studioReducer(s, { type: 'undoReset' })).toBe(s);
  });

  it('restablecer sin cambios no hace nada', () => {
    expect(studioReducer(INITIAL_STUDIO_STATE, { type: 'resetAll' })).toBe(INITIAL_STUDIO_STATE);
  });

  it('el modo de arrastre se sanea según imagen y forma', () => {
    expect(run({ type: 'setDragMode', mode: 'image' }).dragMode).toBe('auto');
    const withSubject = run({ type: 'setDragMode', mode: 'subject' });
    expect(withSubject.dragMode).toBe('subject');
    expect(studioReducer(withSubject, { type: 'setShape', shape: 'off' }).dragMode).toBe('auto');
    const withImage = run({ type: 'setImage', image: fakeImage }, { type: 'setDragMode', mode: 'image' });
    expect(studioReducer(withImage, { type: 'setImage', image: null }).dragMode).toBe('auto');
  });

  it('patchSubject/patchAdjust (arrastre) clampan a sus rangos', () => {
    const s = run(
      { type: 'patchSubject', patch: { x: 70, y: -3 } },
      { type: 'patchAdjust', patch: { posX: -150, posY: 20 } },
    );
    expect(s.app.subject).toMatchObject({ x: 50, y: -3 });
    expect(s.app.adjust).toMatchObject({ posX: -100, posY: 20 });
  });
});

describe('formato es-ES', () => {
  it('valores de slider', () => {
    expect(formatSliderValue(1, 'x')).toBe('1,00×');
    expect(formatSliderValue(-12, '%')).toBe('−12 %');
    expect(formatSliderValue(58, '%')).toBe('58 %');
  });
  it('miles y nombre de archivo', () => {
    expect(formatThousands(2886)).toBe('2.886');
    expect(formatThousands(10000)).toBe('10.000');
    const d = new Date(2026, 0, 5);
    expect(downloadFileName('qr-foto', false, d)).toBe('qr-foto-2026-01-05.png');
    expect(downloadFileName('qr-foto', true, d)).toBe('qr-foto-sello-2026-01-05.png');
  });
});
