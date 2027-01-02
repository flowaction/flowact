# flowact/export

A pure package that writes and reads CSV and XLSX in the browser and Node, splits output scenes into pages and writes them as SVG and PDF, and reads fonts to measure the width of lines of text. It has no DOM, no network, and no external dependencies.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/export`.

## Purpose

This package writes xlsx directly inside the process. The read side is used by the CSV and Excel file import of Grid.

## API

```ts
import { parseCsv, readXlsx, toCsv, toXlsx, ImportError, type Sheet } from 'flowact/export';

const sheet: Sheet = {
  name: 'Report',
  columns: [{ width: 24 }, { format: 'decimal' }, { format: 'percent' }],
  freeze: { rows: 1 },
  merges: [{ row: 0, col: 0, rows: 1, cols: 2 }],
  rows: [
    [{ value: 'Name', style: { bold: true } }, null, { value: 'Ratio', style: { bold: true } }],
    { cells: ['Group A', 3, 0.5], level: 0, collapsed: true },
    { cells: ['Item', 1.25, 0.1, { y: 2026, m: 11, d: 5 }], level: 1 },
  ],
  images: [{ png: chartPng, row: 0, col: 4, width: 480, height: 240, alt: 'Monthly ratio chart' }],
};
const csv = toCsv(sheet.rows, { delimiter: ';', bom: true });
const bytes = await toXlsx({ sheets: [sheet] }); // Uint8Array

const { rows, delimiter, ragged } = parseCsv(csv); // string[][], inferred delimiter, records with a different column count
const workbook = await readXlsx(bytes); // the Workbook shape that toXlsx accepts
try {
  await readXlsx(file);
} catch (e) {
  if (e instanceof ImportError && e.code === 'encrypted') {
    // password-protected workbook
  }
}
```

- Data shape. A workbook is a list of sheets. A sheet has a name, columns (width in characters, default number format), rows, frozen rows and columns, and merge ranges. A row is an array of cells or `{ cells, level, collapsed }`.
- [Borders, currencies, formulas, filters, lists, and print settings](#looks-formulas-and-page-setup) are fields of the same sheet.
- A cell value is `string | number | boolean | { y, m, d } | null`. A date is a `{ y, m, d }` without a time zone, or a serial number with the `date` format.
- Style is a closed table. It allows only `bold`, `italic`, `border`, `align`, `verticalAlign`, `wrap`, a `formatCode`, one `NumberFormat` (`general`, `integer` 0, `decimal` 0.00, `thousands` #,##0, `thousands-decimal`, `percent` 0%, `percent-decimal`, `date` yyyy-mm-dd, `datetime`, `time` h:mm, `duration` [h]:mm, `text` @), fill color `fill`, and text color `color`. A color is a `HexColor` (`#rrggbb`). The type blocks color names and `rgb()`, and `toXlsx` rejects values that are not six hex digits (`#abc`, `#rrggbbaa`, and so on) with `RangeError`. It does not accept arbitrary CSS.
- `duration` shows a value in days as hours and minutes that keep adding up past 24 hours (`1.5` is `36:00`). It is written as custom id 166. A caller that holds a duration in minutes passes `minutes / 1440` as the value, so Excel gets a number cell it can add and compare.
- Images are the `images` list. Each entry has PNG bytes, the cell where the top-left corner sits (`row`, `col`, from 0), the displayed size (`width`, `height`, integer pixels at 96 dpi), and an `alt` that screen readers read. The image is stretched or shrunk to the given size regardless of the PNG's original size. A later image in the list is drawn on top of an earlier one.
- A cell `{ value, note: { text, author? } }` has a note, which `toXlsx` writes as a cell note and `readXlsx` reads back. An empty cell takes one with `value: null`. `toCsv` leaves notes out.
- Group and tree rows become an Excel outline through `level` (0 to 7). Deeper rows below a row with `collapsed: true` are written as hidden. To match the grid shape where the summary row is on top, it writes `summaryBelow="0"`.
- Every read error is an `ImportError`, distinguished by `code`. `max-bytes`, `max-rows`, `max-cells`, and `max-uncompressed` are the names of the exceeded option. The others are `unterminated-quote`, `corrupt-zip`, `zip64`, `encrypted`, `unsupported-compression`, `not-xlsx`, `doctype`, `bad-xml`, and from `readTable` also `max-columns`, `not-table`, and `no-rows`.
- Helper functions. `columnLetter(0) === 'A'`, `dateSerial({ y, m, d })`, `dateFromSerial(serial)`, `sheetNames(names)`, `crc32(bytes)`, `zip(entries)`, `unzip(bytes)`.

