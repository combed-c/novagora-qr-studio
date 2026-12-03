import { describe, expect, it } from 'vitest';
import { encoded, errorsOf } from './helpers';

const FULL = {
  firstName: 'Íñigo',
  lastName: 'Peña Ruiz',
  phone: '+34 600 12-34.56',
  email: 'inigo@example.com',
  company: 'Café; Té, S.L.',
  jobTitle: 'Dirección',
  workPhone: '0034 (91) 123 45 67',
  website: 'example.com/a,b;c',
  address: 'C/ Mayor, 1\\B, Madrid',
  note: 'Línea 1\r\nLínea 2; "x": 😀',
};

describe('contacto vCard', () => {
  it('completo, con CRLF y escapado', () => {
    expect(encoded('contact', FULL)).toBe(
      [
        'BEGIN:VCARD',
        'VERSION:3.0',
        'N:Peña Ruiz;Íñigo;;;',
        'FN:Íñigo Peña Ruiz',
        'ORG:Café\\; Té\\, S.L.',
        'TITLE:Dirección',
        'TEL;TYPE=CELL:+34600123456',
        'TEL;TYPE=WORK:+34911234567',
        'EMAIL:inigo@example.com',
        'URL:https://example.com/a,b;c',
        'ADR:;;C/ Mayor\\, 1\\\\B\\, Madrid;;;;',
        'NOTE:Línea 1\\nLínea 2\\; "x": 😀',
        'END:VCARD',
      ].join('\r\n'),
    );
  });

  it.each(['\r\n', '\n', '\v', '\f', '\u0085', '\u2028', '\u2029'])(
    'un separador de línea pegado (%j) no abre otro campo',
    (sep) => {
      const injected = `x${sep}TEL:+34900000000`;
      const vcard = encoded('contact', { firstName: injected, note: injected });
      expect(vcard.split(/[\r\n\v\f\u0085\u2028\u2029]+/).filter((l) => l.startsWith('TEL'))).toEqual([]);
    },
  );

  it('mínimo: solo nombre, sin líneas vacías', () => {
    expect(encoded('contact', { firstName: ' Ana ' })).toBe(
      'BEGIN:VCARD\r\nVERSION:3.0\r\nN:;Ana;;;\r\nFN:Ana\r\nEND:VCARD',
    );
  });

  it('solo empresa: FN obligatorio con la empresa', () => {
    expect(encoded('contact', { company: 'Acme' })).toBe(
      'BEGIN:VCARD\r\nVERSION:3.0\r\nN:;;;;\r\nFN:Acme\r\nORG:Acme\r\nEND:VCARD',
    );
  });

  it('un salto pegado en el nombre no inyecta propiedades', () => {
    expect(encoded('contact', { firstName: 'Ana\r\nTEL:666' })).toContain('\r\nFN:Ana TEL:666\r\n');
  });

  it('no pliega líneas largas', () => {
    const note = 'ñ'.repeat(300);
    expect(encoded('contact', { firstName: 'Ana', note })).toContain(`\r\nNOTE:${note}\r\n`);
  });
});

describe('contacto MeCard', () => {
  it('completo, con su escapado, sin cargo ni saltos', () => {
    expect(encoded('contact', { ...FULL, format: 'mecard' })).toBe(
      'MECARD:N:Peña Ruiz,Íñigo;ORG:Café\\; Té\\, S.L.;TEL:+34600123456;TEL:+34911234567;' +
        'EMAIL:inigo@example.com;URL:https\\://example.com/a\\,b\\;c;ADR:C/ Mayor\\, 1\\\\B\\, Madrid;' +
        'NOTE:Línea 1 Línea 2\\; "x"\\: 😀;;',
    );
  });
  it('nombre parcial o solo empresa', () => {
    expect(encoded('contact', { format: 'mecard', firstName: 'Ana' })).toBe('MECARD:N:Ana;;');
    expect(encoded('contact', { format: 'mecard', company: 'A,B' })).toBe('MECARD:N:A\\,B;ORG:A\\,B;;');
  });
});

describe('contacto: validación', () => {
  it('señala cada campo mal escrito', () => {
    const errors = errorsOf('contact', {
      firstName: 'Ana', phone: '12', workPhone: 'abc', email: 'ana@', website: 'hola',
    });
    expect(Object.keys(errors)).toEqual(['phone', 'workPhone', 'email', 'website']);
  });
  it.each(['a@b', 'a b@c.es', 'a@b..es', 'a@b.es,c@d.es', '@b.es', 'a@b.es.'])('correo %j no vale', (email) => {
    expect(errorsOf('contact', { firstName: 'Ana', email }).email).toMatch(/nombre@dominio/);
  });
});

describe('wifi', () => {
  it('WPA', () => {
    expect(encoded('wifi', { ssid: 'Casa', password: 'secreto123' })).toBe('WIFI:T:WPA;S:Casa;P:secreto123;;');
  });
  it('escapa \\ ; , : y comillas, y respeta espacios, tildes y emoji', () => {
    expect(encoded('wifi', { ssid: ' Ñ;a,b:c"d\\e😀 ', password: ' p;a,s:s"w\\d ', hidden: 'true' })).toBe(
      'WIFI:T:WPA;S: Ñ\\;a\\,b\\:c\\"d\\\\e😀 ;P: p\\;a\\,s\\:s\\"w\\\\d ;H:true;;',
    );
  });
  it('abierta: nunca arrastra la contraseña escrita antes', () => {
    expect(encoded('wifi', { ssid: 'Bar', encryption: 'nopass', password: 'secreto123' })).toBe('WIFI:T:nopass;S:Bar;;');
  });
  it('hexadecimal puro sin comillas', () => {
    const hex = 'ab'.repeat(32);
    expect(encoded('wifi', { ssid: 'CAFE', password: hex })).toBe(`WIFI:T:WPA;S:CAFE;P:${hex};;`);
    expect(encoded('wifi', { ssid: 'CAFE', encryption: 'WEP', password: '0123456789' })).toBe(
      'WIFI:T:WEP;S:CAFE;P:0123456789;;',
    );
  });
  it.each([
    ['1234567', /Faltan/],
    ['12345678', null],
    ['x'.repeat(63), null],
    ['x'.repeat(64), /Sobran/],
    ['a'.repeat(64), null],
    ['a'.repeat(65), /Sobran/],
    ['', /Abierta/],
    ['12345678\n', /salto/],
  ])('clave WPA %j', (password, message) => {
    const error = errorsOf('wifi', { ssid: 'Casa', password }).password;
    if (message) expect(error).toMatch(message);
    else expect(error).toBeUndefined();
  });
  it.each([
    ['abcde', true],
    ['abcdefghijklm', true],
    ['0123456789', true],
    ['0123456789abcdef0123456789', true],
    ['012345678z', false],
    ['abcd', false],
    ['abcdef', false],
  ])('clave WEP %j válida: %s', (password, ok) => {
    expect('password' in errorsOf('wifi', { ssid: 'Casa', encryption: 'WEP', password })).toBe(!ok);
  });
  it('SSID: 32 bytes como máximo', () => {
    const password = 'secreto123';
    expect(errorsOf('wifi', { ssid: 'ñ'.repeat(16), password })).toEqual({});
    expect(errorsOf('wifi', { ssid: 'ñ'.repeat(17), password }).ssid).toMatch(/32 bytes/);
    expect(errorsOf('wifi', { ssid: '  ', password }).ssid).toMatch(/nombre/);
    expect(errorsOf('wifi', { ssid: 'a\nb', password }).ssid).toMatch(/salto/);
  });
});
