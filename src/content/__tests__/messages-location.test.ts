import { describe, expect, it } from 'vitest';
import { encoded, errorsOf } from './helpers';

describe('correo', () => {
  it('solo destinatario', () => {
    expect(encoded('email', { to: ' ana@example.com ' })).toBe('mailto:ana@example.com');
  });
  it('%20 y no +, CRLF como %0D%0A, tildes, emoji y reservados', () => {
    const text = encoded('email', {
      to: 'ana+qr@example.com',
      subject: 'Año & café = 1+1?',
      body: 'Hola:\nuno\r\ndos 😀 #1',
    });
    expect(text).toBe(
      'mailto:ana%2Bqr@example.com?subject=A%C3%B1o%20%26%20caf%C3%A9%20%3D%201%2B1%3F' +
        '&body=Hola%3A%0D%0Auno%0D%0Ados%20%F0%9F%98%80%20%231',
    );
  });
  it('solo cuerpo, y varios destinatarios', () => {
    expect(encoded('email', { to: 'a@b.es; c@d.es,', body: 'Hola' })).toBe('mailto:a@b.es,c@d.es?body=Hola');
  });
  it('medio emoji no rompe la codificación', () => {
    expect(encoded('email', { to: 'a@b.es', subject: 'x\uD83D' })).toBe('mailto:a@b.es?subject=x%EF%BF%BD');
  });
  it('dice qué dirección está mal', () => {
    expect(errorsOf('email', { to: 'a@b.es, pepe' }).to).toMatch(/«pepe»/);
    expect(errorsOf('email', { to: ' , ' }).to).toMatch(/Escribe/);
  });
});

describe('SMS', () => {
  it('con mensaje usa SMSTO sin codificar el texto', () => {
    expect(encoded('sms', { phone: '+34 600 123 456', message: 'Sí: quiero & más\r\n😀 100%' })).toBe(
      'SMSTO:+34600123456:Sí: quiero & más\n😀 100%',
    );
  });
  it('sin mensaje usa sms:, también con números cortos', () => {
    expect(encoded('sms', { phone: '28014', message: '  ' })).toBe('sms:28014');
  });
});

describe('teléfono', () => {
  it.each([
    ['+34 600 123 456', 'tel:+34600123456'],
    ['0034-600.123.456', 'tel:+34600123456'],
    ['(91) 123 45 67', 'tel:911234567'],
    ['112', 'tel:112'],
    ['\u202A+34\u00A0600\u2011123\u2011456\u202C', 'tel:+34600123456'],
  ])('%j → %s', (phone, output) => {
    expect(encoded('phone', { phone })).toBe(output);
  });
  it.each([
    ['', /Escribe el teléfono/],
    ['12', /Faltan/],
    ['+34 600', /Faltan/],
    ['+0034600123456', /no empieza por 0/],
    ['+44 (0) 20 7946 0000', /\(0\)/],
    ['+1234567890123456', /Sobran/],
    ['600123456 / 600123457', /un solo número/],
    ['600123456 ext 2', /un solo número/],
    ['+34+600123456', /un solo número/],
    ['+', /un solo número/],
  ])('rechaza %j', (phone, message) => {
    expect(errorsOf('phone', { phone }).phone).toMatch(message);
  });
});

describe('WhatsApp', () => {
  it('solo cifras, con y sin texto', () => {
    expect(encoded('whatsapp', { phone: '+34 600 123 456' })).toBe('https://wa.me/34600123456');
    expect(encoded('whatsapp', { phone: '0034600123456', message: '¡Hola! ¿A+B & C?\n😀' })).toBe(
      'https://wa.me/34600123456?text=%C2%A1Hola!%20%C2%BFA%2BB%20%26%20C%3F%0A%F0%9F%98%80',
    );
  });
  it('exige prefijo internacional', () => {
    expect(errorsOf('whatsapp', { phone: '600 123 456' }).phone).toMatch(/prefijo del país/);
    expect(errorsOf('whatsapp', { phone: '34600123456' }).phone).toMatch(/Añade \+/);
    expect(errorsOf('whatsapp', { phone: '' }).phone).toMatch(/Escribe/);
  });
});

describe('ubicación', () => {
  const MAPS = 'https://www.google.com/maps/search/?api=1&query=';

  it('dirección', () => {
    expect(encoded('location', { address: 'C/ Alcalá, 1 & 3, Madrid' })).toBe(
      `${MAPS}C%2F%20Alcal%C3%A1%2C%201%20%26%203%2C%20Madrid`,
    );
  });
  it('coordenadas con coma, punto, signo tipográfico y grados', () => {
    expect(encoded('location', { mode: 'geo', latitude: '40,4168', longitude: '-3.70380' })).toBe('geo:40.4168,-3.7038');
    expect(encoded('location', { mode: 'geo', latitude: '+10°', longitude: '\u2212100' })).toBe('geo:10,-100');
    expect(encoded('location', { mode: 'maps', latitude: '40,4168', longitude: '-3,7038' })).toBe(
      `${MAPS}40.4168%2C-3.7038`,
    );
  });
  it('redondea a seis decimales, sin exponentes ni -0', () => {
    expect(encoded('location', { mode: 'geo', latitude: '0,0000012', longitude: '-0,0000001' })).toBe('geo:0.000001,0');
  });
  it('límites', () => {
    expect(encoded('location', { mode: 'geo', latitude: '-90', longitude: '180' })).toBe('geo:-90,180');
    const errors = errorsOf('location', { mode: 'geo', latitude: '90,1', longitude: '-180,1' });
    expect(errors.latitude).toMatch(/-90 a 90/);
    expect(errors.longitude).toMatch(/-180 a 180/);
  });
  it('no acepta el par entero ni grados con minutos', () => {
    const errors = errorsOf('location', { mode: 'maps', latitude: '40.4168, -3.7038', longitude: '3°42\'W' });
    expect(errors.latitude).toMatch(/solo la latitud/);
    expect(errors.longitude).toMatch(/solo la longitud/);
  });
});
