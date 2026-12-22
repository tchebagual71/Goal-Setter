/** The readable table of a performance run (perf-results/perf.md, also printed). */
import type { Verdict } from './budgets';

export function table(verdicts: Verdict[], run: { mode: string; load: string; timings: boolean }): string {
  const rows = verdicts.map((v) => {
    const change = v.baseline === null || v.baseline === 0 ? '' : `${v.value >= v.baseline ? '+' : ''}${Math.round(((v.value - v.baseline) / v.baseline) * 100)}%`;
    return [v.name, String(v.value), v.baseline === null ? '' : String(v.baseline), change, v.limit === null ? '' : String(v.limit), v.status === 'over' ? 'OVER' : v.status];
  });
  const head = ['metric', 'value', 'baseline', 'change', 'limit', ''];
  const width = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i]!.length)));
  const line = (cells: string[]) => `| ${cells.map((c, i) => (i === 0 ? c.padEnd(width[i]!) : c.padStart(width[i]!))).join(' | ')} |`;
  const over = verdicts.filter((v) => v.status === 'over').length;
  const known = verdicts.filter((v) => v.status === 'known');
  return [
    `# Tidy Isles performance run`,
    '',
    `Mode: ${run.mode}. ${verdicts.length} metrics, ${over} over budget, ${known.length} known and waived. Headless Chromium, Pixel 7 viewport, software WebGL (see docs/PERF.md for what that means).`,
    `Load average while measuring: ${run.load}. ${run.timings ? 'Timings are judged.' : 'Timings are listed, not judged (PERF_TIMINGS=1 on a quiet machine does).'}`,
    '',
    line(head),
    `| ${width.map((w, i) => (i === 0 ? '-'.repeat(w) : `${'-'.repeat(w - 1)}:`)).join(' | ')} |`,
    ...rows.map(line),
    '',
    ...known.map((v) => `- ${v.name}: ${v.why}`),
    ''
  ].join('\n');
}
