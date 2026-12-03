// Correo, SMS, teléfono y WhatsApp.
import type { ContentType } from '../types';
import { block, errorIn, isEmail, line, parsePhone, phoneOf, raw } from './shared';

const PHONE_PLACEHOLDER = '+34 600 123 456';

/** Error de un teléfono obligatorio, o null. */
function requiredPhone(input: string, empty: string): string | null {
  if (!input.trim()) return empty;
  const p = parsePhone(input);
  return p.ok ? null : p.error;
}

const recipients = (input: string): string[] =>
  input
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);

export const email: ContentType = {
  id: 'email',
  label: 'Correo',
  note: 'Al leerlo se abre un correo nuevo ya preparado. Quien lo lea decide si lo envía.',
  fields: [
    {
      name: 'to',
      label: 'Para',
      kind: 'email',
      required: true,
      placeholder: 'nombre@dominio.com',
      help: 'Si son varias direcciones, sepáralas con comas.',
    },
    { name: 'subject', label: 'Asunto', kind: 'text' },
    { name: 'body', label: 'Mensaje', kind: 'textarea' },
  ],
  defaults: { to: '', subject: '', body: '' },
  validate(values) {
    const to = recipients(line(values, 'to'));
    if (to.length === 0) return errorIn('to', 'Escribe la dirección que recibirá el correo.');
    const wrong = to.find((address) => !isEmail(address));
    return errorIn('to', wrong ? `Revisa «${wrong}»: debe parecerse a nombre@dominio.com.` : null);
  },
  encode(values) {
    const to = recipients(line(values, 'to'))
      .map((address) => encodeURIComponent(address).replace('%40', '@'))
      .join(',');
    const subject = line(values, 'subject');
    const body = block(values, 'body').replace(/\n/g, '\r\n'); // RFC 6068 §5: saltos como %0D%0A
    const query = [
      subject && `subject=${encodeURIComponent(subject)}`,
      body && `body=${encodeURIComponent(body)}`,
    ].filter(Boolean);
    return { kind: 'text', text: `mailto:${to}${query.length ? `?${query.join('&')}` : ''}` };
  },
};

export const sms: ContentType = {
  id: 'sms',
  label: 'SMS',
  note: 'Al leerlo se abre un SMS ya preparado. Quien lo lea decide si lo envía, con el coste de su tarifa.',
  fields: [
    { name: 'phone', label: 'Teléfono', kind: 'tel', required: true, placeholder: PHONE_PLACEHOLDER },
    { name: 'message', label: 'Mensaje', kind: 'textarea' },
  ],
  defaults: { phone: '', message: '' },
  validate: (values) =>
    errorIn('phone', requiredPhone(raw(values, 'phone'), 'Escribe el teléfono que recibirá el SMS.')),
  /**
   * Con mensaje, SMSTO:número:texto (texto sin codificar): con sms: iOS y Android no siempre han
   * coincidido en cómo separar el cuerpo (?body= o &body=). Sin mensaje, sms: (RFC 5724) es inequívoco.
   */
  encode(values) {
    const number = phoneOf(values, 'phone');
    const message = block(values, 'message');
    return { kind: 'text', text: message ? `SMSTO:${number}:${message}` : `sms:${number}` };
  },
};

export const phone: ContentType = {
  id: 'phone',
  label: 'Teléfono',
  fields: [
    {
      name: 'phone',
      label: 'Teléfono',
      kind: 'tel',
      required: true,
      placeholder: PHONE_PLACEHOLDER,
      help: 'Con prefijo del país funciona desde cualquier sitio.',
    },
  ],
  defaults: { phone: '' },
  validate: (values) =>
    errorIn('phone', requiredPhone(raw(values, 'phone'), 'Escribe el teléfono al que se llamará.')),
  encode: (values) => ({ kind: 'text', text: `tel:${phoneOf(values, 'phone')}` }),
};

export const whatsapp: ContentType = {
  id: 'whatsapp',
  label: 'WhatsApp',
  note: 'Al leerlo se abre un chat con ese número. Quien lo lea decide si envía el mensaje.',
  fields: [
    {
      name: 'phone',
      label: 'Teléfono de WhatsApp',
      kind: 'tel',
      required: true,
      placeholder: PHONE_PLACEHOLDER,
      help: 'Empieza por + y el prefijo del país.',
    },
    { name: 'message', label: 'Mensaje', kind: 'textarea' },
  ],
  defaults: { phone: '', message: '' },
  validate(values) {
    const v = raw(values, 'phone');
    const error = requiredPhone(v, 'Escribe el número de WhatsApp.');
    if (error) return errorIn('phone', error);
    const p = parsePhone(v);
    return errorIn(
      'phone',
      p.ok && p.international
        ? null
        : 'Añade + y el prefijo del país al principio, por ejemplo +34 600 123 456.',
    );
  },
  encode(values) {
    const digits = phoneOf(values, 'phone').replace('+', '');
    const message = block(values, 'message');
    return {
      kind: 'text',
      text: `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ''}`,
    };
  },
};
