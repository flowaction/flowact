/**
 * SpreadsheetML (ECMA-376 Part 1) writer: [Content_Types].xml, relationships, workbook, one
 * worksheet per sheet, styles, a shared string table, drawing and image parts for pictures, and comment parts for notes, zipped in-process.
 */
import {
  cap,
  cellsOf,
  columnLetter,
  dateSerial,
  EMU_PER_PX,
  isoDate,
  isPng,
  isStyled,
  sheetNames,
  type Cell,
  type CellStyle,
  type CellValue,
  type NumberFormat,
  type Sheet,
  type SheetImage,
  type SheetNote,
  type Workbook,
} from './sheet.ts';
import { utf8, zip, type Compression } from './zip.ts';

const MAX_ROWS = 1_048_576;
const MAX_COLS = 16_384;
const MAX_TEXT = 32_767;
const MAX_LEVEL = 7;
const MAX_SHEET_NAME = 31;
/** Largest DrawingML positive coordinate (ST_PositiveCoordinate) in whole pixels. */
const MAX_PX = Math.floor(27_273_042_316_900 / EMU_PER_PX);

/** Built-in ids (0-49) need no numFmt entry; 164+ are custom codes written to styles.xml. */
const FORMATS: readonly (readonly [NumberFormat, number, string?])[] = [
  ['general', 0],
  ['integer', 1],
  ['decimal', 2],
  ['thousands', 3],
  ['thousands-decimal', 4],
  ['percent', 9],
  ['percent-decimal', 10],
  ['text', 49],
  ['time', 20],
  ['date', 164, 'yyyy-mm-dd'],
  ['datetime', 165, 'yyyy-mm-dd hh:mm'],
  ['duration', 166, '[h]:mm'],
];
const FORMAT_INDEX = new Map(FORMATS.map(([name], i) => [name, i]));

/** Excel's limit on unique cell formats in a workbook. */
const MAX_XFS = 65_490;

const intern = (table: Map<string, number>, key: string): number => {
  let i = table.get(key);
  if (i === undefined) table.set(key, (i = table.size));
  return i;
};

const argb = (color: string): string => {
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new RangeError(`colour must be #rrggbb, got ${JSON.stringify(color)}`);
  return `FF${color.slice(1).toUpperCase()}`;
};

const fontXml = (inner: string) => `<font>${inner}<sz val="11"/><name val="Calibri"/><family val="2"/></font>`;
const xfXml = (numFmtId: number, fontId: number, fillId: number, wrap = false) =>
  `<xf numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"${fillId ? ' applyFill="1"' : ''}${wrap ? ' applyAlignment="1"><alignment wrapText="1"/></xf>' : '/>'}`;
const tableOf = (keys: readonly string[]) => new Map(keys.map((k, i) => [k, i]));

/**
 * styles.xml tables keyed by their own XML, so equal styles share one entry. cellXfs starts with the product
 * bold x format, whose index is arithmetic; only coloured and wrapped styles take a lookup and append.
 */
class Styles {
  readonly fonts = tableOf([fontXml(''), fontXml('<b/>')]);
  readonly fills = tableOf(['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']);
  readonly xfs = tableOf([0, 1].flatMap((fontId) => FORMATS.map(([, id]) => xfXml(id, fontId, 0))));

  index(style: CellStyle | undefined, format: NumberFormat, wrap: boolean): number {
    const i = FORMAT_INDEX.get(format);
    if (i === undefined) throw new RangeError(`unknown number format ${JSON.stringify(format)}`);
    const bold = style?.bold ?? false;
    if (style?.fill === undefined && style?.color === undefined && !wrap) return (bold ? FORMATS.length : 0) + i;
    const fontId = intern(this.fonts, fontXml((bold ? '<b/>' : '') + (style?.color === undefined ? '' : `<color rgb="${argb(style.color)}"/>`)));
    const fillId = style?.fill === undefined ? 0 : intern(this.fills, `<fill><patternFill patternType="solid"><fgColor rgb="${argb(style.fill)}"/></patternFill></fill>`);
    const xf = intern(this.xfs, xfXml(FORMATS[i]![1], fontId, fillId, wrap));
    if (xf >= MAX_XFS) throw new RangeError(`a workbook holds at most ${MAX_XFS} distinct cell styles`);
    return xf;
  }

