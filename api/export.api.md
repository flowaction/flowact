# @flowact/export API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export type Cell = CellValue | StyledCell;

export interface CellStyle {
    readonly bold?: boolean;
    readonly format?: NumberFormat;
    readonly fill?: HexColor;
    readonly color?: HexColor;
}

export type CellValue = string | number | boolean | DateParts | null;

export interface Column {
    readonly width?: number;
    readonly format?: NumberFormat;
}

export type Compression = 'deflate' | 'store';

export interface CsvOptions {
    readonly delimiter?: string;
    readonly bom?: boolean;
    readonly escapeFormulas?: boolean;
}

export interface DateParts {
    readonly y: number;
    readonly m: number;
    readonly d: number;
}

export interface Font {
    readonly bytes: Uint8Array;
    readonly face: number;
    readonly name: string;
    readonly outline: FontOutline;
    readonly unitsPerEm: number;
    readonly ascent: number;
    readonly descent: number;
    readonly glyphCount: number;
    glyph(codePoint: number): number;
    advance(glyph: number): number;
}

export type FontOutline = 'glyf' | 'cff';

export interface FontSubset {
    readonly bytes: Uint8Array;
    readonly glyphs: readonly number[];
}

export type HexColor = `#${string}`;

export declare class ImportError extends Error {
    readonly name = "ImportError";
    readonly code: ImportErrorCode;
    constructor(code: ImportErrorCode, message: string);
}

export type ImportErrorCode = 'max-bytes' | 'max-rows' | 'max-cells' | 'max-uncompressed' | 'unterminated-quote' | 'corrupt-zip' | 'zip64' | 'encrypted' | 'unsupported-compression' | 'not-xlsx' | 'doctype' | 'bad-xml';

export interface LegendEntry {
    readonly label: string;
    readonly mark: 'bar' | 'line' | 'diamond';
    readonly color: string;
    readonly border?: string;
}

export interface MergeRange {
    readonly row: number;
    readonly col: number;
    readonly rows: number;
    readonly cols: number;
}

export interface MissingGlyph {
    readonly char: string;
    readonly codePoint: number;
    readonly line: number;
}

export type NumberFormat = 'general' | 'integer' | 'decimal' | 'thousands' | 'thousands-decimal' | 'percent' | 'percent-decimal' | 'date' | 'datetime' | 'time' | 'duration' | 'text';

export declare class OutputError extends Error {
    readonly name = "OutputError";
    readonly code: OutputErrorCode;
    readonly lines: readonly RefusedTextLine[];
    constructor(code: OutputErrorCode, message: string, lines?: readonly RefusedTextLine[]);
}

export type OutputErrorCode = 'font-format' | 'color' | 'image' | 'rtl-direction' | 'rtl-text';

export interface PageFrame {
    height(scene: Scene, width: number): number;
    draw(scene: Scene, width: number, page: number, pages: number): {
        readonly items: readonly SceneItem[];
        readonly missing?: readonly MissingGlyph[];
    };
}

export interface PageFrameOptions {
    readonly title?: readonly {
        readonly label: string;
        readonly value: string;
    }[];
    readonly pageNumber?: boolean | ((page: number, pages: number) => string);
    readonly legend?: boolean | readonly LegendEntry[];
}

export interface PageOptions {
    readonly size?: PageSize;
    readonly orientation?: 'portrait' | 'landscape';
    readonly margin?: number;
    readonly scale?: number | 'fit-width' | {
        readonly pages: number;
    };
    readonly frame?: PageFrame;
}

export type PageSize = 'A4' | 'A3' | 'A2' | 'A1' | 'A0' | 'Letter' | 'Tabloid' | 'ANSI C' | 'ANSI D' | 'ANSI E' | {
    readonly width: number;
    readonly height: number;
};

export interface ParseCsvOptions {
    readonly delimiter?: string;
    readonly maxBytes?: number;
    readonly maxRows?: number;
    readonly maxCells?: number;
}

export interface ParsedCsv {
    readonly rows: string[][];
    readonly delimiter: string;
    readonly ragged: readonly RaggedRow[];
}

export interface PdfOptions {
    readonly title?: string;
    readonly lang?: string;
}

export interface RaggedRow {
    readonly row: number;
    readonly cells: number;
}

export interface ReadFontOptions {
    readonly face?: number;
}

export interface ReadXlsxOptions {
    readonly maxUncompressedBytes?: number;
    readonly maxCells?: number;
}

export interface RefusedTextLine {
    readonly page: number;
    readonly line: number;
    readonly text: string;
    readonly codePoints: readonly number[];
}

export type Row = readonly Cell[] | SheetRow;

export interface Scene {
    readonly width: number;
    readonly height: number;
    readonly direction: 'ltr' | 'rtl';
    readonly lang: string;
    readonly title: string;
    readonly fonts: readonly Font[];
    readonly items: readonly SceneItem[];
    readonly bands: SceneBands;
    readonly repeat: SceneRepeat;
    readonly legend?: readonly LegendEntry[];
    readonly missing: readonly MissingGlyph[];
}

export interface SceneBands {
    readonly rows: readonly number[];
    readonly columns: readonly number[];
}

export interface SceneClip {
    readonly kind: 'clip';
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly items: readonly SceneItem[];
}

export interface SceneGroup {
    readonly kind: 'group';
    readonly role: SceneRole;
    readonly name?: string;
    readonly items: readonly SceneItem[];
}

export interface SceneImage {
    readonly kind: 'image';
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly png: Uint8Array;
    readonly alt?: string;
}

export type SceneItem = SceneRect | SceneLine | ScenePath | SceneText | SceneImage | SceneClip | SceneGroup;

