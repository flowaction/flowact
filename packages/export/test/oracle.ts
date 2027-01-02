import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { constants as zlibConstants, deflateRawSync } from 'node:zlib';
import { join } from 'node:path';

/** A shared CI runner can need more than a minute to read the largest workbook. */
const TIMEOUT_MS = process.env.CI ? 180_000 : 60_000;

/**
 * spawnSync blocks the event loop, so node:test's own timeout cannot stop a stuck child. Stdin is
 * /dev/null: data goes in through files, because on macOS a spawnSync that writes `input` into the
 * child's stdin occasionally stops writing and both sides wait forever.
 */
function run(cmd: string, args: readonly string[]) {
  const r = spawnSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 30, timeout: TIMEOUT_MS, killSignal: 'SIGKILL' });
  if ((r.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT') {
    throw new Error(`${cmd} did not exit within ${TIMEOUT_MS / 1000} s and was killed: ${`${cmd} ${args.join(' ')}`.slice(0, 200)}`);
  }
  return r;
}

const hasCommand = (cmd: string, arg: string): boolean => run(cmd, [arg]).error === undefined;
const HAS_UNZIP = hasCommand('unzip', '-v');
const HAS_PYTHON = hasCommand('python3', '--version');
export const NO_UNZIP = HAS_UNZIP ? false : 'system unzip not found';
export const NO_PYTHON = HAS_PYTHON ? false : 'python3 not found';

const TEMP = mkdtempSync(join(tmpdir(), 'fs-export-'));
process.on('exit', () => rmSync(TEMP, { recursive: true, force: true }));

export function tempFile(name: string, data: Uint8Array | string): string {
  const path = join(mkdtempSync(join(TEMP, 'f-')), name);
  writeFileSync(path, data);
  return path;
}

/** `unzip -t` exit status and output. */
export function unzipTest(path: string): { ok: boolean; output: string } {
  const r = run('unzip', ['-t', path]);
  return { ok: r.status === 0, output: `${r.stdout}${r.stderr}` };
}

/** Runs a Python script and returns its raw stdout. */
export function pythonBytes(script: string, args: readonly string[] = []): Uint8Array {
  const r = run('python3', ['-I', '-c', script, ...args]);
  if (r.error || r.status !== 0) throw new Error(`python3 failed: ${r.error?.message ?? r.stderr}`);
  return new Uint8Array(r.stdout);
}

export const python = (script: string, args: readonly string[] = []): string => Buffer.from(pythonBytes(script, args)).toString('utf8');

export interface ReadCell {
  readonly t: string;
  readonly v: string | null;
  readonly numFmt: number;
  readonly bold: boolean;
}

export interface ReadSheet {
  readonly name: string;
  readonly rows: readonly { r: number; outlineLevel?: string; hidden?: string; collapsed?: string; cells: Record<string, ReadCell> }[];
  readonly merges: readonly string[];
  readonly pane: Record<string, string> | null;
  readonly outlineLevelRow: string | null;
}

export interface ReadBook {
  readonly parts: readonly string[];
  readonly sheets: readonly ReadSheet[];
}

/**
 * Independent reader: Python's zipfile (checks every CRC) and xml.etree (rejects any XML part
 * that is not well-formed) resolve shared strings and styles per cell. Worksheets stream row by
 * row and the cyclic GC is off (nothing it could free): the 2M-cell sheet otherwise needs 2 GB and
 * 3 to 4x the time, and many parallel runs overrun TIMEOUT_MS.
 */
const READER = String.raw`
import gc, sys, json, zipfile, xml.etree.ElementTree as ET
gc.disable()
NS = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
z = zipfile.ZipFile(sys.argv[1])
assert z.testzip() is None
WS = 'xl/worksheets/'
parts = {n: ET.fromstring(z.read(n)) for n in z.namelist() if not n.startswith(WS)}
sst = [''.join(t.text or '' for t in si.iter(NS + 't')) for si in parts['xl/sharedStrings.xml']]
xfs = [(int(x.get('numFmtId')), x.get('fontId') == '1') for x in parts['xl/styles.xml'].find(NS + 'cellXfs')]

def read_sheet(name):
    out = {'rows': [], 'merges': [], 'pane': None, 'outlineLevelRow': None}
    for _, el in ET.iterparse(z.open(name)):
        if el.tag == NS + 'row':
            cells = {}
            for c in el.iter(NS + 'c'):
                v = c.find(NS + 'v')
                t = c.get('t', 'n')
                text = None if v is None else v.text
                fmt, bold = xfs[int(c.get('s', '0'))]
                cells[c.get('r')] = {'t': t, 'v': sst[int(text)] if t == 's' else text, 'numFmt': fmt, 'bold': bold}
            rec = {'r': int(el.get('r')), 'cells': cells}
            rec.update({k: el.get(k) for k in ('outlineLevel', 'hidden', 'collapsed') if el.get(k) is not None})
            out['rows'].append(rec)
            el.clear()
        elif el.tag == NS + 'mergeCell':
            out['merges'].append(el.get('ref'))
        elif el.tag == NS + 'pane':
            out['pane'] = dict(el.attrib)
        elif el.tag == NS + 'sheetFormatPr':
            out['outlineLevelRow'] = el.get('outlineLevelRow')
    return out

sheets = {n: read_sheet(n) for n in z.namelist() if n.startswith(WS)}
out = {'parts': sorted(z.namelist()), 'sheets': []}
for i, sheet in enumerate(parts['xl/workbook.xml'].iter(NS + 'sheet')):
    out['sheets'].append({'name': sheet.get('name'), **sheets[WS + 'sheet%d.xml' % (i + 1)]})
print(json.dumps(out))
`;

