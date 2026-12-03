// Texto libre y datos (texto o archivo pequeño).
import type { ContentType, FieldValues } from '../types';
import { byteLength, errorIn, raw } from './shared';

/** Bytes que caben en el QR más grande (versión 40, corrección L). */
export const MAX_DATA_BYTES = 2953;

/** 2953 → «2.953» */
const count = (n: number): string => n.toString().replace(/\B(?=(?:\d{3})+$)/g, '.');

export const text: ContentType = {
  id: 'text',
  label: 'Texto',
  fields: [
    {
      name: 'text',
      label: 'Texto',
      kind: 'textarea',
      required: true,
      help: 'Se guarda tal cual, con sus saltos de línea. Cuanto más corto, más fácil de leer.',
    },
  ],
  defaults: { text: '' },
  validate: (values) =>
    errorIn('text', raw(values, 'text').trim() ? null : 'Escribe el texto que se verá al leer el código.'),
  encode: (values) => ({ kind: 'text', text: raw(values, 'text') }),
};

const fromFile = (values: FieldValues): boolean => values.source === 'file';

export const data: ContentType = {
  id: 'data',
  label: 'Datos',
  note: 'Los datos van dentro del código, sin enlace. Un móvil no sabe abrir un archivo leído de un código: hace falta un lector que recupere los bytes, y el nombre del archivo no se guarda. Si quieres que cualquiera lo abra, usa «Documento».',
  fields: [
    {
      name: 'source',
      label: 'Origen',
      kind: 'select',
      options: [
        { value: 'text', label: 'Texto' },
        { value: 'file', label: 'Archivo pequeño' },
      ],
    },
    {
      name: 'text',
      label: 'Datos',
      kind: 'textarea',
      required: true,
      help: `Hasta ${count(MAX_DATA_BYTES)} bytes. Las tildes y los emojis ocupan más de uno.`,
      visible: (values) => !fromFile(values),
    },
    {
      name: 'file',
      label: 'Archivo',
      kind: 'file',
      required: true,
      help: `Hasta ${count(MAX_DATA_BYTES)} bytes. Se lee en tu navegador y no se envía a ningún sitio.`,
      visible: fromFile,
    },
  ],
  defaults: { source: 'text', text: '' },
  validate(values, file) {
    if (fromFile(values)) {
      if (!file) return errorIn('file', 'Elige un archivo.');
      const size = file.bytes.length;
      if (size === 0) return errorIn('file', 'El archivo está vacío. Elige otro.');
      return errorIn(
        'file',
        size > MAX_DATA_BYTES
          ? `El archivo ocupa ${count(size)} bytes y el máximo es ${count(MAX_DATA_BYTES)}. Elige uno más pequeño o comparte su enlace con «Documento».`
          : null,
      );
    }
    const v = raw(values, 'text');
    if (!v.trim()) return errorIn('text', 'Escribe los datos que quieres guardar.');
    const size = byteLength(v);
    return errorIn(
      'text',
      size > MAX_DATA_BYTES
        ? `El texto ocupa ${count(size)} bytes y el máximo es ${count(MAX_DATA_BYTES)}. Acórtalo.`
        : null,
    );
  },
  encode: (values, file) =>
    fromFile(values)
      ? { kind: 'bytes', bytes: file?.bytes ?? new Uint8Array() }
      : { kind: 'text', text: raw(values, 'text') },
};
