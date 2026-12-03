// Tipos de contenido: del formulario a los datos que lleva el código.
import type {
  CodePayload,
  ContentState,
  ContentType,
  ContentTypeId,
  FieldErrors,
  FieldValues,
} from '../types';
import { contact } from './contact';
import { data, text } from './data';
import { event } from './event';
import { location } from './location';
import { email, phone, sms, whatsapp } from './messages';
import { documentLink, url } from './web';
import { wifi } from './wifi';

/** El orden es el del selector. El Record obliga a que no falte ninguno. */
const BY_ID: Readonly<Record<ContentTypeId, ContentType>> = {
  url,
  text,
  contact,
  wifi,
  whatsapp,
  email,
  phone,
  sms,
  location,
  event,
  document: documentLink,
  data,
};

export const CONTENT_TYPES: readonly ContentType[] = Object.values(BY_ID);

export const getContentType = (id: ContentTypeId): ContentType => BY_ID[id];

export const DEFAULT_CONTENT: ContentState = {
  type: 'url',
  values: Object.fromEntries(CONTENT_TYPES.map((t) => [t.id, t.defaults])) as Record<
    ContentTypeId,
    FieldValues
  >,
  file: null,
};

/** Datos listos para `Symbology.encode`, o null y los errores por campo. */
export function contentPayload(state: ContentState): { payload: CodePayload | null; errors: FieldErrors } {
  const type = getContentType(state.type);
  const values = { ...type.defaults, ...state.values[state.type] };
  const errors = type.validate(values, state.file);
  return {
    payload: Object.keys(errors).length === 0 ? type.encode(values, state.file) : null,
    errors,
  };
}
