import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timing } from '../../../tools/timing-gate.mjs';
import { deflateRawSync } from 'node:zlib';
import { crc32, ImportError, unzip, zip, type ImportErrorCode, type ZipArchive } from '@flowact/export';
import { deflateBomb, NO_PYTHON, NO_UNZIP, pick, python, pythonBytes, rawZip, rng, tempFile, unzipTest, type RawEntry } from './oracle.ts';

const bytes = (s: string) => new TextEncoder().encode(s);
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');

test('crc32: known vectors', () => {
  assert.equal(crc32(bytes('123456789')), 0xcbf43926);
  assert.equal(crc32(new Uint8Array(0)), 0);
  assert.equal(crc32(bytes('The quick brown fox jumps over the lazy dog')), 0x414fa339);
});

test('crc32: equals zlib.crc32 on random buffers', { skip: NO_PYTHON }, () => {
  const rand = rng(1);
  const buffers = Array.from({ length: 200 }, (_, i) => Uint8Array.from({ length: i * 37 }, () => Math.floor(rand() * 256)));
  const ours = buffers.map((b) => crc32(b));
  const input = tempFile('crc.txt', buffers.map((b) => `x${hex(b)}`).join('\n'));
  const theirs = python('import sys, zlib\nfor line in open(sys.argv[1]).read().split():\n    print(zlib.crc32(bytes.fromhex(line[1:])))', [input])
    .trim()
    .split('\n')
    .map(Number);
  assert.deepEqual(ours, theirs);
});

const entries = (() => {
  const rand = rng(2);
  return [
    { name: 'empty.txt', data: new Uint8Array(0) },
    { name: 'dir/text.xml', data: bytes('<a>'.repeat(5000)) },
    { name: 'random.bin', data: Uint8Array.from({ length: 70_000 }, () => Math.floor(rand() * 256)) },
    { name: '\uD55C\uAE00/\uD30C\uC77C.txt', data: bytes('\uC720\uB2C8\uCF54\uB4DC \uC774\uB984') },
  ];
})();

for (const compression of ['deflate', 'store'] as const) {
  test(`zip ${compression}: unzip -t passes`, { skip: NO_UNZIP }, async () => {
    const r = unzipTest(tempFile('t.zip', await zip(entries, { compression })));
    assert.ok(r.ok, r.output);
  });

  test(`zip ${compression}: Python zipfile reads every entry back byte for byte`, { skip: NO_PYTHON }, async () => {
    const path = tempFile('t.zip', await zip(entries, { compression }));
    const out = python(
      'import sys, zipfile, json\nz = zipfile.ZipFile(sys.argv[1])\nprint(json.dumps([[i.filename, i.compress_type, z.read(i).hex()] for i in z.infolist()]))',
      [path],
    );
    const read = JSON.parse(out) as [string, number, string][];
    assert.deepEqual(
      read.map(([name, , data]) => [name, data]),
      entries.map((e) => [e.name, hex(e.data)]),
    );
    const methods = read.map(([, method]) => method);
    assert.deepEqual(methods, compression === 'store' ? [0, 0, 0, 0] : [0, 8, 0, 0], 'deflate only where it shrinks the entry');
  });
}

test('zip: output is deterministic', async () => {
  assert.equal(hex(await zip(entries)), hex(await zip(entries)));
});

const code = (c: ImportErrorCode) => (e: unknown) => e instanceof ImportError && e.code === c;

async function contents(archive: ZipArchive): Promise<[string, string][]> {
  const out: [string, string][] = [];
  for (const name of archive.names) out.push([name, hex((await archive.read(name))!)]);
  return out;
}

test('unzip: reads back what zip wrote, stored and deflated', async () => {
  const rand = rng(20);
  const segments = ['a', 'xl', 'worksheets', '\uD55C\uAE00', 'sheet1.xml', '_rels', '.rels', '[Content_Types].xml', 'x y'];
  for (let round = 0; round < 60; round++) {
    const names = new Set(Array.from({ length: 1 + Math.floor(rand() * 8) }, () => Array.from({ length: 1 + Math.floor(rand() * 3) }, () => pick(rand, segments)).join('/')));
    const written = [...names].map((name) => ({
      name,
      data: rand() < 0.5 ? Uint8Array.from({ length: Math.floor(rand() * 5000) }, () => Math.floor(rand() * 256)) : bytes(pick(rand, ['<row/>', 'ab', '\uD55C']).repeat(Math.floor(rand() * 3000))),
    }));
    for (const compression of ['deflate', 'store'] as const) {
      const archive = unzip(await zip(written, { compression }));
      assert.deepEqual(
        await contents(archive),
        written.map((e) => [e.name, hex(e.data)]),
      );
      assert.equal(await archive.read('missing'), undefined);
    }
  }
});

test('unzip: reads what Python zipfile writes to a pipe: data descriptors, extra fields, an archive comment', { skip: NO_PYTHON }, async () => {
  const script = String.raw`
import sys, zipfile
assert not sys.stdout.buffer.seekable(), 'zipfile writes data descriptors only when it cannot seek back'
z = zipfile.ZipFile(sys.stdout.buffer, 'w')
z.comment = b'c' * 3000
z.writestr('stored.txt', b'plain ' * 50, zipfile.ZIP_STORED)
z.writestr('deflated.xml', b'<row r="1"/>' * 2000, zipfile.ZIP_DEFLATED)
info = zipfile.ZipInfo('extra.bin')
info.extra = b'\xfe\xca\x04\x00abcd'
z.writestr(info, bytes(range(256)) * 4, zipfile.ZIP_DEFLATED)
z.close()
`;
  const archive = unzip(pythonBytes(script));
  assert.deepEqual(await contents(archive), [
    ['stored.txt', hex(bytes('plain '.repeat(50)))],
    ['deflated.xml', hex(bytes('<row r="1"/>'.repeat(2000)))],
    ['extra.bin', hex(Uint8Array.from({ length: 1024 }, (_, i) => i % 256))],
  ]);
});

