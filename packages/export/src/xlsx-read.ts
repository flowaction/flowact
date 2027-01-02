/**
 * SpreadsheetML (ECMA-376 Part 1) reader: follows the package relationships to the workbook, its
 * worksheets, shared strings, and styles, and returns the `Workbook` shape `toXlsx` takes.
 */
import {
  ALIGNS,
  BORDER_STYLES,
  dateFromSerial,
  EMU_PER_PX,
  ImportError,
  isPng,
  isStyled,
  LISTS_SHEET,
  PAPER,
  VERTICAL_ALIGNS,
  type BorderLine,
  type Cell,
  type CellBorder,
  type CellStyle,
  type CellValue,
  type Column,
  type HexColor,
  type ListValidation,
  type MergeRange,
  type NumberFormat,
  type Row,
  type Sheet,
  type SheetImage,
  type SheetPrint,
  type SheetRange,
  type Workbook,
} from './sheet.ts';
import { XmlScanner } from './xml.ts';
import { openZip, utf8Text } from './zip.ts';

export interface ReadXlsxOptions {
  /** Most bytes the parts read may inflate to, together. Default 128 MiB. */
  readonly maxUncompressedBytes?: number;
  /** Most cells across all sheets, counting the empty ones that fill gaps in a row. Default 2,097,152 (2^21). */
  readonly maxCells?: number;
  /**
   * Default false: a cell has its value, `bold`, `fill`, `color`, a `format` the writer knows, and its note. True adds
   * its `formula` and the rest of its style: `italic`, `border`, `align`, `verticalAlign`, `wrap`, and a `formatCode`
   * where `format` has no name for the code. More cells are then a `StyledCell` and not the bare value.
   */
  readonly full?: boolean;
}

const MAX_ROWS = 1_048_576;
const MAX_COLS = 16_384;
/** Days from 1900-01-01 (1900 system) to 1904-01-01 (1904 system), counting Excel's phantom 1900-02-29. */
const DAYS_1904 = 1462;

/** Built-in ids from ECMA-376 Part 1, 18.8.30. Ids 27-36 and 50-58 are East Asian date and time formats. */
function builtinFormat(id: number): NumberFormat {
  if (id === 22) return 'datetime';
  if (id === 46) return 'duration'; // [h]:mm:ss, the only built-in elapsed time.
  if ((id >= 18 && id <= 21) || id === 32 || id === 33 || (id >= 45 && id <= 47)) return 'time';
  if ((id >= 14 && id <= 17) || (id >= 27 && id <= 31) || (id >= 34 && id <= 36) || (id >= 50 && id <= 58)) return 'date';
  return BUILTIN.get(id) ?? 'general';
}

const BUILTIN = new Map<number, NumberFormat>([
  [1, 'integer'],
  [2, 'decimal'],
  [3, 'thousands'],
  [4, 'thousands-decimal'],
  [9, 'percent'],
  [10, 'percent-decimal'],
  [49, 'text'],
]);

const CODES = new Map<string, NumberFormat>([
  ['general', 'general'],
  ['0', 'integer'],
  ['0.00', 'decimal'],
  ['#,##0', 'thousands'],
  ['#,##0.00', 'thousands-decimal'],
  ['0%', 'percent'],
  ['0.00%', 'percent-decimal'],
  ['@', 'text'],
  ['yyyy-mm-dd', 'date'],
  ['yyyy-mm-dd hh:mm', 'datetime'],
  ['[h]:mm', 'duration'],
]);

/**
 * A custom format code is a date or time format when its first section, with quoted text, escapes,
 * fill and padding characters, and bracketed colors or locales removed, still has a date or time
 * token. `m` is a month unless an hour or second sits beside it. A bracketed `[h]`, `[m]` or `[s]`
 * is elapsed time, so a time code with one is a duration and not a clock time (18.8.31).
 */
function customFormat(code: string): NumberFormat {
  const known = CODES.get(code.toLowerCase());
  if (known) return known;
  const section = code.replace(/"[^"]*"|\\.|[_*]./g, '').split(';')[0]!.toLowerCase();
  const elapsed = /\[(h+|m+|s+)\]/.test(section);
  const bare = section.replace(/\[(h+|m+|s+)\]/g, '$1').replace(/\[[^\]]*\]/g, '');
  const time = /[hs]|am\/pm|a\/p/.test(bare);
  const date = /[yd]/.test(bare) || (/m/.test(bare) && !time);
  return date ? (time ? 'datetime' : 'date') : time ? (elapsed ? 'duration' : 'time') : 'general';
}

interface Xf {
  readonly format: NumberFormat;
  /** What the style has besides its `format`; null for nothing. */
  readonly look: Omit<CellStyle, 'format'> | null;
}

/** `word` when the list has it. */
const known = <T extends string>(list: readonly T[], word: string | undefined): T | undefined => list.find((w) => w === word);

/** `o` without its undefined values and the false ones, or null when that leaves nothing. */
function kept<T extends object>(o: { readonly [K in keyof T]: T[K] | false | undefined }): T | null {
  const entries = Object.entries(o).filter(([, v]) => v !== undefined && v !== false);
  return entries.length ? (Object.fromEntries(entries) as T) : null;
}