export const pythonReadXlsx = (path: string): ReadBook => JSON.parse(python(READER, [path])) as ReadBook;

/**
 * The children each element may have, in the order the schema (ECMA-376 Part 1, sml.xsd) puts them: Excel refuses a part
 * out of order that a tolerant reader takes. Gives each break of it, and each child the list does not know.
 */
const ORDER = String.raw`
import sys, json, zipfile, xml.etree.ElementTree as ET
NS = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
ORDER = {k: v.split() for k, v in {
  'workbook': 'fileVersion fileSharing workbookPr workbookProtection bookViews sheets functionGroups externalReferences definedNames calcPr oleSize customWorkbookViews pivotCaches',
  'worksheet': 'sheetPr dimension sheetViews sheetFormatPr cols sheetData sheetCalcPr sheetProtection protectedRanges scenarios autoFilter sortState dataConsolidate customSheetViews mergeCells phoneticPr conditionalFormatting dataValidations hyperlinks printOptions pageMargins pageSetup headerFooter rowBreaks colBreaks customProperties cellWatches ignoredErrors smartTags drawing legacyDrawing legacyDrawingHF picture oleObjects controls webPublishItems tableParts extLst',
  'sheetPr': 'tabColor outlinePr pageSetUpPr',
  'c': 'f v is',
  'dataValidation': 'formula1 formula2',
  'styleSheet': 'numFmts fonts fills borders cellStyleXfs cellXfs cellStyles dxfs tableStyles colors extLst',
  'xf': 'alignment protection',
  'dxf': 'font numFmt fill alignment border protection',
  'border': 'left right top bottom diagonal vertical horizontal',
}.items()}
z = zipfile.ZipFile(sys.argv[1])
out = []
for part in z.namelist():
    if not part.endswith('.xml') or not part.startswith('xl/'): continue
    for el in ET.fromstring(z.read(part)).iter():
        order = ORDER.get(el.tag.replace(NS, ''))
        if order is None: continue
        at = -1
        for child in el:
            name = child.tag.replace(NS, '')
            k = order.index(name) if name in order else -1
            if k < at or k == at and name != 'conditionalFormatting': out.append('%s: <%s> in <%s>' % (part, name, el.tag.replace(NS, '')))
            at = max(at, k)
print(json.dumps(out))
`;

export const pythonSchemaOrder = (path: string): string[] => JSON.parse(python(ORDER, [path])) as string[];

export interface LookedCell {
  /** The children of its font. */
  readonly font: readonly string[];
  /** By side, the line and its colour. */
  readonly border: Readonly<Record<string, readonly [string, string | null]>>;
  readonly align: Readonly<Record<string, string>> | null;
  /** The code of a number format the file defines. */
  readonly code: string | null;
  readonly f: string | null;
  readonly v: string | null;
  readonly t: string;
}

export interface Looks {
  /** The cells of the first sheet. */
  readonly cells: Readonly<Record<string, LookedCell>>;
  readonly names: readonly (readonly [name: string, sheet: string | null, hidden: string | null, text: string])[];
  readonly calc: string | null;
  readonly sheets: readonly { readonly name: string; readonly state: string | null; readonly autoFilter: string | null; readonly validations: readonly (readonly [string, string])[]; readonly pageSetup: Readonly<Record<string, string>> | null; readonly margins: Readonly<Record<string, string>> | null; readonly fitToPage: string | null }[];
}

