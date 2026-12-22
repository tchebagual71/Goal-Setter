/** Forget the partial results of an earlier run (perf.spec.ts collects into this file). */
import { rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

export default function start(): void {
  rmSync(join(resolve(process.env.PERF_OUT ?? join(import.meta.dirname, '..', '..', 'perf-results')), 'partial.json'), { force: true });
}
