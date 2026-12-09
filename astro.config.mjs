import preact from '@astrojs/preact';
import { defineConfig } from 'astro/config';
import { studioLocalApiPlugin } from './src/studio/local-api-plugin';

export default defineConfig({
  site: process.env.SITE_URL || 'https://abu-dojana.github.io',
  output: 'static',
  trailingSlash: 'always',
  integrations: [preact()],
  vite: {
    plugins: [studioLocalApiPlugin()],
    server: { fs: { strict: true } },
  },
});
