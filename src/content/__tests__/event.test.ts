import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { encoded, errorsOf } from './helpers';

const setTz = (tz: string) => vi.stubEnv('TZ', tz);
beforeAll(() => void setTz('Europe/Madrid'));
afterAll(() => void vi.unstubAllEnvs());

const at = (start: string, end: string) => encoded('event', { title: 'X', start, end });

describe('evento con hora', () => {
  it('la zona horaria de la prueba está activa', () => {
    expect(new Date(2027, 0, 1).getTimezoneOffset()).toBe(-60);
    expect(new Date(2027, 6, 1).getTimezoneOffset()).toBe(-120);
  });

  it('cadena exacta', () => {
    const text = encoded('event', {
      title: 'Cena; café, té',
      start: '2027-01-15T21:00',
      end: '2027-01-15T23:30',
      location: 'C/ Mayor, 1',
      description: 'Trae:\r\n\\ 😀 ñ',
    });
    const uid = /UID:(\S+)/.exec(text)?.[1];
    expect(uid).toMatch(/^[0-9a-z]{8,11}$/);
    expect(text).toBe(
      [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//QR//ES',
        'BEGIN:VEVENT',
        `UID:${uid}`,
        'DTSTAMP:20000101T000000Z',
        'DTSTART:20270115T200000Z',
        'DTEND:20270115T223000Z',
        'SUMMARY:Cena\\; café\\, té',
        'LOCATION:C/ Mayor\\, 1',
        'DESCRIPTION:Trae:\\n\\\\ 😀 ñ',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n'),
    );
  });

  it('cruza el cambio a horario de verano (28-3-2027)', () => {
    const text = at('2027-03-28T01:30', '2027-03-28T03:30');
    expect(text).toContain('DTSTART:20270328T003000Z\r\nDTEND:20270328T013000Z');
  });

  it('la hora que se salta no existe', () => {
    const errors = errorsOf('event', { title: 'X', start: '2027-03-28T02:30', end: '2027-03-28T04:00' });
    expect(errors).toEqual({ start: expect.stringMatching(/adelanta el reloj/) });
  });

  it('la hora repetida (31-10-2027) es la primera; el intervalo cuenta la hora extra', () => {
    const text = at('2027-10-31T02:30', '2027-10-31T03:30');
    expect(text).toContain('DTSTART:20271031T003000Z\r\nDTEND:20271031T023000Z');
  });

  it('cambia de día y de año al pasar a UTC', () => {
    expect(at('2027-01-01T00:30', '2027-01-01T01:00')).toContain('DTSTART:20261231T233000Z\r\nDTEND:20270101T000000Z');
  });

  it('usa la zona del equipo', () => {
    setTz('America/New_York');
    try {
      expect(at('2027-01-15T21:00', '2027-01-15T22:00')).toContain('DTSTART:20270116T020000Z');
    } finally {
      setTz('Europe/Madrid');
    }
  });

  it('inicio = fin: sin DTEND', () => {
    const text = at('2027-01-15T21:00', '2027-01-15T21:00');
    expect(text).toContain('DTSTART:20270115T200000Z\r\nSUMMARY:X');
    expect(text).not.toContain('DTEND');
  });

  it('acepta segundos', () => {
    expect(at('2027-01-15T21:00:05', '2027-01-15T22:00:00.000')).toContain('DTSTART:20270115T200005Z');
  });

  it('errores', () => {
    const e = (start: string, end: string) => errorsOf('event', { title: 'X', start, end });
    expect(e('2027-01-15T21:00', '2027-01-15T20:59').end).toMatch(/antes de empezar/);
    expect(e('2027-02-30T10:00', '2027-03-01T10:00').start).toMatch(/fecha no existe/);
    expect(e('2027-01-15T24:00', '2027-01-16T10:00').start).toMatch(/hora no existe/);
    expect(e('0027-01-15T10:00', '20270-01-15T10:00')).toEqual({
      start: expect.stringMatching(/año/),
      end: expect.stringMatching(/año/),
    });
    expect(errorsOf('event', { title: ' ', start: '2027-01-15T21:00', end: '2027-01-15T22:00' })).toEqual({
      title: expect.stringMatching(/título/),
    });
  });
});

describe('evento de todo el día', () => {
  const days = (startDate: string, endDate = '') => encoded('event', { title: 'X', allDay: 'true', startDate, endDate });

  it.each([
    ['2027-04-01', '', '20270401', '20270402'],
    ['2027-04-01', '2027-04-01', '20270401', '20270402'],
    ['2027-12-30', '2027-12-31', '20271230', '20280101'],
    ['2028-02-28', '', '20280228', '20280229'],
    ['2027-03-28', '', '20270328', '20270329'],
    ['2027-10-31', '', '20271031', '20271101'],
  ])('%s a %j: fin exclusivo', (start, end, dtstart, dtend) => {
    expect(days(start, end)).toContain(`DTSTART;VALUE=DATE:${dtstart}\r\nDTEND;VALUE=DATE:${dtend}\r\n`);
  });

  it('ignora las horas ocultas y valida el orden', () => {
    expect(errorsOf('event', { title: 'X', allDay: 'true', startDate: '2027-04-01', start: 'zzz' })).toEqual({});
    expect(
      errorsOf('event', { title: 'X', allDay: 'true', startDate: '2027-04-02', endDate: '2027-04-01' }).endDate,
    ).toMatch(/antes de empezar/);
    expect(errorsOf('event', { title: 'X', allDay: 'true' })).toEqual({ startDate: expect.stringMatching(/primer día/) });
  });
});

describe('evento determinista', () => {
  it('mismo valor → misma cadena, sea la hora que sea', () => {
    vi.useFakeTimers({ now: new Date('2026-01-01') });
    const a = at('2027-01-15T21:00', '2027-01-15T22:00');
    vi.setSystemTime(new Date('2030-07-01'));
    const b = at('2027-01-15T21:00', '2027-01-15T22:00');
    vi.useRealTimers();
    expect(b).toBe(a);
  });
  it('eventos distintos → UID distintos', () => {
    const uids = Array.from({ length: 500 }, (_, i) => {
      const text = encoded('event', { title: `Clase ${i}`, start: '2027-01-15T21:00', end: '2027-01-15T22:00' });
      return /UID:(\S+)/.exec(text)?.[1];
    });
    expect(new Set(uids).size).toBe(500);
  });
});
