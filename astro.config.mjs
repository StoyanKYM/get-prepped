// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { AstroPWAIntegration } from '@vite-pwa/astro';
import { SITE, siteOrigin, siteBase } from './src/config/site.ts';

// https://docs.astro.build/en/reference/configuration-reference/
export default defineConfig({
  output: 'static',
  site: siteOrigin(),
  base: siteBase(),
  trailingSlash: 'ignore',
  // The dev toolbar is noise in e2e runs (and breaks under Playwright's fake clock).
  devToolbar: { enabled: !process.env.E2E },
  integrations: [
    react(),
    // review pages are personal (localStorage) and noindex: keep them out of the sitemap
    sitemap({ filter: (page) => !page.includes('/review/') }),
    // PWA (spec phase 3): precache the study pages, question data and fonts for offline use.
    AstroPWAIntegration({
      // 'prompt' without a prompt UI: a new version activates on the next visit, so an
      // update never reloads the page in the middle of a timed exam.
      registerType: 'prompt',
      injectRegister: false, // registered from BaseLayout via virtual:pwa-register
      manifest: {
        name: SITE.name,
        short_name: SITE.name,
        description: SITE.description,
        lang: SITE.defaultLocale,
        display: 'standalone',
        theme_color: '#ffffff',
        background_color: '#ffffff',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      generateSW: {
        globPatterns: ['**/*.{html,js,css,json,svg,woff2,webp}'],
        globIgnores: ['og/**'],
        // practice links like ?wrong=1 or ?domain=… must still hit the cached page
        ignoreURLParametersMatching: [/^utm_/, /^wrong$/, /^domain$/, /^debug$/],
        navigateFallback: null,
      },
      // Serve /exam/practice/ from the precached /exam/practice/index.html.
      experimental: { directoryAndTrailingSlashHandler: true },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
