import { describe, expect, it } from 'vitest';
import { combineScanStatus, estimateStatus, sameCheckContext, type CheckContext } from './scanStatus';

describe('combinación estimación + comprobación real', () => {
  it('umbral de riesgo: la estimación nunca pasa de aviso', () => {
    expect(estimateStatus(0)).toBe('ok');
    expect(estimateStatus(0.03)).toBe('ok');
    expect(estimateStatus(0.031)).toBe('warn');
    expect(estimateStatus(1)).toBe('warn');
  });

  it('la estimación solo rebaja ok a warn', () => {
    expect(combineScanStatus('ok', 'ok')).toBe('ok');
    expect(combineScanStatus('warn', 'ok')).toBe('warn');
  });

  it('bad y unknown los decide la lectura real, haya riesgo o no', () => {
    for (const estimate of ['ok', 'warn'] as const) {
      expect(combineScanStatus(estimate, 'warn')).toBe('warn');
      expect(combineScanStatus(estimate, 'bad')).toBe('bad');
      expect(combineScanStatus(estimate, 'unknown')).toBe('unknown');
    }
  });
});

describe('a qué pertenece una comprobación (QA-012)', () => {
  const image = { id: 'a' };
  const ctx: CheckContext = { symbology: 'qr', payload: { kind: 'text', text: 'x' }, image, logo: null };

  it('se conserva si solo cambian ajustes', () => {
    expect(sameCheckContext(ctx, { ...ctx, payload: { kind: 'text', text: 'x' } })).toBe(true);
  });

  it('se descarta al cambiar contenido, tipo, imagen o logo', () => {
    expect(sameCheckContext(null, ctx)).toBe(false);
    expect(sameCheckContext(ctx, { ...ctx, payload: { kind: 'text', text: 'y' } })).toBe(false);
    expect(sameCheckContext(ctx, { ...ctx, symbology: 'aztec' })).toBe(false);
    expect(sameCheckContext(ctx, { ...ctx, image: { id: 'a' } })).toBe(false);
    expect(sameCheckContext(ctx, { ...ctx, image: null })).toBe(false);
    expect(sameCheckContext(ctx, { ...ctx, logo: {} })).toBe(false);
  });

  it('compara los bytes por valor', () => {
    const bytes = (...b: number[]): CheckContext => ({ ...ctx, payload: { kind: 'bytes', bytes: Uint8Array.from(b) } });
    expect(sameCheckContext(bytes(1, 2), bytes(1, 2))).toBe(true);
    expect(sameCheckContext(bytes(1, 2), bytes(1, 3))).toBe(false);
    expect(sameCheckContext(bytes(1), ctx)).toBe(false);
  });
});