const stored = (name: string, data: Uint8Array): RawEntry => ({ name, body: data, method: 0, crc: crc32(data), size: data.length });

test('unzip: path traversal, absolute, and directory names are left out', async () => {
  const unsafe = ['../evil.txt', '/abs.txt', 'a\\b.txt', 'C:x.txt', 'dir/', 'ok/./x', 'ok/../x', 'ok/..', '.', 'nul\u0000.txt'];
  const archive = unzip(rawZip([...unsafe, 'fine/x.txt', 'fine/..x'].map((n) => stored(n, bytes(n)))));
  assert.deepEqual(archive.names, ['fine/x.txt', 'fine/..x']);
  for (const name of unsafe) assert.equal(await archive.read(name), undefined, name);
});

test('unzip: a 1 MB deflate bomb is refused quickly whether its declared size is honest or a lie', async () => {
  const bomb = deflateBomb(1024);
  assert.ok(bomb.length < 1.1e6, `${bomb.length} bytes inflate to 1 GiB`);
  const entry = { name: 'xl/worksheets/sheet1.xml', body: bomb, method: 8, crc: 0 };
  for (const [size, expected] of [
    [2 ** 30, 'max-uncompressed'],
    [1000, 'corrupt-zip'],
  ] as const) {
    const start = performance.now();
    await assert.rejects(unzip(rawZip([{ ...entry, size }])).read(entry.name), code(expected));
    const ms = performance.now() - start;
    timing.ok(ms < 1000, `declared ${size}: refused in ${ms.toFixed(0)} ms`);
  }
  const two = unzip(rawZip(['a', 'b'].map((name) => ({ name, body: deflateBomb(2), method: 8, crc: crc32(new Uint8Array(2 << 20)), size: 2 << 20 }))), { maxUncompressedBytes: 3 << 20 });
  assert.equal((await two.read('a'))!.length, 2 << 20);
  await assert.rejects(two.read('b'), code('max-uncompressed'), 'the cap is shared by every read from one archive');
});

test('unzip: typed errors for ZIP64, encryption, unknown methods, CRC and size mismatches, duplicates', async () => {
  const good = rawZip([stored('a.txt', bytes('hello')), stored('b.txt', bytes('world'))]);
  const patched = (at: (b: Uint8Array) => number, write: (v: DataView, at: number) => void) => {
    const copy = good.slice();
    write(new DataView(copy.buffer), at(copy));
    return copy;
  };
  const eocd = (b: Uint8Array) => b.length - 22;
  const firstCentral = (b: Uint8Array) => new DataView(b.buffer).getUint32(b.length - 6, true);
  assert.throws(() => unzip(patched(eocd, (v, at) => v.setUint16(at + 10, 0xffff, true))), code('zip64'));
  assert.throws(() => unzip(patched(eocd, (v, at) => v.setUint32(at + 16, 0xffffffff, true))), code('zip64'));
  assert.throws(() => unzip(patched(firstCentral, (v, at) => v.setUint32(at + 24, 0xffffffff, true))), code('zip64'));
  assert.throws(() => unzip(patched(firstCentral, (v, at) => v.setUint16(at + 8, 1, true))), code('encrypted'));
  assert.throws(() => unzip(patched(firstCentral, (v, at) => v.setUint16(at + 10, 99, true))), code('encrypted'));
  await assert.rejects(unzip(patched(firstCentral, (v, at) => v.setUint16(at + 10, 12, true))).read('a.txt'), code('unsupported-compression'));
  await assert.rejects(unzip(patched(firstCentral, (v, at) => v.setUint32(at + 16, 1, true))).read('a.txt'), code('corrupt-zip'));
  const deflated = deflateRawSync(bytes('abc'));
  await assert.rejects(unzip(rawZip([{ name: 'd', body: deflated, method: 8, crc: crc32(bytes('abc')), size: 4 }])).read('d'), code('corrupt-zip'));
  assert.throws(() => unzip(rawZip([stored('a', bytes('1')), stored('a', bytes('2'))])), code('corrupt-zip'));
  for (const junk of [new Uint8Array(0), bytes('PK'), bytes('not a zip at all, just text'.repeat(10))]) assert.throws(() => unzip(junk), code('corrupt-zip'));
});

test('unzip: truncated or corrupted archives give ImportError or the original bytes, never another error', async () => {
  const rand = rng(21);
  const originals = new Set(entries.map((e) => hex(e.data)));
  for (const compression of ['deflate', 'store'] as const) {
    const good = await zip(entries, { compression });
    const directory = new DataView(good.buffer).getUint32(good.length - 6, true);
    let refused = 0;
    for (let round = 0; round < 1500; round++) {
      let bad: Uint8Array;
      if (round % 5 === 0) bad = good.slice(0, Math.floor(rand() * good.length));
      else {
        bad = good.slice();
        const from = rand() < 0.7 ? directory : 0;
        for (let k = 1 + Math.floor(rand() * 3); k > 0; k--) bad[from + Math.floor(rand() * (bad.length - from))] = Math.floor(rand() * 256);
      }
      try {
        const archive = unzip(bad);
        for (const name of archive.names) {
          const data = await archive.read(name);
          assert.ok(data && originals.has(hex(data)), `round ${round}: ${name} read back bytes that were never written`);
        }
      } catch (error) {
        assert.ok(error instanceof ImportError, `round ${round}: ${String(error)}`);
        refused++;
      }
    }
    assert.ok(refused > 500, `${compression}: ${refused} refused`);
  }
});
