import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Electro LEGO',
        short_name: 'Electro LEGO',
        description: 'Proiectare tablouri electrice pe șină DIN',
        lang: 'ro',
        start_url: '.',
        display: 'standalone',
        background_color: '#f4f1ea',
        theme_color: '#1f3a5f',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