/**
 * An ARGB `rgb` attribute as `#rrggbb`, alpha dropped since Excel ignores it. Theme and indexed colours are not read, nor
 * a colour with a nonzero `tint`, which Excel lightens or darkens from `rgb`.
 */
const hexColor = (rgb: string | undefined, tint: string | undefined): HexColor | undefined => {
  const m = /^(?:[0-9a-f]{2})?([0-9a-f]{6})$/i.exec(rgb ?? '');
  return m && !Number(tint ?? 0) ? `#${m[1]!.toLowerCase()}` : undefined;
};

const PLAIN: Xf = { format: 'general', look: null };

const bad = (why: string) => new ImportError('bad-xml', `xlsx: ${why}`);
const notXlsx = (why: string) => new ImportError('not-xlsx', `xlsx: ${why}`);

const flag = (v: string | undefined) => v === '1' || v === 'true';

const nonNegative = (v: string | undefined, what: string): number => {
  const n = Number(v);
  if (v === undefined || !/^\d+$/.test(v) || !Number.isSafeInteger(n)) throw bad(`${what} ${JSON.stringify(v)} is not a whole number`);
  return n;
};

/** OOXML `_xHHHH_` escape for characters XML cannot carry. */
const unescapeOoxml = (s: string) => (s.includes('_x') ? s.replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))) : s);

const CFB_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ENCRYPTED_PACKAGE = Array.from('EncryptedPackage', (ch) => [ch.charCodeAt(0), 0]).flat();

function includes(bytes: Uint8Array, needle: readonly number[]): boolean {
  outer: for (let i = bytes.indexOf(needle[0]!); i >= 0 && i <= bytes.length - needle.length; i = bytes.indexOf(needle[0]!, i + 1)) {
    for (let k = 1; k < needle.length; k++) if (bytes[i + k] !== needle[k]) continue outer;
    return true;
  }
  return false;
}

/**
 * The workbook in a .xlsx file, in the shape `toXlsx` writes, so writing and reading back gives the
 * same values, formats, merges, outline levels, column widths, frozen panes, filters, lists, print settings, PNG images,
 * and notes, and with `full` the formulas and every style. Text from cells comes back as text, never as a formula; a
 * formula cell gives its cached value.
 */
export async function readXlsx(bytes: Uint8Array, options: ReadXlsxOptions = {}): Promise<Workbook> {
  if (CFB_SIGNATURE.every((b, i) => bytes[i] === b)) {
    // Excel saves a password-protected workbook as an OLE compound file holding an EncryptedPackage stream.
    if (includes(bytes, ENCRYPTED_PACKAGE)) throw new ImportError('encrypted', 'xlsx: the workbook is password protected');
    throw notXlsx('an OLE compound file, such as a legacy .xls workbook');
  }
  const { full = false } = options;
  const archive = openZip(bytes, options);
  const part = async (path: string): Promise<string | undefined> => {
    const data = await archive.read(path);
    if (data === undefined) return undefined;
    const text = utf8Text(data);
    if (text === null) throw bad(`${path} is not UTF-8`);
    return text;
  };

  const workbookPath = [...(await relationships(part, '')).values()].find((r) => r.type.endsWith('/officeDocument'))?.target;
  const workbookXml = workbookPath && (await part(workbookPath));
  if (!workbookPath || !workbookXml) throw notXlsx('no workbook part');
  const workbookRels = await relationships(part, workbookPath);
  const target = (type: string) => [...workbookRels.values()].find((r) => r.type.endsWith(type))?.target;

  const { sheets: sheetList, date1904, titles } = parseWorkbook(workbookXml);
  const stringsPath = target('/sharedStrings');
  const strings = stringsPath ? parseSharedStrings((await part(stringsPath)) ?? '') : [];
  const stylesPath = target('/styles');
  const xfs = stylesPath ? parseStyles((await part(stylesPath)) ?? '', full) : [];

  const maxCells = options.maxCells ?? 2 ** 21;
  const budget = { cells: maxCells, max: maxCells };
  const sheets: Sheet[] = [];
  const sources: (readonly ListSource[])[] = [];
  const covered: boolean[] = [];
  for (const [i, { name, id, hidden }] of sheetList.entries()) {
    const rel = workbookRels.get(id);
    if (!rel?.type.endsWith('/worksheet')) continue;
    const head = await archive.head(rel.target, HEAD_BYTES);
    const range = head && dimension(head);
    if (range && range.rows * range.width > budget.cells) throw overCells(maxCells, name, range.top + Math.floor(budget.cells / range.width) + 1);
    const xml = await part(rel.target);
    if (xml === undefined) throw notXlsx(`sheet "${name}" has no part ${rel.target}`);
    const { sheet, lists } = parseWorksheet(name, xml, { strings, xfs, date1904, full, budget });
    const parts = [...(await relationships(part, rel.target)).values()];
    const drawing = parts.find((r) => r.type.endsWith('/drawing'))?.target;
    const comments = parts.find((r) => r.type.endsWith('/comments'))?.target;
    const images = drawing ? await readImages(drawing, part, (path) => archive.read(path)) : [];
    const rows = comments ? withNotes(sheet, (await part(comments)) ?? '', budget) : sheet.rows;
    const print = kept<SheetPrint>({ ...sheet.print, titles: titles.get(i) });
    sheets.push({ ...sheet, rows, ...(images.length && { images }), ...(print && { print }) });
    sources.push(lists);
    covered.push(hidden);
  }
  // A list may be the cells of a sheet further on, so the lists are read last.
  const byName = new Map(sheets.map((s) => [s.name.toLowerCase(), s]));
  const own = sheetList.find((s) => s.hidden && s.name === LISTS_SHEET);
  const read = new Map<string, readonly (string | number)[]>();
  return {
    sheets: sheets.flatMap((sheet, i) => {
      if (own && sheet.name === LISTS_SHEET) return [];
      const validations = sources[i]!.flatMap(({ formula, ranges }): ListValidation[] => {
        // Many validations may name one long list. Each list read counts like the cells it repeats.
        const key = `${formula[0] === '"' || formula.includes('!') ? '' : i}|${formula}`;
        let list = read.get(key);
        if (!list) {
          read.set(key, (list = listOf(formula, sheet, byName)));
          budget.cells -= list.length;
          if (budget.cells < 0) throw new ImportError('max-cells', `xlsx: the lists of sheet "${sheet.name}" pass maxCells (${maxCells}); pass a larger maxCells to read it`);
        }
        const values = list;
        return values.length ? ranges.map((range) => ({ ...range, list: values })) : [];
      });
      const whole = validations.length ? { ...sheet, validations } : sheet;
      if (covered[i]) hiddenSheets.add(whole);
      return [whole];
    }),
  };
}

