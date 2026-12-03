import { describe, expect, it } from 'vitest';
import type { ContentTypeId } from '../../types';
import { CONTENT_TYPES, contentPayload, DEFAULT_CONTENT, getContentType } from '../index';
import { errorsOf } from './helpers';

const IDS: ContentTypeId[] = [
  'url', 'text', 'contact', 'wifi', 'whatsapp', 'email', 'phone', 'sms', 'location', 'event', 'document', 'data',
];

describe('registro de contenidos', () => {
  it('tiene los doce tipos, en orden y localizables por id', () => {
    expect(CONTENT_TYPES.map((t) => t.id)).toEqual(IDS);
    for (const t of CONTENT_TYPES) expect(getContentType(t.id)).toBe(t);
  });

  it('empieza con un enlace válido', () => {
    expect(DEFAULT_CONTENT.type).toBe('url');
    expect(DEFAULT_CONTENT.file).toBeNull();
    expect(contentPayload(DEFAULT_CONTENT)).toEqual({
      payload: { kind: 'text', text: 'https://example.com' },
      errors: {},
    });
  });

  it.each<[ContentTypeId, string[]]>([
    ['url', []],
    ['text', ['text']],
    ['contact', ['firstName']],
    ['wifi', ['ssid', 'password']],
    ['whatsapp', ['phone']],
    ['email', ['to']],
    ['phone', ['phone']],
    ['sms', ['phone']],
    ['location', ['address']],
    ['event', ['title', 'start', 'end']],
    ['document', ['url']],
    ['data', ['text']],
  ])('valores por defecto de %s: errores en %j', (id, fields) => {
    expect(Object.keys(errorsOf(id))).toEqual(fields);
  });

  it.each(CONTENT_TYPES.map((t) => [t.id, t] as const))('%s: campos y defectos cuadran', (_id, t) => {
    const names = t.fields.map((f) => f.name);
    expect(new Set(names).size).toBe(names.length);
    // El archivo vive en ContentState.file, no en los valores.
    const inValues = t.fields.filter((f) => f.kind !== 'file').map((f) => f.name);
    expect(Object.keys(t.defaults).sort()).toEqual([...inValues].sort());
    for (const f of t.fields) {
      if (f.kind === 'select') expect(f.options?.map((o) => o.value)).toContain(t.defaults[f.name]);
      // Un obligatorio plegado sería un error invisible.
      if (f.required) expect(f.advanced).toBeFalsy();
    }
  });

  it.each(CONTENT_TYPES.map((t) => [t.id, t] as const))(
    '%s: con todo vacío, cada obligatorio visible da error y ningún oculto lo da',
    (_id, t) => {
      const selects = t.fields.filter((f) => f.kind === 'select' || f.kind === 'checkbox');
      const variants = selects.flatMap((f) =>
        (f.options?.map((o) => o.value) ?? ['', 'true']).map((value) => ({ [f.name]: value })),
      );
      for (const variant of [{}, ...variants]) {
        const empty = Object.fromEntries(
          t.fields.map((f) => [f.name, f.kind === 'select' ? t.defaults[f.name] : '']),
        );
        const values = { ...empty, ...variant };
        const errors = Object.keys(t.validate(values, null));
        const visible = t.fields.filter((f) => f.visible?.(values) ?? true);
        expect(errors).toEqual(expect.arrayContaining(visible.filter((f) => f.required).map((f) => f.name)));
        expect(visible.map((f) => f.name)).toEqual(expect.arrayContaining(errors));
      }
    },
  );

  it('tolera valores incompletos', () => {
    const state = { ...DEFAULT_CONTENT, type: 'wifi' as const, values: { ...DEFAULT_CONTENT.values, wifi: { ssid: 'Casa' } } };
    expect(Object.keys(contentPayload(state).errors)).toEqual(['password']);
  });

  it('los avisos de documento y datos dicen lo que deben', () => {
    const doc = getContentType('document').note;
    expect(doc).toMatch(/enlace/);
    expect(doc).toMatch(/no lleva el archivo/);
    expect(doc).toMatch(/público y seguir activo/);
    expect(getContentType('data').note).toMatch(/móvil no sabe abrir un archivo/);
  });
});