export interface SceneLine {
    readonly kind: 'line';
    readonly x1: number;
    readonly y1: number;
    readonly x2: number;
    readonly y2: number;
    readonly stroke: string;
    readonly strokeWidth: number;
    readonly dash?: readonly number[];
    readonly opacity?: number;
}

export interface SceneOptions {
    readonly fonts: readonly Font[];
    readonly theme?: 'screen' | 'default' | ((name: string) => string | undefined);
    readonly title?: string;
    readonly visible?: boolean;
}

export interface ScenePath {
    readonly kind: 'path';
    readonly d: string;
    readonly fill?: string;
    readonly stroke?: string;
    readonly strokeWidth?: number;
    readonly dash?: readonly number[];
    readonly arrow?: boolean;
    readonly opacity?: number;
}

export interface SceneRect {
    readonly kind: 'rect';
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly fill?: string;
    readonly stroke?: string;
    readonly strokeWidth?: number;
    readonly radius?: number;
    readonly dash?: readonly number[];
    readonly opacity?: number;
}

export interface SceneRepeat {
    readonly top: number;
    readonly start: number;
}

export type SceneRole = 'table' | 'row' | 'cell' | 'header' | 'figure' | 'paragraph' | 'artifact';

export interface SceneText {
    readonly kind: 'text';
    readonly x: number;
    readonly y: number;
    readonly text: string;
    readonly size: number;
    readonly weight: 400 | 600 | 700;
    readonly fill: string;
    readonly anchor: 'start' | 'middle' | 'end';
    readonly width: number;
    readonly runs: readonly SceneTextRun[];
}

export interface SceneTextRun {
    readonly font: number | null;
    readonly text: string;
    readonly width: number;
}

export interface Sheet {
    readonly name: string;
    readonly rows: readonly Row[];
    readonly columns?: readonly Column[];
    readonly freeze?: {
        readonly rows?: number;
        readonly cols?: number;
    };
    readonly merges?: readonly MergeRange[];
    readonly images?: readonly SheetImage[];
}

export interface SheetImage {
    readonly png: Uint8Array;
    readonly row: number;
    readonly col: number;
    readonly width: number;
    readonly height: number;
    readonly alt?: string;
}

export interface SheetNote {
    readonly text: string;
    readonly author?: string;
}

export interface SheetRow {
    readonly cells: readonly Cell[];
    readonly level?: number;
    readonly collapsed?: boolean;
}

export interface StyledCell {
    readonly value: CellValue;
    readonly style?: CellStyle;
    readonly note?: SheetNote;
}

export interface SvgOptions {
    readonly fonts?: 'embed' | 'name';
}

export interface TextLayout {
    readonly lines: readonly TextLine[];
    readonly missing: readonly MissingGlyph[];
    readonly ellipsis: boolean;
}

export interface TextLine {
    readonly text: string;
    readonly width: number;
    readonly runs: readonly TextRun[];
}

export interface TextOptions {
    readonly size: number;
    readonly maxWidth?: number;
    readonly maxLines?: number;
    readonly locale?: string;
}

export interface TextRun {
    readonly font: number | null;
    readonly text: string;
    readonly width: number;
}

export interface UnzipOptions {
    readonly maxUncompressedBytes?: number;
}

export interface Workbook {
    readonly sheets: readonly Sheet[];
}

export interface XlsxOptions {
    readonly compression?: Compression;
}

export declare class XmlScanner {
    #private;
    name: string;
    parent: string;
    text: string;
    start: number;
    end: number;
    constructor(xml: string);
    next(): XmlToken;
    attr(name: string): string | undefined;
}

export type XmlToken = 'open' | 'close' | 'text' | 'end';

export interface ZipArchive {
    readonly names: readonly string[];
    read(name: string): Promise<Uint8Array | undefined>;
}

export interface ZipEntry {
    readonly name: string;
    readonly data: Uint8Array;
}

export declare function columnLetter(index: number): string;

export declare function crc32(data: Uint8Array): number;

export declare function cssStripes(css: string | undefined): ((box: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}) => SceneClip) | undefined;

export declare function dateFromSerial(serial: number): DateParts | null;

export declare function dateSerial(date: DateParts): number | null;

export declare function decodeXml(s: string): string;

export declare function layoutText(text: string, fonts: readonly Font[], options: TextOptions): TextLayout;

export declare function pageFrame({ title, pageNumber, legend }: PageFrameOptions): PageFrame;

export declare function paginate(scene: Scene, options?: PageOptions): Scene[];

export declare function parseCsv(text: string, options?: ParseCsvOptions): ParsedCsv;

export declare function readFont(bytes: Uint8Array, options?: ReadFontOptions): Font;

export declare function readXlsx(bytes: Uint8Array, options?: ReadXlsxOptions): Promise<Workbook>;

export declare function sheetNames(names: readonly string[]): string[];

export declare function subsetCff(font: Font, glyphs: readonly number[]): FontSubset;

export declare function subsetGlyf(font: Font, used: Iterable<number>): FontSubset;

export declare function textDirection(text: string): 'ltr' | 'rtl';

export declare function toCsv(rows: readonly Row[], options?: CsvOptions): string;

export declare function toPdf(pages: readonly Scene[], options?: PdfOptions): Promise<Uint8Array>;

export declare function toSvg(scene: Scene, options?: SvgOptions): string;

export declare function toXlsx(workbook: Workbook, options?: XlsxOptions): Promise<Uint8Array>;

export declare function unzip(bytes: Uint8Array, options?: UnzipOptions): ZipArchive;

export declare function zip(entries: readonly ZipEntry[], options?: {
    compression?: Compression;
}): Promise<Uint8Array>;
```
