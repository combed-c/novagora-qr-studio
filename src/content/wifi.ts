// Red wifi: formato WIFI: documentado por ZXing.
import type { ContentType, FieldValues } from '../types';
import { byteLength, checked, raw } from './shared';

const isOpen = (values: FieldValues): boolean => values.encryption === 'nopass';

/**
 * Los valores hexadecimales NO se entrecomillan: la sintaxis de la Wi-Fi Alliance no contempla
 * comillas, así que un lector puede tomarlas como parte del nombre o de la clave.
 */
const escapeWifi = (s: string): string => s.replace(/[\\;,:"]/g, '\\$&');

function passwordError(password: string, encryption: string): string | null {
  if (password === '') return 'Escribe la contraseña o elige «Abierta, sin contraseña».';
  if (/[\r\n]/.test(password)) return 'La contraseña tiene un salto de línea. Bórrala y escríbela de nuevo.';
  const length = byteLength(password);
  const hex = /^[0-9a-f]+$/i.test(password);
  if (encryption === 'WEP') {
    return [5, 13, 16, 29].includes(length) || (hex && [10, 26, 32, 58].includes(length))
      ? null
      : 'Las claves WEP tienen 5 o 13 caracteres, o bien 10 o 26 cifras hexadecimales. Cópiala del router.';
  }
  if (length < 8) return 'Faltan caracteres: una contraseña WPA tiene 8 como mínimo.';
  if (length > 63 && !(length === 64 && hex)) {
    return 'Sobran caracteres: una contraseña WPA tiene 63 como máximo (o 64 cifras hexadecimales).';
  }
  return null;
}

export const wifi: ContentType = {
  id: 'wifi',
  label: 'WiFi',
  note: 'La contraseña va escrita dentro del código: quien lo lea podrá verla y entrar en la red. Mejor usar una red de invitados.',
  fields: [
    {
      name: 'ssid',
      label: 'Nombre de la red',
      kind: 'text',
      required: true,
      help: 'Igual que aparece en el móvil: cuentan las mayúsculas y los espacios.',
    },
    {
      name: 'encryption',
      label: 'Seguridad',
      kind: 'select',
      options: [
        { value: 'WPA', label: 'WPA, WPA2 o WPA3' },
        { value: 'WEP', label: 'WEP (routers antiguos)' },
        { value: 'nopass', label: 'Abierta, sin contraseña' },
      ],
    },
    {
      name: 'password',
      label: 'Contraseña',
      kind: 'password',
      required: true,
      visible: (values) => !isOpen(values),
    },
    {
      name: 'hidden',
      label: 'La red está oculta',
      kind: 'checkbox',
      help: 'Márcalo solo si la red no sale en la lista de redes del móvil.',
      advanced: true,
    },
  ],
  defaults: { ssid: '', encryption: 'WPA', password: '', hidden: '' },
  validate(values) {
    const errors: Record<string, string> = {};
    const ssid = raw(values, 'ssid');
    if (!ssid.trim()) errors.ssid = 'Escribe el nombre de la red.';
    else if (/[\r\n]/.test(ssid)) errors.ssid = 'El nombre tiene un salto de línea. Bórralo y escríbelo de nuevo.';
    else if (byteLength(ssid) > 32) {
      errors.ssid = 'El nombre es demasiado largo: una red admite 32 bytes (las tildes y los emojis ocupan más de uno).';
    }
    const error = isOpen(values) ? null : passwordError(raw(values, 'password'), values.encryption);
    if (error) errors.password = error;
    return errors;
  },
  encode(values) {
    const open = isOpen(values);
    // WPA3 también viaja como «WPA»: así lo fija la Wi-Fi Alliance.
    const type = open ? 'nopass' : values.encryption === 'WEP' ? 'WEP' : 'WPA';
    const password = open ? '' : `P:${escapeWifi(raw(values, 'password'))};`;
    const hidden = checked(values, 'hidden') ? 'H:true;' : '';
    return { kind: 'text', text: `WIFI:T:${type};S:${escapeWifi(raw(values, 'ssid'))};${password}${hidden};` };
  },
};
