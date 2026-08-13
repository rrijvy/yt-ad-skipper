import { defineManifest } from '@crxjs/vite-plugin';
import pkg from '../package.json';
import { DEV_PUBLIC_KEY } from './dev-key';

export default defineManifest(async (env) => {
  if (env.mode !== 'unpacked' && env.mode !== 'store') {
    throw new Error(`manifest.config.ts: env.mode must be 'unpacked' or 'store', received '${env.mode}'`);
  }
  return {
    manifest_version: 3,
    name: 'YT Ad Skipper',
    version: pkg.version,
    minimum_chrome_version: '111',
    permissions: ['storage', 'declarativeNetRequest'],
    host_permissions: ['*://*.youtube.com/*'],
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
    action: { default_popup: 'src/popup/index.html' },
    ...(env.mode === 'unpacked' ? { key: DEV_PUBLIC_KEY } : {}),
  };
});
