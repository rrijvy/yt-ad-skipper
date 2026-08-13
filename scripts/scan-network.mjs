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
