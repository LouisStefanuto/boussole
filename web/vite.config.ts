import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      // The font must be available offline, without the unused alphabets.
      workbox: { globPatterns: ['**/*.{js,css,html}', '**/*-latin*.woff2', 'assets/logo-*.svg'] },
      manifest: {
        name: 'Boussole',
        short_name: 'Boussole',
        description: 'Course d’orientation entre amis',
        lang: 'fr',
        // The id keeps the identity of the apps already installed at `/`.
        id: '/',
        start_url: '/#/play',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#14532d',
        background_color: '#f7f9f7',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { include: ['test/**/*.test.ts'] },
});
