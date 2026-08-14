import { defineManifest } from '@crxjs/vite-plugin';
import pkg from '../package.json';
import { DEV_PUBLIC_KEY } from './dev-key';

export default defineManifest((env) => {
  if (env.mode !== 'unpacked' && env.mode !== 'store') {
    throw new Error(`manifest.config.ts: env.mode must be 'unpacked' or 'store', received '${env.mode}'`);
  }
  return {
    manifest_version: 3,
    name: 'YT Ad Skipper',
    version: pkg.version,
    description: "Automatically skips in-stream video ads on YouTube's watch page.",
    minimum_chrome_version: '111',
    permissions: ['storage', 'declarativeNetRequest'],
    host_permissions: ['*://*.youtube.com/*'],
    icons: {
      '16': 'icons/icon16.png',
      '48': 'icons/icon48.png',
      '128': 'icons/icon128.png',
    },
    background: { service_worker: 'src/background/index.ts', type: 'module' },
    content_scripts: [
      {
        matches: ['*://www.youtube.com/watch*'],
        js: ['src/content/index.ts'],
        run_at: 'document_start',
        all_frames: false,
      },
      {
        matches: ['*://www.youtube.com/watch*'],
        js: ['src/mainworld/interceptor.iife.ts'],
        run_at: 'document_start',
        world: 'MAIN',
      },
    ],
    action: {
      default_popup: 'src/popup/index.html',
      default_icon: {
        '16': 'icons/icon16.png',
        '48': 'icons/icon48.png',
        '128': 'icons/icon128.png',
      },
    },
    ...(env.mode === 'unpacked' ? { key: DEV_PUBLIC_KEY } : {}),
  };
});
