import { describe, expect, it } from 'vitest';
import { combineScanStatus, estimateStatus, sameCheckContext, scanCause, worstStatus } from './scanStatus';

describe('estimación de escaneo (research §8)', () => {
  it('umbrales de riesgo', () => {
    expect(estimateStatus(0)).toBe('ok');
    expect(estimateStatus(0.03)).toBe('ok');
    expect(estimateStatus(0.031)).toBe('warn');
    expect(estimateStatus(0.1)).toBe('warn');
    expect(estimateStatus(0.11)).toBe('bad');
  });
});

describe('combinación estimación + comprobación real', () => {
  it('worstStatus ordena ok < warn < bad', () => {
    expect(worstStatus('ok', 'ok')).toBe('ok');
    expect(worstStatus('ok', 'warn')).toBe('warn');
    expect(worstStatus('warn', 'ok')).toBe('warn');
    expect(worstStatus('bad', 'warn')).toBe('bad');
    expect(worstStatus('ok', 'bad')).toBe('bad');
  });

  it('sin comprobación todavía → manda la estimación', () => {
    expect(combineScanStatus('ok', null)).toBe('ok');
    expect(combineScanStatus('bad', null)).toBe('bad');
  });

  it('la comprobación puede empeorar la estimación', () => {
    expect(combineScanStatus('ok', 'warn')).toBe('warn');
    expect(combineScanStatus('ok', 'bad')).toBe('bad');
    expect(combineScanStatus('warn', 'bad')).toBe('bad');
  });

  it('la comprobación nunca mejora la estimación (QA-001)', () => {
    expect(combineScanStatus('bad', 'ok')).toBe('bad');
    expect(combineScanStatus('warn', 'ok')).toBe('warn');
    expect(combineScanStatus('bad', 'warn')).toBe('bad');
  });

  it('la comprobación anterior se descarta al cambiar imagen o enlace (QA-012)', () => {
    const imgA = { id: 'a' };
    const imgB = { id: 'b' };
    const ctx = { image: imgA, text: 'https://example.com' };
    expect(sameCheckContext(null, ctx)).toBe(false);
    // Mismo contenido (p. ej. solo se ha movido un slider) → se conserva.
    expect(sameCheckContext(ctx, { image: imgA, text: 'https://example.com' })).toBe(true);
    // Otra imagen (por identidad, aunque sea igual) → se descarta.
    expect(sameCheckContext(ctx, { image: imgB, text: 'https://example.com' })).toBe(false);
    expect(sameCheckContext(ctx, { image: { id: 'a' }, text: 'https://example.com' })).toBe(false);
    expect(sameCheckContext(ctx, { image: null, text: 'https://example.com' })).toBe(false);
    // Otro enlace → se descarta.
    expect(sameCheckContext(ctx, { image: imgA, text: 'https://example.org' })).toBe(false);
    // Sin imagen en ambos y mismo enlace → se conserva.
    expect(sameCheckContext({ image: null, text: 'x' }, { image: null, text: 'x' })).toBe(true);
  });

  it('causa: configuración arriesgada frente a código denso / tamaño', () => {
    expect(scanCause('ok', null)).toBeNull();
    expect(scanCause('ok', 'ok')).toBeNull();
    expect(scanCause('bad', 'ok')).toBe('config');
    expect(scanCause('warn', null)).toBe('config');
    expect(scanCause('ok', 'warn')).toBe('size');
    expect(scanCause('ok', 'bad')).toBe('size');
  });
});
