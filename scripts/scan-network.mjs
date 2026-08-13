import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const NETWORK_TOKENS = [/fetch\(/, /XMLHttpRequest/, /sendBeacon\(/, /new WebSocket\(/];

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

export function scanNetwork(distDir) {
  const errors = [];
  for (const file of walkJsFiles(distDir)) {
    const content = readFileSync(file, 'utf8');
    for (const pattern of NETWORK_TOKENS) {
      if (pattern.test(content)) {
        errors.push(`${file}: matched forbidden network token ${pattern}`);
      }
    }
  }
  return errors;
}

export function checkMainWorldIife(distDir, iifeFileNameHint = 'interceptor') {
  const errors = [];
  const candidates = walkJsFiles(distDir).filter((f) => f.includes(iifeFileNameHint));
  if (candidates.length === 0) {
    errors.push(`${distDir}: no emitted file matching '${iifeFileNameHint}' found`);
    return errors;
  }
  for (const file of candidates) {
    const content = readFileSync(file, 'utf8');
    if (/\bimport\s|\bexport\s*\{/.test(content)) {
      errors.push(`${file}: contains a cross-chunk module reference — not a standalone IIFE bundle`);
    }
  }
  return errors;
}

export function runGate() {
  const errors = [
    ...scanNetwork('dist/local'),
    ...scanNetwork('dist/store'),
    ...checkMainWorldIife('dist/local'),
    ...checkMainWorldIife('dist/store'),
  ];
  if (errors.length > 0) {
    console.error('scan-network FAILED:\n' + errors.map((e) => `  - ${e}`).join('\n'));
    process.exit(1);
  }
  console.log('scan-network OK');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  runGate();
}