| type | Shape |
|---|---|
| `Workbook`, `Sheet` | `{ sheets }`, `{ name, rows, columns?, freeze?: { rows?, cols? }, merges?, images?, autoFilter?, validations?, conditionalFormats?, print? }` |
| `SheetImage` | `{ png, row, col, width, height, alt? }`. `png` is a `Uint8Array` |
| `Column` | `{ width?, format?, formatCode? }`. Width is in characters |
| `MergeRange`, `SheetRange` | `{ row, col, rows, cols }`. Counted from 0 |
| `ListValidation` | A `SheetRange` with its `list` of strings and numbers |
| `ConditionalFormats`, `ConditionalFormat`, `ConditionalStyle` | What `conditionalFormats([...])` makes, one entry of its list, and the look of one: `{ bold?, italic?, fill?, color? }`. See [Conditional formats](#conditional-formats) |
| `SheetPrint` | `{ titles?: { rows?, cols? }, size?, orientation?, fit?: { width?, height? }, margins?: { left?, right?, top?, bottom? } }` |
| `Row`, `SheetRow` | `Cell[]` or `{ cells, level?, collapsed? }` |
| `Cell`, `CellValue`, `StyledCell`, `CellStyle` | A `CellValue` or `{ value, formula?, style?, note? }`. style is `{ bold?, italic?, format?, formatCode?, fill?, color?, border?, align?, verticalAlign?, wrap? }` |
| `CellBorder`, `BorderLine` | `{ left?, right?, top?, bottom? }`, each `{ style, color? }` |
| `SheetNote` | `{ text, author? }` |
| `HexColor` | `` `#${string}` ``. `#rrggbb` sRGB color |
| `DateParts` | `{ y, m, d }`. A date without a time zone |
| `CsvOptions` | `{ delimiter?, bom?, escapeFormulas? }` of `toCsv` |
| `ParseCsvOptions`, `ParsedCsv`, `RaggedRow` | `{ delimiter?, maxBytes?, maxRows?, maxCells? }` of `parseCsv` and its result `{ rows, delimiter, ragged }`. A `ragged` entry is `{ row, cells }` |
| `XlsxOptions`, `Compression` | `{ compression?: 'deflate' \| 'store' }` of `toXlsx`. `zip(entries, { compression })` takes the same values |
| `ReadXlsxOptions` | `{ maxUncompressedBytes?, maxCells?, full? }` of `readXlsx` |
| `ImportErrorCode` | The values of `ImportError.code`. The list above |
| `ZipEntry`, `ZipArchive`, `UnzipOptions` | The input `{ name, data }` of `zip`, and the result `{ names, read(name) }` of `unzip(bytes, { maxUncompressedBytes? })` |

## Import from a file

Six functions take a file of a user to values your records hold. They draw nothing and save nothing, and an app that does not import them carries none of them. [The guide](https://flowact-docs.vercel.app/guides/import-file/) has a screen on them for React, Vue, Svelte, and Angular.

```ts
import { checkRows, importQuestions, importRefusal, matchColumns, readTable, type ImportField } from 'flowact/export';

const fields: ImportField[] = [
  { key: 'name', label: 'Customer', names: ['Client'], required: true },
  { key: 'due', label: 'Due', type: 'date' },
  { key: 'total', label: 'Total', type: 'number', validate: (total) => (Number(total) < 0 ? 'Use 0 or more' : null) },
  { key: 'state', label: 'Status', type: 'set', options: ['Open', { value: 'done', label: 'Done' }] },
  { key: 'paid', label: 'Paid', type: 'boolean' },
];
const table = await readTable(file);                            // a File or its bytes. importRefusal(error) says why it was refused
const match = matchColumns(table.columns, fields);              // { name: 0, due: 2 }: the index of the column of each field
const questions = importQuestions(table.rows, fields, match);   // ask the user, and keep the answers by field
const readings = { due: 'dmy', total: 'comma' } as const;
const rows = await checkRows(table.rows, { fields, match, readings }, { onProgress, signal });
rows[0]; // { row: 2, values: { name: 'Ada', due: null, ... }, problems: [{ row: 2, column: 2, key: 'due', code: 'date', message: '"soon" is not a date' }] }
```

- `readTable(file, { maxBytes?, maxRows?, maxColumns?, maxCells?, sheet?, encoding? })` tells XLSX from text by content. The first row that is not empty has the names, and empty rows are left out, while `row` stays the number a spreadsheet shows. The limits are 32 MiB, 100,000 rows, 200 columns, and 2,097,152 cells, and a file past one is refused with `max-bytes`, `max-rows`, `max-columns`, or `max-cells`. So a file of 100,000 rows may have 20 columns; raise `maxCells` for a larger one. Without `sheet` the first sheet with rows is read, and a hidden one only when no other has any. A picture or another file that is no table gives `not-table`, and an empty one `no-rows`.
- No formula runs. A cell with a formula has the result the file holds, or its text where the file holds none. Dates of a workbook come as ISO text, with the time where the cell holds one, also one its format does not show. An elapsed time comes as text, such as `36:00:00`, because the file holds it in days.
- Text is read as UTF-8 or UTF-16. What is neither is read as `encoding`, `windows-1252` unless you say another, and the result names the one used.
- `matchColumns` compares the label, the key, and `names` of a field with the names in the file. Case, spaces, and signs do not count. No column goes to two fields.
- `importQuestions` gives one question for a column with a date or a number that can be read in two ways, such as `03/04/2026` or `1.234`. Each has the first such cell, what it is under each answer, and how many cells each answer cannot read. `suggested` is there when only one answer reads every cell. Show it as chosen and let the user change it. A year of two digits is always asked about, and is read as 1950 to 2049.
- `checkRows` works in slices of about 16 ms with room between them, so the page stays in use. `checkRow` checks one row again after an edit. A cell that needs an answer and has none is a problem with the code `reading`, so nothing is guessed.
- Dates are read with the year first or last, in digits, with `-`, `/`, or `.` between, and with a time after them. Names of months are not read. A number has an optional currency sign and group separators. Percent signs, large numbers with an exponent, such as `1.23E+11`, and numbers with more digits than a number holds, such as that of a card, are problems and not silently changed. A text of more than 100 characters is no date and no number.
- The codes of a problem are `required`, `number`, `date`, `option`, `boolean`, `reading`, `cell` (an error of the spreadsheet such as `#REF!`), and `invalid` (your `validate`). `messages` in the plan replaces their words, and each language pack of `flowact/locales` has them as `fileImport`.
- `numberReader(locale?)` reads one number as a locale writes it, as the Grid does for what is typed and pasted. `read('€1.234,50')` of `de-DE` gives `{ value: 1234.5, unit: '€', ways }`: no `value` where the locale does not write it that way (`1.5`), and in `ways` what the text may mean elsewhere. `write(1234.5)` gives `1234,5`.
- All of it runs in a worker too, except the functions you pass in `validate`. Reading a workbook is one long task, so a page that takes large ones reads them there.

| type | Shape |
|---|---|
| `ImportField`, `ImportFieldType` | `{ key, label, names?, type?, required?, options?, yes?, no?, validate? }`. type is `'text' \| 'number' \| 'date' \| 'set' \| 'boolean'` |
| `ImportTable`, `ImportRow`, `ImportValue` | `{ columns, rows, sheets, encoding? }`, `{ row, cells }`, and `string \| number \| boolean \| null` |
| `ReadTableOptions` | The limits, the sheet, and the encoding of `readTable` |
| `ImportMatch`, `ImportReadings`, `ImportReading` | The column and the answer of each field by key. An answer is `'dmy' \| 'mdy' \| 'ymd' \| 'point' \| 'comma'` |
| `ImportQuestion` | `{ key, column, type, text, row, choices: { reading, value, problems }[], suggested? }` |
| `ImportPlan`, `CheckRowsOptions` | `{ fields, match, readings?, messages? }` and `{ onProgress?, signal? }` |
| `CheckedRow`, `ImportProblem`, `ImportProblemCode` | `{ row, values, problems }` and `{ row, column?, key, code, message }` |
| `ImportMessages`, `ImportRefusalReason` | The words, English in `DEFAULT_IMPORT_MESSAGES`, and why a file is refused: `'large' \| 'locked' \| 'kind' \| 'damaged' \| 'empty'` |

## Looks, formulas, and page setup

```ts
import { currencyFormat, toXlsx, type Sheet } from 'flowact/export';

const line = { style: 'thin', color: '#808080' } as const;
const sheet: Sheet = {
  name: 'Offer',
  columns: [{ width: 30 }, { formatCode: currencyFormat('EUR', 'de-DE') }, { width: 12 }],
  freeze: { rows: 1 },
  rows: [
    ['Item', 'Price', 'State'].map((value) => ({ value, style: { bold: true, border: { bottom: line } } })),
    ['Desk', 420, 'Open'],
    ['Chair', 180.5, 'Done'],
    [{ value: 'Sum', style: { italic: true, align: 'right' } }, { value: 600.5, formula: 'SUM(B2:B3)' }],
  ],
  autoFilter: { row: 0, col: 0, rows: 3, cols: 3 },
  validations: [{ row: 1, col: 2, rows: 2, cols: 1, list: ['Open', 'Done'] }],
  print: { titles: { rows: 1 }, size: 'A4', orientation: 'landscape', fit: { width: 1 } },
};
const bytes = await toXlsx({ sheets: [sheet] }); // the same call in a browser and in Node
```

- **Formulas.** Only `formula` is ever a formula. Text that starts with `=`, `+`, `-`, or `@` is written as text, so a value a user typed cannot run. Write the formula yourself and never join text from a user into it: put that text in a cell and name the cell. It has English function names, commas between arguments, and no `=`; a leading `=` is taken off. `toXlsx` does not check or calculate it. `value` beside it is the result that shows until a program calculates the file, and the one `toCsv` writes; a file with a formula asks the program to calculate when it opens. With `value: null` a program that only previews files shows an empty cell. Functions newer than the file format need their prefix, such as `_xlfn.XLOOKUP`.
- **Number formats.** `formatCode` is a code of the file format, used in place of `format`. A `,` and a `.` in it stand for the separators of whoever opens the file, so one file shows `1,234.50` to one reader and `1.234,50` to another. A code with an open quote or bracket, or with more than four sections, is a `RangeError`, since Excel offers to repair such a file. Excel holds about 200 different codes in a workbook; that number is not checked.
- **Currency.** `currencyFormat(currency, locale)` makes such a code from `Intl`: the sign and its side, the number of decimals, and the place of the minus. Groups are of three digits in every locale.
- **Borders and alignment.** A border has a `style` for each side that has a line: `thin`, `medium`, `thick`, `dashed`, `dotted`, `double`, `hair`, and the dash and dot kinds of the type. `align` is `left`, `center`, `right`, or `justify`, and `verticalAlign` is `top`, `center`, `bottom`, or `justify`. Left and right are those of the screen in a right-to-left sheet too. The edges of a merged cell take their lines from the cells under them, so give each of those its border.
- **Filter.** `autoFilter` puts filter buttons on the first row of its range. It filters nothing yet.
- **Lists.** A cell in `validations` offers its `list` and refuses another typed value; a pasted one is not checked. A list of more than 255 characters, or with a comma, a quote, or an edge space in a value, does not fit in the place the format has for it. `toXlsx` writes those on a hidden sheet named `flowact_lists`, which `readXlsx` takes back into the validations.
- **Print.** `titles` are the rows at the top and columns at the start that repeat on each page, in the shape of `freeze`. `fit` shrinks the sheet to a number of pages. Margins are inches. Headers, footers, and a print area are not written.
- In a sheet wider than 16,384 columns, which is split, filters, lists, and titles go to each part. A formula there is a `RangeError`, because its references would name other columns.
- **Reading back.** `readXlsx` gives `autoFilter`, `validations`, and `print`. The looks and formulas of the cells come with `readXlsx(bytes, { full: true })`. Without it a cell is what it was in 1.0: its value, and `bold`, colors, and a named `format`. A list that is a name or a function, an array formula, a cell that shares the formula of another, and a theme color are left out.
- These files are checked against the schema of the format and with independent readers. They were not opened in Excel itself.

### Conditional formats

`conditionalFormats` gives cells a look by their value, which the spreadsheet keeps in step when a value changes.

```ts
import { conditionalFormats, toXlsx } from 'flowact/export';

const cost = [{ row: 1, col: 2, rows: 100, cols: 1 }];
await toXlsx({
  sheets: [{
    name: 'Plan', rows,
    conditionalFormats: conditionalFormats([
      { kind: 'compare', op: 'greaterThan', value: 1000, ranges: cost, style: { fill: '#f8d7da', bold: true } },
      { kind: 'bar', color: '#9ec5fe', ranges: cost },
    ]),
  }],
});
```

| `kind` | Which cells |
|---|---|
| `compare` | `op` is `equals`, `notEquals`, `greaterThan`, `lessThan`, `atLeast`, `atMost`, or `between` with `value` and `to`. A date is its `dateSerial`. An empty cell counts as 0 |
| `text` | `op` is `contains`, `notContains`, `startsWith`, or `endsWith`. Upper and lower case count as the same |
| `formula` | `formula`, such as `LEN(B2)=0`, written for the first cell of the first range |
| `rank` | The `count` largest, up to 1,000, or with `pick: 'smallest'` the smallest. Cells equal to the last one are in too |
| `average` | `side: 'over'` or `'under'` the average |
| `scale` | Every number, with a fill between two or three `colors` |
| `bar` | Every number, with a bar from zero. A negative number has its bar on the other side |

Where two of them set the same thing in a cell, the first one wins. A sheet without them carries none of this code.

## Behavior

| Item | Behavior | Reference |
|---|---|---|
| CSV | RFC 4180. CRLF line endings. Only fields that contain the delimiter, `"`, CR, or LF are quoted. The delimiter and BOM are options. NaN and Infinity numbers become empty fields (in XLSX, a `#NUM!` error cell) | https://www.rfc-editor.org/rfc/rfc4180 |
| CSV formula injection | If a text cell starts with `=`, `+`, `-`, `@` (fullwidth forms included), tab, CR, or LF, it prepends `'` and wraps the field in quotes. On by default. `escapeFormulas: false` turns it off. Number cells are left alone. As the OWASP page says, the effect can disappear after the file is saved and reopened in Excel | https://community.owasp.org/attacks/CSV_Injection |
| XLSX parts | `[Content_Types].xml`, `_rels/.rels`, workbook, worksheet, styles, sharedStrings. Text is always a shared string, so it never runs as a formula; only the `formula` of a cell is written as one | https://ecma-international.org/publications-and-standards/standards/ecma-376/ |
| Cell colors | Text color is the `color rgb` of `font`. Fill color is `patternFill patternType="solid"` and `fgColor rgb` of `fill`. Both are ARGB (`FFRRGGBB`). Identical styles share one font, one fill, and one `cellXfs` entry. More than 65,470 distinct cell styles with colors raise `RangeError` (together with the 20 bold x format `cellXfs` entries that always exist even when unused, this is the Excel limit of 65,490). `readXlsx` reads only `rgb` colors, as lowercase `#rrggbb`, and drops alpha. Theme and indexed colors, and colors with a nonzero `tint` (Excel draws the `rgb` lighter or darker), are read as no color | ECMA-376 Part 1 18.3.1.15 (`color`), 18.8.32 (`patternFill`), 18.8.19 (`fgColor`), https://support.microsoft.com/en-us/office/excel-specifications-and-limits-1672b34d-7043-467e-8e27-269d656771c3 |
| Line breaks | A text cell that holds an LF has `alignment wrapText="1"`: Excel shows a line break only in a cell with it. Row heights are not written, so the program that opens the file sets them | https://ecma-international.org/publications-and-standards/standards/ecma-376/ |
| Notes | One comments part (`xl/comments<n>.xml`) and one VML drawing part per sheet with notes, as Excel writes them: a note without its box in the drawing does not show. The sheet names them through its relationships | ECMA-376 Part 1 18.7, Part 4 19.4, https://ecma-international.org/publications-and-standards/standards/ecma-376/ |
| Images | One drawing part per sheet (`xl/drawings/drawing<n>.xml`) and one image part per image (`xl/media/image<n>.png`, content type `image/png`). The worksheet's `drawing` element points to the drawing part through a sheet relationship, and the drawing part's `blip` points to the image part through a drawing relationship. One image is a `pic` inside a `oneCellAnchor` (start cell `from`, size `ext`). `alt` is the `descr` of `cNvPr`. Size is pixels x 9,525 EMU. Non-PNG bytes, out-of-range cells, and sizes that are 0 or less or not integers raise `RangeError` | ECMA-376 Part 1 18.3.1 (worksheet `drawing`), 20.5.2 (SpreadsheetML drawing), https://ecma-international.org/publications-and-standards/standards/ecma-376/ |
| XML escape | Control characters not allowed in XML 1.0 and U+FFFE and U+FFFF are escaped as OOXML `_xHHHH_`, and a literal `_xHHHH_` in the source is escaped with `_x005F_`. CR becomes `&#13;` | https://ecma-international.org/publications-and-standards/standards/ecma-376/ |
| Excel limits | 1,048,576 rows, 16,384 columns, 32,767 characters of cell text. Too many rows raise `RangeError`. A sheet over 16,384 columns (the longer of cells and `columns`) is split into several column band sheets. Each band repeats the `freeze.cols` columns (row headers) at the front and then continues up to 16,384 columns. In a sheet that is split into bands, `freeze.cols` must be 8,192 (half the band width) or less. If it is more, it raises `RangeError` before writing any band. So each band has no fewer new columns than repeated columns. A band sheet name is the name after the sheet name rules, cut to `31 - suffix length` characters, with ` 1`, ` 2` numbers appended. If that name ends in a suffix like ` (2)` (the duplicate handling of the sheet name rules), the suffix stays and the part before it is cut (a wide sheet with the same first 31 characters after a 31-character name becomes `first 25 characters (2) 1`). If even one band name collides with an earlier sheet name, the same ` (2)`, ` (3)` suffix is inserted before the number in every band name of that sheet, so the numbers are kept (with two wide sheets whose first 29 characters match, the second becomes `first 25 characters (2) 1`). A sheet without bands follows the duplicate handling of the sheet name rules. A merge that crosses a band boundary is cut into the piece inside each band, and single-cell pieces are dropped. The merged text appears only in the band that holds the original first cell. An image goes only into the one band that holds the column of its start cell, and moves to the column number within that band. An image that starts in a frozen column appears only in the first band. An image drawn across a band boundary is not cut. Text over 32,767 characters (UTF-16 units) is cut at that length (a surrogate pair is not split) | https://support.microsoft.com/en-us/office/excel-specifications-and-limits-1672b34d-7043-467e-8e27-269d656771c3 |
| outline | An Excel outline has at most 8 levels, so `level` is 0 to 7, and a value outside that raises `RangeError`. The summary row is above the detail, so it writes with "Summary rows below detail" turned off | https://support.microsoft.com/en-us/office/outline-group-data-in-a-worksheet-08ce98c4-0063-4d42-8ac7-8278c49e9aff |
| Sheet names | 31 characters. `\ / ? * : [ ]`, control characters, and U+FFFE and U+FFFF become `_`. Leading and trailing `'` are removed. An empty name and `History` become `Sheet<n>`. Case-insensitive duplicates get ` (2)` | https://support.microsoft.com/en-us/office/rename-a-worksheet-3f1f7148-ee83-404d-8ef0-9ff99fbad1f9 |
| Dates | Serial in the 1900 date system. Dates before 1900-03-01 are 1 less because of Excel's fictitious 1900-02-29. Years outside 1900 to 9999 become `yyyy-mm-dd` text | https://learn.microsoft.com/en-us/troubleshoot/microsoft-365-apps/excel/wrongly-assumes-1900-is-leap-year |
| Unpaired surrogates | XLSX is written as UTF-8, so an unpaired surrogate (a lone U+D800 to U+DFFF) becomes U+FFFD. Sheet names behave the same way. CSV returns the JS string as is, so the same thing happens when the caller encodes it as UTF-8 | https://encoding.spec.whatwg.org/#utf-8-encoder |
| ZIP | Local headers, central directory, its own CRC-32. If `CompressionStream('deflate-raw')` exists, it uses deflate. If it does not exist, or the output gets larger, it uses store. No ZIP64 (limits of 4 GiB and 65,535 entries) | https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT |

## Read behavior

| Item | Behavior | Reference |
|---|---|---|
| CSV read | RFC 4180. Accepts CRLF, LF, and CR line endings. Handles the delimiter, line breaks, and `""` inside quoted fields. Removes a leading BOM. A `"` inside an unquoted field and characters after a closing quote are kept as is, as Excel does. An unclosed quote swallows the rest of the file as one field, so it raises `unterminated-quote`. All values are text | https://www.rfc-editor.org/rfc/rfc4180 |
| `sep=` line | If the first line after the BOM is exactly `sep=` followed by one character (other than `"`, CR, or LF), that character is used as the delimiter and the line is not a record. This follows Excel, which reads this line as a delimiter directive and does not show it. Record numbers start at 1 from the next line. If `delimiter` is given, that value wins and the line is still dropped. `SEP=;`, leading spaces, and two or more characters are data | https://learn.microsoft.com/en-us/answers/questions/4819148/problem-to-open-a-csv-file-with-excel-with-differe |
| Delimiter inference | If there is neither `delimiter` nor a `sep=` line, it splits the first 100 records by each of `,` `;` tab `\|` and picks the candidate with the largest share of records that have the same field count (2 or more). On a tie, the one with more fields wins, then this order. If nothing splits, `,` | |
| Records with a different column count | Records whose field count differs from the first record are reported in `ragged` with their record number counted from 1 (the spreadsheet row number) and their field count. An empty line is a record with one empty field | https://www.rfc-editor.org/rfc/rfc4180 |
| CSV size limits | `maxBytes` defaults to 64 MiB (UTF-8 bytes), `maxRows` to 1,048,576 (the Excel row limit), and `maxCells` to 2,097,152 (2^21, empty fields included). When a limit is exceeded, it stops before parsing or at that record, and the error message has the name and value of the exceeded option. The defaults are chosen so one read in a browser tab stays under about 190 MiB at most | https://support.microsoft.com/en-us/office/excel-specifications-and-limits-1672b34d-7043-467e-8e27-269d656771c3 |
| XLSX read | Finds the workbook from `_rels/.rels`, and the worksheets, sharedStrings, and styles from the workbook relationships. Sheets that are not worksheets, such as chartsheets, are skipped. Hidden sheets are included. A formula cell gives its stored value. Namespace prefixes (`x:row`) are ignored. `col`, `row` and `c` are matched by the element that holds them: the `xdr:col` and `xdr:row` of a form control or a drawing anchor are no column or row of the sheet | https://ecma-international.org/publications-and-standards/standards/ecma-376/ |
| Strings | Shared strings, inline strings, and rich text runs: the text of the runs is joined. East Asian phonetic readings (`rPh`) are not values. `_xHHHH_` escapes are restored | https://ecma-international.org/publications-and-standards/standards/ecma-376/ |
| Value kinds | Numbers, booleans, errors (as text like `#DIV/0!`), formula text results, ISO dates (`t="d"`). An error becomes its display text, as when Excel saves to CSV | https://ecma-international.org/publications-and-standards/standards/ecma-376/ |
| Date detection | Decided by the cell number format. Built-in ids 14 to 17, 22, 27 to 36, 45 to 47, 50 to 58, and the y, d, h, s, and AM/PM tokens of a custom format code (excluding quoted text, escapes, `[color]` and `[$-locale]`; `m` is the month when there is no h or s). An integer serial in a date format becomes `{ y, m, d }`. A value with a time becomes a serial number with the `datetime` format. A time-only format gives a fraction of a day with the `time` format (written with the built-in id 20). A file in the 1904 date system is also returned as serials in the 1900 system | https://learn.microsoft.com/en-us/office/troubleshoot/excel/1900-and-1904-date-system |
| style | Returns only bold, colors, and formats that match the writer's `NumberFormat`. With `full: true` also the formula and every other field of `CellStyle`; `formatCode` holds a code that no `NumberFormat` stands for, beside the kind of `format` it is. A custom format code with a bracketed `[h]`, `[m]` or `[s]` (`[h]:mm`, `[h]:mm:ss` and the like) is elapsed time, so it becomes `duration` whatever its id and letter case; a time code without the brackets becomes `time`. Other number formats become `general`. A file written with toXlsx returns its values, formats, merges, outline levels, column widths, frozen rows and columns, images, and notes unchanged | https://ecma-international.org/publications-and-standards/standards/ecma-376/, `[h]:mm` https://support.microsoft.com/en-us/office/display-numbers-as-dates-or-times-418bd3fe-0577-47c8-8caa-b4d30c528309 |
| Notes | From the comments part of the worksheet relationships, each note's text without its formatting and its author go to the cell it names. A cell the sheet does not have is made, and counts toward `maxCells`. Threaded comments are read as the note the file keeps beside them for older readers | ECMA-376 Part 1 18.7, https://ecma-international.org/publications-and-standards/standards/ecma-376/ |
| Images | From the drawing part of the worksheet relationships, it reads every `pic` inside `oneCellAnchor` and `twoCellAnchor` whose image part is PNG, in document order. A `pic` inside a group (`grpSp`, nested groups included) is also read one by one. The position is always the cell of the anchor's `from`. The size is the anchor `ext` for a `pic` directly inside a `oneCellAnchor`. Otherwise it is the `pic`'s `xfrm` `ext` multiplied by the `ext`/`chExt` scale of each enclosing group. A group with a missing or zero `ext` or `chExt` has scale 1. EMUs are divided by 9,525 and rounded to integer pixels (minimum 1). `alt` is the `pic`'s `descr`. For `mc:AlternateContent` it reads only `Fallback`, not `Choice`. This is because this reader has no required extension namespaces, so under the Markup Compatibility rules it does not pick the Choice. Offsets within a cell, positions within a group, `absoluteAnchor`, non-PNG images such as JPEG, and shape and chart objects are dropped. Image bytes also count toward `maxUncompressedBytes` | ECMA-376 Part 1 20.5.2, Part 3 (Markup Compatibility), https://ecma-international.org/publications-and-standards/standards/ecma-376/ |
| Merges | The two corners of a `mergeCell ref` give the same range in either order (`C3:A1` is `A1:C3`). Single-cell merges are dropped | https://ecma-international.org/publications-and-standards/standards/ecma-376/ |
| Empty cells | Cells and rows are placed at the positions of the written `<c>` and `<row>`, and the gaps are filled with `null` and `[]`. Without an `r` attribute, the position is after the previous cell or row. There are no trailing empty cells and no trailing empty rows. An empty `<v>` is no value, and space around a number, a shared string index or a flag is ignored (the text of a string cell keeps its spaces) | https://ecma-international.org/publications-and-standards/standards/ecma-376/ |
| outline | `outlineLevel` is kept as is. `collapsed` is accepted only in sheets with `summaryBelow="0"` (in this shape the summary row is on top). Hidden-row information that collapse does not explain is dropped | https://support.microsoft.com/en-us/office/outline-group-data-in-a-worksheet-08ce98c4-0063-4d42-8ac7-8278c49e9aff |
| ZIP read | Central directory, store and deflate (`DecompressionStream('deflate-raw')`), CRC and size checks. The encryption flag, ZIP64, and other compression methods raise typed errors. An Excel password-protected workbook (`EncryptedPackage` inside an OLE file) raises `encrypted`, and other OLE files (old .xls) raise `not-xlsx` | https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT |
| zip bomb | For each part it reads, it first subtracts the declared size from `maxUncompressedBytes` (default 128 MiB, total per archive), and stops the moment decompression exceeds the declared size. | https://www.bamsoftware.com/hacks/zipbomb/ |
| XML | Own tokenizer. DOCTYPE is rejected with `doctype`, so entity declarations are impossible, and it decodes only the five predefined entities and character references. Mismatched tags and malformed references raise `bad-xml`. Parts are accepted only as UTF-8 | https://www.w3.org/TR/xml/#sec-entity-decl |
| Paths | Entry names that contain `..` or `.` segments, absolute paths, `\`, or `:` are left out of the list. A relationship target that climbs outside the package is treated as missing | https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT |
| Cell limit | `maxCells` defaults to 2,097,152 (2^21). Gap filling of empty cells within a row counts too. A file that makes 16,384 cells with one cell at the end of a row also hits this limit. Before decompressing a sheet part, it decompresses only the first 4 KiB to read `<dimension ref>`, and if the cell count of that range, counted from column A, exceeds the remaining limit, it rejects at once. The row number in this case is the row where the limit would have been exceeded if the sheet filled the range. If `<dimension>` is missing or smaller than the real data, the limit counted during the read still blocks it. A `<dimension>` larger than the real data is rejected even with few cells, so read it with a larger `maxCells`. The error message has the sheet name and row number. Together with `maxUncompressedBytes`, the defaults accept 100,000 rows x 20 columns and are chosen so one read stays under about 550 MiB at most | |

## Scenes and pagination

A drawing list that the output writers (SVG, PDF, PNG, print) read in common, and its pagination. It works in Node too, without a DOM. The functions that build scenes belong to the component packages.

```ts
import { paginate, type Scene } from 'flowact/export';

const scene: Scene = {
  width: 1800, height: 1240, direction: 'ltr', lang: 'en', title: 'Schedule',
  fonts: [latin, hangul], // readFont results. SceneTextRun.font points into this list
  items: [
    { kind: 'group', role: 'figure', name: 'Schedule bars', items: [
      { kind: 'rect', x: 200, y: 46, width: 340, height: 18, fill: '#3366cc' },
      { kind: 'path', d: 'M 540 55 L 900 55 L 900 85', stroke: '#555555', strokeWidth: 1.5, arrow: true },
    ] },
  ],
  bands: { rows: [40, 70, 100], columns: [200, 320, 440] }, // cut positions (row boundary y, time tick x)
  repeat: { top: 40, start: 200 }, // time axis header height and grid column width to repeat on each page
  missing: [], // missing characters reported by layoutText
};
const pages = paginate(scene, { size: 'A4', orientation: 'landscape', margin: 48, scale: 'fit-width' }); // Scene[]
```

| type | Shape |
|---|---|
| `Scene` | `{ width, height, direction, lang, title, fonts, items, bands, repeat, missing }`. Coordinates are CSS px (1/96 in), with the origin at the top left. The order of `items` is both the drawing order and the reading order. `fonts` is the list of `Font` read by `readFont`, and `SceneTextRun.font` points to an index in it. `missing` is the `MissingGlyph` list of `layoutText` (a report for the consumer; writers do not use it for drawing). `paginate` passes both keys unchanged to each page and does not filter `missing` by page |
| `SceneOptions` | The common part of component scene function options, `{ fonts, theme?, title?, visible? }`. Component option types extend it. |
| `SceneItem` | Seven item kinds, distinguished by `kind` |
| `SceneRect` | `{ kind: 'rect', x, y, width, height, fill?, stroke?, strokeWidth?, radius?, dash?, opacity? }` |
| `SceneLine` | `{ kind: 'line', x1, y1, x2, y2, stroke, strokeWidth, dash?, opacity? }` |
| `ScenePath` | `{ kind: 'path', d, fill?, stroke?, strokeWidth?, dash?, arrow?, opacity? }`. `d` allows only the absolute-coordinate `M`, `L`, `C`, and `Z`, with spaces or commas between numbers. If it has any other command (`H`, `A`, lowercase relative commands, and so on) or letter, does not start with `M`, or has a wrong number count for a command (`M`, `L` a multiple of 2, `C` a multiple of 6, `Z` 0), then `paginate`, `toPdf`, and `toSvg` all throw `RangeError`. An empty `d` draws nothing. In the pages that `paginate` writes, `d` writes numbers as fixed-point with three decimal places (it is not `String(n)`, so there is no exponent notation like `1e-7`). Commands are the single letters `M`, `L`, `C`, `Z`, with one space between tokens |
| `SceneText`, `SceneTextRun` | One line of text `{ kind: 'text', x, y, text, size, weight, fill, anchor, width, runs }`. `y` is the baseline, `width` is the measured width, and `runs` is `{ font, text, width }` (a font index and its span. When `font` is `null`, it is a blank space for characters that no font has, the same as the `layoutText` `TextRun`) |
| `SceneImage` | `{ kind: 'image', x, y, width, height, png, alt? }`. `png` is PNG bytes |
| `SceneClip` | `{ kind: 'clip', x, y, width, height, items, held? }`. Clips the inner items to the box. With `held`, the items are a label of the box, such as a month over its days: each page shows it at the start of its part of the box, where there is room for it |
| `SceneGroup`, `SceneRole` | `{ kind: 'group', role, name?, items }`. `role` is `table`, `row`, `cell`, `header`, `figure`, `paragraph`, or `artifact`. `name` is the accessible name |
| `SceneBands`, `SceneRepeat` | `{ rows, columns }` (cut positions), `{ top, start, bottom? }` (sizes of the repeated headers, and of a band at the scene end, such as totals, that every page shows under its rows) |
| `cssStripes(css)` | When a screen pattern CSS has the diagonal form the theme uses (`repeating-linear-gradient(<angle>deg, #rrggbb[aa] 0 <width>px, transparent <width>px <gap>px)`), returns a function that takes a box `{ x, y, width, height }` and returns the diagonal stripes cut to that box (one `ScenePath` inside a `SceneClip`); any other value gives `undefined`. The stripes lie along lines in the angle's direction through the box center, as in a CSS gradient (0 is up, 90 is right). An alpha in the color becomes the stroke's opacity. The Gantt, Scheduler, and Timeline view scenes use it to draw `--fs-time-nonworking-pattern` over the non-working shade, and the Timeline view scene to draw `--fs-status-pattern` over an over-allocated cell |
| `PageOptions`, `PageSize` | `{ size?, orientation?, margin?, scale?, frame? }` of `paginate`. `size` is `'A4'`, `'A3'`, `'A2'`, `'A1'`, `'A0'`, `'Letter'`, `'Tabloid'`, `'ANSI C'`, `'ANSI D'`, `'ANSI E'`, or `{ width, height }` (px) |
| `pageFrame({ title?, pageNumber?, legend? })`, `PageFrameOptions` | A `PageFrame` with a title block, page numbers, and a legend (Pages for drawings) |
| `PageFrame` | `{ height(scene, width), draw(scene, width, page, pages) }`, for a frame of your own. `draw` gives `{ items, missing? }` in page px from the top left of the frame, `page` counted from 1 |
| `Scene.legend`, `LegendEntry` | `{ label, mark, color, border? }` with `mark` `'bar'`, `'line'`, or `'diamond'`. `ganttScene` fills it |

| Item | Behavior |
|---|---|
| Page size | A4 210 x 297 mm (793.7 x 1122.5 px), A3 297 x 420 mm, A2 420 x 594 mm, A1 594 x 841 mm, A0 841 x 1189 mm, Letter 8.5 x 11 in (816 x 1056 px), Tabloid 11 x 17 in, ANSI C 17 x 22 in, ANSI D 22 x 34 in, ANSI E 34 x 44 in, or a custom value `{ width, height }` in px. The size is for portrait paper, and `'landscape'` swaps width and height. Custom values work the same way, so `{ width: 640, height: 480 }` stays as is in portrait and becomes 480 x 640 in landscape. The default is A4 portrait with a 48 px (0.5 in) margin |
| Scale | A number is a fixed scale (page px per scene px). `'fit-width'` fits the whole scene width into the width inside the margins and does not cut in the column direction. `{ pages: n }` takes the largest scale that needs no more than `n` pages, which can be above 1 for a small scene. Default 1 |
| Cut positions | Cuts at the farthest `bands.rows` (`bands.columns`) position that fits in the page's inner height (width) minus the repeated header. If the gap between positions is longer than one page, it cuts at the page size. If the amount over the inner page size is at most 10^-9 times the larger of the inner page size and the scene end, it counts as fitting. This margin keeps floating-point rounding from making a thin strip page at the scene end |
| Repeated headers | With `repeat.bottom`, each page has the band at the scene end under its rows. On each page it draws the top strip of height `repeat.top` (column headers, time axis), the start-side strip of width `repeat.start` (frozen columns, lane names), and the corner where the two strips meet. In an RTL scene, the start side is the right |
| Page order | The first column strip from top to bottom, then the next column strip. An RTL scene starts from the right strip |
| Page shape | Each page is also a `Scene`. `width` and `height` are the page size, and `items` holds one `clip` per region (corner, top header, start-side header, body, and the two parts of the repeated band at the end, in that order; empty regions are left out). Items that overlap a region are moved to page px and scaled by the scale factor (coordinates, sizes, stroke width, dash, corner radius, text size and width). `direction`, `lang`, `title`, and the other scene keys are kept as is, and `bands` and `repeat` are empty |
| Items that cross page boundaries | An item goes into every page it overlaps, and the region `clip` cuts it. A group keeps its `role` and `name` while holding only the children that overlap that region. Overlap is decided by item bounds (half the stroke width, a 10 px margin for arrowheads, and for text, the text size above the baseline and half of it below). The bounds are generous so no visible part is missed |
| Errors | `RangeError` if the size name is not one of the list, `pages` is not a positive integer, the frame leaves no room, the size is not positive, the orientation is not `'portrait'` or `'landscape'`, the margins cover the page, the scale is not positive (including `'fit-width'` for a scene of width 0), the repeated headers take up the whole inner page, or a path `d` breaks the grammar above |
| Frame | `frame` is drawn at the bottom of every page inside the margins, and the drawing gets the height that is left, 12 px above it |
| bundle | A bundle that uses only `paginate` is about 6,800 B, 3,050 B gzip |

### Pages for drawings

`pageFrame` makes the `frame` of `paginate` for plans printed on large paper: a title block, page numbers, and a legend under the drawing on every page.

```ts
import { pageFrame, paginate } from 'flowact/export';

const pages = paginate(scene, {
  size: 'A1',
  orientation: 'landscape',
  scale: { pages: 2 },
  frame: pageFrame({
    title: [{ label: 'Project', value: 'North bridge' }, { label: 'Drawn by', value: 'Ann' }, { label: 'Revision', value: 'C' }],
    pageNumber: (page, pages) => `Sheet ${page} of ${pages}`, // default true, "1 / 2". false leaves it out
    legend: true,                                             // the entries of the scene, or a list of LegendEntry
  }),
});
```

- The frame is drawn in the scene's fonts at one size, whatever the scale of the drawing. The cells of the title block share the width, and text that does not fit its cell is cut with an ellipsis. The legend wraps to more rows, each of which takes height from the drawing. An RTL scene gives a mirrored frame.
- In a PDF the frame of the first page is read as a paragraph and the ones after it are artifacts, as repeated headers are.
- Characters no font has are added to `missing` of the pages.

## Fonts and text

Measures the width of lines of text in output scenes with font bytes the consumer provides. The suite does not ship font files.

```ts
import { layoutText, readFont, OutputError } from 'flowact/export';

const latin = readFont(latinBytes);
const hangul = readFont(ttcBytes, { face: 2 }); // face number in a TrueType Collection
const { lines, missing, ellipsis } = layoutText('Report 보고서 2026-12-12', [latin, hangul], { size: 12, maxWidth: 160, maxLines: 2 });
// lines[i] = { text, width, runs: [{ font: 0 | 1 | null, text, width }] }, widths in px
```

| Item | Behavior | Reference |
|---|---|---|
| Accepted fonts | TrueType `glyf`, `CFF ` (CID-keyed and name-keyed), and face numbers in a TrueType Collection. WOFF, WOFF2, `CFF2`, bitmap fonts without outlines, tables that point outside the table directory, `cmap` subtables whose header or arrays run past the subtable length (including a segment count of 0 or an odd `segCountX2`), and out-of-range face numbers raise `OutputError` (`code` `'font-format'`). The bytes are not copied and stay as is in `Font.bytes` | https://learn.microsoft.com/en-us/typography/opentype/spec/otff |
| Tables read | The table directory, `head` (`unitsPerEm`), `hhea` (ascender, descender, `numberOfHMetrics`), `maxp` (glyph count), `hmtx`, `cmap`, `name` (PostScript name, ID 6). It does not read the contents of outline tables | https://learn.microsoft.com/en-us/typography/opentype/spec/hmtx |
| `cmap` | Among Unicode subtables (platform 0, or platform 3 with encoding 1 or 10), format 12 first, and format 4 if there is none. It does not build the full mapping. It looks up only the code points used, with binary search, and remembers them | https://learn.microsoft.com/en-us/typography/opentype/spec/cmap |
| Width | Sum of `hmtx` advances x text size / `unitsPerEm`. No kerning or `GPOS`. Letters of cursively joining RTL scripts use the advance of the glyph chosen by the same `GSUB` joining as the PDF writer (Arabic joining in the PDF writer section below), and a letter absorbed into a ligature is 0. Other characters do not look at `GSUB`. Glyphs after `numberOfHMetrics` use the last advance | https://learn.microsoft.com/en-us/typography/opentype/spec/hmtx |
| Font selection | For each code point, the first font in the list whose `cmap` has a glyph. Consecutive characters in the same font form one entry in `runs` | |
| Missing characters | A character that no font has is a `font: null` run and a blank space with the `.notdef` advance of the first font. `missing` records the character, code point, and line number, once per line. Writers do not draw it and only keep its width | |
| Whitespace | As in CSS `white-space: normal`, each run of U+0020 and whitespace that is a control or line separator character (tab, LF, CR, and VT, FF, U+0085, U+2028, U+2029, which are outside CSS) collapses to one U+0020, and leading and trailing whitespace in the text is dropped. `\n` and tab do not go into `missing`. Whitespace with width, such as U+3000 and U+2002, and no-break spaces are kept as is | https://www.w3.org/TR/css-text-3/#white-space-processing |
| Line breaking | Only when `maxWidth` is given. Fills lines from the front at the break opportunities of the UAX #14 revision 57 default rules (LB1 to LB31, no tailoring). It breaks between Hangul syllables and between CJK characters, and after hyphens and spaces. It does not break before closing brackets, commas, periods, or `%`, or inside numbers such as `2026-12-17` and `3.5`. Trailing whitespace of the piece before a break (`\p{White_Space}` minus U+00A0, U+2007, and U+202F) is dropped at the line end and not counted in the width. A piece wider than the line is broken at `Intl.Segmenter(locale, { granularity: 'grapheme' })` boundaries. Forced line break characters do not force a new line, because whitespace collapsing turns them into U+0020. The data is Unicode 18.0.0 | https://www.unicode.org/reports/tr14/tr14-57.html, https://www.unicode.org/reports/tr29/, https://tc39.es/ecma402/ |
| Ellipsis | `maxLines` is a positive integer or `Infinity`. Anything else raises `RangeError`. When the lines exceed `maxLines`, the last line slot holds the text from the start of that line to the end of the text, cut by grapheme, with U+2026 appended (`...` if the first font lacks it). Whitespace before the cut is dropped. `ellipsis` is `true`. If a single ellipsis is wider than `maxWidth`, that line holds only the ellipsis and its `width` exceeds `maxWidth`. As with a line of a single grapheme wider than `maxWidth`, the renderer clips it (the same as CSS `text-overflow`) | https://www.w3.org/TR/css-ui-3/#ellipsing-details |
| Text direction | `textDirection(text)` is the direction an element with `dir="auto"` shows `text` in: `'rtl'` when its first strong letter outside isolates (P2, P3) is R or AL, `'ltr'` when it is L or the text has no strong letter (the same way Chrome, Firefox, and WebKit resolve `dir=auto`). Scene functions use it to place a line cut with an ellipsis at the start of its own direction, because CSS starts a line longer than its box at the start of the box's direction. | https://html.spec.whatwg.org/multipage/dom.html#the-directionality, https://www.w3.org/TR/css-text-3/#text-align-property |
| bundle | A bundle that uses only `layoutText` is 28,236 B, 9,735 B gzip | |

## XML tokenizer

The tokenizer that `readXlsx` uses is exposed from the main entry as `XmlScanner`, `XmlToken`, and `decodeXml`. It is for adapters that preserve XML source text piece by piece, such as `flowact/mspdi`. It is format neutral and does not include OOXML escapes.

```ts
import { XmlScanner } from 'flowact/export';

const s = new XmlScanner(xml);
for (let t = s.next(); t !== 'end'; t = s.next()) {
  if (t === 'open') console.log(s.name, s.attr('id'), xml.slice(s.start, s.end)); // source start tag
}
```

| Item | Behavior | Reference |
|---|---|---|
| token | `open`, `close`, `text`, `end`. An empty-element tag (`<a/>`) is `open` followed by `close`. The XML declaration, PIs, and comments are not tokens | https://www.w3.org/TR/xml/#sec-starttags |
| offset | `start` and `end` are UTF-16 indexes into the string the constructor received (CRLF unchanged). `open` covers the whole start tag and `close` the whole end tag, and the `close` of an empty-element tag is an empty span at the end of the tag. `text` runs up to the next `<`, and CDATA runs from `<![CDATA[` to `]]>`. Positions in error messages are also source offsets | |
| Line ends | The source is not changed. The normalization that reads CRLF and CR as LF applies only to `text` (CDATA included) and `attr()` values. Attribute values then have HTAB and LF replaced with spaces, so CRLF becomes one space. `&#13;` stays as CR | https://www.w3.org/TR/xml/#sec-line-ends |
| Names | `name` and `attr()` use the local name without the prefix. Namespaces are not checked | https://www.w3.org/TR/xml-names/ |
| Errors | DOCTYPE raises `ImportError('doctype')`, and mismatched tags and malformed references raise `ImportError('bad-xml')` | https://www.w3.org/TR/xml/#sec-entity-decl |

### TrueType subset

The `glyf` subset that the PDF writer uses when it embeds a font program.

```ts
import { readFont, subsetGlyf } from 'flowact/export';

const font = readFont(ttcBytes, { face: 1 });
const { bytes, glyphs } = subsetGlyf(font, usedGlyphIds);
// bytes: a TrueType holding only one face. glyphs[new id] = original id, glyphs[0] === 0
```

| Item | Behavior | Reference |
|---|---|---|
| Glyphs kept | The given glyphs, the component glyphs their composites reference (down to the components of components), and `.notdef`. They are renumbered from 0 in original id order. Component glyph ids inside composites are also rewritten to the new ids. Glyph outlines and instruction bytes are kept as is, with 4-byte alignment | https://learn.microsoft.com/en-us/typography/opentype/spec/glyf |
| Tables | `head`, `hhea`, `maxp`, `hmtx` (advance and left side bearing for each glyph), long `loca`, `glyf`, and a `cmap` format 4 that maps nothing. `cvt `, `fpgm`, and `prep` are kept as is when present. Table checksums and `head.checksumAdjustment` are recomputed. No date is written, so the same input gives the same bytes | https://learn.microsoft.com/en-us/typography/opentype/spec/otff |
| `cmap` | PDF reaches glyphs through CIDToGIDMap, so no mapping is needed. The empty `cmap` exists so the result can be read again with `readFont` | ISO 32000-1 9.7.4.2, https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf |
| TrueType Collection | Extracts only the tables of `Font.face` and writes them as a standalone sfnt | https://learn.microsoft.com/en-us/typography/opentype/spec/otff |
| Errors | `CFF ` fonts, fonts with missing or truncated `loca` or `glyf`, and composites that reference beyond the last glyph raise `OutputError` (`'font-format'`). A glyph id that the font does not have raises `RangeError` | https://learn.microsoft.com/en-us/typography/opentype/spec/loca |

### CFF subset

The `CFF ` table subset that the PDF writer uses when it embeds a `CFF ` font as FontFile3 (`/Subtype /CIDFontType0C`). For a TrueType Collection, it is the one face from `readFont`.

```ts
import { readFont, subsetCff } from 'flowact/export';

const font = readFont(otfBytes);
const { bytes, glyphs } = subsetCff(font, [font.glyph(0xd55c), font.glyph(0xae00)]);
// bytes: CFF table. glyphs = [0, glyph id of 한, glyph id of 글], the index is the CID
```

| Item | Behavior | Reference |
|---|---|---|
| Glyphs kept | `.notdef` is CID 0, and the passed `glyphs[i]` is CID i+1. Passing the same glyph id twice gives two CIDs with the same charstring (for when two characters use one glyph). A name-keyed result writes that glyph name twice in the charset. PDF does not read the names, so this is not a problem inside a PDF, and the result is not used as a standalone font | ISO 32000-1 9.7.4.2, https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf |
| Font DICT and charset | CID-keyed fonts get an identity charset and the ROS changed to Adobe-Identity-0, and only the Font DICTs in use are kept. Name-keyed fonts stay name-keyed, and PDF uses the CID as the glyph number. The String INDEX keeps only the remaining names | https://adobe-type-tools.github.io/font-tech-notes/pdfs/5176.CFF.pdf |
| subroutine | It follows the charstrings and keeps the body only of the global and local subroutines they call, and leaves the rest as empty entries. Numbers and bias stay the same, so the charstrings are identical byte for byte. If any charstring uses arithmetic operators, it keeps all subroutines | https://adobe-type-tools.github.io/font-tech-notes/pdfs/5177.Type2.pdf |
| Errors | Type 1 charstrings, the Expert charset, accented `endchar` (seac), subroutine numbers that are not integers or are out of range, subroutines nested deeper than 10 levels, fonts where one glyph reads more than 65,536 bytes through subroutines (when nesting that calls the same subroutine many times grows exponentially), and fonts whose CharStrings count differs from the `maxp` glyph count raise `OutputError` (`'font-format'`). A glyph id that the font does not have raises `RangeError` | https://adobe-type-tools.github.io/font-tech-notes/pdfs/5177.Type2.pdf |

### Original glyphs and subset ids

`subsetGlyf` and `subsetCff` return the same `FontSubset { bytes, glyphs }`. `glyphs[subset id]` is the original glyph id, and `glyphs[0]` is `.notdef`. The PDF writer goes from the original glyph to the subset id with this one array.

| Kind | `glyphs` | How a CID reaches it in PDF |
|---|---|---|
| `glyf` | Original ids in ascending order, once each. Composite component glyphs included | The writer assigns CIDs and writes `glyphs.indexOf(original id)` for each CID in CIDToGIDMap. Two CIDs can point to one subset glyph |
| `CFF ` | `[0, ...passed glyphs]`, in the order passed and with repeats kept | The subset id is the CID (CIDFontType0 has no CIDToGIDMap). To use the same glyph for two CIDs, pass it twice |

## PDF writer

Writes paginated scenes as PDF bytes. It works in Node too, without a DOM. Lines of text are drawn with embedded subsets of the scene `fonts`, and `ToUnicode` lets the text be read back. It writes a tagged PDF structure tree from the scene group `role`. RTL scenes and lines with RTL characters are drawn in bidirectional order.

```ts
import { paginate, toPdf, OutputError } from 'flowact/export';

const bytes = await toPdf(paginate(scene, { size: 'A4' }), { title: 'Schedule', lang: 'en' }); // Uint8Array
```

| Item | Behavior | Reference |
|---|---|---|
| Signature | `toPdf(pages, { title?, lang? }): Promise<Uint8Array>`. One page for each entry, in the order of the page list. `title` and `lang` default to the `title` and `lang` of the first page. An empty list raises `RangeError` | |
| File structure | A PDF 1.7 header and a binary comment line. Streams (content, images, fonts, `ToUnicode`) are `n 0 obj` objects. Other objects (catalog, pages, font dictionaries, structure elements, and so on) go into Flate object streams (`/Type /ObjStm`, 7.5.7) of 1,000 objects each. The xref is an xref stream (`/Type /XRef`, `/W [1 n 2]`, `/Root`, `/Info`, 7.5.8) that is the last object, and `startxref` points to it. No xref table and no trailer. Up to four object streams are compressed together and written in number order. With no dates and no `/ID`, and with a fixed object order, the same input gives the same bytes | https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf 7.5 |
| Pages | `MediaBox` is 0.75 times the scene size (96 px = 72 pt). The first line of the content stream, `0.75 0 0 -0.75 0 H cm`, flips y so scene px coordinates are used as is. Content streams use `/FlateDecode` through `CompressionStream('deflate')` (zlib) | https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf 8.3.4, 7.4.4 |
| Rectangles, lines, paths | `q` to `Q` for each item. Rectangles use `re`, and `radius` is one cubic Bezier per corner (control point 0.5523 r). The `M`, `L`, `C`, `Z` of a path `d` become `m`, `l`, `c`, `h`. Only `fill` gives `f`, only `stroke` gives `S`, and both give `B` (nonzero). Without `fill` and `stroke`, nothing is painted. Stroke width defaults to 1, `dash` becomes `d`, and the miter limit is 4 (the SVG default). Out-of-range values follow the same rules as the SVG writer: a stroke is drawn only when there is a `stroke` and the width is greater than 0, and a width of 0 or less means no stroke. `dash` is used only when it has no negative values and at least one value greater than 0, and otherwise the line is solid. `opacity` is clamped to 0 to 1 | https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf 8.5 |
| Arrows | A triangle in the `stroke` color at the end of a path with `arrow` on. It is 3.5 stroke widths long and 4 wide, and its tip is the last point (the start point of that subpath if it ends with `Z`). Its direction is from the latest earlier point that differs from the tip toward the tip (for a curve, the second control point, the first control point, then the start point, in that order). With no stroke (the stroke rule above), there is no head. It is the same function as in the SVG writer, so the triangle vertices of the two writers are the same. It is the same size as the on-screen Gantt and Timeline view markers (`markerWidth` 6). `opacity` applies separately to the line and the head, so the overlap is darker (the same as the SVG writer) | |
| clip | `x y w h re W n` followed by the inner items, restored with `Q` | https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf 8.5.4 |
| Colors | Only `#rrggbb`, `#rrggbbaa`, `rgb()`, and `rgba()` (commas or spaces, alpha 0 to 1 or %) become DeviceRGB `rg` and `RG`. The product of the color alpha and `opacity` goes into `/ca` (fill) and `/CA` (stroke) of the page `ExtGState`. Other forms (`red`, `#fff`, `oklch()`, `color-mix()`) raise `OutputError` (`'color'`, with a message that contains the value) | |
| image | Decodes the PNG (IHDR, PLTE, tRNS, IDAT, filters 0 to 4) and deflates it again as an image XObject at its pixel size. Gray, RGB, palette (`/Indexed`), gray and RGB with alpha (`/SMask`), bit depths 1 to 16. `tRNS` always becomes an 8-bit `/SMask`: for a palette, alpha per index; for gray and RGB, 0 for pixels whose samples all equal the key and 255 for the rest (the key uses only the bits below the depth, PNG 3 11.3.1.1). A 16-bit `/Mask` color key is not used because poppler ignores it. Interlacing, non-PNG bytes, chunks with a wrong chunk CRC (PNG 3 5.3, 13.1), corrupt data, a PLTE whose entry count is not 1 to min(256, 2^depth), and a tRNS whose length does not fit the color type raise `OutputError` (`'image'`). The same `png` array is one object across the whole document | https://www.w3.org/TR/png-3/, https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf 8.9.5, 11.6.5.3 |
| Document info | `/Title` in `/Info`, and `/Lang` in the catalog. Printable ASCII is a literal string, and anything else is UTF-16BE with a BOM | https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf 7.9.2.2, 14.3.3, 14.9.2 |
| Font embedding | One Type0 font (`/Encoding /Identity-H`) for each font that draws text in the document. For `glyf`, the `subsetGlyf` result becomes `CIDFontType2` and `FontFile2` (`/Length1`), with a `CIDToGIDMap` stream that holds the subset glyph number for each CID. For `CFF `, the `subsetCff` result becomes `CIDFontType0` and `FontFile3` (`/Subtype /CIDFontType0C`), and the CID is the subset glyph number. Each pair of a glyph a font draws and the text that glyph stands for gets one CID, assigned from 1 in ascending code point order of the text (by glyph number when equal). A document with only LTR lines has one CID per code point. `W` holds the `hmtx` width (in units of 1000) for each CID. In `FontDescriptor`, `FontBBox` comes from `head`, and `Ascent` and `Descent` come from `hhea`. The name is `<6 uppercase letters>+<PostScript name>` (`Font` if there is none), and the six uppercase letters are a CRC-32 of the name and the glyph list, so the same input gives the same bytes. The Type0 name over a `CIDFontType0` ends with `-Identity-H` | https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf 9.6.4, 9.7.4, 9.7.6, 9.8, 9.9 |
| `ToUnicode` | One text string per CID. Consecutive CIDs that point to consecutive code points use `bfrange`, and the rest use `bfchar`, up to 100 per block. A `bfrange` is broken where the last byte of the CID or the UTF-16 value rolls over (from 0xFF to 0x00). Characters beyond U+FFFF are surrogate pairs. A bracket drawn with a mirrored glyph also reads back as the original character. A ligature glyph puts its component characters, in order, into one `bfchar`. When two characters use one glyph (U+0020 and U+00A0, for example), there are two CIDs. For `glyf`, `CIDToGIDMap` maps both to the same glyph. For `CFF `, the subset duplicates the glyph | https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf 9.10.3 |
| Lines of text | One `BT` to `ET` per `SceneText`, and `Tf`, `Tz`, `Tm`, `Tj` per stretch that one font draws in a row, in drawing order. `Tm` `1 0 0 -1 x y` sets glyphs upright in the flipped page coordinates. `anchor` `'middle'` starts half of the line `width` to the left. On an LTR page `'start'` is the left end and `'end'` the right end, and on an RTL page (`direction` `'rtl'`) the reverse (the same as the SVG writer's `direction="rtl"`). If the sum of run widths differs from the line `width`, it scales them proportionally and uses `Tz` (horizontal scaling) to stretch or shrink each run to that width (the same meaning as SVG `textLength` with `lengthAdjust="spacingAndGlyphs"`). A scale over 10^9 % raises a `RangeError` that states the run text and the scale. With the `layoutText` width unchanged, `Tz` is 100. A `font: null` run is not drawn and leaves a gap of its width. `fill` becomes `rg`, and alpha becomes `ExtGState` `/ca`. `weight` is not used (choosing a bold font is up to the scene font list) | https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf 9.3, 9.4 |
| Bidirectional layout | On an LTR page, a line without RTL characters (the five default RTL ranges U+0590 to U+08FF, U+FB1D to U+FDFF, U+FE70 to U+FEFF, U+10800 to U+10FFF, U+1E800 to U+1EFFF) and without `\p{Bidi_Control}` draws its runs as they are. Other lines (every line on an RTL page) treat one line as one paragraph, take the direction of the line's first strong character (P2, P3, skipping isolates) as the paragraph direction, or the page `direction` when there is none (HL1), resolve the UAX #9 revision 52 levels (X1 to X10, W1 to W7, N0 to N2, I1 to I2, L1), and draw in L2 order. A character at an odd level is drawn with the glyph of its `BidiMirroring.txt` mirror character when the font has it, and `ToUnicode` keeps the original character. A character's width is the run width split in proportion to `hmtx` advances. Combining mark reordering (L3) is not done. Each line takes its own paragraph direction to match the screen. Components give each text `dir=auto` or `unicode-bidi: plaintext`, so "3 reviews" on an RTL page shows as "3 reviews" and "3 סקירות" on an LTR page shows right to left. Text without a strong character (such as the Scheduler's `+3` button, which has no `dir=auto`) follows the page direction on screen. The three browsers draw `dir=auto` and `plaintext` text without a strong character left to right, so `-5` or `3 - 5` in such text (numbers from `Intl` in RTL locales carry an LRM or ALM mark and are not affected) differs in order between the PDF and the screen (known limit). | https://www.unicode.org/reports/tr9/tr9-52.html |
| Arabic joining | Letters (`\p{L}`) of the 11 cursively joining RTL scripts (Adlam, Arabic, Chorasmian, Hanifi_Rohingya, Mandaic, Manichaean, Nko, Old_Uyghur, Psalter_Pahlavi, Sogdian, Syriac) get their form from the `ArabicShaping.txt` `Joining_Type` in the logical order of the line (Unicode core spec section 9.2 R1 to R7, reading the preceding letter as right and the following letter as left). A character not in the table is T if its General_Category is Mn, Me, or Cf, and U otherwise. T characters are skipped when looking for neighbors. The forms are the `GSUB` feature names `isol`, `init`, `medi`, `fina`. For each stretch of one font and one script (OpenType script tag `arab`, `syrc`, `nko `, and so on, or `DFLT` if absent), it applies the `isol`, `fina`, `medi`, `init`, `rlig`, and `liga` lookups in that script's default language system, in `LookupList` order. A positional form lookup applies only to letters of that form, and `rlig` and `liga` apply to the whole stretch. Only lookup types 1 (single), 4 (ligature), and 7 (extension) are read, and contextual (5, 6) and other types are skipped. The base, ligature, and mark skipping of lookup flags follows the `GDEF` glyph class, and mark attachment classes and mark filtering sets are not read. A ligature glyph is drawn at the first letter's position and `ToUnicode` holds all component characters (lam-alef is 'لا'), and the other letters only add their width to the ligature stretch. Combining mark positioning (`GPOS`) is not done. Because `layoutText` measures widths with the same joining, `Tz` stays near 100, and the run width is split per character in proportion to the advances of the drawn glyphs | https://www.unicode.org/versions/Unicode18.0.0/core-spec/chapter-9/, https://learn.microsoft.com/en-us/typography/opentype/spec/gsub |
| Joining refusal | When a letter needs a form other than `isol` (`init`, `medi`, `fina`) and the `GSUB` of that letter's font has no such feature for that script (or `DFLT` if absent), the line holding that letter is refused with `OutputError` (`'rtl-text'`) before any bytes are written (a font without `GSUB`, an AAT font with only `morx`, and so on, because drawing isolated forms would give wrong text). `lines` holds `{ page, line, text, codePoints }` for each matched line (the page and the line number within the page count from 0, and each matched code point appears once). A line with only standalone letters (isolated forms) is drawn with the default glyphs. `'rtl-direction'` in `OutputErrorCode` is never raised. Script names are built with `new RegExp` on first use, and names the engine does not know are left out. A refused page takes the print helper PDF, PNG, or SVG path instead | |
| Unicode tables | The bidirectional, joining, line break, and East Asian width data comes from UCD 18.0.0 (`DerivedBidiClass.txt`, `BidiBrackets.txt`, `BidiMirroring.txt`, `ArabicShaping.txt`, `LineBreak.txt`, `EastAsianWidth.txt`), under the Unicode License V3 | https://www.unicode.org/Public/18.0.0/ucd/, https://www.unicode.org/license.txt |
| Structure tree | The catalog has `/MarkInfo << /Marked true >>`, `/StructTreeRoot`, and `/ViewerPreferences << /DisplayDocTitle true >>` (the window title is `/Title`). One `Document` under `StructTreeRoot` holds the elements of each page in page order. Group `role` `table`, `row`, `header`, `cell`, `figure`, and `paragraph` become `Table`, `TR`, `TH`, `TD`, `Figure`, and `P`. The `/Alt` of a `figure` is the group `name`. Groups inside `figure` and `paragraph` belong to that element, except `artifact`. An image with `alt` is its own `Figure` (`/Alt` = `alt`) anywhere, and inside a group it sits under that element (an image in a table cell is a `Figure` under `TD`). Each line of text outside groups is its own `P`, and other items outside groups are artifacts | https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf 14.7, 14.8, 14.9.3, 12.2 |
| marked content | One `/TD << /MCID n >> BDC` to `EMC` for each drawn item (MCIDs count from 0 on each page in drawing order). Items inside an `artifact` group use `/Artifact BMC` to `EMC`. Each page has `/StructParents` (the page number) and a `ParentTree` array (from MCID to element). Items that draw nothing and elements without marked content are not written | https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf 14.6, 14.7.4.4 |
| Reading order | The structure tree order is the drawing order within the page. For a one-page scene, it is the scene item order. For `paginate` pages, it is the scene item order within the region order (corner, top header, start-side header, body). Pieces of one scene group that `paginate` cut per region join into one element on the same page (one `TR` with the start-side header `TD` followed by the body `TD`, at the position of the first piece). The joining key is the original scene group of the piece, which `paginate` remembers, so on pages built by hand or copied, each piece is its own element | |
| Errors | Coordinates that are not finite or have an absolute value over 10^9 raise `RangeError`. A path `d` that breaks the scene grammar raises the same `RangeError` as `paginate`. A run that points to an index not in the page `fonts`, and a document where one font draws more than 65,534 characters, also raise `RangeError` | |
| bundle | A bundle that uses only `toPdf` is 47,755 B, 19,352 B gzip | |

## SVG writer

Writes a scene, or one page from `paginate`, as an SVG document string. It joins strings without a DOM or `XMLSerializer`, so the same input gives the same string in Node and the browser.

```ts
import { toSvg } from 'flowact/export';

const svg = toSvg(page); // fonts by name only (local())
const forCanvas = toSvg(page, { fonts: 'embed' }); // font bytes as data URLs
```

| Item | Behavior | Reference |
|---|---|---|
| Document | The `width` and `height` of `<svg>` are scene px, and `viewBox` is `0 0 width height`. The first child `<title>` is `Scene.title`, and `lang` is `Scene.lang`. An RTL scene has `direction="rtl"`, so `anchor` `'start'` is the right end. `xml:space="preserve"` keeps whitespace in text | https://www.w3.org/TR/SVG2/struct.html |
| Lines of text | A line with one font is one `<text>`. `textLength` is the `width` the scene measured, with `lengthAdjust="spacingAndGlyphs"`, so the line end matches the scene and the PDF even when the browser's kerning and layout differ. In an LTR scene, a line with two or more fonts is one `<text>` with a `<tspan>` per run, and an `x` list gives, for each character cluster (grapheme cluster), the position where the PDF writer draws the first character of that cluster (the run start plus the `hmtx` advances scaled to the run width). A cluster of two or more UTF-16 units (a character beyond the BMP, a character with combining marks) takes that position as the last value in the list and ends the `<tspan>`. This is because Firefox counts `x` values per UTF-16 unit, Chrome and WebKit count them per code point, and WebKit draws a combining mark that received its own `x` apart from the preceding character. There is no `textLength`. This is because WebKit ignores the `textLength` of a `<text>` with `<tspan>` children, Firefox ignores the `textLength` of a `<tspan>`, and WebKit draws `<tspan textLength>` at different positions in the document and in an image (`toPng`). Because the line is one `<text>`, whitespace at the end of a run keeps its place, and selection, find, and the accessibility tree read the line as one text (with one `<text>` per run, Chrome and WebKit remove whitespace at the end of a run, and selection breaks the line at each run). A line in an RTL scene, or a line with RTL characters or bidi control characters (the same test as the lines the PDF writer draws with bidirectional layout: the default RTL ranges and `\p{Bidi_Control}`), uses one `<text>` with a `<tspan>` per run to keep the browser's bidi order. When such a line has a strong character, its `<text>` gets `unicode-bidi="plaintext"` so it draws in the direction of its first strong character (the PDF writer's rule). In all three browsers `anchor` still follows the scene `direction`. A line without a strong character gets no `plaintext`, because browsers draw such a line left to right and it would lose the RTL scene direction. A `font: null` run (characters that no font has) is drawn invisible with `fill-opacity="0"`, which keeps the position and the text (for selection and the accessibility tree). If `weight` is not 400, `font-weight` | https://www.w3.org/TR/SVG2/text.html |
| Known limits | Among lines in RTL scenes and lines with RTL characters, a line with two or more fonts uses `<tspan>`, so in WebKit the line end can differ from the scene. Separating runs would lose the bidi reordering between runs and could get the text order wrong, so the width difference stays. If an LTR line with several fonts is drawn with a substitute font (a `local()` name that is not installed, a font the browser rejected), each character starts at the scene position but the glyph width is that font's width, so characters can spread apart or overlap (contained within one character). WebKit does not stretch a one-font line in a font with kerning to `textLength`, so the line end can be shorter than in the PDF. | |
| Font list | The list that `SceneTextRun.font` points into is the scene's `fonts` (the `readFont` results). The family name is `fs-<number>-<word characters of the PostScript name>` | |
| `fonts` option | `'name'` (default) uses `local("PostScript name")` in `@font-face` and draws with installed fonts. `'embed'` carries the font bytes as a `data:font/ttf` (`glyf`) or `data:font/otf` (`CFF `) base64 URL. Canvas cannot read fonts outside the SVG, so the PNG path uses `'embed'`. A standalone font is the consumer bytes as is. A TrueType Collection has all the tables of `Font.face` extracted and written as a standalone sfnt. This is because a data URL cannot select a face, and Firefox rejects collection data URLs | |
| External requests | 0. Images are `data:image/png`, and embedded fonts are data URLs. The only URI in the document is the SVG namespace | |
| Shapes | Rectangles are `<rect>` (`radius` is `rx`), lines are `<line>`, and paths use `d` as is (with the same grammar check as the PDF writer). A shape without `fill` gets `fill="none"`. `dash` becomes `stroke-dasharray`. A stroke width of 0 or less, a `dash` with negative values or all zeros, and an `opacity` outside 0 to 1 follow the same rules as the PDF writer (no stroke, solid line, clamped to 0 to 1). `arrow` is the same `arrowHead` triangle as in the PDF writer (same tip, direction, and size). `opacity` is written not as the element `opacity` but as `fill-opacity` and `stroke-opacity` per paint (`fill-opacity` for the head), so the color where a stroke overlaps its own fill or an arrowhead overlaps the line end is the same as in the PDF writer (`/ca`, `/CA`) | |
| clip | An inner viewport `<svg x y width height viewBox="x y width height" role="none">`. It does not use `id`, so ids do not collide even when SVGs of several pages go into one HTML document | https://www.w3.org/TR/SVG2/coords.html |
| Accessibility | Groups are `<g role>`. `table`, `row`, `cell`, `header`, `figure`, and `paragraph` become `table`, `row`, `cell`, `columnheader`, `img`, and `paragraph`. `name` becomes `aria-label`, and `figure` also gets a `<title>`. `artifact` gets `aria-hidden="true"`. An image with `alt` gets `role="img"` and `aria-label` | |
| escape | `&`, `<`, `>`, and `"` in text and attribute values become entities, and tab, LF, and CR become character references. Characters that XML 1.0 cannot carry (most C0 control characters, U+FFFE, U+FFFF, unpaired surrogates) become U+FFFD. In the PostScript name of `local()`, every character other than ASCII word characters, spaces, and `-` is written as a CSS hex escape (`\a `), so the name cannot end the CSS string | https://www.w3.org/TR/xml/#charsets, https://www.w3.org/TR/css-syntax-3/#consume-escaped-code-point |
| Paint values | `fill` and `stroke` are written as received. A value that contains `url(` or `\` (a CSS escape) raises `OutputError` (`'color'`), because the browser could fetch an external resource | |
| Numbers | Rounded to three decimal places, with no exponent notation. Values that are not finite or have an absolute value over 10^9 raise `RangeError` (the same rule as the PDF writer). Path `d` is kept as is | |
| bundle | A bundle that uses only `toSvg` is 14,510 B, 6,164 B gzip | |

## Limits

The default read limits accept a sheet of 100,000 rows x 20 columns. A larger file is rejected with `max-cells` or `max-uncompressed` until you raise the matching option.

`readXlsx` does not stream. Its peak memory is about 3 times the uncompressed XML size plus the cell results, so raise the limits with the memory of the device in mind.