/** `rangeRef`, or null for text that is no range: a filter or a list this does not read is no reason to refuse the file. */
function rangeOf(text: string): SheetRange | null {
  try {
    return rangeRef(text);
  } catch {
    return null;
  }
}

/** Excel shows no more values of a list than this. */
const MAX_LIST = 32_767;

interface ListSource {
  readonly formula: string;
  readonly ranges: readonly SheetRange[];
}

/** The values a list validation of `sheet` offers: those in its quotes, or of the cells it names. None for a name or a function. */
function listOf(formula: string, sheet: Sheet, sheets: ReadonlyMap<string, Sheet>): (string | number)[] {
  const quoted = /^"(.*)"$/s.exec(formula.trim());
  if (quoted) {
    // Excel takes a number in the quotes for the number.
    return quoted[1]!.replaceAll('""', '"').split(',').flatMap((v) => { const t = v.trim(); return t === '' ? [] : [String(Number(t)) === t ? Number(t) : t]; });
  }
  const m = /^(?:(?:'((?:[^']|'')+)'|([^'!:]+))!)?(\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?)$/.exec(formula.trim());
  const name = m?.[1]?.replaceAll("''", "'") ?? m?.[2];
  const from = m && (name === undefined ? sheet : sheets.get(name.toLowerCase()));
  if (!from) return [];
  const range = rangeOf(m[3]!.replaceAll('$', ''));
  if (!range || range.rows * range.cols > MAX_LIST) return [];
  const { row, col, rows, cols } = range;
  return from.rows.slice(row, row + rows).flatMap((r) =>
    ('cells' in r ? r.cells : r).slice(col, col + cols).flatMap((cell) => {
      const v = isStyled(cell) ? cell.value : cell;
      return typeof v === 'number' || (typeof v === 'string' && v !== '') ? [v] : [];
    }),
  );
}

/**
 * Pictures of a drawing part in document order: every `pic` of a one- or two-cell anchor, groups included, whose image
 * part is PNG, at the anchor's starting cell, in whole pixels. A picture directly in a one-cell anchor takes the
 * anchor's extent; any other takes its own, scaled by each enclosing group's `ext` over `chExt`. Offsets within the
 * cell, places within a group, and absolute anchors are dropped. Of an `mc:AlternateContent` only the Fallback is
 * read: this reader requires no extension namespace, so ECMA-376 Part 3 has it select no Choice.
 */
