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
    // The popup is a single HTML entry with no other chunks to preload, and
    // the extension targets Chrome 111+ (native modulepreload support since
    // Chrome 66) — the polyfill's `fetch(` call would otherwise be flagged
    // by scripts/scan-network.mjs as outbound network capability that the
    // extension never actually needs.
    modulePreload: false,
  },
  server: {
    cors: { origin: [/chrome-extension:\/\//] },
  },
}));
