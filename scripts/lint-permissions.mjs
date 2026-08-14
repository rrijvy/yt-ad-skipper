import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PERMISSION_TO_NAMESPACE = {
  storage: 'chrome.storage',
  declarativeNetRequest: 'chrome.declarativeNetRequest',
};

/**
 * Namespaces every Chrome extension may call with no manifest permission
 * declaration at all -- per
 * developer.chrome.com/docs/extensions/reference/permissions-list,
 * `chrome.runtime` (extension id/lifecycle/context-liveness) is not
 * permission-gated. A bundle calling it is never a permissions-review
 * liability, so it is exempt from the "used but undeclared" check below
 * (distinct from a namespace like `chrome.tabs`, which genuinely does need
 * a manifest permission this project simply hasn't mapped yet).
 */
const ALWAYS_AVAILABLE_NAMESPACES = new Set(['chrome.runtime']);

function walkJsFiles(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) out.push(...walkJsFiles(full));
    else if (entry.endsWith('.js')) out.push(full);
  }
  return out;
}

export function lintPermissions(distDir, manifestPermissions) {
  const errors = [];
  const warnings = [];
  const usedNamespaces = new Set();
  const namespacePattern = /chrome\.([a-zA-Z][a-zA-Z0-9]*)\./g;

  for (const file of walkJsFiles(distDir)) {
    const content = readFileSync(file, 'utf8');
    let m;
    while ((m = namespacePattern.exec(content))) {
      usedNamespaces.add(`chrome.${m[1]}`);
    }
  }

  const declaredNamespaces = new Set(
    manifestPermissions.filter((p) => p in PERMISSION_TO_NAMESPACE).map((p) => PERMISSION_TO_NAMESPACE[p]),
  );

  for (const used of usedNamespaces) {
    if (ALWAYS_AVAILABLE_NAMESPACES.has(used)) continue;
    if (!declaredNamespaces.has(used)) {
      errors.push(`${distDir}: bundle calls '${used}' but no manifest permission declares it`);
    }
  }

  for (const declared of declaredNamespaces) {
    if (!usedNamespaces.has(declared)) {
      warnings.push(`${distDir}: permission for '${declared}' declared but no call site found yet`);
    }
  }

  return { errors, warnings };
}

export function runGate() {
  const localManifest = JSON.parse(readFileSync('dist/local/manifest.json', 'utf8'));
  const storeManifest = JSON.parse(readFileSync('dist/store/manifest.json', 'utf8'));
  const local = lintPermissions('dist/local', localManifest.permissions ?? []);
  const store = lintPermissions('dist/store', storeManifest.permissions ?? []);
  const errors = [...local.errors, ...store.errors];
  const warnings = [...local.warnings, ...store.warnings];
  if (warnings.length > 0) console.warn('lint-permissions warnings:\n' + warnings.map((w) => `  - ${w}`).join('\n'));
  if (errors.length > 0) {
    console.error('lint-permissions FAILED:\n' + errors.map((e) => `  - ${e}`).join('\n'));
    process.exit(1);
  }
  console.log('lint-permissions OK');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  runGate();
}