async function readImages(
  path: string,
  part: (path: string) => Promise<string | undefined>,
  read: (path: string) => Promise<Uint8Array | undefined>,
): Promise<SheetImage[]> {
  const xml = await part(path);
  if (xml === undefined) return [];
  const rels = await relationships(part, path);
  const images: SheetImage[] = [];
  type Extent = { cx?: number; cy?: number };
  let anchor: (Extent & { row?: number; col?: number }) | null = null;
  let pic: (Extent & { embed?: string | undefined; alt?: string | undefined }) | null = null;
  const groups: (Extent & { chx?: number; chy?: number })[] = [];
  /** Local names of the open elements, the current one last. */
  const open: string[] = [];
  let inChoice = 0;
  const scanner = new XmlScanner(xml);
  for (let token = scanner.next(); token !== 'end'; token = scanner.next()) {
    const name = scanner.name;
    if (token === 'text') {
      const field = open.at(-1);
      if (anchor && !inChoice && open.at(-2) === 'from' && (field === 'row' || field === 'col')) anchor[field] = nonNegative(scanner.text.trim(), `drawing ${field}`);
      continue;
    }
    if (token === 'open') open.push(name);
    else open.pop();
    if (name === 'Choice') inChoice += token === 'open' ? 1 : -1;
    if (name === 'Choice' || inChoice) continue;
    if (name === 'oneCellAnchor' || name === 'twoCellAnchor') anchor = token === 'open' ? {} : null;
    else if (anchor && name === 'grpSp') {
      if (token === 'open') groups.push({});
      else groups.pop();
    } else if (anchor && name === 'pic' && token === 'open') pic = {};
    else if (anchor && pic && name === 'pic') {
      const { embed, alt } = pic;
      let { cx, cy } = groups.length === 0 && anchor.cx !== undefined ? anchor : pic;
      for (const g of groups) if (cx && cy && g.cx && g.cy && g.chx && g.chy) [cx, cy] = [(cx * g.cx) / g.chx, (cy * g.cy) / g.chy];
      pic = null;
      const target = embed === undefined ? undefined : rels.get(embed)?.target;
      const png = target === undefined ? undefined : await read(target);
      const { row, col } = anchor;
      if (png && isPng(png) && row !== undefined && col !== undefined && cx && cy) {
        const px = (emu: number) => Math.max(1, Math.round(emu / EMU_PER_PX));
        images.push({ png, row, col, width: px(cx), height: px(cy), ...(alt ? { alt: unescapeOoxml(alt) } : {}) });
      }
    } else if (anchor && token === 'open') {
      // An extent belongs to the element holding it, or holding its `xfrm`.
      const owner = open.at(-2) === 'xfrm' ? open.at(-3) : open.at(-2);
      const cx = Number(scanner.attr('cx'));
      const cy = Number(scanner.attr('cy'));
      const group = groups.at(-1);
      if (name === 'ext' && pic && owner === 'spPr') Object.assign(pic, { cx, cy });
      else if (name === 'ext' && owner === 'oneCellAnchor') Object.assign(anchor, { cx, cy });
      else if (name === 'ext' && group && !pic && owner === 'grpSpPr') Object.assign(group, { cx, cy });
      else if (name === 'chExt' && group && !pic && owner === 'grpSpPr') Object.assign(group, { chx: cx, chy: cy });
      else if (pic && name === 'cNvPr') pic.alt = scanner.attr('descr');
      else if (pic && name === 'blip') pic.embed = scanner.attr('embed');
    }
  }
  return images;
}

/** The rows of `sheet` with the notes of a comments part on their cells. A cell the sheet lacks is made, and counts in `budget`. */
function withNotes(sheet: Sheet, xml: string, budget: SheetContext['budget']): Row[] {
  const rows = [...sheet.rows];
  const authors: string[] = [];
  let inAuthor = false;
  let at: readonly [row: number, col: number, author: string | undefined] | null = null;
  const scanner = new XmlScanner(xml);
  for (let token = scanner.next(); token !== 'end'; token = scanner.next()) {
    if (token === 'text') {
      if (inAuthor) authors[authors.length - 1] += unescapeOoxml(scanner.text);
    } else if (scanner.name === 'author') {
      inAuthor = token === 'open';
      if (inAuthor) authors.push('');
    } else if (token === 'open' && scanner.name === 'comment') at = [...cellRef(scanner.attr('ref') ?? ''), authors[Number(scanner.attr('authorId'))]];
    else if (token === 'open' && scanner.name === 'text' && at) {
      const [r, c, author] = at;
      at = null;
      const text = readStringItem(scanner, 'text');
      if (!text) continue;
      budget.cells -= Math.max(0, r + 1 - rows.length);
      if (budget.cells < 0) throw overCells(budget.max, sheet.name, r + 1);
      while (rows.length <= r) rows.push([]);
      const row = rows[r]!;
      const cells = [...('cells' in row ? row.cells : row)];
      budget.cells -= Math.max(0, c + 1 - cells.length);
      if (budget.cells < 0) throw overCells(budget.max, sheet.name, r + 1);
      while (cells.length <= c) cells.push(null);
      const cell = cells[c]!;
      cells[c] = { ...(isStyled(cell) ? cell : { value: cell }), note: { text, ...(author && { author }) } };
      rows[r] = 'cells' in row ? { ...row, cells } : cells;
    }
  }
  return rows;
}

/** Bytes of a worksheet part read for its `<dimension>`, which follows only the root tag and `<sheetPr>`. */
const HEAD_BYTES = 4096;

const overCells = (max: number, sheet: string, row: number) =>
  new ImportError('max-cells', `xlsx: the workbook passes maxCells (${max}) in sheet "${sheet}" at row ${row}; pass a larger maxCells to read it`);

/**
 * The range a worksheet's `<dimension>` declares, from the first bytes of its part, with `width`
 * counted from column A as the running cell count does; null when the head has none.
 */
function dimension(head: Uint8Array): { top: number; rows: number; width: number } | null {
  // Latin-1 keeps every ASCII byte, which is all the tags and the reference need.
  const scanner = new XmlScanner(String.fromCharCode(...head));
  try {
    for (let token = scanner.next(); token !== 'end'; token = scanner.next()) {
      if (token !== 'open') continue;
      if (scanner.name === 'sheetData') return null;
      if (scanner.name !== 'dimension') continue;
      const [from, to = from] = (scanner.attr('ref') ?? '').split(':') as [string, string?];
      const [ra, ca] = cellRef(from);
      const [rb, cb] = cellRef(to);
      return { top: Math.min(ra, rb), rows: Math.abs(rb - ra) + 1, width: Math.max(ca, cb) + 1 };
    }
  } catch (error) {
    // The head ends mid-part, and a reference that does not parse claims nothing; the full parse judges the XML.
    if (!(error instanceof ImportError)) throw error;
  }
  return null;
}

