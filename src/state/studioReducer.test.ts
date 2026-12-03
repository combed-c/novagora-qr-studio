import { describe, expect, it } from 'vitest';
import { DEFAULT_ADJUST, DEFAULT_DESIGN, DEFAULT_SUBJECT, type LoadedImage } from '../types';
import { downloadFileName, formatDegrees, formatModules, formatSliderValue, formatThousands, unitName } from './format';
import {
  DEFAULT_CODE_STATE,
  INITIAL_STUDIO_STATE,
  isDefaultTunables,
  studioReducer,
  type StudioState,
} from './studioReducer';

const picture = (name: string) =>
  ({ width: 10, height: 10, name, mimeType: 'image/png', sizeBytes: 1 }) as LoadedImage;
const photo = picture('a.png');
const logo = picture('logo.png');

const run = (...actions: Parameters<typeof studioReducer>[1][]): StudioState =>
  actions.reduce(studioReducer, INITIAL_STUDIO_STATE);

describe('studioReducer', () => {
  it('empieza con los defectos', () => {
    expect(INITIAL_STUDIO_STATE.app).toEqual(DEFAULT_CODE_STATE);
    expect(INITIAL_STUDIO_STATE.exportFormat).toBe('png');
    expect(isDefaultTunables(INITIAL_STUDIO_STATE)).toBe(true);
  });

  it('cada contenido conserva sus valores al cambiar de uno a otro', () => {
    const s = run(
      { type: 'setField', name: 'url', value: 'https://a.b' },
      { type: 'setContentType', content: 'wifi' },
      { type: 'setField', name: 'ssid', value: 'Casa' },
      { type: 'setContentType', content: 'url' },
    );
    expect(s.app.content.type).toBe('url');
    expect(s.app.content.values.url.url).toBe('https://a.b');
    expect(s.app.content.values.wifi.ssid).toBe('Casa');
  });

  it('clampa y redondea al paso del slider', () => {
    const s = run(
      { type: 'setAdjust', key: 'zoom', value: 9 },
      { type: 'setAdjust', key: 'brightness', value: 1.234 },
      { type: 'patchSubject', patch: { x: -80, y: -3 } },
      { type: 'patchAdjust', patch: { posX: -150, posY: 20 } },
      { type: 'setSubjectValue', key: 'width', value: 33.6 },
    );
    expect(s.app.adjust).toMatchObject({ zoom: 3, brightness: 1.23, posX: -100, posY: 20 });
    expect(s.app.subject).toMatchObject({ x: -50, y: -3, width: 34 });
  });

  it('devuelve el mismo objeto si nada cambia', () => {
    const same = [
      { type: 'setAdjust', key: 'zoom', value: 1 },
      { type: 'setSymbology', symbology: 'qr' },
      { type: 'setField', name: 'url', value: 'https://example.com' },
      { type: 'patchDesign', patch: { foreground: { kind: 'solid', color: '#000000' } } },
      { type: 'resetAll' },
      { type: 'resetDesign' },
      { type: 'undo' },
    ] as const;
    for (const action of same) expect(studioReducer(INITIAL_STUDIO_STATE, action)).toBe(INITIAL_STUDIO_STATE);
  });

  it('cambiar de tipo no toca el diseño', () => {
    const s = run(
      { type: 'patchDesign', patch: { moduleShape: 'liquid', logo } },
      { type: 'setSymbology', symbology: 'pdf417' },
    );
    expect(s.app.design).toMatchObject({ moduleShape: 'liquid', logo });
  });

  it('restablecer valores conserva contenido, tipo, imagen, logo y salida; deshacer lo recupera todo', () => {
    const before = run(
      { type: 'setField', name: 'url', value: 'https://a.b' },
      { type: 'setSymbology', symbology: 'aztec' },
      { type: 'setImage', image: photo },
      { type: 'setFormat', format: 'stamp' },
      { type: 'setScale', scale: 8 },
      { type: 'setExportFormat', format: 'svg' },
      { type: 'patchDesign', patch: { logo, moduleSize: 70 } },
      { type: 'setAdjust', key: 'opacity', value: 40 },
      { type: 'setShape', shape: 'rect' },
      { type: 'setDragMode', mode: 'image' },
    );
    const reset = studioReducer(before, { type: 'resetAll' });
    expect(reset.app).toEqual({
      ...before.app,
      adjust: DEFAULT_ADJUST,
      subject: DEFAULT_SUBJECT,
      design: { ...DEFAULT_DESIGN, logo },
    });
    expect(reset.dragMode).toBe('auto');
    expect(reset.exportFormat).toBe('svg');
    expect(isDefaultTunables(reset)).toBe(true);

    const undone = studioReducer(reset, { type: 'undo' });
    expect(undone.app).toEqual(before.app);
    expect(undone.dragMode).toBe('image');
    expect(undone.undo).toBeNull();
  });

  it('restablecer diseño conserva el logo y los demás ajustes', () => {
    const s = run(
      { type: 'patchDesign', patch: { logo, moduleShape: 'circle' } },
      { type: 'setAdjust', key: 'zoom', value: 2 },
      { type: 'resetDesign' },
    );
    expect(s.app.design).toEqual({ ...DEFAULT_DESIGN, logo });
    expect(s.app.adjust.zoom).toBe(2);
  });

  it('apply hace un solo cambio que se deshace entero', () => {
    const before = run({ type: 'setImage', image: photo });
    const applied = studioReducer(before, {
      type: 'apply',
      change: { symbology: 'datamatrix', design: { ecc: 'L' }, subject: { protection: 130 }, image: null },
    });
    expect(applied.app).toMatchObject({ symbology: 'datamatrix', image: null, design: { ecc: 'L' } });
    expect(applied.app.subject.protection).toBe(100);
    expect(studioReducer(applied, { type: 'undo' }).app).toEqual(before.app);
  });

  it('un ajuste posterior caduca el deshacer; escribir o cambiar la salida, no', () => {
    const reset = run({ type: 'setAdjust', key: 'zoom', value: 2 }, { type: 'resetAll' });
    expect(studioReducer(reset, { type: 'setAdjust', key: 'zoom', value: 1.5 }).undo).toBeNull();
    expect(studioReducer(reset, { type: 'setImage', image: photo }).undo).toBeNull();
    expect(studioReducer(reset, { type: 'setField', name: 'url', value: 'x' }).undo).not.toBeNull();
    expect(studioReducer(reset, { type: 'setFormat', format: 'stamp' }).undo).not.toBeNull();
  });

  it('el modo de arrastre se sanea según imagen y forma', () => {
    expect(run({ type: 'setDragMode', mode: 'subject' }).dragMode).toBe('auto');
    const s = run({ type: 'setImage', image: photo }, { type: 'setDragMode', mode: 'subject' });
    expect(s.dragMode).toBe('subject');
    expect(studioReducer(s, { type: 'setShape', shape: 'off' }).dragMode).toBe('auto');
    expect(studioReducer(s, { type: 'setImage', image: null }).dragMode).toBe('auto');
  });
});

describe('formato es-ES', () => {
  it('valores de slider y unidades', () => {
    expect(formatSliderValue(1, 'x')).toBe('1,00×');
    expect(formatSliderValue(-12, '%')).toBe('−12 %');
    expect(formatDegrees(45)).toBe('45°');
    expect(formatModules(1)).toBe('1 módulo');
    expect(formatModules(4)).toBe('4 módulos');
    expect(unitName('chars', 1)).toBe('carácter');
    expect(unitName('digits', 3)).toBe('cifras');
  });

  it('miles y nombre de archivo', () => {
    expect(formatThousands(2886)).toBe('2.886');
    const d = new Date(2026, 0, 5);
    expect(downloadFileName('qr-foto', false, d, 'png')).toBe('qr-foto-2026-01-05.png');
    expect(downloadFileName('qr-foto', true, d, 'svg')).toBe('qr-foto-sello-2026-01-05.svg');
  });
});
