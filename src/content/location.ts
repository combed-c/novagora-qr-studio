// Ubicación: geo: (RFC 5870) o enlace oficial de búsqueda de Google Maps.
import type { ContentType, FieldValues } from '../types';
import { errorIn, line } from './shared';

const byCoordinates = (values: FieldValues): boolean => values.mode === 'maps' || values.mode === 'geo';
const byAddress = (values: FieldValues): boolean => !byCoordinates(values);

/** Grados decimales con punto o coma. null si no es un número suelto. */
function parseDegrees(input: string): number | null {
  const v = input.replace(/\u2212/g, '-').replace(/\s*°$/, '');
  return /^[+-]?\d{1,3}(?:[.,]\d+)?$/.test(v) ? Number(v.replace(',', '.')) : null;
}

/** Seis decimales (unos 11 cm), sin ceros sobrantes ni notación exponencial. */
const formatDegrees = (n: number): string =>
  n
    .toFixed(6)
    .replace(/\.?0+$/, '')
    .replace(/^-0$/, '0');

function degreesError(input: string, name: string, example: string, limit: number): string | null {
  if (!input) return `Escribe la ${name}.`;
  const n = parseDegrees(input);
  if (n === null) return `Escribe aquí solo la ${name}, en grados decimales (por ejemplo, ${example}).`;
  return Math.abs(n) > limit
    ? `La ${name} va de -${limit} a ${limit}. Comprueba que no has intercambiado latitud y longitud.`
    : null;
}

const mapsSearch = (query: string): string =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

export const location: ContentType = {
  id: 'location',
  label: 'Ubicación',
  fields: [
    {
      name: 'mode',
      label: 'Cómo indicar el sitio',
      kind: 'select',
      options: [
        { value: 'address', label: 'Dirección en Google Maps' },
        { value: 'maps', label: 'Coordenadas en Google Maps' },
        { value: 'geo', label: 'Coordenadas en la app de mapas del móvil' },
      ],
    },
    {
      name: 'address',
      label: 'Dirección o nombre del sitio',
      kind: 'text',
      required: true,
      placeholder: 'Plaza Mayor, Madrid',
      help: 'Añade la ciudad para que no salga otro sitio parecido.',
      visible: byAddress,
    },
    // 'text' y no 'number': el campo numérico descarta la coma decimal según el idioma del navegador.
    { name: 'latitude', label: 'Latitud', kind: 'text', required: true, placeholder: '40,4168', visible: byCoordinates },
    {
      name: 'longitude',
      label: 'Longitud',
      kind: 'text',
      required: true,
      placeholder: '-3,7038',
      help: 'Al oeste de Greenwich lleva el signo menos.',
      visible: byCoordinates,
    },
  ],
  defaults: { mode: 'address', address: '', latitude: '', longitude: '' },
  validate(values) {
    if (byAddress(values)) {
      return errorIn('address', line(values, 'address') ? null : 'Escribe una dirección o el nombre del sitio.');
    }
    const errors: Record<string, string> = {};
    const latitude = degreesError(line(values, 'latitude'), 'latitud', '40,4168', 90);
    const longitude = degreesError(line(values, 'longitude'), 'longitud', '-3,7038', 180);
    if (latitude) errors.latitude = latitude;
    if (longitude) errors.longitude = longitude;
    return errors;
  },
  encode(values) {
    if (byAddress(values)) return { kind: 'text', text: mapsSearch(line(values, 'address')) };
    const point = ['latitude', 'longitude']
      .map((name) => formatDegrees(parseDegrees(line(values, name)) ?? 0))
      .join(',');
    return { kind: 'text', text: values.mode === 'geo' ? `geo:${point}` : mapsSearch(point) };
  },
};