const LOOKS = String.raw`
import sys, json, zipfile, xml.etree.ElementTree as ET
NS = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
z = zipfile.ZipFile(sys.argv[1])
def part(n): return ET.fromstring(z.read(n))
def tag(el): return el.tag.replace(NS, '')
def attrs(el): return None if el is None else dict(el.attrib)
def get(el, path, name):
    e = el.find('/'.join(NS + p for p in path.split('/')))
    return None if e is None else e.get(name)
st = part('xl/styles.xml')
codes = {f.get('numFmtId'): f.get('formatCode') for f in st.iter(NS + 'numFmt')}
fonts = [[tag(c) for c in f] for f in st.find(NS + 'fonts')]
borders = [{tag(s): [s.get('style'), get(s, 'color', 'rgb')] for s in b if s.get('style')} for b in st.find(NS + 'borders')]
for name in ('numFmts', 'fonts', 'fills', 'borders', 'cellXfs'):
    assert int(st.find(NS + name).get('count')) == len(st.find(NS + name)), name
xfs = list(st.find(NS + 'cellXfs'))
def cell(c):
    x = xfs[int(c.get('s', '0'))]
    text = lambda n: None if c.find(NS + n) is None else c.find(NS + n).text
    return {'font': fonts[int(x.get('fontId'))], 'border': borders[int(x.get('borderId'))], 'align': attrs(x.find(NS + 'alignment')), 'code': codes.get(x.get('numFmtId')), 'f': text('f'), 'v': text('v'), 't': c.get('t', 'n')}
wb = part('xl/workbook.xml')
sheets = []
for i, s in enumerate(wb.iter(NS + 'sheet')):
    ws = part('xl/worksheets/sheet%d.xml' % (i + 1))
    if i == 0: cells = {c.get('r'): cell(c) for c in ws.iter(NS + 'c')}
    sheets.append({'name': s.get('name'), 'state': s.get('state'), 'autoFilter': get(ws, 'autoFilter', 'ref'), 'validations': [[v.get('sqref'), v.find(NS + 'formula1').text] for v in ws.iter(NS + 'dataValidation')], 'pageSetup': attrs(ws.find(NS + 'pageSetup')), 'margins': attrs(ws.find(NS + 'pageMargins')), 'fitToPage': get(ws, 'sheetPr/pageSetUpPr', 'fitToPage')})
print(json.dumps({'cells': cells, 'names': [[d.get('name'), d.get('localSheetId'), d.get('hidden'), d.text] for d in wb.iter(NS + 'definedName')], 'calc': get(wb, 'calcPr', 'fullCalcOnLoad'), 'sheets': sheets}))
`;

export const pythonLooks = (path: string): Looks => JSON.parse(python(LOOKS, [path])) as Looks;

/** Decodes the OOXML `_xHHHH_` escape. */
export const unescapeOoxml = (s: string): string => s.replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));

/** Seeded PRNG (mulberry32) so a failing random case reproduces. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = <T>(rand: () => number, items: readonly T[]): T => items[Math.floor(rand() * items.length)]!;

export interface RawEntry {
  readonly name: string;
  /** Entry data exactly as stored: already deflated when `method` is 8. */
  readonly body: Uint8Array;
  readonly method: number;
  readonly crc: number;
  /** Uncompressed size as the headers declare it, true or not. */
  readonly size: number;
}

/** A zip built byte by byte from given bodies and headers, so tests can declare sizes and CRCs that lie. */
export function rawZip(entries: readonly RawEntry[]): Uint8Array {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(e.method, 8);
    local.writeUInt32LE(e.crc, 14);
    local.writeUInt32LE(e.body.length, 18);
    local.writeUInt32LE(e.size, 22);
    local.writeUInt16LE(name.length, 26);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(20, 4);
    dir.writeUInt16LE(20, 6);
    dir.writeUInt16LE(0x0800, 8);
    dir.writeUInt16LE(e.method, 10);
    dir.writeUInt32LE(e.crc, 16);
    dir.writeUInt32LE(e.body.length, 20);
    dir.writeUInt32LE(e.size, 24);
    dir.writeUInt16LE(name.length, 28);
    dir.writeUInt32LE(offset, 42);
    parts.push(local, name, Buffer.from(e.body));
    central.push(dir, name);
    offset += 30 + name.length + e.body.length;
  }
  const size = central.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...parts, ...central, end]));
}

/**
 * Raw deflate of `mib` MiB of zeros in about a kilobyte per MiB: one full-flushed block of 1 MiB of
 * zeros repeated, then an empty final block. Deflate streams joined at a full flush stay valid.
 */
export function deflateBomb(mib: number): Uint8Array {
  const block = deflateRawSync(new Uint8Array(1 << 20), { finishFlush: zlibConstants.Z_FULL_FLUSH });
  return new Uint8Array(Buffer.concat([...Array.from({ length: mib }, () => block), Buffer.from([3, 0])]));
}