interface Relationship {
  readonly type: string;
  readonly target: string;
}

/** Internal relationships of a part, by id, with targets resolved to archive paths. */
async function relationships(part: (path: string) => Promise<string | undefined>, source: string): Promise<Map<string, Relationship>> {
  const slash = source.lastIndexOf('/');
  const dir = source.slice(0, slash + 1);
  const xml = await part(`${dir}_rels/${source.slice(slash + 1)}.rels`);
  const out = new Map<string, Relationship>();
  if (xml === undefined) return out;
  const scanner = new XmlScanner(xml);
  for (let token = scanner.next(); token !== 'end'; token = scanner.next()) {
    if (token !== 'open' || scanner.name !== 'Relationship' || scanner.attr('TargetMode') === 'External') continue;
    const target = resolve(dir, scanner.attr('Target') ?? '');
    if (target !== null) out.set(scanner.attr('Id') ?? '', { type: scanner.attr('Type') ?? '', target });
  }
  return out;
}

/** `target` relative to `dir`, or from the package root when it starts with `/`; null when it climbs out. */
function resolve(dir: string, target: string): string | null {
  const segments: string[] = [];
  for (const segment of (target.startsWith('/') ? target : dir + target).split('/')) {
    if (segment === '..') {
      if (segments.pop() === undefined) return null;
    } else if (segment !== '' && segment !== '.') segments.push(segment);
  }
  return segments.join('/');
}

const hiddenSheets = new WeakSet<Sheet>();
/** Whether the workbook `sheet` was read from hides it. */
export const isHidden = (sheet: Sheet): boolean => hiddenSheets.has(sheet);

interface SheetEntry {
  readonly name: string;
  readonly id: string;
  readonly hidden: boolean;
}

function parseWorkbook(xml: string): { sheets: SheetEntry[]; date1904: boolean; titles: Map<number, { rows?: number; cols?: number }> } {
  const sheets: SheetEntry[] = [];
  /** By the sheet's place in the workbook. */
  const titles = new Map<number, { rows?: number; cols?: number }>();
  let titled = -1;
  let text = '';
  let date1904 = false;
  const scanner = new XmlScanner(xml);
  for (let token = scanner.next(); token !== 'end'; token = scanner.next()) {
    if (token === 'text') {
      if (titled >= 0) text += scanner.text;
      continue;
    }
    if (scanner.name === 'definedName') {
      if (token === 'open') [titled, text] = [scanner.attr('name') === '_xlnm.Print_Titles' ? Number(scanner.attr('localSheetId') ?? -1) : -1, ''];
      else if (titled >= 0) {
        // Titles that start further in have no place in `SheetPrint`.
        const rows = /!\$1:\$(\d+)(?:,|$)/.exec(text);
        const cols = /!\$A:\$([A-Z]{1,3})(?:,|$)/.exec(text);
        if (rows || cols) titles.set(titled, { ...(rows && { rows: Number(rows[1]) }), ...(cols && { cols: rangeOf(`A1:${cols[1]}1`)?.cols ?? 0 }) });
        titled = -1;
      }
      continue;
    }
    if (token !== 'open') continue;
    if (scanner.name === 'workbookPr') date1904 = flag(scanner.attr('date1904'));
    else if (scanner.name === 'sheet') sheets.push({ name: unescapeOoxml(scanner.attr('name') ?? ''), id: scanner.attr('id') ?? '', hidden: /^(h|veryH)idden$/.test(scanner.attr('state') ?? '') });
  }
  return { sheets, date1904, titles };
}

/**
 * Text of a string item: its `<t>`, or the `<t>` of each rich text run, joined. Phonetic runs
 * (`<rPh>`) are reading hints for East Asian text, not part of the value.
 */
function readStringItem(scanner: XmlScanner, closing: string): string {
  let text = '';
  let phonetic = 0;
  let inT = false;
  for (let token = scanner.next(); ; token = scanner.next()) {
    if (token === 'end') throw bad(`<${closing}> is never closed`);
    if (token === 'text') {
      if (inT && !phonetic) text += unescapeOoxml(scanner.text);
    } else if (scanner.name === 'rPh') phonetic += token === 'open' ? 1 : -1;
    else if (scanner.name === 't') inT = token === 'open';
    else if (token === 'close' && scanner.name === closing) return text;
  }
}

function parseSharedStrings(xml: string): string[] {
  const strings: string[] = [];
  const scanner = new XmlScanner(xml);
  for (let token = scanner.next(); token !== 'end'; token = scanner.next()) {
    if (token === 'open' && scanner.name === 'si') strings.push(readStringItem(scanner, 'si'));
  }
  return strings;
}

