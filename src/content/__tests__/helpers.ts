import { expect } from 'vitest';
import type { ContentTypeId, FieldErrors, FieldValues, SmallFile } from '../../types';
import { contentPayload, DEFAULT_CONTENT } from '../index';

/** Pasa por la puerta real: defectos + valores → validate → encode. */
export const run = (type: ContentTypeId, values: FieldValues = {}, file: SmallFile | null = null) =>
  contentPayload({
    type,
    values: { ...DEFAULT_CONTENT.values, [type]: { ...DEFAULT_CONTENT.values[type], ...values } },
    file,
  });

/** Cadena codificada; falla si hay errores. */
export function encoded(type: ContentTypeId, values: FieldValues): string {
  const { payload, errors } = run(type, values);
  expect(errors).toEqual({});
  if (payload?.kind !== 'text') throw new Error('se esperaba texto');
  return payload.text;
}

/** Errores; comprueba que no se codifica nada a medias. */
export function errorsOf(type: ContentTypeId, values: FieldValues = {}, file: SmallFile | null = null): FieldErrors {
  const { payload, errors } = run(type, values, file);
  expect(payload === null).toBe(Object.keys(errors).length > 0);
  return errors;
}