  xml(): string {
    const list = (tag: string, table: Map<string, number>) => `<${tag} count="${table.size}">${[...table.keys()].join('')}</${tag}>`;
    const custom = FORMATS.filter(([, id]) => id >= 164).map(([, id, code]) => `<numFmt numFmtId="${id}" formatCode="${code}"/>`);
    return (
      `${XML_HEAD}<styleSheet xmlns="${MAIN_NS}">` +
      `<numFmts count="${custom.length}">${custom.join('')}</numFmts>` +
      list('fonts', this.fonts) +
      list('fills', this.fills) +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      list('cellXfs', this.xfs) +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>'
    );
  }
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\r': '&#13;' };

/**
 * XML 1.0 forbids most C0 controls and U+FFFE/U+FFFF, so they go out as the OOXML `_xHHHH_` escape,
 * and a literal `_xHHHH_` in the text gets its `_` escaped so readers do not decode it. CR is a
 * character reference because parsers normalize a raw CR to LF.
 */
function xmlText(s: string): string {
  return s.replace(/[&<>"\r]|[\u0000-\u0008\u000b\u000c\u000e-\u001f\uFFFE\uFFFF]|_(?=x[0-9A-Fa-f]{4}_)/g, (ch) =>
    ESCAPES[ch] ?? `_x${ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}_`,
  );
}

/** Attribute value text: tab and LF too, since attribute normalization turns raw ones into spaces. */
const xmlAttr = (s: string) => xmlText(s).replace(/[\t\n]/g, (ch) => `&#${ch.charCodeAt(0)};`);

const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG_REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
const XDR_NS = 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing';
const A_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main';

class SharedStrings {
  readonly index = new Map<string, number>();
  count = 0;
  add(s: string): number {
    this.count++;
    let i = this.index.get(s);
    if (i === undefined) this.index.set(s, (i = this.index.size));
    return i;
  }
  xml(): string {
    const items = [...this.index.keys()].map((s) => `<si><t${/^\s|\s$/.test(s) ? ' xml:space="preserve"' : ''}>${xmlText(s)}</t></si>`);
    return `${XML_HEAD}<sst xmlns="${MAIN_NS}" count="${this.count}" uniqueCount="${this.index.size}">${items.join('')}</sst>`;
  }
}

const int = (v: number | undefined, min: number, max: number, what: string): number => {
  const n = v ?? 0;
  if (!Number.isInteger(n) || n < min || n > max) throw new RangeError(`${what} must be an integer in ${min}..${max}, got ${v}`);
  return n;
};

function cellXml(ref: string, cell: Cell, columnFormat: NumberFormat | undefined, strings: SharedStrings, styles: Styles): string {
  const value: CellValue = isStyled(cell) ? cell.value : cell;
  const style = isStyled(cell) ? cell.style : undefined;
  const isDate = typeof value === 'object' && value !== null;
  const s = styles.index(style, style?.format ?? columnFormat ?? (isDate ? 'date' : 'general'), typeof value === 'string' && value.includes('\n')); // Excel shows a line break only in a cell that wraps.
  const attrs = `r="${ref}"${s ? ` s="${s}"` : ''}`;
  if (value === null) return style ? `<c ${attrs}/>` : '';
  if (typeof value === 'boolean') return `<c ${attrs} t="b"><v>${value ? 1 : 0}</v></c>`;
  if (typeof value === 'number') return Number.isFinite(value) ? `<c ${attrs}><v>${value}</v></c>` : `<c ${attrs} t="e"><v>#NUM!</v></c>`;
  if (typeof value === 'string') return `<c ${attrs} t="s"><v>${strings.add(cap(value, MAX_TEXT))}</v></c>`;
  const serial = dateSerial(value);
  return serial === null ? `<c ${attrs} t="s"><v>${strings.add(isoDate(value))}</v></c>` : `<c ${attrs}><v>${serial}</v></c>`;
}

function checkMerges(sheet: Sheet, width: number): void {
  const merges = sheet.merges ?? [];
  if (!merges.length) return;
  for (const m of merges) {
    int(m.row, 0, MAX_ROWS - 1, 'merge row');
    int(m.col, 0, width - 1, 'merge col');
    int(m.rows, 1, MAX_ROWS - m.row, 'merge rows');
    int(m.cols, 1, width - m.col, 'merge cols');
    if (m.rows * m.cols < 2) throw new RangeError('a merge must span at least two cells');
  }
  // Taken by top row, a merge overlaps an earlier one exactly when one of its columns is still covered at its top row.
  // Limit: visits every merged column once, so the cost is the sum of merge widths; keep the open merges in an
  // interval tree if sheets carry thousands of full-width merges.
  const freeFrom = new Int32Array(width);
  for (const m of [...merges].sort((a, b) => a.row - b.row || a.col - b.col)) {
    for (let c = m.col; c < m.col + m.cols; c++) {
      if (freeFrom[c]! > m.row) throw new RangeError(`merge ranges overlap in sheet "${sheet.name}"`);
      freeFrom[c] = m.row + m.rows;
    }
  }
}

function checkImages(images: readonly SheetImage[], width: number): void {
  for (const image of images) {
    int(image.row, 0, MAX_ROWS - 1, 'image row');
    int(image.col, 0, width - 1, 'image col');
    int(image.width, 1, MAX_PX, 'image width');
    int(image.height, 1, MAX_PX, 'image height');
    if (!isPng(image.png)) throw new RangeError('an image must be PNG bytes');
  }
}

/**
 * The sheet as Excel can hold it: itself, or column bands of at most 16,384 columns that each repeat the frozen
 * columns (row headers) and keep each merge's piece inside the band. An image goes to the band holding its anchor
 * column, or to the first band when it is anchored in the frozen columns.
 */
function bands(sheet: Sheet): Sheet[] {
  const frozen = int(sheet.freeze?.cols, 0, MAX_COLS - 1, 'freeze.cols');
  let width = sheet.columns?.length ?? 0;
  for (const row of sheet.rows) width = Math.max(width, cellsOf(row).length);
  checkMerges(sheet, Math.max(width, MAX_COLS));
  checkImages(sheet.images ?? [], Math.max(width, MAX_COLS));
  if (width <= MAX_COLS) return [sheet];
  // At most half the band frozen, so each band adds at least as many columns as it repeats.
  if (frozen > MAX_COLS / 2) {
    throw new RangeError(`sheet "${sheet.name}" freezes ${frozen} columns; a sheet wider than ${MAX_COLS} columns splits into bands only with at most ${MAX_COLS / 2}`);
  }
  const out: Sheet[] = [];
  for (let from = frozen; from < width; from += MAX_COLS - frozen) {
    const to = Math.min(from + MAX_COLS - frozen, width);
    const pick = <T>(list: readonly T[]): T[] => [...list.slice(0, frozen), ...list.slice(from, to)];
    // Original column edge to band column edge; edges outside the band collapse onto its nearest edge.
    const at = (c: number) => (c < frozen ? c : frozen + Math.min(Math.max(c, from), to) - from);
    const merges = (sheet.merges ?? []).flatMap((m) => {
      const col = at(m.col);
      const cols = at(m.col + m.cols) - col;
      return cols > 0 && m.rows * cols >= 2 ? [{ ...m, col, cols }] : [];
    });
    const images = (sheet.images ?? []).flatMap((image) =>
      (image.col < frozen ? from === frozen : image.col >= from && image.col < to) ? [{ ...image, col: at(image.col) }] : [],
    );
    out.push({
      ...sheet,
      rows: sheet.rows.map((row) => ('cells' in row ? { ...row, cells: pick(row.cells) } : pick(row))),
      ...(sheet.columns && { columns: pick(sheet.columns) }),
      merges,
      images,
    });
  }
  return out;
}

/** A cell's note and where it is. */
interface PlacedNote extends SheetNote {
  readonly row: number;
  readonly col: number;
}

/** The notes of the sheet's cells go into `notes`. */
function sheetXml(sheet: Sheet, selected: boolean, strings: SharedStrings, styles: Styles, notes: PlacedNote[]): string {
  if (sheet.rows.length > MAX_ROWS) throw new RangeError(`sheet "${sheet.name}" has ${sheet.rows.length} rows; Excel allows ${MAX_ROWS}`);
  const columns = sheet.columns ?? [];
  const letters: string[] = [];
  const letter = (c: number) => (letters[c] ??= columnLetter(c));

  const rowsXml: string[] = [];
  let maxLevel = 0;
  // Level of the outermost collapsed group still open; rows deeper than it are hidden.
  let collapsedAt = Infinity;
  sheet.rows.forEach((row, r) => {
    const cells = cellsOf(row);
    const level = 'cells' in row ? int(row.level, 0, MAX_LEVEL, 'outline level') : 0;
    const collapsed = 'cells' in row && row.collapsed === true;
    maxLevel = Math.max(maxLevel, level);
    if (level <= collapsedAt) collapsedAt = Infinity;
    const hidden = level > collapsedAt;
    if (!hidden && collapsed) collapsedAt = level;
    let xml = '';
    for (let c = 0; c < cells.length; c++) {
      const cell = cells[c]!;
      xml += cellXml(letter(c) + (r + 1), cell, columns[c]?.format, strings, styles);
      if (isStyled(cell) && cell.note?.text) notes.push({ ...cell.note, row: r, col: c });
    }
    const attrs = `${level ? ` outlineLevel="${level}"` : ''}${hidden ? ' hidden="1"' : ''}${collapsed ? ' collapsed="1"' : ''}`;
    if (xml || attrs) rowsXml.push(`<row r="${r + 1}"${attrs}>${xml}</row>`);
  });

  const freezeRows = int(sheet.freeze?.rows, 0, MAX_ROWS - 1, 'freeze.rows');
  const freezeCols = int(sheet.freeze?.cols, 0, MAX_COLS - 1, 'freeze.cols');
  let pane = '';
  if (freezeRows || freezeCols) {
    const active = freezeRows && freezeCols ? 'bottomRight' : freezeRows ? 'bottomLeft' : 'topRight';
    pane =
      `<pane${freezeCols ? ` xSplit="${freezeCols}"` : ''}${freezeRows ? ` ySplit="${freezeRows}"` : ''}` +
      ` topLeftCell="${columnLetter(freezeCols)}${freezeRows + 1}" activePane="${active}" state="frozen"/><selection pane="${active}"/>`;
  }

  const cols = columns.flatMap((col, c) => {
    if (col.width === undefined) return [];
    if (!(col.width >= 0 && col.width <= 255)) throw new RangeError(`column width must be in 0..255, got ${col.width}`);
    return [`<col min="${c + 1}" max="${c + 1}" width="${col.width}" customWidth="1"/>`];
  });

  const merges = sheet.merges ?? [];
  const ref = (r: number, c: number) => columnLetter(c) + (r + 1);

  return (
    `${XML_HEAD}<worksheet xmlns="${MAIN_NS}" xmlns:r="${REL_NS}">` +
    (maxLevel ? '<sheetPr><outlinePr summaryBelow="0"/></sheetPr>' : '') +
    `<sheetViews><sheetView${selected ? ' tabSelected="1"' : ''} workbookViewId="0">${pane}</sheetView></sheetViews>` +
    `<sheetFormatPr defaultRowHeight="15"${maxLevel ? ` outlineLevelRow="${maxLevel}"` : ''}/>` +
    (cols.length ? `<cols>${cols.join('')}</cols>` : '') +
    `<sheetData>${rowsXml.join('')}</sheetData>` +
    (merges.length
      ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${ref(m.row, m.col)}:${ref(m.row + m.rows - 1, m.col + m.cols - 1)}"/>`).join('')}</mergeCells>`
      : '') +
    (sheet.images?.length ? '<drawing r:id="rId1"/>' : '') +
    (notes.length ? `<legacyDrawing r:id="rId${sheet.images?.length ? 2 : 1}"/>` : '') +
    '</worksheet>'
  );
}

/** A drawing part (ECMA-376 Part 1, 20.5) with one picture per image, each held by a one-cell anchor. */
function drawingXml(images: readonly SheetImage[]): string {
  const anchors = images.map((image, i) => {
    const ext = `cx="${image.width * EMU_PER_PX}" cy="${image.height * EMU_PER_PX}"`;
    return (
      `<xdr:oneCellAnchor><xdr:from><xdr:col>${image.col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${image.row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>` +
      `<xdr:ext ${ext}/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${i + 1}" name="Picture ${i + 1}"${image.alt ? ` descr="${xmlAttr(image.alt)}"` : ''}/>` +
      '<xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>' +
      `<xdr:blipFill><a:blip r:embed="rId${i + 1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>` +
      `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${ext}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic>` +
      '<xdr:clientData/></xdr:oneCellAnchor>'
    );
  });
  return `${XML_HEAD}<xdr:wsDr xmlns:xdr="${XDR_NS}" xmlns:a="${A_NS}" xmlns:r="${REL_NS}">${anchors.join('')}</xdr:wsDr>`;
}

/** A comments part (ECMA-376 Part 1, 18.7): the text and the author of each note. */
function commentsXml(notes: readonly PlacedNote[]): string {
  const authors = new Map<string, number>();
  const list = notes.map((n) => `<comment ref="${columnLetter(n.col)}${n.row + 1}" authorId="${intern(authors, n.author ?? '')}"><text><t xml:space="preserve">${xmlText(cap(n.text, MAX_TEXT))}</t></text></comment>`);
  return `${XML_HEAD}<comments xmlns="${MAIN_NS}"><authors>${[...authors.keys()].map((a) => `<author>${xmlText(a)}</author>`).join('')}</authors><commentList>${list.join('')}</commentList></comments>`;
}

/** Shape ids come in blocks of this many, and a part names the blocks it takes. */
const ID_BLOCK = 1024;

/** The VML part (ECMA-376 Part 4, 19.4) that holds the box of each note: Excel shows no note without one. `block` is the first block of shape ids. */
function notesVml(notes: readonly PlacedNote[], block: number): string {
  const blocks = Array.from({ length: Math.ceil((notes.length + 1) / ID_BLOCK) }, (_, i) => block + i);
  const shapes = notes.map(({ row, col }, i) => {
    // The box stands beside its cell, and inside the sheet.
    const [c, r] = [Math.min(col + 1, MAX_COLS - 4), Math.min(row, MAX_ROWS - 6)];
    return (
      `<v:shape id="_x0000_s${block * ID_BLOCK + i + 1}" type="#_x0000_t202" style="position:absolute;visibility:hidden" fillcolor="#ffffe1" o:insetmode="auto"><v:fill color2="#ffffe1"/><v:textbox style="mso-direction-alt:auto"/>` +
      `<x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/><x:Anchor>${c}, 15, ${r}, 2, ${c + 3}, 15, ${r + 5}, 4</x:Anchor><x:AutoFill>False</x:AutoFill><x:Row>${row}</x:Row><x:Column>${col}</x:Column></x:ClientData></v:shape>`
    );
  });
  return (
    '<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">' +
    `<o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="${blocks.join(',')}"/></o:shapelayout>` +
    '<v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/><v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>' +
    `${shapes.join('')}</xml>`
  );
}

const relsXml = (rels: readonly (readonly [type: string, target: string])[]) =>
  `${XML_HEAD}<Relationships xmlns="${PKG_REL_NS}">${rels.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${REL_NS}/${type}" Target="${target}"/>`).join('')}</Relationships>`;

export interface XlsxOptions {
  /** Default `deflate`; `store` skips compression. */
  readonly compression?: Compression;
}

/** .xlsx file bytes. Text is always written as text, never as a formula. */
export async function toXlsx(workbook: Workbook, options: XlsxOptions = {}): Promise<Uint8Array> {
  if (workbook.sheets.length === 0) throw new RangeError('a workbook needs at least one sheet');
  const legal = sheetNames(workbook.sheets.map((s) => s.name));
  // Band names end in the band number; a name taken earlier gets ` (n)` before the number, the same n for every band.
  const taken = new Set<string>();
  const split = workbook.sheets.flatMap((sheet, i) => {
    const parts = bands(sheet);
    const tails = parts.length === 1 ? [''] : parts.map((_, b) => ` ${b + 1}`);
    // A cut keeps the ` (n)` that `sheetNames` may have added whole and cuts the name before it; a tail that fills the room is cut with the name.
    const [, base, dup = ''] = /^(.*?)( \(\d+\))?$/s.exec(legal[i]!)!;
    const fit = (room: number) =>
      legal[i]!.length <= room ? legal[i]! : dup.length < room ? cap(base!, room - dup.length).replace(/'+$/, '') + dup : cap(legal[i]!, room).replace(/'+$/, '');
    const named = (suffix: string) => tails.map((tail) => fit(MAX_SHEET_NAME - suffix.length - tail.length) + suffix + tail);
    let picked = named('');
    for (let n = 2; picked.some((name) => taken.has(name.toLowerCase())); n++) picked = named(` (${n})`);
    for (const name of picked) taken.add(name.toLowerCase());
    return parts.map((part, b) => ({ sheet: part, name: picked[b]! }));
  });
  const names = split.map((s) => s.name);
  const strings = new SharedStrings();
  const styles = new Styles();
  const notes = split.map((): PlacedNote[] => []);
  const sheets = split.map(({ sheet }, i) => sheetXml(sheet, i === 0, strings, styles, notes[i]!));
  const n = sheets.length;
  const range = (f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i + 1)).join('');

  // Each sheet with images gets drawing<k>.xml, and one with notes the comments and the VML part of its own number;
  // images are numbered across the workbook.
  const drawings: [string, string | Uint8Array][] = [];
  let block = 1;
  let drawingCount = 0;
  let imageCount = 0;
  split.forEach(({ sheet }, i) => {
    const images = sheet.images ?? [];
    const own = notes[i]!;
    const rels: [string, string][] = [];
    if (images.length) rels.push(['drawing', `../drawings/drawing${drawingCount + 1}.xml`]);
    if (own.length) {
      rels.push(['vmlDrawing', `../drawings/vmlDrawing${i + 1}.vml`], ['comments', `../comments${i + 1}.xml`]);
      drawings.push([`xl/comments${i + 1}.xml`, commentsXml(own)], [`xl/drawings/vmlDrawing${i + 1}.vml`, notesVml(own, block)]);
      block += Math.ceil((own.length + 1) / ID_BLOCK);
    }
    if (rels.length) drawings.push([`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, relsXml(rels)]);
    if (!images.length) return;
    const k = ++drawingCount;
    drawings.push(
      [`xl/drawings/drawing${k}.xml`, drawingXml(images)],
      [`xl/drawings/_rels/drawing${k}.xml.rels`, relsXml(images.map((_, j) => ['image', `../media/image${imageCount + j + 1}.png`]))],
      ...images.map((image): [string, Uint8Array] => [`xl/media/image${++imageCount}.png`, image.png]),
    );
  });

  const parts: [string, string | Uint8Array][] = [
    [
      '[Content_Types].xml',
      `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        (imageCount ? '<Default Extension="png" ContentType="image/png"/>' : '') +
        (block > 1 ? '<Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/>' : '') +
        `<Override PartName="/xl/workbook.xml" ContentType="${CT}.sheet.main+xml"/>` +
        range((i) => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="${CT}.worksheet+xml"/>`) +
        `<Override PartName="/xl/styles.xml" ContentType="${CT}.styles+xml"/>` +
        `<Override PartName="/xl/sharedStrings.xml" ContentType="${CT}.sharedStrings+xml"/>` +
        Array.from({ length: drawingCount }, (_, k) => `<Override PartName="/xl/drawings/drawing${k + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`).join('') +
        range((i) => (notes[i - 1]!.length ? `<Override PartName="/xl/comments${i}.xml" ContentType="${CT}.comments+xml"/>` : '')) +
        '</Types>',
    ],
    [
      '_rels/.rels',
      `${XML_HEAD}<Relationships xmlns="${PKG_REL_NS}"><Relationship Id="rId1" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      'xl/workbook.xml',
      `${XML_HEAD}<workbook xmlns="${MAIN_NS}" xmlns:r="${REL_NS}"><bookViews><workbookView/></bookViews><sheets>` +
        range((i) => `<sheet name="${xmlText(names[i - 1]!)}" sheetId="${i}" r:id="rId${i}"/>`) +
        '</sheets></workbook>',
    ],
    [
      'xl/_rels/workbook.xml.rels',
      `${XML_HEAD}<Relationships xmlns="${PKG_REL_NS}">` +
        range((i) => `<Relationship Id="rId${i}" Type="${REL_NS}/worksheet" Target="worksheets/sheet${i}.xml"/>`) +
        `<Relationship Id="rId${n + 1}" Type="${REL_NS}/styles" Target="styles.xml"/>` +
        `<Relationship Id="rId${n + 2}" Type="${REL_NS}/sharedStrings" Target="sharedStrings.xml"/>` +
        '</Relationships>',
    ],
    ...sheets.map((xml, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, xml]),
    ['xl/styles.xml', styles.xml()],
    ['xl/sharedStrings.xml', strings.xml()],
    ...drawings,
  ];
  return zip(
    parts.map(([name, data]) => ({ name, data: typeof data === 'string' ? utf8(data) : data })),
    options,
  );
}
