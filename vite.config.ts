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

// `base` lo ajusta el deployer al nombre del repo de GitHub Pages.
export default defineConfig({
  base: '/novagora-qr-studio/',
  plugins: [react(), brandHtml()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    testTimeout: 30000,
  },
});
