import { defineConfig } from 'vite';
import { crx } from '@crxjs/vite-plugin';
import zip from 'vite-plugin-zip-pack';
import manifest from './src/manifest.config';
import pkg from './package.json';

export default defineConfig(({ mode }) => ({
  plugins: [
    crx({ manifest }),
    ...(mode === 'store'
      ? [zip({ outDir: 'release', outFileName: `yt-ad-skipper-${pkg.version}.zip` })]
      : []),
  ],
  build: {
    sourcemap: mode !== 'store',
  },
  server: {
    cors: { origin: [/chrome-extension:\/\//] },
  },
}));