function parseStyles(xml: string, full: boolean): Xf[] {
  const codes = new Map<number, string>();
  const fonts: { bold: boolean; italic?: boolean; color?: HexColor | undefined }[] = [];
  const fills: (HexColor | undefined)[] = [];
  let solid = false;
  const borders: { -readonly [K in keyof CellBorder]: CellBorder[K] }[] = [];
  let side: keyof CellBorder | undefined;
  const raw: { numFmtId: number; fontId: number; fillId: number; borderId: number; align?: CellStyle['align']; verticalAlign?: CellStyle['verticalAlign']; wrap?: boolean }[] = [];
  let section = '';
  const scanner = new XmlScanner(xml);
  for (let token = scanner.next(); token !== 'end'; token = scanner.next()) {
    if (token === 'close' && scanner.name === section) section = '';
    if (token !== 'open') continue;
    const name = scanner.name;
    if (name === 'numFmts' || name === 'fonts' || name === 'fills' || name === 'borders' || name === 'cellXfs') section = name;
    else if (section === 'numFmts' && name === 'numFmt') codes.set(nonNegative(scanner.attr('numFmtId'), 'numFmtId'), scanner.attr('formatCode') ?? '');
    else if (section === 'fonts' && name === 'font') fonts.push({ bold: false });
    else if (section === 'fonts' && name === 'b' && fonts.length) fonts.at(-1)!.bold = scanner.attr('val') === undefined || flag(scanner.attr('val'));
    else if (section === 'fonts' && name === 'i' && fonts.length) fonts.at(-1)!.italic = scanner.attr('val') === undefined || flag(scanner.attr('val'));
    else if (section === 'fonts' && name === 'color' && fonts.length) fonts.at(-1)!.color = hexColor(scanner.attr('rgb'), scanner.attr('tint'));
    else if (section === 'fills' && name === 'fill') fills.push(undefined);
    else if (section === 'fills' && name === 'patternFill') solid = scanner.attr('patternType') === 'solid';
    else if (section === 'fills' && name === 'fgColor' && solid && fills.length) fills[fills.length - 1] = hexColor(scanner.attr('rgb'), scanner.attr('tint'));
    else if (section === 'borders' && name === 'border') borders.push({});
    else if (section === 'borders' && scanner.parent === 'border' && borders.length) {
      // `start` and `end` are the names of the strict form of the format.
      side = known(['left', 'right', 'top', 'bottom'], name === 'start' ? 'left' : name === 'end' ? 'right' : name);
      const style = known(BORDER_STYLES, scanner.attr('style'));
      if (side && style) borders.at(-1)![side] = { style };
      else side = undefined;
    } else if (section === 'borders' && name === 'color' && side) {
      const color = hexColor(scanner.attr('rgb'), scanner.attr('tint'));
      if (color) borders.at(-1)![side] = { ...(borders.at(-1)![side] as BorderLine), color };
    } else if (section === 'cellXfs' && name === 'alignment' && raw.length) {
      Object.assign(raw.at(-1)!, { align: known(ALIGNS, scanner.attr('horizontal')), verticalAlign: known(VERTICAL_ALIGNS, scanner.attr('vertical')), wrap: flag(scanner.attr('wrapText')) });
    } else if (section === 'cellXfs' && name === 'xf') {
      raw.push({
        numFmtId: nonNegative(scanner.attr('numFmtId') ?? '0', 'numFmtId'),
        fontId: nonNegative(scanner.attr('fontId') ?? '0', 'fontId'),
        fillId: nonNegative(scanner.attr('fillId') ?? '0', 'fillId'),
        borderId: nonNegative(scanner.attr('borderId') ?? '0', 'borderId'),
      });
    }
  }
  return raw.map(({ numFmtId, fontId, fillId, borderId, align, verticalAlign, wrap }) => {
    const code = codes.get(numFmtId);
    const font = fonts[fontId];
    return {
      format: code === undefined ? builtinFormat(numFmtId) : customFormat(code),
      look: kept<Omit<CellStyle, 'format'>>({
        bold: font?.bold,
        fill: fills[fillId],
        color: font?.color,
        ...(full && {
          italic: font?.italic,
          // A code `format` has a name for is that name.
          formatCode: code === undefined || code === '' || CODES.has(code.toLowerCase()) ? undefined : code,
          border: (borders[borderId] && kept<CellBorder>(borders[borderId])) ?? undefined,
          align,
          verticalAlign,
          wrap,
        }),
      }),
    };
  });
}

/** An A1 range, whichever pair of opposite corners it names first. */
function rangeRef(text: string): SheetRange {
  const [from, to = from] = text.split(':') as [string, string?];
  const [ra, ca] = cellRef(from);
  const [rb, cb] = cellRef(to);
  return { row: Math.min(ra, rb), col: Math.min(ca, cb), rows: Math.abs(rb - ra) + 1, cols: Math.abs(cb - ca) + 1 };
}

/** Zero-based row and column of an A1 reference. */
function cellRef(ref: string): [number, number] {
  const m = /^([A-Z]{1,3})([1-9][0-9]{0,6})$/.exec(ref);
  if (!m) throw bad(`bad cell reference ${JSON.stringify(ref)}`);
  let col = 0;
  for (const ch of m[1]!) col = col * 26 + ch.charCodeAt(0) - 64;
  const row = Number(m[2]);
  if (col > MAX_COLS || row > MAX_ROWS) throw bad(`cell reference ${ref} is outside the sheet`);
  return [row - 1, col - 1];
}

interface SheetContext {
  readonly strings: readonly string[];
  readonly xfs: readonly Xf[];
  readonly date1904: boolean;
  readonly full: boolean;
  readonly budget: { cells: number; readonly max: number };
}

const NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(T00:00(:00(\.0+)?)?Z?)?$/;

/**
 * A cell from its `t` type, raw `<v>` or inline text, and style. A `<v>` that holds a number, a shared string index, a
 * flag or an error may carry XML whitespace around it, and an empty one carries no value at all; only the text of a
 * string cell keeps its spaces.
 */
