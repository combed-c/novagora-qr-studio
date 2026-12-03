import { beforeAll, describe, expect, it } from 'vitest';
import type { CodeMatrix, RenderInput } from '../../../types';
import { syntheticPortrait } from '../../__tests__/helpers';
import { exportCode, getCodeSize } from '../index';
import { svgGradient } from '../paint';
import {
  diff,
  inputWith,
  pixels,
  qrMatrix,
  rasterSvg,
  readJsQR,
  flatten,
  rectMatrix,
  render,
  testLogo,
  useNapiCanvas,
} from './helpers';

beforeAll(useNapiCanvas);

const svgOf = async (m: CodeMatrix, input: RenderInput) => (await exportCode(m, input, 'svg', 1)).text();

describe('SVG = canvas', () => {
  const qr = qrMatrix('https://example.com/p');
  const purple = { kind: 'linear', from: '#5b1a8a', to: '#0b5d4a', angle: 30 } as const;
  const cream = { kind: 'radial', from: '#ffffff', to: '#f6e7c8' } as const;
  const portrait = syntheticPortrait;
  const cases: Array<[string, CodeMatrix, () => RenderInput]> = [
    ...(['square', 'rounded', 'circle', 'diamond', 'liquid', 'vertical', 'horizontal'] as const).map(
      (moduleShape): [string, CodeMatrix, () => RenderInput] => [
        moduleShape,
        qr,
        () => inputWith({ moduleShape, moduleSize: 85 }),
      ],
    ),
    ['ojos de color', qr, () =>
      inputWith({ eyeFrame: 'leaf', eyeCenter: 'diamond', eyeFrameColor: '#0b5d4a', eyeCenterColor: '#8a1c1c' })],
    ['degradados', qr, () => inputWith({ foreground: purple, background: cream, moduleShape: 'liquid' })],
    ['transparente', qr, () => inputWith({ transparent: true })],
    ['stamp', qr, () => inputWith({ background: cream }, { format: 'stamp' })],
    ['rectangular con stamp', rectMatrix(43, 17), () =>
      inputWith({ foreground: purple, moduleShape: 'horizontal' }, { format: 'stamp' })],
    ['logo', qr, () => inputWith({ logo: testLogo(1200, 800), logoSize: 22 })],
    ['imagen con velo', qr, () =>
      inputWith({}, { image: portrait(), subject: { ...inputWith().subject, protection: 90 } })],
    ['imagen, logo y stamp', qr, () =>
      inputWith({ moduleShape: 'circle', eyeFrame: 'circle', logo: testLogo() }, { image: portrait(), format: 'stamp' })],
  ];
  for (const [name, m, make] of cases) {
    it(name, async () => {
      const input = make();
      const { width, height } = getCodeSize(m, input, 1);
      const canvas = render(m, input, Math.max(width, height));
      const svg = await rasterSvg(await svgOf(m, input));
      // Coordenadas a centésimas de px y remuestreo de los PNG incrustados: se admite un 1 % de px
      // con más de 24/255 (bordes suavizados); un módulo de más o de menos ya sería un 0,07 %…
      const d = diff(canvas, svg, 24);
      expect(d.share).toBeLessThan(0.0005);
      // …y ningún píxel puede cambiar de claro a oscuro.
      expect(d.max).toBeLessThan(128);
      if (m === qr) expect(readJsQR(flatten(svg))).toBe('https://example.com/p');
    });
  }
});

describe('contenido del SVG', () => {
  const m = qrMatrix('WIFI:T:WPA;S:casa;P:secreta;;');

  it('sin scripts ni referencias externas, y sin el contenido del código', async () => {
    const svg = await svgOf(
      { ...m, variant: '<b>"x" & \u0001</b>' },
      inputWith({ logo: testLogo(), foreground: { kind: 'radial', from: '#000000', to: '#330000' } }, {
        image: syntheticPortrait(),
        format: 'stamp',
      }),
    );
    expect(svg).toContain('<title>Código &lt;b&gt;&quot;x&quot; &amp; &lt;/b&gt;</title>');
    expect(svg).not.toMatch(/<script|<foreignObject|\son\w+=|@import/i);
    expect(svg).not.toContain('secreta');
    for (const [, href] of svg.matchAll(/href="([^"]{0,30})/g)) expect(href).toMatch(/^data:image\/png;base64,/);
    expect([...svg.matchAll(/https?:[^"]*/g)].map((x) => x[0])).toEqual(['http://www.w3.org/2000/svg']);
    expect(svg.match(/<image /g)).toHaveLength(2);
    expect(svg).toContain('<mask ');
  });

  it('agrupa: un QR liso son dos path, y dos SVG distintos no comparten ids', async () => {
    expect((await svgOf(m, inputWith({ moduleShape: 'circle' }))).match(/<path /g)).toHaveLength(2);
    const id = async (to: string) =>
      /Gradient id="([^"]+)"/.exec(
        await svgOf(m, inputWith({ foreground: { kind: 'linear', from: '#000000', to, angle: 0 } })),
      )?.[1];
    expect(await id('#330000')).not.toBe(await id('#003300'));
  });

  it('logo con transparencia: se ve el fondo', async () => {
    const input = inputWith({ transparent: true });
    const raster = await rasterSvg(await svgOf(m, input));
    expect(pixels(raster)[3]).toBe(0);
  });
});

it('un color de degradado no puede inyectar marcado', () => {
  const evil = '"/><script>alert(1)</script>';
  const box = { x: 0, y: 0, width: 10, height: 10 };
  expect(svgGradient({ kind: 'linear', from: evil, to: evil, angle: 0 }, box, 'g')).not.toContain('script');
});
