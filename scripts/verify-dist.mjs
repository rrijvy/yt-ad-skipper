import { readFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const EXPECTED_PERMISSIONS = ['storage', 'declarativeNetRequest'];
export const EXPECTED_HOST_PERMISSIONS = ['*://*.youtube.com/*'];
export const EXPECTED_DESCRIPTION = "Automatically skips in-stream video ads on YouTube's watch page.";

export function verify(distDir, { expectKey }) {
  const manifestPath = join(distDir, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const errors = [];

  const hasKey = 'key' in manifest;
  if (expectKey && !hasKey) errors.push(`${distDir}: expected 'key' field, none found`);
  if (!expectKey && hasKey) errors.push(`${distDir}: 'key' field present in store build — CWS rejects this on first upload`);

  const perms = [...(manifest.permissions ?? [])].sort();
  const wantPerms = [...EXPECTED_PERMISSIONS].sort();
  if (JSON.stringify(perms) !== JSON.stringify(wantPerms)) {
    errors.push(`${distDir}: permissions ${JSON.stringify(perms)} !== expected ${JSON.stringify(wantPerms)}`);
  }

  const hostPerms = [...(manifest.host_permissions ?? [])].sort();
  const wantHostPerms = [...EXPECTED_HOST_PERMISSIONS].sort();
  if (JSON.stringify(hostPerms) !== JSON.stringify(wantHostPerms)) {
    errors.push(`${distDir}: host_permissions ${JSON.stringify(hostPerms)} !== expected ${JSON.stringify(wantHostPerms)}`);
  }

  if (manifest.description !== EXPECTED_DESCRIPTION) {
    errors.push(`${distDir}: description "${manifest.description}" !== expected "${EXPECTED_DESCRIPTION}"`);
  }

  const ruleResources = manifest.declarative_net_request?.rule_resources ?? [];
  for (const rule of ruleResources) {
    const rulePath = join(distDir, rule.path);
    if (!existsSync(rulePath)) errors.push(`${distDir}: rule_resources path '${rule.path}' does not exist in build output`);
  }

  const iconPaths = Object.values(manifest.icons ?? {});
  if (iconPaths.length === 0) {
    errors.push(`${distDir}: manifest.icons is missing or empty`);
  }
  for (const iconPath of iconPaths) {
    if (!existsSync(join(distDir, iconPath))) {
      errors.push(`${distDir}: icon path '${iconPath}' does not exist in build output`);
    }
  }

  return errors;
}

export function runGate() {
  const errors = [...verify('dist/local', { expectKey: true }), ...verify('dist/store', { expectKey: false })];
  if (errors.length > 0) {
    if (existsSync('release')) {
      for (const f of readdirSync('release')) {
        if (f.endsWith('.zip')) rmSync(join('release', f));
      }
    }
    console.error('verify-dist FAILED:\n' + errors.map((e) => `  - ${e}`).join('\n'));
    process.exit(1);
  }
  console.log('verify-dist OK');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  runGate();
}