function cellOf(type: string, text: string | null, formula: string | null, xf: Xf, ctx: SheetContext): Cell {
  const raw = text === null || type === 'str' || type === 'inlineStr' ? text : text.trim() || null;
  let value: CellValue = null;
  let format = xf.format;
  if (raw !== null) {
    if (type === 's') {
      const s = ctx.strings[nonNegative(raw, 'shared string index')];
      if (s === undefined) throw bad(`shared string ${raw} does not exist`);
      value = s;
    } else if (type === 'inlineStr' || type === 'str') value = type === 'str' ? unescapeOoxml(raw) : raw;
    else if (type === 'b') value = raw === '1' || raw === 'true';
    else if (type === 'e') value = raw;
    else if (type === 'd') {
      const m = ISO_DATE.exec(raw);
      value = m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : raw;
    } else if (type === 'n') {
      if (!NUMBER.test(raw)) throw bad(`${JSON.stringify(raw)} is not a number`);
      const n = Number(raw);
      // Numbers under a date format come back as 1900-system serials whichever system the file uses.
      const serial = (format === 'date' || format === 'datetime' || format === 'time') && ctx.date1904 ? n + DAYS_1904 : n;
      value = format === 'date' ? (dateFromSerial(serial) ?? serial) : serial;
    } else throw bad(`unknown cell type ${JSON.stringify(type)}`);
  }
  if (format === 'date' && typeof value === 'object' && value !== null) format = 'general';
  let { look } = xf;
  // A text with a line break always wraps, so its style does not say so.
  if (look?.wrap && typeof value === 'string' && value.includes('\n')) look = kept<CellStyle>({ ...look, wrap: undefined });
  if (!look && format === 'general' && !formula) return value;
  return { value, ...((look || format !== 'general') && { style: { ...look, ...(format !== 'general' && { format }) } }), ...(formula && { formula }) };
}

