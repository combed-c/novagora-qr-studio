// Evento de calendario: iCalendar (RFC 5545).
import type { ContentType, FieldValues } from '../types';
import { block, checked, escapeVText, line, raw } from './shared';

const allDay = (values: FieldValues): boolean => checked(values, 'allDay');
const timed = (values: FieldValues): boolean => !allDay(values);

type Parsed = { ok: true; date: Date } | { ok: false; error: string };

const BAD_DATE: Parsed = { ok: false, error: 'Esa fecha no existe. Revisa el día, el mes y el año.' };

/** 'YYYY-MM-DD' → medianoche UTC (solo para sumar días y comparar). */
function parseDay(value: string): Parsed {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return BAD_DATE;
  const [y, mo, d] = m.slice(1).map(Number);
  if (y < 1900 || y > 2999) return { ok: false, error: 'Revisa el año: debe estar entre 1900 y 2999.' };
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCMonth() === mo - 1 && date.getUTCDate() === d ? { ok: true, date } : BAD_DATE;
}

/** 'YYYY-MM-DDTHH:mm' en la zona horaria del equipo → instante. */
function parseMoment(value: string): Parsed {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/.exec(value);
  if (!m) return BAD_DATE;
  const day = parseDay(m[1]);
  if (!day.ok) return day;
  const [h, mi, s] = [m[2], m[3], m[4] ?? '0'].map(Number);
  if (h > 23 || mi > 59 || s > 59) return { ok: false, error: 'Esa hora no existe. Usa una entre 00:00 y 23:59.' };
  const date = new Date(day.date.getUTCFullYear(), day.date.getUTCMonth(), day.date.getUTCDate(), h, mi, s);
  // Hora saltada al adelantar los relojes: JS la movería sin avisar.
  if (date.getHours() !== h || date.getMinutes() !== mi) {
    return { ok: false, error: 'Esa hora no existe: ese día se adelanta el reloj. Elige una hora más tarde.' };
  }
  return { ok: true, date };
}

/** 20270328T013000Z */
const formatUtc = (date: Date): string => `${date.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
/** 20270328 */
const formatDay = (date: Date): string => date.toISOString().slice(0, 10).replace(/-/g, '');

/** Hash de 53 bits (cyrb53): mismo evento → mismo UID, sin azar. */
function hash(s: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Obligatorio en la RFC. Fijo, para no leer el reloj. */
const DTSTAMP = '20000101T000000Z';

function dateLines(values: FieldValues): string[] {
  const start = allDay(values) ? parseDay(raw(values, 'startDate')) : parseMoment(raw(values, 'start'));
  const end = allDay(values)
    ? parseDay(raw(values, 'endDate') || raw(values, 'startDate'))
    : parseMoment(raw(values, 'end'));
  if (!start.ok || !end.ok) return []; // no ocurre con valores válidos
  if (allDay(values)) {
    const next = new Date(end.date.getTime() + 86_400_000); // fin exclusivo
    return [`DTSTART;VALUE=DATE:${formatDay(start.date)}`, `DTEND;VALUE=DATE:${formatDay(next)}`];
  }
  const lines = [`DTSTART:${formatUtc(start.date)}`];
  // DTEND debe ser posterior a DTSTART; si coinciden se omite y significa lo mismo.
  if (end.date > start.date) lines.push(`DTEND:${formatUtc(end.date)}`);
  return lines;
}

export const event: ContentType = {
  id: 'event',
  label: 'Evento',
  note: 'Al leerlo, el móvil propone añadirlo al calendario. Las horas son las de la zona horaria de este equipo; cada persona las verá en la suya.',
  fields: [
    { name: 'title', label: 'Título', kind: 'text', required: true },
    { name: 'allDay', label: 'Todo el día', kind: 'checkbox' },
    { name: 'start', label: 'Empieza', kind: 'datetime-local', required: true, visible: timed },
    { name: 'end', label: 'Termina', kind: 'datetime-local', required: true, visible: timed },
    { name: 'startDate', label: 'Primer día', kind: 'date', required: true, visible: allDay },
    {
      name: 'endDate',
      label: 'Último día',
      kind: 'date',
      help: 'Déjalo vacío si dura un solo día.',
      visible: allDay,
    },
    { name: 'location', label: 'Lugar', kind: 'text' },
    { name: 'description', label: 'Descripción', kind: 'textarea', advanced: true },
  ],
  defaults: {
    title: '',
    allDay: '',
    start: '',
    end: '',
    startDate: '',
    endDate: '',
    location: '',
    description: '',
  },
  validate(values) {
    const errors: Record<string, string> = {};
    if (!line(values, 'title')) errors.title = 'Escribe el título del evento.';

    const day = allDay(values);
    const [from, to] = day ? ['startDate', 'endDate'] : ['start', 'end'];
    const parse = day ? parseDay : parseMoment;
    const start = raw(values, from) ? parse(raw(values, from)) : null;
    const end = raw(values, to) ? parse(raw(values, to)) : null;

    if (!start) errors[from] = day ? 'Elige el primer día.' : 'Elige el día y la hora en que empieza.';
    else if (!start.ok) errors[from] = start.error;

    if (!end) {
      if (!day) errors[to] = 'Elige el día y la hora en que termina.';
    } else if (!end.ok) errors[to] = end.error;
    else if (start?.ok && end.date < start.date) {
      errors[to] = 'Termina antes de empezar. Elige un momento igual o posterior al inicio.';
    }
    return errors;
  },
  encode(values) {
    const location = line(values, 'location');
    const description = block(values, 'description');
    const details = [
      ...dateLines(values),
      `SUMMARY:${escapeVText(line(values, 'title'))}`,
      location && `LOCATION:${escapeVText(location)}`,
      description && `DESCRIPTION:${escapeVText(description)}`,
    ].filter(Boolean);
    // Sin plegar, por lo mismo que en vCard (contact.ts).
    const text = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//QR//ES',
      'BEGIN:VEVENT',
      `UID:${hash(details.join('\n'))}`,
      `DTSTAMP:${DTSTAMP}`,
      ...details,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    return { kind: 'text', text };
  },
};
