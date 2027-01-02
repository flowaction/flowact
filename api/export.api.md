# @flowact/export API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export interface BorderLine {
    readonly style: 'thin' | 'medium' | 'thick' | 'dashed' | 'dotted' | 'double' | 'hair' | 'mediumDashed' | 'dashDot' | 'mediumDashDot' | 'dashDotDot' | 'mediumDashDotDot' | 'slantDashDot';
    readonly color?: HexColor;
}

export type Cell = CellValue | StyledCell;

export interface CellBorder {
    readonly left?: BorderLine;
    readonly right?: BorderLine;
    readonly top?: BorderLine;
    readonly bottom?: BorderLine;
}

export interface CellStyle {
    readonly bold?: boolean;
    readonly italic?: boolean;
    readonly format?: NumberFormat;
    readonly formatCode?: string;
    readonly fill?: HexColor;
    readonly color?: HexColor;
    readonly border?: CellBorder;
    readonly align?: 'left' | 'center' | 'right' | 'justify';
    readonly verticalAlign?: 'top' | 'center' | 'bottom' | 'justify';
    readonly wrap?: boolean;
}

export type CellValue = string | number | boolean | DateParts | null;

export interface CheckRowsOptions {
    readonly onProgress?: (done: number, total: number) => void;
    readonly signal?: {
        throwIfAborted(): void;
    };
}

export interface CheckedRow {
    readonly row: number;
    readonly values: Readonly<Record<string, ImportValue>>;
    readonly problems: readonly ImportProblem[];
}

export interface Column {
    readonly width?: number;
    readonly format?: NumberFormat;
    readonly formatCode?: string;
}

export type Compression = 'deflate' | 'store';

export type ConditionalFormat = {
    readonly ranges: readonly SheetRange[];
} & ({
    readonly kind: 'compare';
    readonly op: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'atLeast' | 'atMost' | 'between';
    readonly value: number | string;
    readonly to?: number | string;
    readonly style: ConditionalStyle;
} | {
    readonly kind: 'text';
    readonly op: 'contains' | 'notContains' | 'startsWith' | 'endsWith';
    readonly text: string;
    readonly style: ConditionalStyle;
} | {
    readonly kind: 'formula';
    readonly formula: string;
    readonly style: ConditionalStyle;
} | {
    readonly kind: 'rank';
    readonly count: number;
    readonly pick?: 'largest' | 'smallest';
    readonly style: ConditionalStyle;
} | {
    readonly kind: 'average';
    readonly side: 'over' | 'under';
    readonly style: ConditionalStyle;
} | {
    readonly kind: 'scale';
    readonly colors: readonly [
        HexColor,
        HexColor
    ] | readonly [
        HexColor,
        HexColor,
        HexColor
    ];
} | {
    readonly kind: 'bar';
    readonly color: HexColor;
});

export type ConditionalFormats = ((internal: never) => unknown) & {
    readonly [conditionalBrand]: true;
};

export type ConditionalStyle = Pick<CellStyle, 'bold' | 'italic' | 'fill' | 'color'>;

export interface CsvOptions {
    readonly delimiter?: string;
    readonly bom?: boolean;
    readonly escapeFormulas?: boolean;
}

export declare const DEFAULT_IMPORT_MESSAGES: ImportMessages;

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

export type ImportErrorCode = 'max-bytes' | 'max-rows' | 'max-cells' | 'max-uncompressed' | 'unterminated-quote' | 'corrupt-zip' | 'zip64' | 'encrypted' | 'unsupported-compression' | 'not-xlsx' | 'doctype' | 'bad-xml' | 'max-columns' | 'not-table' | 'no-rows';

export interface ImportField {
    readonly key: string;
    readonly label: string;
    readonly names?: readonly string[];
    readonly type?: ImportFieldType;
    readonly required?: boolean;
    readonly options?: readonly (string | {
        readonly value: string;
        readonly label: string;
    })[];
    readonly yes?: readonly string[];
    readonly no?: readonly string[];
    readonly validate?: (value: Exclude<ImportValue, null>, values: Readonly<Record<string, ImportValue>>) => string | null;
}

export type ImportFieldType = 'text' | 'number' | 'date' | 'set' | 'boolean';

export type ImportMatch = Readonly<Record<string, number>>;

export interface ImportMessages {
    readonly required: string;
    number(text: string): string;
    date(text: string): string;
    option(text: string, options: readonly string[], more: number): string;
    boolean(text: string): string;
    reading(text: string): string;
    cell(text: string): string;
    refused(why: ImportRefusalReason): string;
}

export interface ImportPlan {
    readonly fields: readonly ImportField[];
    readonly match: ImportMatch;
    readonly readings?: ImportReadings;
    readonly messages?: Partial<ImportMessages>;
}

export interface ImportProblem {
    readonly row: number;
    readonly column?: number;
    readonly key: string;
    readonly code: ImportProblemCode;
    readonly message: string;
}