function parseWorksheet(name: string, xml: string, ctx: SheetContext): { readonly sheet: Sheet; readonly lists: readonly ListSource[] } {
  const rows: Row[] = [];
  const merges: MergeRange[] = [];
  const columns: Column[] = [];
  const lists: ListSource[] = [];
  let autoFilter: SheetRange | undefined;
  let fitted = false;
  let margins: SheetPrint['margins'];
  let setup: SheetPrint = {};
  let freeze: { rows?: number; cols?: number } | undefined;
  let summaryAbove = false;
  let row = -1;
  let level = 0;
  let collapsed = false;
  let cells: Cell[] = [];
  let col = -1;
  const scanner = new XmlScanner(xml);
  for (let token = scanner.next(); token !== 'end'; token = scanner.next()) {
    if (token === 'close' && scanner.name === 'row' && scanner.parent === 'sheetData') {
      while (rows.length < row) rows.push([]);
      rows.push(level || collapsed ? { cells, ...(level ? { level } : {}), ...(collapsed ? { collapsed } : {}) } : cells);
      continue;
    }
    if (token !== 'open') continue;
    switch (scanner.name) {
      case 'outlinePr':
        summaryAbove = scanner.attr('summaryBelow') === '0' || scanner.attr('summaryBelow') === 'false';
        break;
      case 'pageSetUpPr':
        fitted = flag(scanner.attr('fitToPage'));
        break;
      // The filter of a saved view of the sheet is not the sheet's.
      case 'autoFilter':
        if (scanner.parent === 'worksheet') autoFilter = rangeOf(scanner.attr('ref') ?? '') ?? undefined;
        break;
      case 'dataValidation': {
        const ranges = scanner.attr('type') === 'list' ? (scanner.attr('sqref') ?? '').trim().split(/\s+/).flatMap((ref) => rangeOf(ref) ?? []) : [];
        const formula = readText(scanner, 'dataValidation', 'formula1');
        if (ranges.length) lists.push({ formula: unescapeOoxml(formula), ranges });
        break;
      }
      case 'pageMargins': {
        if (scanner.parent !== 'worksheet') break;
        const [left, right, top, bottom] = (['left', 'right', 'top', 'bottom'] as const).map((side) => Number(scanner.attr(side) ?? NaN)) as [number, number, number, number];
        if ([left, right, top, bottom].every((m) => m >= 0)) margins = { left, right, top, bottom };
        break;
      }
      case 'pageSetup': {
        if (scanner.parent !== 'worksheet') break;
        const paper = Number(scanner.attr('paperSize'));
        const pages = (name: string): number => { const n = Number(scanner.attr(name) ?? 1); return Number.isInteger(n) && n > 0 ? n : 0; };
        const [width, height] = [pages('fitToWidth'), pages('fitToHeight')];
        setup = kept<SheetPrint>({
          size: (Object.keys(PAPER) as NonNullable<SheetPrint['size']>[]).find((k) => PAPER[k] === paper),
          orientation: known(['portrait', 'landscape'] as const, scanner.attr('orientation')),
          fit: fitted && { ...(width && { width }), ...(height && { height }) },
        }) ?? {};
        break;
      }
      case 'pane': {
        const state = scanner.attr('state');
        if (freeze === undefined && (state === 'frozen' || state === 'frozenSplit')) {
          const x = Number(scanner.attr('xSplit') ?? 0);
          const y = Number(scanner.attr('ySplit') ?? 0);
          freeze = { ...(y > 0 ? { rows: y } : {}), ...(x > 0 ? { cols: x } : {}) };
        }
        break;
      }
      // col, row and c are matched by the element that holds them: a drawing or control anchor in the sheet part has
      // its own xdr:col and xdr:row, which name no column or row of the sheet.
      case 'col': {
        if (scanner.parent !== 'cols') break;
        const width = Number(scanner.attr('width'));
        const min = nonNegative(scanner.attr('min'), 'col min');
        const max = Math.min(nonNegative(scanner.attr('max'), 'col max'), MAX_COLS);
        if (!(width >= 0) || min < 1) break;
        for (let c = min - 1; c < max; c++) {
          while (columns.length < c) columns.push({});
          columns[c] = { width };
        }
        break;
      }
      case 'row': {
        if (scanner.parent !== 'sheetData') break;
        const r = scanner.attr('r');
        const next = r === undefined ? row + 1 : nonNegative(r, 'row number') - 1;
        if (next <= row || next >= MAX_ROWS) throw bad(`row ${next + 1} is out of order or outside the sheet`);
        row = next;
        level = Number(scanner.attr('outlineLevel') ?? 0);
        if (!Number.isInteger(level) || level < 0 || level > 7) throw bad(`outline level ${scanner.attr('outlineLevel')} is outside 0..7`);
        collapsed = summaryAbove && flag(scanner.attr('collapsed'));
        cells = [];
        col = -1;
        break;
      }
      case 'c': {
        if (scanner.parent !== 'row') break;
        if (row < 0) throw bad('a cell outside any row');
        const ref = scanner.attr('r');
        let next = col + 1;
        if (ref !== undefined) {
          const [r, c] = cellRef(ref);
          if (r !== row) throw bad(`cell ${ref} sits in row ${row + 1}`);
          next = c;
        }
        if (next <= col || next >= MAX_COLS) throw bad(`cell ${ref ?? next + 1} is out of order or outside the sheet`);
        col = next;
        const type = scanner.attr('t') ?? 'n';
        const s = scanner.attr('s');
        const xf = s === undefined ? PLAIN : ctx.xfs[nonNegative(s, 'style index')];
        if (xf === undefined) throw bad(`style ${s} does not exist`);
        const { raw, formula } = readCellContent(scanner);
        const cell = cellOf(type, raw, ctx.full ? formula : null, xf, ctx);
        if (cell === null) break;
        ctx.budget.cells -= col + 1 - cells.length;
        if (ctx.budget.cells < 0) throw overCells(ctx.budget.max, name, row + 1);
        while (cells.length < col) cells.push(null);
        cells.push(cell);
        break;
      }
      case 'mergeCell': {
        const merge = rangeRef(scanner.attr('ref') ?? '');
        if (merge.rows > 1 || merge.cols > 1) merges.push(merge);
        break;
      }
    }
  }
  while (Array.isArray(rows.at(-1)) && (rows.at(-1) as Cell[]).length === 0) rows.pop();
  // Margins every file has say nothing about how this one was set up.
  const usual = margins && margins.left === 0.7 && margins.right === 0.7 && margins.top === 0.75 && margins.bottom === 0.75;
  const print = kept<SheetPrint>({ ...setup, margins: usual ? undefined : margins });
  const sheet = {
    name,
    rows,
    ...(columns.length ? { columns } : {}),
    ...(freeze && (freeze.rows || freeze.cols) ? { freeze } : {}),
    ...(merges.length ? { merges } : {}),
    ...(autoFilter && { autoFilter }),
    ...(print && { print }),
  };
  return { sheet, lists };
}

/** The text of the child `tag` of the `parent` just opened, consuming through the end of `parent`. */
function readText(scanner: XmlScanner, parent: string, tag: string): string {
  let text = '';
  let inside = false;
  for (let token = scanner.next(); ; token = scanner.next()) {
    if (token === 'end') throw bad(`<${parent}> is never closed`);
    if (token === 'text') {
      if (inside) text += scanner.text;
    } else if (scanner.name === tag) inside = token === 'open';
    else if (token === 'close' && scanner.name === parent) return text;
  }
}

/**
 * The `<v>` text or inline string of the `<c>` just opened, null when it has neither, and its formula, consuming through
 * its `</c>`. An array formula, a data table, and a cell that only points at a formula it shares have no formula here.
 */
function readCellContent(scanner: XmlScanner): { readonly raw: string | null; readonly formula: string | null } {
  let raw: string | null = null;
  let formula = '';
  let inV = false;
  let inF = false;
  for (let token = scanner.next(); ; token = scanner.next()) {
    if (token === 'end') throw bad('<c> is never closed');
    if (token === 'text') {
      if (inV) raw = (raw ?? '') + scanner.text;
      else if (inF) formula += scanner.text;
    } else if (scanner.name === 'v') {
      inV = token === 'open';
      if (inV) raw ??= '';
    } else if (scanner.name === 'f') inF = token === 'open' && ['normal', 'shared', undefined].includes(scanner.attr('t'));
    else if (token === 'open' && scanner.name === 'is') raw = readStringItem(scanner, 'is');
    else if (token === 'close' && scanner.name === 'c') return { raw, formula: unescapeOoxml(formula) || null };
  }
}
