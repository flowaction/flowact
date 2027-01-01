// A workbook that uses only what version 1.1 had gives the same bytes as 1.1 gave. The hashes were taken from the writer
// of 1.1.0. Stored, not deflated: the packed bytes follow the zlib of the machine.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { toXlsx, type Sheet } from '@flowact/export';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const full: Sheet = {
  name: 'Report',
  columns: [{ width: 24 }, { format: 'decimal' }, { width: 9, format: 'percent' }],
  freeze: { rows: 1, cols: 1 },
  merges: [{ row: 0, col: 0, rows: 1, cols: 2 }],
  rows: [
    [{ value: 'Name', style: { bold: true } }, null, { value: 'Ratio', style: { bold: true, fill: '#eeeeee', color: '#0000ff' } }],
    { cells: ['Group', 3, 0.5], level: 0, collapsed: true },
    { cells: ['=1+1', 1.25, 0.1, { y: 2026, m: 11, d: 5 }, true, NaN], level: 1 },
    { cells: ['two\nlines', { value: 1.5, style: { format: 'duration' } }, null, { value: 46000.5, style: { format: 'datetime', color: '#ff0000' } }], level: 1 },
    [{ value: null, note: { text: 'note', author: 'A' } }, '+49 30', '-x', '@x'],
  ],
  images: [{ png, row: 0, col: 4, width: 48, height: 24, alt: 'dot' }],
};
const sha = async (...sheets: Sheet[]) => createHash('sha256').update(await toXlsx({ sheets }, { compression: 'store' })).digest('hex');

test('toXlsx: a sheet without the options of 1.2 gives the bytes of 1.1', async () => {
  assert.equal(await sha(full), 'd2e2131cbed65bf28da3b261e9d7675b86fadb6930cf55a629ad4ec4e0780eb6');
  assert.equal(await sha({ name: 'a', rows: [['x', 1]] }, full), 'b7385d123febf67cf0ce120334ec2b36ef8e37758b07681aa96fe9ed64807751');
});
