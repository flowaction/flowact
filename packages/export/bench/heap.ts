// Memory of parseCsv and readXlsx on generated files, each read in a fresh process so one read cannot inflate the next.
//   node packages/export/bench/heap.ts [rows=100000] [cols=20] [pad=0]
// Every fourth column is a unique text cell, `pad` characters longer than its row and column numbers.
// Peak is the growth of the process's max RSS over the RSS just before the read. Retained is the heap the
// result holds after a full GC. A read refused by a default cap prints the error code instead.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ImportError, parseCsv, readXlsx, toCsv, toXlsx, type Row } from '@flowact/export';

const MB = 2 ** 20;

async function measure(kind: string, path: string): Promise<void> {
  const gc = (globalThis as { gc?: () => void }).gc!;
  const input = kind === 'csv' ? readFileSync(path, 'utf8') : new Uint8Array(readFileSync(path));
  gc();
  const heap0 = process.memoryUsage().heapUsed;
  const rss0 = process.memoryUsage().rss;
  const start = performance.now();
  let result: unknown;
  try {
    result = typeof input === 'string' ? parseCsv(input) : await readXlsx(input);
  } catch (error) {
    if (!(error instanceof ImportError)) throw error;
    console.log(JSON.stringify({ refused: error.code, message: error.message, ms: performance.now() - start }));
    return;
  }
  const ms = performance.now() - start;
  const peak = process.resourceUsage().maxRSS * 1024 - rss0;
  gc();
  const retained = process.memoryUsage().heapUsed - heap0;
  console.log(JSON.stringify({ ms, peak, retained, kept: result !== undefined }));
}

async function main(): Promise<void> {
  const [rows = 100_000, cols = 20, pad = 0] = process.argv.slice(2).map(Number);
  const dir = mkdtempSync(join(tmpdir(), 'fs-export-heap-'));
  try {
    const padding = 'x'.repeat(pad);
    const data: Row[] = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (_, c) => (c % 4 === 0 ? `item ${r}.${c}${padding}` : c % 4 === 1 ? ((r * 31 + c) % 997) * 1001.5 : c % 4 === 2 ? { y: 2020, m: 1 + (r % 12), d: 1 + (c % 28) } : r % 2 === 0)),
    );
    const files = { csv: join(dir, 'in.csv'), xlsx: join(dir, 'in.xlsx') };
    writeFileSync(files.csv, toCsv(data));
    writeFileSync(files.xlsx, await toXlsx({ sheets: [{ name: 'S', rows: data }] }));
    for (const [kind, path] of Object.entries(files)) {
      const run = spawnSync(process.execPath, ['--expose-gc', import.meta.filename, '--child', kind, path], { encoding: 'utf8' });
      if (run.status !== 0) throw new Error(run.stderr);
      const r = JSON.parse(run.stdout) as { ms: number; peak?: number; retained?: number; refused?: string; message?: string };
      const size = `${(readFileSync(path).length / MB).toFixed(1)} MiB`;
      console.log(
        r.refused
          ? `${kind} ${rows} x ${cols} (${size}): refused ${r.refused} in ${r.ms.toFixed(0)} ms: ${r.message}`
          : `${kind} ${rows} x ${cols} (${size}): ${r.ms.toFixed(0)} ms, peak RSS +${(r.peak! / MB).toFixed(0)} MiB, retained heap ${(r.retained! / MB).toFixed(0)} MiB`,
      );
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[2] === '--child') await measure(process.argv[3]!, process.argv[4]!);
else await main();
