// Enlace y documento.
import type { ContentType } from '../types';
import { errorIn, normalizeUrl, raw, urlError } from './shared';

export const url: ContentType = {
  id: 'url',
  label: 'Enlace',
  fields: [{ name: 'url', label: 'Enlace', kind: 'url', required: true, placeholder: 'https://' }],
  defaults: { url: 'https://example.com' },
  validate(values) {
    const v = raw(values, 'url');
    return errorIn('url', v.trim() ? urlError(v, false) : 'Escribe o pega el enlace que abrirá el código.');
  },
  encode: (values) => ({ kind: 'text', text: normalizeUrl(raw(values, 'url')) }),
};

export const documentLink: ContentType = {
  id: 'document',
  label: 'Documento',
  note: 'El código apunta al enlace del documento; no lleva el archivo dentro. El enlace debe ser público y seguir activo: si borras o mueves el archivo, el código dejará de servir.',
  fields: [
    {
      name: 'url',
      label: 'Enlace al documento',
      kind: 'url',
      required: true,
      placeholder: 'https://',
      help: 'Ábrelo antes en una ventana privada: si te pide iniciar sesión, a los demás también.',
    },
  ],
  defaults: { url: '' },
  validate(values) {
    const v = raw(values, 'url');
    return errorIn('url', v.trim() ? urlError(v, true) : 'Pega el enlace público del documento.');
  },
  encode: (values) => ({ kind: 'text', text: normalizeUrl(raw(values, 'url')) }),
};
