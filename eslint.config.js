/**
 * Lint rules. `npm run lint` must finish with 0 errors and 0 warnings; CI gates on it.
 *
 * Besides the usual TypeScript and React checks this enforces the module boundaries of docs/CONTRACTS.md §1
 * (rule `tidy/module-boundaries` below). Import cycles are checked separately: `npm run cycles`.
 */
import { dirname, relative, resolve, sep } from 'node:path';
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const SRC = resolve(import.meta.dirname, 'src');
/** The files of src/core that put the modules together. Nothing else in core may know a feature module. */
const COMPOSITION = ['App.tsx', 'main.tsx', 'integration.ts', 'test-hooks.ts'].map((f) => resolve(SRC, 'core', f));
const isTest = (file) => /\.test\.tsx?$/.test(file);

const moduleBoundaries = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      deep: 'Import "{{module}}" only through its index (docs/CONTRACTS.md §1): this reaches into {{path}}.',
      core: 'src/core must not import the feature module "{{module}}". Only {{allowed}} compose modules.',
      content: 'src/content is plain data and may import only src/core, not "{{module}}".'
    }
  },
  create(context) {
    const file = context.filename;
    const [from, ...rest] = relative(SRC, file).split(sep);
    if (from === '..' || rest.length === 0) return {};
    const check = (source) => {
      if (!source || typeof source.value !== 'string' || !source.value.startsWith('.')) return;
      const target = relative(SRC, resolve(dirname(file), source.value));
      const [module, ...inside] = target.split(sep);
      if (module === '..' || module === from || module === 'core') return;
      // Tests may reach for another module's seams (random source, fixtures); shipped code may not.
      if (isTest(file)) return;
      if (from === 'core' && !COMPOSITION.includes(file)) {
        context.report({ node: source, messageId: 'core', data: { module, allowed: COMPOSITION.map((f) => relative(SRC, f)).join(', ') } });
      } else if (from === 'content') {
        context.report({ node: source, messageId: 'content', data: { module } });
      } else if (inside.length > 0 && !/^index(\.tsx?)?$/.test(inside.join('/'))) {
        context.report({ node: source, messageId: 'deep', data: { module, path: `src/${target.split(sep).join('/')}` } });
      }
    };
    return {
      ImportDeclaration: (n) => check(n.source),
      ExportNamedDeclaration: (n) => check(n.source),
      ExportAllDeclaration: (n) => check(n.source),
      ImportExpression: (n) => check(n.source)
    };
  }
};

/**
 * Known violations, by file, so that CI can gate on everything else. Only ever remove lines: a file that has been
 * fixed leaves this list, and new code never joins it.
 */
const BASELINE = [
  {
    // `useMemo(() => readsTheStores(id), [id, coins, claimed])`: the extra dependencies are there on purpose, as "look
    // again when these change". Clearer: pass the values in, or select the result from the store.
    rule: 'react-hooks/exhaustive-deps',
    files: [
      'src/progression/PlacedDecor.tsx',
      'src/progression/ShopPanel.tsx',
      'src/seasons/scene/SeasonsScene.tsx',
      'src/seasons/ui/CalendarTab.tsx',
      'src/villagers/Villagers.tsx'
    ]
  },
  {
    // A starting value that every path overwrites. Harmless; drop the initializer.
    rule: 'no-useless-assignment',
    files: ['src/juice/celebration/CelebrationOverlay.tsx', 'src/juice/fx/confetti.ts', 'src/progression/store.ts']
  },
  {
    // Deep imports of src/content/items. Export what is needed from src/content/index.ts, import that, and delete this.
    rule: 'tidy/module-boundaries',
    files: [
      'src/avatar/rig.ts',
      'src/avatar/wear.ts',
      'src/progression/browse.tsx',
      'src/progression/home.ts',
      'src/progression/mount.ts',
      'src/progression/sets.ts',
      'src/progression/store.ts'
    ]
  }
];

export default tseslint.config(
  { ignores: ['dist', 'dev-dist', 'node_modules', 'playwright-report', 'test-results', 'perf-results', '.vercel'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      // CONTRACTS §1 rule 8. `error` and `warn` are for real trouble.
      'no-console': ['error', { allow: ['warn', 'error'] }],
      // TypeScript already reports both, with better knowledge of types.
      'no-undef': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }]
    }
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks, tidy: { rules: { 'module-boundaries': moduleBoundaries } } },
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      // The two classic rules. The plugin's React Compiler rules are left out: the compiler is not used here, and
      // they reject the mutable per-frame refs that CONTRACTS §1 rule 4 asks for.
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      // A promise where nothing waits for it: `if (promise)`, an async function as a plain callback. (JSX event
      // handlers are left alone: `onClick={async () => …}` is fine, React ignores the return value.)
      '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: { attributes: false } }],
      '@typescript-eslint/await-thenable': 'error',
      // A new member of a union (a panel, an event, an item slot) must be handled wherever the union is switched on.
      '@typescript-eslint/switch-exhaustiveness-check': ['error', { considerDefaultExhaustiveForUnions: true }],
      '@typescript-eslint/only-throw-error': 'error',
      '@typescript-eslint/no-for-in-array': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'tidy/module-boundaries': 'error'
    }
  },
  {
    files: ['scripts/**', '*.config.{js,ts}', 'e2e/**', 'src/juice/audio/measure/*.mjs'],
    languageOptions: { globals: { ...globals.node } },
    rules: { 'no-console': 'off' }
  },
  {
    // Playwright: a forgotten await is the classic flaky test.
    files: ['e2e/**/*.ts'],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/await-thenable': 'error',
      // Playwright's fixture function is called `use`, and fixtures without dependencies take `{}`.
      'no-empty-pattern': 'off'
    }
  },
  ...BASELINE.map(({ rule, files }) => ({ files, rules: { [rule]: 'off' } }))
);
