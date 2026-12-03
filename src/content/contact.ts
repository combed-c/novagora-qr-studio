// Tarjeta de contacto: vCard 3.0 (RFC 2426) o MeCard (NTT DoCoMo).
import type { ContentType, FieldValues } from '../types';
import { block, escapeVText, isEmail, line, normalizeUrl, parsePhone, phoneOf, raw, urlError } from './shared';

const isMeCard = (values: FieldValues): boolean => values.format === 'mecard';

function parts(values: FieldValues) {
  const website = line(values, 'website');
  return {
    first: line(values, 'firstName'),
    last: line(values, 'lastName'),
    phone: phoneOf(values, 'phone'),
    workPhone: phoneOf(values, 'workPhone'),
    email: line(values, 'email'),
    company: line(values, 'company'),
    jobTitle: line(values, 'jobTitle'),
    website: website && normalizeUrl(website),
    address: line(values, 'address'),
    note: block(values, 'note'),
  };
}

/**
 * Líneas sin plegar: la RFC 2426 lo recomienda (SHOULD), no lo exige; plegar añade bytes y un
 * lector que no lo deshaga mostraría saltos y espacios de más. Tampoco lleva CRLF final.
 */
function vCard(values: FieldValues): string {
  const p = parts(values);
  const e = escapeVText;
  const fullName = [p.first, p.last].filter(Boolean).join(' ') || p.company;
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${e(p.last)};${e(p.first)};;;`,
    `FN:${e(fullName)}`,
    p.company && `ORG:${e(p.company)}`,
    p.jobTitle && `TITLE:${e(p.jobTitle)}`,
    p.phone && `TEL;TYPE=CELL:${p.phone}`,
    p.workPhone && `TEL;TYPE=WORK:${p.workPhone}`,
    p.email && `EMAIL:${e(p.email)}`,
    p.website && `URL:${p.website}`, // valor de tipo uri: no lleva escapado de texto
    p.address && `ADR:;;${e(p.address)};;;;`,
    p.note && `NOTE:${e(p.note)}`,
    'END:VCARD',
  ]
    .filter(Boolean)
    .join('\r\n');
}

/** MeCard no define saltos de línea: pasan a espacio. */
const escapeMeCard = (s: string): string => s.replace(/\s*\n\s*/g, ' ').replace(/[\\;:,]/g, '\\$&');

function meCard(values: FieldValues): string {
  const p = parts(values);
  const e = escapeMeCard;
  const name = [p.last, p.first].filter(Boolean).map(e).join(',') || e(p.company);
  const fields = [
    `N:${name}`,
    p.company && `ORG:${e(p.company)}`,
    p.phone && `TEL:${p.phone}`,
    p.workPhone && `TEL:${p.workPhone}`,
    p.email && `EMAIL:${e(p.email)}`,
    p.website && `URL:${e(p.website)}`,
    p.address && `ADR:${e(p.address)}`,
    p.note && `NOTE:${e(p.note)}`,
  ];
  return `MECARD:${fields.filter(Boolean).join(';')};;`;
}

export const contact: ContentType = {
  id: 'contact',
  label: 'Contacto',
  note: 'Al leerlo, el móvil propone guardar el contacto. Los datos van dentro del código: incluye solo los que quieras compartir.',
  fields: [
    { name: 'firstName', label: 'Nombre', kind: 'text' },
    { name: 'lastName', label: 'Apellidos', kind: 'text' },
    {
      name: 'phone',
      label: 'Móvil',
      kind: 'tel',
      placeholder: '+34 600 123 456',
      help: 'Con prefijo del país funciona desde cualquier sitio.',
    },
    { name: 'email', label: 'Correo', kind: 'email', placeholder: 'nombre@dominio.com' },
    { name: 'company', label: 'Empresa', kind: 'text' },
    // MeCard no tiene campo de cargo.
    { name: 'jobTitle', label: 'Cargo', kind: 'text', advanced: true, visible: (values) => !isMeCard(values) },
    { name: 'workPhone', label: 'Teléfono del trabajo', kind: 'tel', advanced: true },
    { name: 'website', label: 'Web', kind: 'url', placeholder: 'https://', advanced: true },
    {
      name: 'address',
      label: 'Dirección',
      kind: 'text',
      placeholder: 'Calle, número, código postal y ciudad',
      advanced: true,
    },
    { name: 'note', label: 'Nota', kind: 'textarea', advanced: true },
    {
      name: 'format',
      label: 'Formato',
      kind: 'select',
      options: [
        { value: 'vcard', label: 'vCard (recomendado)' },
        { value: 'mecard', label: 'MeCard (más corto)' },
      ],
      help: 'MeCard da un código con menos puntos, pero no guarda el cargo ni los saltos de línea de la nota.',
      advanced: true,
    },
  ],
  defaults: {
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    company: '',
    jobTitle: '',
    workPhone: '',
    website: '',
    address: '',
    note: '',
    format: 'vcard',
  },
  validate(values) {
    const errors: Record<string, string> = {};
    if (!line(values, 'firstName') && !line(values, 'lastName') && !line(values, 'company')) {
      errors.firstName = 'Escribe un nombre, unos apellidos o una empresa para poder guardar el contacto.';
    }
    for (const name of ['phone', 'workPhone']) {
      const v = raw(values, name);
      const p = v.trim() ? parsePhone(v) : null;
      if (p && !p.ok) errors[name] = p.error;
    }
    const email = line(values, 'email');
    if (email && !isEmail(email)) {
      errors.email = 'Revisa el correo: debe parecerse a nombre@dominio.com.';
    }
    const website = line(values, 'website');
    const webError = website ? urlError(website, true) : null;
    if (webError) errors.website = webError;
    return errors;
  },
  encode: (values) => ({ kind: 'text', text: isMeCard(values) ? meCard(values) : vCard(values) }),
};
