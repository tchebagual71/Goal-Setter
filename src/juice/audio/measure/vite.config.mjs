// Builds the measurement page. MEASURE_OUT must point at a private directory outside the repo.
import path from 'node:path';
import { defineConfig } from 'vite';

const out = process.env.MEASURE_OUT;
if (!out) throw new Error('Set MEASURE_OUT to a private output directory.');

export default defineConfig({
  root: import.meta.dirname,
  base: './',
  logLevel: 'warn',
  build: { outDir: path.resolve(out), emptyOutDir: true, target: 'es2022', minify: false }
});
