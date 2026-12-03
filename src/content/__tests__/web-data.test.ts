import { describe, expect, it } from 'vitest';
import { encoded, errorsOf, run } from './helpers';

describe('enlace', () => {
  it.each([
    ['example.com', 'https://example.com'],
    ['  example.com/a?b=1#c  ', 'https://example.com/a?b=1#c'],
    ['http://example.com', 'http://example.com'],
    ['HTTPS://EXAMPLE.COM/A', 'HTTPS://EXAMPLE.COM/A'],
    ['example.com:8080/x', 'https://example.com:8080/x'],
    ['localhost:3000', 'https://localhost:3000'],
    ['192.168.1.1', 'https://192.168.1.1'],
    ['//example.com/x', 'https://example.com/x'],
    ['http://intranet/menu', 'http://intranet/menu'],
    ['http://[::1]:8080/', 'http://[::1]:8080/'],
    ['https://ñandú.es/menú?q=café&e=😀', 'https://ñandú.es/menú?q=café&e=😀'],
    ['mailto:a@b.es', 'mailto:a@b.es'],
    ['tel:112', 'tel:112'],
  ])('%j → %j', (input, output) => {
    expect(encoded('url', { url: input })).toBe(output);
  });

  it.each([
    ['', /Escribe o pega/],
    ['   ', /Escribe o pega/],
    ['https://exa mple.com', /espacios/],
    ['hola', /terminación/],
    ['1234', /terminación/],
    ['hola.', /terminación/],
    ['https://', /no es válido/],
    ['https:example.com', /no es válido/],
    ['https://a.com:99999', /no es válido/],
    ['https://https://example.com', /repetido/],
    ['https//example.com', /repetido/],
    ['C:\\fotos\\a.pdf', /tu equipo/],
    ['file:///C:/a.pdf', /tu equipo/],
    ['/home/ana/a.pdf', /tu equipo/],
    ['\\\\servidor\\a.pdf', /tu equipo/],
    ['javascript:alert(1)', /no abren/],
    ['javascript:1/alert(1)', /no abren/],
    ['intent://x#Intent;scheme=foo;end', /no abren/],
    ['search-ms:query=x', /no abren/],
    ['ms-msdt:/id', /no abren/],
  ])('rechaza %j', (input, message) => {
    expect(errorsOf('url', { url: input }).url).toMatch(message);
  });
});

describe('documento', () => {
  it('codifica el enlace', () => {
    expect(encoded('document', { url: 'example.com/carta.pdf' })).toBe('https://example.com/carta.pdf');
  });
  it('solo admite enlaces web', () => {
    expect(errorsOf('document', { url: 'mailto:a@b.es' }).url).toMatch(/https/);
    expect(errorsOf('document', { url: 'D:/carta.pdf' }).url).toMatch(/tu equipo/);
    expect(errorsOf('document', { url: '' }).url).toMatch(/enlace público/);
  });
});

describe('texto', () => {
  it('se codifica tal cual', () => {
    const v = '  Año;\tcafé, "ñ" \\ 😀👩‍👩‍👧\r\nsegunda\n\n';
    expect(encoded('text', { text: v })).toBe(v);
  });
  it('solo blancos es un error', () => {
    expect(errorsOf('text', { text: ' \n\t' }).text).toMatch(/Escribe/);
  });
  it('sustituye medio emoji, que no existe en UTF-8', () => {
    expect(encoded('text', { text: 'a\uD83Db😀' })).toBe('a\uFFFDb😀');
  });
});

describe('datos', () => {
  const file = (n: number) => ({ name: 'a.bin', bytes: new Uint8Array(n).fill(200) });

  it('texto hasta 2.953 bytes UTF-8, no caracteres', () => {
    expect(encoded('data', { text: 'a'.repeat(2953) })).toHaveLength(2953);
    expect(errorsOf('data', { text: 'a'.repeat(2954) }).text).toMatch(/2\.954 bytes.*2\.953/);
    expect(errorsOf('data', { text: 'ñ'.repeat(1476) })).toEqual({});
    expect(errorsOf('data', { text: 'ñ'.repeat(1477) }).text).toMatch(/2\.954 bytes/);
  });

  it('archivo: bytes idénticos', () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(run('data', { source: 'file' }, { name: 'x', bytes })).toEqual({
      payload: { kind: 'bytes', bytes },
      errors: {},
    });
  });

  it('archivo: límites', () => {
    expect(errorsOf('data', { source: 'file' }, file(2953))).toEqual({});
    expect(errorsOf('data', { source: 'file' }, file(2954)).file).toMatch(/2\.954 bytes.*2\.953/);
    expect(errorsOf('data', { source: 'file' }, file(1234567)).file).toMatch(/1\.234\.567 bytes/);
    expect(errorsOf('data', { source: 'file' }, file(0)).file).toMatch(/vacío/);
    expect(errorsOf('data', { source: 'file' }).file).toMatch(/Elige/);
  });

  it('lo que no se usa no estorba', () => {
    expect(errorsOf('data', { source: 'file', text: 'a'.repeat(5000) }, file(3))).toEqual({});
    expect(run('data', { text: 'hola' }, file(9000)).payload).toEqual({ kind: 'text', text: 'hola' });
  });
});