export type ImportProblemCode = 'required' | 'number' | 'date' | 'option' | 'boolean' | 'reading' | 'cell' | 'invalid';

export interface ImportQuestion {
    readonly key: string;
    readonly column: number;
    readonly type: 'date' | 'number';
    readonly text: string;
    readonly row: number;
    readonly choices: readonly {
        readonly reading: ImportReading;
        readonly value: string | number | null;
        readonly problems: number;
    }[];
    readonly suggested?: ImportReading;
}

export type ImportReading = 'dmy' | 'mdy' | 'ymd' | 'point' | 'comma';

export type ImportReadings = Readonly<Record<string, ImportReading>>;

export type ImportRefusalReason = 'large' | 'locked' | 'kind' | 'damaged' | 'empty';

export interface ImportRow {
    readonly row: number;
    readonly cells: readonly ImportValue[];
}

export interface ImportTable {
    readonly columns: readonly string[];
    readonly rows: readonly ImportRow[];
    readonly sheets: readonly string[];
    readonly encoding?: string;
}

export type ImportValue = string | number | boolean | null;

export interface LegendEntry {
    readonly label: string;
    readonly mark: 'bar' | 'line' | 'diamond';
    readonly color: string;
    readonly border?: string;
}

export interface ListValidation extends SheetRange {
    readonly list: readonly (string | number)[];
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

export interface NumberInText {
    readonly value: number | undefined;
    readonly unit: string;
    readonly ways: readonly number[];
}

export interface NumberReader {
    read(text: string): NumberInText | undefined;
    write(value: number): string;
}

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

export interface ReadTableOptions {
    readonly maxBytes?: number;
    readonly maxRows?: number;
    readonly maxColumns?: number;
    readonly maxCells?: number;
    readonly sheet?: string;
    readonly encoding?: string;
}

export interface ReadXlsxOptions {
    readonly maxUncompressedBytes?: number;
    readonly maxCells?: number;
    readonly full?: boolean;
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
    readonly held?: boolean;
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
    readonly bottom?: number;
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
    readonly autoFilter?: SheetRange;
    readonly validations?: readonly ListValidation[];
    readonly conditionalFormats?: ConditionalFormats;
    readonly print?: SheetPrint;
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

export interface SheetPrint {
    readonly titles?: {
        readonly rows?: number;
        readonly cols?: number;
    };
    readonly size?: 'A3' | 'A4' | 'A5' | 'Letter' | 'Legal' | 'Tabloid';
    readonly orientation?: 'portrait' | 'landscape';
    readonly fit?: {
        readonly width?: number;
        readonly height?: number;
    };
    readonly margins?: {
        readonly left?: number;
        readonly right?: number;
        readonly top?: number;
        readonly bottom?: number;
    };
}

export type SheetRange = MergeRange;

export interface SheetRow {
    readonly cells: readonly Cell[];
    readonly level?: number;
    readonly collapsed?: boolean;
}

export interface StyledCell {
    readonly value: CellValue;
    readonly formula?: string;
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

export declare const checkRow: (row: ImportRow, plan: ImportPlan) => CheckedRow;

export declare function checkRows(rows: readonly ImportRow[], plan: ImportPlan, { onProgress, signal }?: CheckRowsOptions): Promise<readonly CheckedRow[]>;

export declare function columnLetter(index: number): string;

export declare function conditionalFormats(formats: readonly ConditionalFormat[]): ConditionalFormats;

export declare function crc32(data: Uint8Array): number;

export declare function cssStripes(css: string | undefined): ((box: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}) => SceneClip) | undefined;

export declare function currencyFormat(currency: string, locale?: string): string;

export declare function dateFromSerial(serial: number): DateParts | null;

export declare function dateSerial(date: DateParts): number | null;

export declare function decodeXml(s: string): string;

export declare function importQuestions(rows: readonly ImportRow[], fields: readonly ImportField[], match: ImportMatch): readonly ImportQuestion[];

export declare function importRefusal(error: unknown, messages?: Partial<ImportMessages>): string;

export declare function layoutText(text: string, fonts: readonly Font[], options: TextOptions): TextLayout;

export declare function matchColumns(columns: readonly string[], fields: readonly ImportField[]): ImportMatch;

export declare function numberReader(locale?: string): NumberReader;

export declare function pageFrame({ title, pageNumber, legend }: PageFrameOptions): PageFrame;

export declare function paginate(scene: Scene, options?: PageOptions): Scene[];

export declare function parseCsv(text: string, options?: ParseCsvOptions): ParsedCsv;

export declare function readFont(bytes: Uint8Array, options?: ReadFontOptions): Font;

export declare function readTable(file: Uint8Array | {
    readonly size: number;
    arrayBuffer(): Promise<ArrayBuffer>;
}, options?: ReadTableOptions): Promise<ImportTable>;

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
