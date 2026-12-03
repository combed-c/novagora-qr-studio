/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { brand } from './src/config/brand';

const escapeHtml = (s: string): string =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Inyecta en index.html el <title> y la meta description desde src/config/brand.ts:
 * sustituye los marcadores __BRAND_PRODUCT_NAME__ y __BRAND_DESCRIPTION__ (la nota vive
 * aquí y no en index.html para que no llegue a dist, QA-013).
 */
function brandHtml(): Plugin {
  return {
    name: 'brand-html',
    transformIndexHtml(html) {
      return html
        .replace(/__BRAND_PRODUCT_NAME__/g, escapeHtml(brand.productName))
        .replace(/__BRAND_DESCRIPTION__/g, escapeHtml(brand.description));
    },
  };
}

/**
 * Política de seguridad del navegador. `connect-src 'self'` bloquea las peticiones a otros servidores
 * (no los enlaces que abre el usuario), y sin 'unsafe-inline' ni 'unsafe-eval' no se ejecuta código inyectado. 'wasm-unsafe-eval'
 * solo permite compilar el lector zxing. GitHub Pages no admite cabeceras propias: va en un <meta>.
 */
const CSP = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self'",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "require-trusted-types-for 'script'",
  "trusted-types 'none'",
].join('; ');

/** Solo en el build: el servidor de desarrollo necesita scripts en línea y WebSocket. */
function csp(): Plugin {
  return {
    name: 'csp',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    ],
  };
}

// `base` lo ajusta el deployer al nombre del repo de GitHub Pages.
export default defineConfig({
  base: '/novagora-qr-studio/',
  plugins: [react(), brandHtml(), csp()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    testTimeout: 30000,
  },
});
