// ESLint Flat Config (ESLint 10).
// Conservative starter ruleset for HHAuto: TypeScript + Tampermonkey + jQuery
// globals via the `globals` package. Errors are kept narrow on purpose so the
// first lint run stays reviewable. Tighten incrementally once the baseline is
// clean.

import tsParser from '@typescript-eslint/parser';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import globals from 'globals';

const tampermonkeyGlobals = {
  unsafeWindow: 'readonly',
  GM: 'readonly',
  GM_getValue: 'readonly',
  GM_setValue: 'readonly',
  GM_deleteValue: 'readonly',
  GM_listValues: 'readonly',
  GM_xmlhttpRequest: 'readonly',
  GM_addStyle: 'readonly',
  GM_info: 'readonly',
  GM_setClipboard: 'readonly',
  GM_registerMenuCommand: 'readonly',
  GM_unregisterMenuCommand: 'readonly',
  JQuery: 'readonly',
};

// Game-side globals injected by the Hentai Heroes / Comix Harem page into
// the window scope (not declared by us). Read-only from the userscript's
// perspective. Add new ones here when a `no-undef` error surfaces for a
// genuine game global rather than a typo.
const gameGlobals = {
  love_raids: 'readonly',
};

export default [
  {
    ignores: [
      'build/**',
      'coverage/**',
      'node_modules/**',
      'HHAuto.user.js',
      '*.bak_*',
      'docs/reference/**',
      'bonus-scripts/**',
    ],
  },
  {
    files: ['src/**/*.ts', 'spec/**/*.ts'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 2022,
        sourceType: 'module',
      },
      globals: {
        ...globals.browser,
        ...globals.es2022,
        ...globals.jquery,
        ...tampermonkeyGlobals,
        ...gameGlobals,
      },
    },
    plugins: {
      '@typescript-eslint': tsPlugin,
    },
    rules: {
      // Start conservative. Error on real bugs, warn on style issues.
      'no-unused-vars': 'off',
      // WART-001: surface every explicit `any` as a warning so the count can
      // only ratchet down (see lint:ci --max-warnings). New code should use
      // concrete types or `unknown`; do not silence with eslint-disable.
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': ['warn', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_',
      }],
      'no-undef': 'error',
      // The TypeScript version of the rule: the core one takes the overloads
      // of a function for a second declaration.
      '@typescript-eslint/no-redeclare': 'error',
      'no-dupe-keys': 'error',
      'no-dupe-args': 'error',
      'no-unreachable': 'error',
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-cond-assign': 'error',
      'no-constant-condition': 'warn',
      'no-fallthrough': 'error',
      'no-self-assign': 'error',
      'no-self-compare': 'warn',
      'eqeqeq': ['warn', 'smart'],
      'prefer-const': 'warn',
      'no-var': 'off', // Codebase uses `var` heavily; flag later if desired.
      // Forbid barrel index.ts imports (re-introducing barrels).
      // ADR-001 dropped index.ts barrels in favor of direct file imports
      // to eliminate the circular-dependency epidemic. Adding a new
      // barrel must be a deliberate, reviewed change.
      // Pattern matches paths ending in '/index' explicitly. Folder-only
      // imports like '../Helper' would also resolve to a barrel via Node
      // module resolution; those are caught by `no-restricted-imports`
      // patterns that target the exact folder names used as barrels in
      // the past.
      // Forbid direct `location.reload()` and `location.href = ...`
      // assignments outside the page navigation service.
      // ADR-001-style guard: the navigation service exposes
      // safeReload() / safeNavigateHref() / gotoPage() which honor a
      // navigation mutex and a waitForAjaxIdle barrier (issue #1598
      // race protection). Direct location mutations bypass both and
      // re-introduce the race we already eliminated. The override
      // below re-allows the calls inside the service itself.
      'no-restricted-syntax': ['error',
        {
          selector: "CallExpression[callee.object.name='location'][callee.property.name='reload']",
          message: 'Direct location.reload() outside PageNavigationService is forbidden. Use safeReload() from "../Service/PageNavigationService" instead (issue #1598 race protection).',
        },
        {
          selector: "AssignmentExpression[left.object.name='location'][left.property.name='href']",
          message: 'Direct location.href = ... outside PageNavigationService is forbidden. Use safeNavigateHref() from "../Service/PageNavigationService" instead (issue #1598 race protection).',
        },
      ],
      'no-restricted-imports': ['error', {
        patterns: [
          {
            group: ['*/index'],
            message: 'Direct index.ts imports are forbidden (ADR-001). Import the file that declares the symbol instead.',
          },
        ],
        paths: [
          { name: '../Helper', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: '../Module', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: '../Service', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: '../Utils', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: '../model', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: '../config', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: '../i18n', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: '../Events', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: '../harem', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: '../KK', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: '../game', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: './Helper', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: './Module', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: './Service', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          // './Utils' deliberately not restricted: src/Utils/Utils.ts is a real file, sibling
          // imports from src/Utils/HHPopup.ts and src/Utils/LogUtils.ts use './Utils' to refer
          // to that file. The barrel was at src/Utils/index.ts, deleted in this PR.
          { name: './model', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: './config', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: './i18n', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: './Events', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: './harem', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: './KK', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
          { name: './game', message: 'Barrel imports are forbidden (ADR-001). Import the declaring file directly.' },
        ],
      }],
    },
  },
  {
    // Override: PageNavigationService is the canonical place that
    // calls location.reload() and assigns location.href. The
    // no-restricted-syntax guard above must not apply here.
    files: ['src/Service/PageNavigationService.ts'],
    rules: {
      'no-restricted-syntax': 'off',
    },
  },
  {
    // Spec files execute under ts-jest in Node's CommonJS runtime, so the
    // Node globals (__dirname, require, process, ...) genuinely exist there.
    files: ['spec/**/*.ts'],
    languageOptions: {
      globals: {
        ...globals.jest,
        ...globals.node,
      },
    },
  },
];