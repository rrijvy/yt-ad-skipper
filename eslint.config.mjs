import js from '@eslint/js';
import globals from 'globals';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default defineConfig(
  globalIgnores([
    'dist/**',
    'release/**',
    'dist-types/**',
    'node_modules/**',
    '.agents/**',
    '.claude/**',
    '.codex/**',
    '.cursor/**',
    '.hermes/**',
  ]),
  {
    files: ['**/*.ts'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
    ],
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: [
            '*.ts',
            'tests/build/*.ts',
            'tests/core/*.test.ts',
            'tests/content/selectors/*.test.ts',
          ],
        },
        tsconfigRootDir: import.meta.dirname,
      },
      globals: { ...globals.browser, ...globals.webextensions },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unsafe-assignment': 'error',
      '@typescript-eslint/no-unsafe-member-access': 'error',
      '@typescript-eslint/no-unsafe-call': 'error',
      '@typescript-eslint/no-unsafe-return': 'error',
    },
  },
  {
    // ENG-03 fast-feedback layer: tsconfig.core.json (Plan 02-01) is the
    // primary, compiler-level purity mechanism for src/core/**. This block
    // is a second, independent ESLint-level layer over the same boundary.
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'chrome', message: 'ENG-03: src/core/** must stay pure — no chrome.* references.' },
        { name: 'document', message: 'ENG-03: src/core/** must stay pure — no DOM access.' },
        { name: 'window', message: 'ENG-03: src/core/** must stay pure — no DOM access.' },
        { name: 'navigator', message: 'ENG-03: src/core/** must stay pure — no DOM/host access.' },
        { name: 'localStorage', message: 'ENG-03: src/core/** must stay pure — no storage access.' },
        { name: 'fetch', message: 'ENG-03: src/core/** must stay pure — no network access.' },
        { name: 'XMLHttpRequest', message: 'ENG-03: src/core/** must stay pure — no network access.' },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['**/content/**'], message: 'ENG-03: src/core/** may not import DOM-facing content code.' },
            { group: ['**/background/**'], message: 'ENG-03: src/core/** may not import the background service worker.' },
            { group: ['**/popup/**'], message: 'ENG-03: src/core/** may not import popup UI code.' },
            { group: ['**/mainworld/**'], message: 'ENG-03: src/core/** may not import MAIN-world page code.' },
          ],
        },
      ],
    },
  },
  {
    // ENG-05 selector-centralization boundary: every YouTube selector-shaped
    // string literal must live in src/content/selectors/registry.ts.
    //
    // LIVING PATTERN, NOT A ONE-TIME ARTIFACT: this regex is a snapshot of
    // today's known YouTube selector shapes (.ytp-, ytd- custom elements,
    // #movie_player, ad-showing/ad-interrupting). Phase 3+ introduces new
    // selector families (enforcement dialog, companion slot, product shelf)
    // that must extend this same regex, or this boundary silently stops
    // catching new violations. Record any extension as a project decision
    // in STATE.md.
    files: ['**/*.ts'],
    ignores: ['src/content/selectors/registry.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'Literal[value=/^(\\.ytp-|ytd-[a-z-]+|#movie_player|\\.?ad-showing|\\.?ad-interrupting)/]',
          message: 'ENG-05: YouTube selector strings must live in src/content/selectors/registry.ts.',
        },
      ],
    },
  },
  {
    // ENG-05/ENG-06: resolve() is the only function permitted to query the
    // DOM for a registry selector.
    files: ['**/*.ts'],
    ignores: ['src/content/selectors/resolve.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'document',
          property: 'querySelector',
          message: 'ENG-05/ENG-06: use resolve() from src/content/selectors/resolve.ts instead of document.querySelector.',
        },
        {
          object: 'document',
          property: 'querySelectorAll',
          message: 'ENG-05/ENG-06: use resolve() from src/content/selectors/resolve.ts instead of document.querySelectorAll.',
        },
        {
          object: 'document',
          property: 'getElementById',
          message: 'ENG-05/ENG-06: use resolve() from src/content/selectors/resolve.ts instead of document.getElementById.',
        },
      ],
    },
  },
  prettier,
);
