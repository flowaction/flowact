// How long the import example takes for 50,000 rows of 8 columns, as CSV and as XLSX, and the longest task that holds the
// page: node bench/import-file.mjs <folder of a demo build>. Each number is the median of 7 new pages. "read" goes from
// the chosen file to the matched columns, "check" from the press of Check the rows to the rows on screen, in ms.
import { launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { toXlsx, toCsv } from '@flowact/export';
import { loadavg, cpus } from 'node:os';
const rows = Array.from({ length: 50_000 }, (_, i) => [`A-${i}`, `Customer ${i % 400}`, { y: 2026, m: 1 + (i % 12), d: 13 + (i % 15) }, i % 500 ? i + 0.5 : 'none', 'open', i % 2 === 0, `Remark ${i}`, `c${i}@example.com`]);
const t = [['Order','Customer','Due','Total','Status','Paid','Remark','Mail'], ...rows];
const files = { csv: Buffer.from(toCsv(t)), xlsx: Buffer.from(await toXlsx({ sheets: [{ name: 's', rows: t }] })) };
const server = await serve(process.argv[2]); const b = await launch();
console.log(b.version(), cpus()[0].model, loadavg().map(x=>x.toFixed(1)).join(' '));
for (const [ext, buffer] of Object.entries(files)) { const all = [];
  for (let i = 0; i < 7; i++) {
    const p = await b.newPage(); await p.goto(`http://127.0.0.1:${server.address().port}/ui-import-react.html`);
    await p.waitForFunction(() => window.flow);
    await p.evaluate(() => { window.tasks = []; new PerformanceObserver((l) => window.tasks.push(...l.getEntries().map((e) => [e.startTime, e.duration]))).observe({ type: 'longtask' });
      window.marks = {}; window.flow.subscribe(() => { const s = window.flow.state; const k = s.step + (s.busy ? '*' : ''); window.marks[k] ??= performance.now(); }); });
    await p.locator('input[type=file]').setInputFiles({ name: `f.${ext}`, mimeType: 'text/csv', buffer });
    await p.waitForFunction(() => window.marks.columns); await p.waitForTimeout(200);
    await p.evaluate(() => void window.flow.check()); await p.waitForFunction(() => window.marks.rows); await p.waitForTimeout(300);
    await p.evaluate(() => { const t = performance.now(); window.flow.save(); window.saveMs = performance.now() - t; });
    all.push(await p.evaluate(() => { const m = window.marks; const long = (a, z) => Math.max(0, ...window.tasks.filter(([s]) => s >= a - 5 && s < z).map(([, d]) => d));
      return [m.columns - m['file*'], long(m['file*'], m.columns + 150), m.rows - m['columns*'], long(m['columns*'], m.rows + 250), window.saveMs]; }));
    await p.close();
  }
  const med = all[0].map((_, c) => all.map((r) => r[c]).sort((x, y) => x - y)[3]);
  console.log(ext, buffer.length, 'read, longest, check, longest, save:', med.map(Math.round).join(' '));
}
await b.close(); server.close();
