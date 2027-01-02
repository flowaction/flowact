# flowact/grid

Grid and TreeGrid that draw the DOM directly, without a framework. Rows come from the row model (record rows, tree levels, group rows) that `deriveRows` in `flowact/data` builds, and virtualization window computation uses `flowact/virtual`. Column operations (multi-sort, header filter, resize, reorder, pinning, hiding) are handled by one serializable `ColumnState`. Row selection, cell range selection, clipboard copy and paste, and the fill handle are handled by one `GridSelection`. Cell editors are looked up by name in an editor registry. CSV and XLSX export uses `gridSheet` and `flowact/export`.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/grid`.

| frost light | graphite dark |
| --- | --- |
| ![Grid, frost light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/grid-frost-light.png) | ![Grid, graphite dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/grid-graphite-dark.png) |

| nature light | nocturne dark |
| --- | --- |
| ![Pivot with its panel, nature light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/pivot-with-its-panel-nature-light.png) | ![Pivot with its panel, nocturne dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/pivot-with-its-panel-nocturne-dark.png) |

More samples and presets are in the [Grid gallery](https://github.com/flowaction/flowact/blob/main/docs/gallery.md#grid).

## First example

Two columns over a store. The page holds `<div id="app" style="height: 360px"></div>`. The view fills it, so it needs a height.

```ts
import { createStore } from 'flowact/data';
import { createGrid } from 'flowact/grid';

const store = createStore({
  getId: (item) => item.id,
  records: [
    { id: 1, name: 'Desk', stock: 12 },
    { id: 2, name: 'Lamp', stock: 40 },
  ],
});

createGrid(document.querySelector<HTMLElement>('#app')!, {
  source: store,
  columns: [
    { id: 'name', header: 'Name', value: (item) => item.name },
    { id: 'stock', header: 'In stock', value: (item) => item.stock, type: 'number', align: 'end' },
  ],
});
```

## API

```ts
const grid = createGrid(container, {
  source: store,                 // ids(), get(id), subscribe(listener). Pass a data Store as is
  columns: [
    { id: 'name', header: 'Name', value: (r) => r.name, width: 180, pin: 'start' },
    { id: 'qty', header: 'Qty', value: (r) => r.qty, align: 'end', type: 'number' },
    { id: 'region', header: 'Region', value: (r) => r.region, type: 'set' },
    { id: 'due', header: 'Due', value: (r) => r.due, type: 'date' },   // ISO date string
    { id: 'note', header: 'Note', value: (r) => r.note, sortable: false, filterable: false }, // sort and filter off. Both default to true
  ],
  query: { parent: (r) => r.parent, groupBy: [{ value: (r) => r.region }] },
  label: 'Items',
  rowHeight: 32,                 // px. The header rows use it too (`headerWrap` grows only the title row). Default 32 x --fs-density (theme section)
  messages: { retry: 'Erneut' }, // Replace some messages. See Messages
  treeColumn: 'name',            // Column that draws the tree indent and collapse toggle. Default is the first column in columns
  headerFilters: true,           // Filter row below the header
  columnState: saved,            // Restore saved state
  onColumnStateChange: (state) => save(JSON.stringify(state)),
  onFocusChange: ({ row, col, data }) => {},
  onRowsChange: (rows) => {},    // Each time rows are derived again. Not called on creation
  onQueryChange: (query) => {},  // When the grid changed the query by collapse or expand. The shape setQuery accepts
});
grid.getRows();                  // Last derived rows (DerivedRows)
grid.setColumns(columns);        // Columns with the same id keep their state
grid.setQuery(query);
grid.setSearch({ text: 'kim december' }); // Finds every word in the text on screen. null turns it off. See Search and find
grid.findNext();                 // To the next matching row. -1 goes back
grid.getFound();                 // { at, count }, or null when no search is running
grid.focusCell(row, col);        // A negative row is a header row. -1 is the row just above the body
grid.scrollToRecord(id);         // Scrolls the record's row into view, on its page. Focus stays. false when no row shows it
grid.getColumnState();
grid.getView();                  // The column state, open rows, and pivot as plain data, for the `view` option. See Column state
grid.setColumnState(state);      // Does not call onColumnStateChange
grid.pinColumn('qty', 'end');    // 'start' | 'end' | null
gridSheet(grid, { format: 'csv' }); // Visible rows and columns as a flowact/export Sheet. SheetOptions: format, column selection, cell style, band rows. A separate export. See Export
grid.destroy();
```

- When `source` notifies, rows are derived again on each transaction and only visible cells are rewritten. The grid DOM is not rebuilt.
- When the rows together run past the length a browser lays out (`MAX_EXTENT_PX` of `flowact/virtual`, 8,388,608 px, 262,144 rows at 32 px), the body stops there and the window slides inside it. One wheel step, one finger step and one arrow key move the rows by their own distance, and a drag of the scrollbar, End, Ctrl+End and `focusCell` reach the row they name. A view that puts a pane of its own beside the grid and draws the same rows (the Gantt timeline) passes its own `ScrollCap` as `rowCap`, so both panes place their rows by the one `offset`. The grid alone resizes, reads and moves that cap; the other pane reads `offset` and `position` and writes `element` to its own scroller.
- Tree and group collapse state is `query.collapsed` and `query.collapsedGroups`. When the user collapses by keyboard or pointer, the grid derives again with a query that has these two values changed. `setQuery` replaces the whole query.
- `col` follows display order. Start-pinned columns, unpinned columns, then end-pinned columns. Hidden columns are not counted.
- Focus moves through one path only (`commitFocus`). `onFocusChange` is called even when `setColumns`, `setQuery`, or a column operation changes the focused cell. Focus follows the column id. If that column disappears, focus goes to the column in the same position.
- `onRowsChange` is called after rows are derived again due to a data, query, column, sort, filter, or collapse change. `onQueryChange` is called only when the grid changed the query by tree or group collapse, not by `setQuery`. Sort and filter are column state, so they are reported by `onColumnStateChange`. A consumer that follows grid rows, such as Gantt, receives rows and collapse state from these two and does not intercept events.
- The option type is `GridOptions`. The column definition is `ColumnDef` (`type` is `ColumnType`: `'text'`, `'number'`, `'date'`, `'set'`). The type of `source` is `GridSource` (`RowSource` plus `subscribe`, and optional `transact`, `undo`, `redo`, `selectable`, `editable`). The draft that `transact` receives is `GridDraft` (only `update(id, patch)`).
- The value `onFocusChange` receives is `GridFocus` (`row`, `col`, `data`: the `Row` of that row, whose `id` is the record's on a record row. null for header rows and summary rows).
- `ColumnFilter` and `SortItem` are re-exports of the `flowact/data` types.
- With 0 rows, a header cell holds the tab stop. With 0 columns, the grid element itself holds it. When columns return, a cell takes focus back.

### A plain grid

```ts
import { createPlainGrid } from 'flowact/grid';

const grid = createPlainGrid(container, { source, columns });
```

`createPlainGrid` is `createGrid` without the code of the options that few grids turn on: `rowOrder`, `rowDetail`, `stickyGroups`, `groupTotals`, `autoHeight`, `page`, `cellSelection`, `search`, `connection`, `view`, and `pivot`. It leaves out the options that go with them, and the methods for them. Everything else is the same. Use it where the size of the script matters: it is about 15 kB smaller with gzip. The task list of the Gantt is such a grid.

`gridSheet` and `gridScene` take it as they take any grid.

## Messages

Every message shown on screen or read by a live region (header and menu names, the expand control name, filter editor names and placeholders, selection, paste, copy, fill and undo announcements, error and loading messages, the export `Total` and sheet name) lives in one `GridMessages` table. The defaults are exported as `DEFAULT_MESSAGES`. `messages` can pass part of the table. Missing entries use the default. Messages that insert values are functions (`filled: (n) => ...`). The grid reads them on creation. The built-in messages are English only. Translations come in through this table. For messages that take a number (`rowsSelected`, `rangeSelected`, `rangesSelected`, `filled`, `fillMode`, `fillTarget`, `pasted`, `copied`, `maxSort`), the English default is singular for 1 (`1 row selected`) and plural otherwise (`2 rows selected`, `0 rows selected`). In `pasted`, when the rows and columns left out total 1, it reads `was left out`. Plural rules for other languages are chosen inside that function, for example with `Intl.PluralRules`. Date, time, and number cell text follows the `locale` option (next section).

## Date, time, and number text

```ts
createGrid(container, {
  source: store,
  columns,
  locale: 'de-DE',            // Optional. BCP 47 locale for date, time, and number cell text
  hourCycle: 'h23',           // Optional. 12 or 24 hours
  calendarSystem: 'persian',  // Optional. Intl calendar for date text
});
```

- If any of the three is given, date, time, and number cells without `format` become `Intl` text. If none is given, cells keep ISO 8601 text and plain numbers. Missing values use the runtime default locale and the locale's default hour cycle and calendar.
- Targets. ISO values in `time` columns and `type: 'date'` columns use `dateText` from `flowact/time` (numeric year, month, day. Values with a time show down to seconds). Numbers in `type: 'number'` columns use `Intl.NumberFormat` (locale defaults, up to the third decimal place). The aggregations of these columns (summary rows, group rows), the value list of the time column set filter, and the notice for a value changed elsewhere during editing use the same text. Numbers in columns whose `type` is `text` or `set` (for example ID text) and duration text in `duration` columns do not follow the locale (duration unit text is `timeEditorMessages.units`, see the unit text item in Duration columns).
- Only screen text changes. Cell values, sort, filter, copied text, `gridSheet` export cells, and stored values stay as ISO text and plain numbers. A cell copied under a locale pastes back as the same value. The editor and paste read that plain text first, and the form the locale writes when it does not fit (the editing section, "Text into a value").
- Group row text. The leading group value is the text that level's `GroupLevel.label(value)` returns; without `label` it is the value returned by `value` in `query.groupBy`, converted with `String`, so it follows neither `locale` nor the column `format`. When grouping by a date field (ISO values of a `type: 'date'` column) without `label`, it stays ISO text such as `2026-11-17` even with a locale, and only the aggregation text after it follows the locale. A locale-formatted group value comes from `label` per level (Grouping by date period below), or the whole row text from `row.value` in `messages.groupRow(label, row)`. `groupRow` receives the text `label` made. The first cell of a group row in a `gridSheet` export is the screen text after `messages.groupRow`, so locale text made with `label` and `groupRow` is exported too (see the output text rules in Export). The group rows of the Gantt task grid have the same text (Gantt `groupBy` goes to the grid `query.groupBy`).

### Grouping by date period

The grid has no period grouping option. Build it with `value`, `order`, and `label` of `GroupLevel`.

```ts
import { bucketStart } from 'flowact/data';
import { dateText, isoDate } from 'flowact/time';

const monthOf = (due: string): string | null => {
  const v = isoDate.parse(due, 'UTC');
  return v ? isoDate.format({ wall: bucketStart('month', v.wall), dateOnly: true }, 'UTC', undefined) : null;
};
const month = dateText({ locale: 'de-DE' }, { year: 'numeric', month: 'long' }); // the same value as the grid's locale option
createGrid(container, {
  source: store,
  columns,
  query: {
    groupBy: [{
      value: (r) => monthOf(r.due),                                  // ISO key of the month's first day. null without a date
      order: ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01'], // these months show a group row even without records
      label: (v) => (typeof v === 'string' ? month.format(isoDate.parse(v, 'UTC')!.wall) : 'No date'),
    }],
  },
});
```

- `value` is a key: the bucket start from `flowact/data` `bucketStart` turned into ISO text. The key is text that sorts, so months not in `order` follow in time order. Weeks, quarters, and years use the `unit` of `bucketStart` (`'week'`, `'quarter'`, `'year'`) and `weekStart`; calendar system buckets use the `calendarSystem` option.
- Empty periods. Values listed in `order` show as group rows with a count of 0 even without records (the `deriveRows` group rule). The consumer builds the list of buckets for a range.
- `label` is used only for the group row text. `Row.value`, `Row.key` (collapse state), sort, and stored values stay the ISO key, so changing the locale leaves the collapse state and the saved diff equal.
- Column date text form. Give a `time` column or a `type: 'date'` column `dateFormat` (`era`, `year`, `month`, `day`, `weekday`, `hour`, `minute`, `second`, `dateStyle`, `timeStyle` of `Intl.DateTimeFormatOptions`), and the date text of that column's cells, min and max aggregates, set filter list, and changed value notice takes that form (for example `{ weekday: 'short', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }` gives `Mon, October 19, 2026 at 1:12 AM`). It follows the grid's `locale`, `hourCycle`, and `calendarSystem`, and the runtime locale when none of them is given. Date-only values drop the time parts (`hour`, `minute`, `second`, `timeStyle`), and when nothing is left they show numeric year, month, and day. The screen-text-only rule above applies, so copy, paste, editors, `gridSheet` export, and stored values stay ISO. A column `format` wins. A form `Intl` rejects, such as mixing `dateStyle` or `timeStyle` with single parts, throws TypeError when the column is made (`setColumns` included). Pivot bucket names and values do not follow it.
- Cell values are wall-clock times in `zone`, so no zone is passed to `dateText` (UTC axis). Time text has no zone name.
- Formatters are built once when the grid is created. Changing any of the three is an option that recreates the grid (`recreate` in the wrapper table).
- The existing `calendar` option is the working calendar (`WorkCalendar`) and is different from this calendar system.

## Time columns

```ts
createGrid(container, {
  source: store,
  zone: 'Asia/Seoul',            // Zone used to show, filter, and write time columns. Default is the runtime zone
  calendar,                      // Optional. The WorkCalendar passed to Gantt. Marks the day the editor picks when it is a non-working day
  timeEditorMessages: { incomplete: 'Enter the whole value' },  // Optional. Replace flowact/time-editor messages
  dateGrid,                      // Optional. dateGrid from flowact/time-editor. Adds a date grid button to the date editor
  segmentedInput,                // Optional. segmentedInput from flowact/time-editor. The date editor's own sections, the same in every browser
  weekStart: 1,                  // Optional. First weekday of date grid rows (0 Sunday to 6 Saturday). Default 1, Monday
  columns: [
    { id: 'due', header: 'Due', time: keyField(['fields', 'duedate'], isoDate) },       // date-only
    { id: 'created', header: 'Created', time: keyField(['fields', 'created'], isoDateTime) },
    { id: 'estimate', header: 'Estimate', duration: keyDuration('estimate', workUnits(units), 'work'), workDay: units },  // work duration
    { id: 'spent', header: 'Spent', duration: keyDuration('spent', seconds, 'elapsed') },                                  // clock-time duration
  ],
});
```

- `time` is a `TimeField` from `flowact/time`. It replaces the column's `value` and `set`. When several people edit the same project, fix `zone` to the project zone so everyone sees and writes the same wall-clock time.
- The cell value is wall-clock ISO text in `zone`. Date-only values are `YYYY-MM-DD`, values with a time are `YYYY-MM-DDTHH:mm:ss`. The screen shows a space instead of `T`. Seconds are shown even when 0, so every cell in a column has the same precision. If `format`, `parse`, `editor`, or `type` is given, that value wins. The default `type` is `date`.
- The date filter's `{ from, to }` stays as is. Values with a time are compared by their date in `zone`. Values that do not start with `YYYY-MM-DD` (empty values, empty text, unreadable text) do not pass when there is at least one bound.
- No date filter. With `headerFilters`, the column menu of a date column has `No date` and `Has date` (`messages.noDate`, `hasDate`). `No date` is `{ kind: 'blank', blank: true }` (only rows whose value is null or empty text), and `Has date` is `blank: false` (every other row; blank text, unreadable date text, and NaN count as values). When one is chosen, a select shows in place of the two date inputs of the filter cell, with `Between` (`messages.dateRange`), the ranges that move with the day ([Header filters](#header-filters)), `No date`, and `Has date`. `Between` or the clear button drops the filter and returns to the two date inputs. While filtering between dates the filter cell has no such select unless the column menu asked for it, so the two date inputs keep their width. The Pivot date filters (row header filter cell, settings dialog) and column menu do not have it.
- Sort follows wall-clock text order, which is instant order. Date-only values are 00:00 on that day. The two instants of the hour that repeats at the autumn DST transition read as the same wall-clock time and sort equal. Sub-second differences are not compared.
- The editor is `createTimeEditor` from [`flowact/time-editor`](https://github.com/flowaction/flowact/blob/main/packages/time-editor/README.md). Date-only values get a date input. Other values get date and time inputs (the `datetime` editor). A date-only field (`isoDate`) gives a date input even for an empty cell. Typing digits moves to the next section. → moves from the year to the time section. Tab is the grid's commit and move. Below the input, the input description shows `zone` and its offset at that time (`Europe/Berlin (UTC+02:00)`), a notice for times skipped by a DST gap, and the non-working day mark from `calendar`. Non-working days are still written.
- Date grid. When `dateGrid` (imported from `flowact/time-editor`) is given, a date grid button follows the date and date-time editor inputs, and Alt+ArrowDown also opens it. The grid follows the Grid's `locale`, `calendarSystem` (the locale's default calendar when absent), and `weekStart`. The picked day and the stored value are the same Gregorian ISO regardless of locale, `hourCycle`, and `calendarSystem`. When not given, the grid code is not in the bundle. If `weekStart` is not an integer from 0 to 6, creation throws a RangeError. Arrow keys, PageUp, PageDown, and Enter inside the date grid are handled by the date grid and not passed to the Grid's edit keys (Enter commit, arrow cell move). Tab commits and moves as in other editors. A custom cell editor shows the same grid when it passes `dateGrid`, `locale`, `hourCycle`, `calendarSystem`, and `weekStart` from `ctx.time` (`TimeEditing`) to `createTimeEditor`.
- Date sections. When `segmentedInput` (imported from `flowact/time-editor`) is given, the date and date-time editors show their own sections: the same text and keys in every browser, in the order, digits and clock of `locale`, `hourCycle` and `calendarSystem`. Tab moves from section to section and, from the last one, commits and goes to the next cell; Shift+Tab does the same backwards from the first. Digits still being typed are saved with the Tab. ArrowLeft and ArrowRight move between sections, Enter commits and Escape cancels from any of them. Without it the browser's own inputs show and the section code is not in the bundle. A calendar `Intl` writes with words or restarted years (`chinese`, `dangi`, `hebrew`, `japanese`) keeps the browser's input. The header filters and the Pivot settings panel keep the browser's inputs. A custom cell editor passes `segmentedInput` from `ctx.time` on to `createTimeEditor`, and answers `ownsKey` for the Tabs it wants to keep.
- Date grid of the date header filter. With `dateGrid` and `headerFilters`, the two native date inputs of a date filter share one range date grid (the `range` form of `dateGrid`, two months). The button ends the group (after the clear button), and Alt+ArrowDown opens it from either input. The first pick is `from` and the second is `to`; a week number click or Shift+Enter picks that week (ISO week, Monday to Sunday), and the two buttons below pick the whole month or year of the focused day. It writes both ends, so the filter value stays `{ kind: 'date', from, to }` ISO dates. The grid follows the same `zone` (today), `calendar` (non-working days), `locale`, `calendarSystem`, `weekStart`, and `timeEditorMessages` as the cell editor grid. Keys inside the grid (Tab and Escape included) are not passed to the filter cell's Tab cycle and Escape. The date button is also `fs-grid-fedit`, so it is in the Tab cycle inside the filter cell. The date filter of the Pivot settings panel stays native inputs. Without `dateGrid` it stays native inputs and the date grid code is not in the bundle.
- Floating values (`isoLocalDateTime` without a zone, `minutes`, and others that read as the same wall-clock time in any zone) show `Same time in every time zone` instead of a zone. The check is `isFloating` from `flowact/time`. Rows with a record zone show zone time. When that zone differs from the display zone, the editor appends the original zone and offset after the zone text (`Saved in America/New_York (UTC-04:00)`). The name the column's field answers with `zone(record)` is passed as `TimeEditing.recordZone`. The field writes the same instant as wall-clock time in the original zone, so the stored value is the same without this text. A `keyField` column with a floating format shows empty cells as floating too. Empty cells of a custom field that does not implement `floating` have no value to check, so they show zone time. The `time` input, which takes only a time of day, is not used, because the cell value is date and time ISO text and takes the date filter.
- Commit uses the field's `write` and follows the record's original notation (offset format, number of fraction digits, epoch as a number or numeric text, record zone wall-clock time). The editor, paste, and fill all use `changedValue` to decide whether to write. Committing a value equal to the shown value writes nothing. A partly entered value keeps the editor open with `messages.incomplete`.
- Paste accepts `YYYY-MM-DD`, `YYYY-MM-DDTHH:mm[:ss]`, and a space instead of `T`. Pasting a value with a time into a date-only field writes only its date.
- Read results are stored per record object. Store records are immutable, so the same object means the same value.
- `queryOf(defs, state, query, zone)` reads time columns with the same zone.
- No column type groups a range into one cell: start and end are separate columns. A recurrence rule is not a Grid column either; the Scheduler event editor edits it.

## Duration columns

- `duration` is a `DurationField` from `flowact/time`. It replaces the column's `value` and `set`. The cell value is minutes (`number`), so sort and the number filter use minutes. The default `type` is `number` and `editor` is `duration`.
- Screen text follows the field's `basis`, either work units (`1d 4h`) or clock time (`26h 30m`). When `basis` is `'work'`, `workDay` (`{ hoursPerDay, daysPerWeek }`, the same object passed to the field format `workUnits(o)`) is required. Without it, creating the column throws.
- The editor is `createDurationEditor` from `flowact/time-editor`. Starting with a character key replaces the value with that character. While typing, the parsed length shows below the input as the input description. Committing text that is not a duration keeps the editor open and announces the editor's rejection reason (`invalidWork`, `invalidElapsed`, `tooLarge` in `timeEditorMessages`). Paste uses the same grammar (`parseDuration`) and rejects text that is not a duration with `messages.notDuration`. `d` and `w` are not durations in clock time.
- Storage uses the field's `write`, so it follows the notation that was read: a work unit string, a number of seconds, ms text, and so on. An equal length writes nothing, so `1.5h` does not turn into `1h 30m`.
- Aggregation shows `sum`, `avg`, `min`, and `max` in the same unit text, and `count` as a count.
- Unit text. When `timeEditorMessages.units` (`DurationUnits` in `flowact/time-editor`) is given, screen text for cells, aggregations, pivot values, and the notice for a value changed during editing, plus the editor text, use that text (`1day 4hr`). The editor and paste read both that text and the English text. Copied text and `gridSheet` CSV export cells stay as English text (`1d 4h`), and storage keeps the field notation above. `gridSheet` for XLSX writes number cells instead of text (the duration column item in Export). This is the same screen text rule as locale text in date columns. If the column has a `format`, that text wins.

## Columns of several values

```ts
const LABEL = { api: 'API', api2: 'API v2', ui: 'UI' };
const columns = [
  {
    id: 'labels',
    header: 'Labels',
    type: 'set',
    value: (r) => r.labels.join(' '),    // cell text, sort, copy, export
    values: (r) => r.labels,             // the values the filters and the search read one at a time
    options: ['api', 'api2', 'ui'],      // the condition panel's list and the select editor
    format: (v) => String(v).split(' ').filter((s) => s !== '').map((id) => LABEL[id] ?? id).join(', '),
  },
];
```

- Give `values` to a column whose field holds several labels or assignees. The set filter, the text filter, the search, and the condition tree read the values one at a time and keep the record when one of them matches. A record labelled `API, UI` is found by `API`, and `API v2` is not.
- `value` is unchanged. Cell text, the sort key, copy, paste, `gridSheet` export, and the value `render` and `cellClass` receive are all the one value `value` gives, and one record is still one row.
- Empty values. A record with no value, or only empty ones (`null`, empty text), matches `{ kind: 'blank', blank: true }`. Two values chosen in the set filter are a union. A record with no value counts as one empty value: it is the `(empty)` entry of the filter list and holds `null`, so no record disappears beyond recall the moment one value is unticked.
- Negated text operators. `notContains` and `notEquals` keep the records none of whose values match, a record with no value included.
- Filter lists. The header set filter shows each value the records hold once, and those of the filter that no record holds now, which stay chosen until the user takes them out, labelled by the same rule as the select editor (one value is passed to `format`, and no answer or empty text falls back to the value's own text). The condition panel shows `options` as they are.
- The search reads the label of each value beside the cell text, so a value is found by its text even where `format` shortens the values or shows their count.
- Range mode. What is sent is unchanged. The server takes the same `ColumnFilter` in `ServerQuery.filters`, passes a record when one of its values matches, and counts a record with no value as `blank`. A `null` among a set filter's `values` asks for the records with no value.
- Grouping and Kanban do not read `values`. `query.groupBy`, the pivot, and Kanban's columns and lanes see the one `value`, so a record labelled `API, UI` falls in the one group of that text. Repeating a row per value would break one record being one row.

## Aggregation and summary row

```ts
createGrid(container, {
  source: store,
  query: { groupBy: [{ value: (r) => r.assignee }] },
  columns: [
    { id: 'name', header: 'Name', value: (r) => r.name },
    { id: 'hours', header: 'Hours', value: (r) => r.hours, type: 'number', aggregate: 'sum' },
    { id: 'start', header: 'Start', time: keyField('start', isoDate), aggregate: 'min' },
    { id: 'due', header: 'Due', time: keyField('due', isoDate), aggregate: 'max' },
  ],
});
```

- `queryOf` adds a column's `aggregate` (`'sum'`, `'avg'`, `'min'`, `'max'`, `'count'`) to `RowQuery.aggregates` keyed by the column id. `deriveRows` computes the values per group (`Row.aggregates`) and overall (`DerivedRows.totals`). The grid computes nothing. `aggregates` already in the query stay, and the new ones are appended.
- Aggregation covers records that pass the filter. In a tree, context ancestors kept only because of filtered children are not counted.
- `'sum'`, `'avg'`, `'min'`, and `'max'` count only number values. `'count'` counts non-empty values (excluding null and `''`). Averages go to the second decimal place.
- `aggregate` also takes a function of the group's records, for a total none of the five gives, such as a weighted average: `aggregate: (records) => weighted(records)`. The number shows as a value of the column with no function name before it (minutes in a `duration` column, wall-clock ms in a `time` column), and null shows nothing. A function is not sent to a server: where the server gives the totals, its own value for that column shows, or none.
- Time columns accept only `'min'`, `'max'`, `'count'`, and a function, on wall-clock times in `zone`. Display uses the same format as the cell. A sum or average of times has no meaning, so creating such a column throws.
- A column's `format` writes its aggregates too. The group row, the summary row, a pivot value, the screen, a copy, and the PNG, PDF and print scene all read as the cells do (`1470 h`). One line stands for several records, so `format` is given no record: as for a value-level pivot member, a `format` that gives empty text or throws reading the record it was not given leaves the total as a column with no `format` writes it (`1,470` for a number, `72h` for a duration). `'count'` counts records rather than holding a value of the column, so it follows no `format`. The totals of group rows and the summary row in `gridSheet` stay number cells (export section).
- Without `groupTotals` ([below](#group-totals-under-their-columns)) a group row is one cell, so after the value and count it appends text such as `Hours sum 32` in visible column order. Because it is one cell, a screen reader reads the group name and the aggregations together. Column alignment does not apply. Text longer than the cell is cut, and `title` holds the full text. `messages.groupRow(label, row)` receives this text and returns the visible text and `title` (by default unchanged).
- If any visible column has an `aggregate`, a summary row sits below the body. CSS sticky keeps it at the bottom during vertical scroll. Its cells follow pinned columns and the horizontal column window like body cells. The tree column cell without an aggregation shows `Total`.
- Summary cells follow the column's `align`. When the column is narrow, the function name (`sum`) shrinks to an ellipsis first and the value stays fully visible. The value is cut only when it alone overflows. The cell's `title` and accessible name are always the full text (`sum 4995000`).
- The summary row is the grid's last row (`aria-rowindex` equals `aria-rowcount`) and is reachable with arrow keys, Ctrl+End, and `focusCell`. It is not a target for editing, selection, or paste. `data` in `onFocusChange` is null.
- One edit is one store transaction and one row derivation, so group rows and the summary row change in the same frame.
- Server aggregation. The contract is in the server connection section of the [data README](https://github.com/flowaction/flowact/blob/main/packages/data/README.md). When a provider sends `{ totals, groups }` in `LoadResult.aggregates` from `load()` or in `SaveResult.aggregates` from a save response or push, it lands in `connection.aggregates`. The grid shows `totals` in the summary row and `groups[Row.key]` in group rows, exactly as sent. `Row.key` is the JSON of the array of group values from the top level down (`["North"]`). The column's `aggregate` still decides which columns get an aggregation cell, and values are read by column id key.
- Once the connection has `aggregates`, the grid does no local aggregation. Keys or groups the server left out are empty cells and are not filled with local values. A connection that never sent aggregations, and no connection, compute with `deriveRows` as above. The client always counts records in the group label.
- `aggregates` in a response replaces the previous aggregation as a whole. There is no per-key merge. A response missing `totals` or `groups` clears that side. So a provider that sends aggregations must send `groups` in every response too.
- When a user edit (including undo and redo) enters the store, `connection.aggregatesStale` becomes true. The grid adds the `fs-grid-stale` class (italic) to the summary row and group rows and appends `messages.staleAggregates` to the end of the `title` of aggregation cells and group labels. Aggregations in a save response or push that arrives with no pending edits clear the staleness. The grid does not request aggregations separately.
- Per-record values from the server (rollup fields) show as is, like other fields.

### Group totals under their columns

```ts
createGrid(container, {
  source: store,
  query: { groupBy: [{ value: (r) => r.region }] },
  columns: [
    { id: 'name', header: 'Name', value: (r) => r.name },
    { id: 'cost', header: 'Cost', value: (r) => r.cost, type: 'number', align: 'end', aggregate: 'sum' },
  ],
  groupTotals: 'both',             // 'header', 'footer', or 'both'
});
```

- `'header'` puts each aggregate of a group row into its column's own cell. `'footer'` adds a row after the last row of each open group with the totals in it, and the group row shows them only while the group is shut. `'both'` shows them in both. Without the option a group row is the one text above.
- The name covers the columns before the next one with an aggregate, on the side its first column is pinned to. An aggregate of a column under the name stays in the name's text, so give the first column none.
- The keyboard. The arrows, Home, and End cross the cells of these rows, where the one cell of a plain group row keeps them out. Enter and Space open and shut the group from any cell of its row, and do nothing on the row after it.
- A screen reader reads each total as the cell of its column. The name says how many columns it covers (`aria-colspan`), and the row after a group stands at the level of its records.
- `getRows().rows` and `rowClass` get the row after a group as a `group` row with `footer: true` and the group's `key`. It counts in `aria-rowcount` and not in the rows of a page, and a group with no records has none. Its name is `messages.groupTotal(group)`, `North total`.
- It works with `stickyGroups`, pinned columns, pages, and the groups of a server. `gridSheet`, `gridScene`, and `gridFirstView` write the rows as the screen shows them.

## Pivot

```ts
import { createGrid, gridPivot } from 'flowact/grid';

createGrid(container, {
  source: store,
  columns,
  pivotEngine: gridPivot,                             // Required when pivot is given
  pivot: {
    rows: ['owner'],                                  // Column id text. A value level from that column's value
    columns: [{ column: 'due', unit: 'month' }],      // Date level. A time column or type 'date' column. unit 'day' to 'year' with weekStart, or ranges
    values: [{ column: 'cost', fn: 'sum' }, { column: 'cost', fn: 'count' }],  // Without it, each cell is the record count
  },
});
```

- Engine. `pivot` is data only (the value the configuration panel edits). The computation and layout code comes in through `pivotEngine: gridPivot`. createGrid does not reference `gridPivot`, so a bundle that does not import it contains no pivot code and no `derivePivot` from `flowact/data`. Giving `pivot` without `pivotEngine` throws a RangeError on creation.
- The computation is `derivePivot` from `flowact/data`. The rules are in the pivot section of the [data README](https://github.com/flowaction/flowact/blob/main/packages/data/README.md). The Grid passes the records that pass column filters and `query.filter`, and draws the result. It recomputes on store changes, filter changes, sort changes, collapse, and `setColumns`. From `query` it uses only `collapsed` (see tree below).
- Row layout. One body row per row axis line. A subtotal line is a parent row above its children, indented 16px per level in the start-pinned row header column. The grand total line is the summary row, and its header text is `messages.total`. With no row axis levels, the grand total line is the only body row and there is no summary row. The header of the row header column is `messages.pivotRowHeader` (by default the row axis column headers joined with ` / `). When that text is empty (no row axis levels), it is `messages.total`.
- Column layout. Each column axis line gives as many Grid columns as there are `values` (one `count` when there are no values). Subtotal columns follow their child columns. The grand total column is last. Each column axis level adds one band row above the header row. A parent member's band covers its child columns and subtotal column. Subtotal and grand total band text is `messages.total`. The band cell above the row header column shows the header of that level's column. Band text stays on the visible side of the band when columns scroll horizontally. RTL flips per the Grid's direction rules.
- Column virtualization. Pivot columns use the Grid column virtualization as is. The DOM holds only cells of pinned columns and the visible column window (400px margin on each side), and only bands that touch that window. In a 730-day day pivot (734 columns), one row has 24 cells or fewer.
- Cell names. Date cells show the cell start with `dateText` from `flowact/time`. day `Nov 26, 2026`, week `messages.pivotWeek` (text of the week start date), month `Nov 2026`, quarter `messages.pivotQuarter` (`Q4 2026`), year `2026`, `ranges` cells `messages.pivotRange` (`Nov 2, 2026 to Nov 15, 2026`). Dates outside every cell use `messages.pivotOutside`. Empty dates and null in a value level use `messages.empty`. Unreadable dates use `messages.pivotUnreadable`. A value level member is the text from the column's `format`. Without a `format`, or when it returns an empty string or throws because it reads the record, it is the text of the value. A line stands for many records, so `format` gets no record here. Lines are grouped and sorted by value, so two values with the same text stay two lines. A value header is the column header plus the aggregation name (`Cost sum`). countUnique uses `messages.pivotCountUnique` (`Owner distinct`).
- Calendar. Date cell bounds and cell names use the same calendar. That is `calendarSystem`, or else the default calendar of `locale` (the runtime locale when absent) (`persian` for `fa`). Even without `locale`, cell names are `Intl` text in the runtime locale.
- Date reading. A `time` column counts null from the field as an empty date and undefined as an unreadable date. A date column without `time` reads cell text (`YYYY-MM-DD`, `YYYY-MM-DD HH:mm[:ss]`, with `T` or a space). Text it cannot read and non-text values are unreadable dates. null and empty text are empty dates.
- Values. number columns take sum, avg, min, max, count, countUnique. date columns take count, min, max, countUnique. Others take count, countUnique. Cell text matches Grid aggregation (averages to the second decimal place, duration text for duration columns, `Intl.NumberFormat` when `locale` is given). min and max of a date column are that column's date text. countUnique is the number of distinct wall-clock times. A cell with no records shows count 0, sum 0, and empty text for min, max, and avg.
- Shares. `show: 'percent-of-total'`, `'percent-of-row'`, or `'percent-of-column'` on a value shows it as a share of the pivot's grand total, of its row's total, or of its column's total. The header adds `% of total`, `% of row`, or `% of column` (`messages.pivotShare`). The text has one decimal at most, in the grid's `locale` when it is given. The cell value is the fraction (`0.25`), so sort, charts, and `gridSheet` use it, and an `xlsx` cell has a percent format. Both numbers come from the cells of the pivot, so a server's answer needs nothing more, and collapsed lines change nothing. The cell is empty where the total is empty or 0. A date column's `min` and `max` are no share, and a RangeError says so. One column and aggregate may stand beside its own share: `[{ column: 'cost', fn: 'sum' }, { column: 'cost', fn: 'sum', show: 'percent-of-row' }]`.
- Order of the members. Row and column members of a column with a `compare` come in its order, the one a sort and the groups use: small, medium, large rather than large, medium, small. Without one they come by value. A date level stays in time order, and a header sort by a value reorders the rows as before. A server sends its members in its own order, which stays, since a function cannot be sent.
- Running totals. `show: 'running-total-down'` adds to each cell the cells above it, and `'running-total-across'` those before it, for `sum` and `count`; any other `fn` throws a RangeError. It adds up the lines under one parent and starts anew under the next, in the order of the members, whatever the pivot is sorted by. The total line and the total column show their own total. The header adds `running total down` or `running total across` (`messages.pivotShare`). Sort, charts, and `gridSheet` use the running number, and a server's answer needs nothing more.
- An aggregate of the app's own. `fn: 'own'` runs the column's `aggregate` when it is a function of the records, on the records of each cell, subtotal, and total: `{ id: 'rate', header: 'Cost per hour', value: (r) => r.rate, type: 'number', aggregate: (records) => sum(records, 'cost') / sum(records, 'hours') }` with `values: [{ column: 'rate', fn: 'own' }]`. The header is the column's. The pivot stays plain data, so a saved view keeps it. A result that is null or not finite leaves the cell empty. A server cannot run the function, so a pivot with one is computed in the grid, over all the records, and `loadComputed` is not called.
- Column widths. With `pivotResize: true` the user drags the edge of a header, double-clicks it, or takes Autosize or Resize with keyboard from the column menu. The widths are in `getColumnState()`, `onColumnStateChange`, and `getView()` under the pivot's column ids, and `columnState`, `view`, and `setColumnState` restore them. A column that a filter takes away gets its width back when it returns.
- Records behind a cell. `getPivotFilter(row, col)` returns the condition those records pass, a `FilterNode`, with the positions of `GridFocus`. It is the pivot's own filters and `where`, and the members of the cell's lines, ANDed. Subtotals, the grand total, and empty dates have theirs, and the row header column gives its whole line. Give it to another grid as `columnState.where`, or to a server that takes one. The grand total of an unfiltered pivot is `{ kind: 'and', nodes: [] }`, every record.

  ```ts
  onFocusChange: ({ row, col }) => {
    const where = grid.getPivotFilter(row, col);
    if (where) detail.setColumnState({ ...detail.getColumnState(), where });
  },
  ```

  It is null without a cell there and where no column filter picks exactly those records, which the grid checks by counting them: a `ranges` cell that starts or ends within a day, a number that is not finite, a value level of a `values` column, and the empty and unreadable dates of a `time` column that has both. A function in `query.filter` is not data and is not in the condition, so give the other grid the same `query.filter`. Behind a server's pivot nothing is counted, since the store may not hold the records.
- Date filter. When a column of a calendar-unit date level has a date filter with both `from` and `to`, every cell for those days is shown, empty cells included. The first and last cells are not cut. As in the Grid date filter, bounds accept only `YYYY-MM-DD` (a bound with a time is dropped from `columnState`), and the range is [`from` 00:00, the day after `to` 00:00). Values with a time are judged by their date in `zone`, so 23:59:59 on the `to` day is in and 00:00 the next day is out. When there is only one bound, a bound is not a date (`2026-02-30`, year 0), or `from` is after `to`, only cells with values are shown. When filling would exceed 1,000,000 cells, nothing is filled and only cells with values are shown (when two or more levels would fill, none fills). Column filters on column axis date levels behave the same. A filter on a column outside the axes only filters records, and keeps empty date and unreadable date cells of the axis field. The grand total after filtering is the number of records that passed the filter. When a filter or data changes the columns, focus stays on the same line and the same column id (in the same position if the column disappears).
- Size. When row line count x column line count exceeds 1,000,000, the grid area shows `messages.pivotTooLarge` (numbers use `Intl.NumberFormat` of `locale`) and nothing is thrown. When a filter or data change brings it within the cap, the table is drawn again.
- Invalid options. RangeError on creation and on `setColumns`. `pivot` without `pivotEngine` (on creation), a missing column id, a date level on a column without dates, a level with both `unit` and `ranges`, an aggregation outside the column type's list, the same column, aggregation, and `show` twice, `show` on the min or max of a date column, quarter in a calendar without quarters, a `calendarSystem` Intl does not know, `ranges` outside the bucket range [0000-12-25, 10000-01-08), overlapping or out-of-order `ranges`, `weekStart` outside 0 to 6. Nothing is thrown during data changes, filter changes, or scroll. Combining with range mode is covered under server pivot below.
- Sort. Header activation (click, Enter, Space, Shift for several keys) and the column menu are the Grid sort as is, and sort only sibling lines under the same parent. Subtotal lines stay above their children and the grand total line stays in the summary row. Value columns sort by cell value, and empty cells (empty text for min, max, avg) go last in both directions. The row header column sorts by member order (pivot result order), and descending reverses that order. Out-of-range, empty, and unreadable dates and null in a value level go last in both directions, in this order.
- Column pinning. The column menu (Alt+↓) and `pinColumn` pin value columns and the row header column to the left or right. Pinned columns keep the order they were pinned in. The rest keep pivot order. Unpinning (menu `Unpin`, `pinColumn(id, null)`) returns the column to its pivot position (the row header column first, the grand total column last). A band whose columns were separated by pinning is split per side and drawn again above those columns. On a pinned side, a position with no band (band rows below subtotal and grand total columns) is an empty band. The menu has only sort and pinning.
- Column state. In a pivot, `columns` and `sort` in `columnState`, `getColumnState`, and `onColumnStateChange` refer to pivot columns. The row header column id is `fs-pivot-rows`. A value column id is the JSON array of member keys along the column line path followed by the value number (`[]0` is the first value of the grand total column, `[1735689600000]1` is the second value of the date cell starting at that time). A member key is the value, the cell start wall-clock ms for date cells, or a special member name (`outside`, `empty`, `unreadable`). NaN and infinity are wrapped in an array like `["NaN"]` to tell them apart from null. When a data or filter change removes a column, its pinning and sort stay in place in the column state and come back when the column is visible again (even when the two-step input of `from` then `to` hides the column for a moment). Sort numbers count only sort keys of visible columns. State given with `setColumnState` (the wrapper `columnState` prop takes this path too) is reconciled to the view that state's `filters` produce, so giving back a saved state also restores pinning and sort of columns that become visible again under that filter. `filters` use Grid column ids as is, and filters of columns removed by `setColumns` are dropped.
- Tree. With two or more row axis levels, the grid is a `treegrid`, and subtotal rows get `aria-expanded` and a collapse indicator. Clicking the indicator, or Enter or Space on a row header cell, collapses and expands. Collapsed line ids (JSON array of member keys along the row path) live in `query.collapsed` and are reported by `onQueryChange`. Collapse only hides rows and does not change cell values.
- Header filter. With `headerFilters`, the filter cell of the row header column has a Grid date filter input (`from`, `to`) for each row axis date level column. It edits that column's filter in `ColumnState.filters` and follows the date filter rules above. There is no filter input for row axis value level columns, the column axis, or columns outside the axes (date columns, regardless of axis, also have one in the configuration dialog of the configuration panel below).
- Read-only. No editing, paste, fill, row or cell selection (`rowSelection`, `checkboxSelection`, `cellSelection`, `selection` are not used) and no column move. A column resizes only with `pivotResize`. Copy takes the screen text of the focused cell. Keyboard movement is the same as Grid, and focus reaches up to the header row below the band rows. Row header cells are `role="rowheader"`. Bands are `columnheader` with `aria-colspan`.
- Export. `gridSheet` returns the pivot view as a sheet. See the pivot item in Export below.
- In the wrapper table, both `pivot` and `pivotEngine` are `recreate`. Changing them rebuilds the grid. Vue uses two props, Angular two inputs.
- Performance. The first render of 10,000 records by owner x due month (two values, 55 columns) takes about 22 ms in Chrome.
- Server pivot. When the provider's `loadComputed` is passed as `loadComputed`, the Grid requests the pivot from the server and draws the answer as received. It does not recompute cell values, lines, or member order, and does not read records. Header sort and collapse only reorder or hide the received lines. In the request, level `field` and aggregation `field` are column ids, `query.filters` are column filters, and date level `by` uses the same units as the local pivot, plus `weekStart`, the calendar, and the filter's auto `range`. The `query.filter` function is not sent. A request whose fixed cell count exceeds 1,000,000 is not sent and gets a size refusal. `query.where` is the column state's condition tree, carried only when `support.where` declares all of it. With a tree and no declaration the grid sends no request and treats it as a null answer from `loadComputed` (the choice rules below). It does the same for a filter with an operator added in 1.2 (`endsWith`, `notContains`, `notEquals`, `compare`) that `support.filter` does not declare for its column, so a server written before them never answers for all the rows. A range that moves with the day goes out as its two dates.
- Server pivot request timing. The first request goes out after the connection becomes `ready`. When a column filter change changes the request, the previous request is aborted and a new one is sent. While waiting, the grid is `aria-busy`, and the `role="status"` element before the grid (`fs-grid-refused`) shows `messages.loading`. If a table is already shown, it stays while waiting.
- Server pivot selection rules. If the method exists, it is called regardless of load mode. When it is absent or answers null, local rules apply. If the store holds every record (no connection, full load done), local `derivePivot` runs. Otherwise (range mode, before full load, a save-only provider without `load`), the refusal reason is `'partial-data'`. A save-only provider leaves `connection.complete` false and is refused as in scheduling leveling. A refusal shows `messages.pivotPartialData` instead of the table, and `getPivotRefusal()` returns `'partial-data'`. A size refusal is `'too-large'`. A pivot grid in range mode does not open a row window, so it does not call `loadRows`.
- Server pivot errors. A reject, or a failed result check (kind, cell table shape, grand total line, pre-order, duplicate members, level and member kinds, cell values), shows `messages.pivotFailed(error)` instead of the table. There is no local fallback. The grid asks again on the retry button below or on the next request (filter change).
- Server pivot staleness. When the store changes after a request is sent (edit, push, save response), the received table stays and the status shows `messages.pivotStale`. It clears on the next request.
- Server pivot retry. A `messages.retry` button (`fs-grid-retry`) appears right after the error text and the stale text (outside the status element, before the grid). It is a native button, so Tab reaches it and Enter, Space, and click press it. Pressing it calls `loadComputed` once more with the same request. While waiting, behavior matches the wait above (grid `aria-busy`, status `messages.loading`, the table stays if present). While it waits for its own answer, the button stays as `aria-disabled="true"` and keeps focus, and presses during that time send no further requests. When the answer draws a table, the button disappears, and if focus was on the button it moves to the grid's active cell. If it fails again, the button and focus stay. When a request sent with focus on the button answers `null` and the grid hides (a `'partial-data'` refusal on an incomplete connection, or a `'too-large'` refusal of the local pivot after full load), the button stays and keeps focus. Pressing it again sends the same request again, and the same refusal leaves it in place. There is no button for refusals that happen before a request (`'partial-data'`, `'too-large'`), for refusals after an unfocused button, or for the first wait. On an RTL page the button sits on the right (inline start).
- Server pivot wrappers. In all four wrapper tables `loadComputed` is `recreate`, so do not pass a new function on every render. Vue uses a prop, Angular an input.
- Chart connection. `getPivotSeries()` emits the visible pivot as chart `kind: 'values'` data. See the pivot item in Chart connection below.

### The largest members of a level

```ts
import { createGrid, gridPivotFolds, gridPivotTop, gridPivotWith } from 'flowact/grid';

const pivotEngine = gridPivotWith(gridPivotTop, gridPivotFolds);   // Once, outside the render of a component
createGrid(container, {
  source: store,
  columns,
  pivotEngine,
  pivot: {
    rows: [{ column: 'customer', keep: { count: 10 } }],                                   // The 10 with the largest cost, and Others
    columns: [{ column: 'due', unit: 'year' }, { column: 'due', unit: 'month' }],
    values: [{ column: 'cost', fn: 'sum' }, { column: 'hours', fn: 'sum' }],
  },
});
```

- `gridPivotWith(...parts)` is `gridPivot` with parts. `gridPivotTop` computes `keep`, and `gridPivotFolds` is the next section. Each reaches a bundle only through its import, and a `keep` without `gridPivotTop` throws a RangeError. Another engine makes another grid, so make it once.
- Any level takes a `keep`: `{ column: 'customer', keep }`, `{ column: 'due', unit: 'month', keep }`, or `{ column: 'due', ranges, keep }`. `count` is how many members show, `pick` is `'largest'` (default) or `'smallest'`, and `by` is what they are ranked by: an index in `values`, and after those in `calculated`. Without `by` it is the first value, and in a pivot without values the record count. A value shown as a share ranks by its aggregate.
- Each axis is ranked over all the records of a member, whatever the other axis leaves out. An inner level is ranked under each member of the outer one. A member without a value ranks last either way, and equal members go by their own order. The kept members stay in the order of the members, not by rank; a click on the header of the value sorts them.
- `others` says what becomes of the rest. `'group'` (default) puts them in one line, `messages.pivotOthers` ("Others"), whose cells are aggregates over all their records, so an average is right too. It comes after the kept members, and last in any sort. `'hide'` shows no line, and the totals still count them. `'drop'` leaves them out of the totals too.
- The header of the level says what shows (`Customer (10 largest by Cost sum)`, `messages.pivotKept`), and where no line stands for the rest the totals say what they count: `Total (others included)` or `Total (others left out)` (`messages.pivotTotal`).
- A level with a `keep` shows members with records alone, so a date filter does not fill its empty cells.
- `getPivotFilter` works on Others, which is everything but the kept members, and on totals. It is null where a level hides members over a level that drops some.
- A server gets `keep` in the levels of `PivotRequest`, with `by` as the key of an aggregate or a formula, when its `support` says `pivot: { keep: true }`. Without that the grid does not ask it, and shows what it shows when a server declines: the pivot of its own records when it has them all, and `messages.pivotPartialData` when not. An answer with more members on a line than its level keeps is refused.
- The panel sets it with `topMembers: pivotTopSettings`: the dialog of an item in Rows or Columns gets Show members (all, largest, smallest), How many, Ranked by, and Other members. The level keeps the value it ranks by when the values are put in another order, and goes back to the first when that one is removed.

### Column groups that fold

- With `gridPivotFolds`, a press on the band of a column group folds it to the columns of its total, and another opens it. Bands take the focus: arrow up from a column header goes to the band over it, the arrows, Home, and End go through the bands, and Enter or Space folds. The band has `aria-expanded`, and `messages.bandToggled` is announced.
- The folded groups are `collapsedColumns` of the column state, each by the JSON array of its member keys, as `query.collapsed` has the rows. So `onColumnStateChange`, `getView()`, `columnState`, and `setColumnState` have them, and one a filter takes away is still folded when it returns. A column under a folded group is not called `hidden`. Without the part a grid leaves the key of a saved state out.
- `gridSheet`, `gridScene`, and `gridFirstView` have what shows. `getPivotSeries` has every column.
- A server whose `support` says `pivot: { collapsedColumns: true }` gets the folded groups in `PivotRequest.collapsedColumns` and may leave the lines under them out. Opening such a group asks it again, and folding asks for nothing. Without the declaration the key is not sent, and the grid hides the columns by itself.

## Pivot configuration panel

```ts
import { createGrid, createPivotPanel, gridPivot, pivotTopSettings } from 'flowact/grid';

const make = (pivot, columnState) =>
  createGrid(gridEl, { ...options, pivot, pivotEngine: gridPivot, columnState, onColumnStateChange: (s) => panel.setColumnState(s) });
let grid = make(pivot);
const panel = createPivotPanel(panelEl, {
  columns: options.columns,                 // The grid's columns. Every column is a field
  pivot,                                    // The grid's pivot
  columnState: grid.getColumnState(),       // The grid's column state. Required when onColumnStateChange is used (without it the panel starts from an empty state and the first filter clears pinning and sort)
  locale: options.locale,                   // The grid's locale and calendarSystem. A calendar without quarters has no quarter unit
  moreValues: true,                         // Optional. Offers running totals and a column's own aggregate function. Default false
  topMembers: pivotTopSettings,             // Optional. Offers the largest and smallest members of a level. The grid's engine needs gridPivotTop
  onPivotChange(next) {                     // On every change. Rebuild the grid with that pivot and pass the column state
    const columnState = grid.getColumnState();
    grid.destroy();
    grid = make(next, columnState);
  },
  onColumnStateChange: (s) => grid.setColumnState(s),   // Date filters from the configuration dialog
});
panel.setPivot(pivot);                      // Does not call onPivotChange
panel.setColumns(columns);
panel.setColumnState(state);                // Does not call onColumnStateChange
panel.destroy();
```

- Shape. A component drawn separately from the grid. The consumer decides where it goes. createGrid does not reference the panel, so a bundle that does not import `createPivotPanel` contains no panel code. The panel edits only the `pivot` value and the date filters in column state. Its own state is only the active item of each zone. It calls `onPivotChange` immediately on every change (no Apply button).
- Zones. Four: Fields, Rows, Columns, Values. Fields shows every column in `columns` in definition order, and a column stays in Fields after it is placed in another zone. Dropping from Fields into another zone adds. Between Rows and Columns it moves (unit and `weekStart` kept). Dropping into Fields removes. Dragging between Values and an axis moves it, converting value to level or level to value.
- Drop rules. One field appears at most once across Rows and Columns combined. A drag that would place that field on an axis again shows no drop line and changes nothing when dropped. The same button in the configuration dialog is `aria-disabled`. A date column (`time` field or `type: 'date'`) added to an axis becomes a month level. Others become value levels. A value added to Values takes the first aggregation from that column type's list (number: sum, avg, min, max, count, countUnique. date: count, min, max, countUnique. others: count, countUnique) not yet in Values, and with `moreValues` the column's own function last. When the whole list is already there, it is refused. Items added or moved through the configuration dialog go to the end of the receiving zone. A drag places them where dropped.
- Each zone is an APG rearrangeable listbox (`role="listbox"`, single selection, selection follows focus, `aria-activedescendant`. An empty zone has `aria-activedescendant=""`). Each zone has one toolbar, which is one tab stop. Inside it, left and right arrows, Home, and End move between buttons (RTL follows screen direction). The buttons are Move up, Move down, Settings, Remove. Fields has only Settings. Buttons that do not apply are `aria-disabled`, so focus is not lost.
- Keyboard (listbox). Up and down arrows, Home, End, and a character (the next item starting with that character. Only one character is matched, and several characters are not chained into a search) move and select items. Alt+up and Alt+down move order inside Rows, Columns, and Values. Enter opens the configuration dialog. Delete removes an item from Rows, Columns, or Values, and does nothing in Fields. Escape closes the dialog and returns focus to where it was opened (the item, or the Settings button when opened from the toolbar). During a drag, it cancels from right after the press.
- Configuration dialog. A native popover (`role="dialog"`). A Fields item has Add to Rows, Add to Columns, Add to Values. A Rows or Columns item has Move to the other axis and Remove, and a date level has Group by (day to year, no quarter in a calendar without quarters). A Values item has Remove, Summarize by, and Show as (the value itself, or its percent of the total, row, or column), where what is already in Values is disabled. With `moreValues` a sum and a count can also show as a running total, and a column whose `aggregate` is a function offers it (`messages.ownAggregate`). Without it the panel offers neither, and a value that is one already keeps its text and its choice. The min and max of a date have no Show as. A date field, regardless of axis, has from and to date inputs like the Grid date filter, which edit that column's filter in `columnState.filters`. For a row axis date field, the grid row header filter cell (when `headerFilters` is set) also edits the same filter. Unit and aggregation choices and filter input apply immediately without closing the dialog.
- Announcements. The panel's live region (`role="status"`) reads the result. `Owner added to Rows, 1 of 2.`, `Due moved to Columns, 1 of 1.`, `Owner moved up, 1 of 2.`, `Cost removed from Values.`, `Due grouped by Quarter.`, `Cost summarized by Average.` The messages are the `PivotPanelMessages` table (default `DEFAULT_PIVOT_PANEL_MESSAGES`), and `messages` replaces part of it.
- Focus after a move. After adding from Fields, focus stays on the Fields item, and the receiving zone's active item is the added item. Moving between axes makes focus follow the moved item in that zone. Reordering within a zone keeps focus on the item, so the same key can be pressed again. After a removal, focus goes to the next item, else the previous item, else the empty zone listbox. An action taken with a toolbar button (Remove included) leaves focus on that button. When `setPivot` or `setColumns` changes the value from outside, any open dialog and drag close.
- Pointer drag. Mouse and pen drag from anywhere on an item. Touch drags only from the grip at the item's start (`touch-action: none` is only on the grip, so a list full of items still scrolls by touch). The grip's touch area is about 24px, larger than its drawn shape. Moving more than 5px starts the drag, and the dragged item's text follows the pointer. Releasing the button outside the panel ends the drag on the next pointer move. The drop position is a horizontal line above or below an item. For Fields and empty zones it is the zone border. Positions that are refused or would change nothing show no indicator. Escape cancels.
- Wrappers. React `PivotPanel`, Vue `PivotPanel` (`pivotChange`, `columnStateChange` events), Svelte `PivotPanel`, Angular `fs-pivot-panel` (`[(pivot)]`, `[(columnState)]`). `columns`, `pivot`, and `columnState` are setters, so the panel and focus stay. Changing `locale`, `calendarSystem`, `moreValues`, or `messages` rebuilds the panel, so do not pass `messages` as a new object on every render (each panel action re-renders the parent and focus would be lost). Pass the same values to the grid's `pivot` and `columnState` and feed back the values the panel gives, and only the grid is rebuilt (`pivot` is `recreate` in the grid table).
- There is no filter input for row axis value levels. Filter input is for date fields only. A consumer gets the same result by putting a filter of another kind into `columnState.filters` (pivot applies every Grid column filter).

## Header filters

`headerFilters: true` gives each column a filter under its title, by its `type`. What a user sets is a `ColumnFilter` in `columnState.filters`, plain data that a saved view keeps and `setColumnState` restores.

| Column | Filters |
| --- | --- |
| `text` | `{ kind: 'text', op, value }` with `op` `contains`, `equals`, `startsWith`, `endsWith`, `notContains`, or `notEquals`, and `{ kind: 'blank', blank }` for empty or not empty. Case is ignored |
| `number` | `{ kind: 'number', min, max }`, both ends included, `{ kind: 'compare', op, value }` with `op` `equals`, `notEquals`, `greaterThan`, or `lessThan`, and `blank` |
| `date` | `{ kind: 'date', from, to }`, both days included, `{ kind: 'relative', unit, from, to }`, and `blank` |
| `set` | `{ kind: 'set', values }` |

- Operators of a number and a date. The cell shows the two bounds. `Filter by condition` in the column menu (`messages.filterCondition`) puts the choice of an operator before them and moves focus to it. A filter that needs the choice shows it by itself.
- Negated operators. `notContains` and `notEquals` keep every row that `contains` and `equals` leave out, so a row with an empty cell is among them.
- Ranges that move with the day. `{ kind: 'relative', unit: 'week', from: 0, to: 0 }` is this week. `unit` is `day`, `week`, `month`, `quarter`, or `year`, and `from` and `to` count units from the one that holds today, both included: `{ unit: 'day', from: -29, to: 0 }` is the last 30 days, today being the last of them, and `{ unit: 'month', from: -1, to: -1 }` is last month. The filter offers today, yesterday, tomorrow, the last, this, and next week and month, this quarter and year, and the last and next 7 and 30 days. Any other whole numbers from -1000 to 1000 work from `columnState` and then show in the list too. Today is the day in `zone`, and weeks and months follow `weekStart` and `calendarSystem`.
- The state keeps the range and not its dates, so a view saved in May opens on the week it is opened in. A grid left open follows the day within a minute of midnight. `relativeDates` of `flowact/data` gives the two dates of a range.
- The list of a set column. Its button opens the values the rows hold. The search at the top shows the values whose text contains what is typed. `Select all` ticks or clears every value, and while a search is on, only the values it shows (`Select all found`); the others keep their state. Only the rows in sight are drawn, so a column of 10,000 values opens in under a tenth of a second. Arrow Down goes from the search into the list, which is one tab stop: the arrows, Page Up, Page Down, Home, and End move in it, and Space ticks. The number of values found is announced.
- On a server, see [Range mode](#range-mode). An operator the server did not declare is not offered, and is dropped from a saved state.

## Filter condition panel

```ts
import { createFilterPanel, createGrid } from 'flowact/grid';

const grid = createGrid(gridEl, options);
const panel = createFilterPanel(panelEl, {
  columns: options.columns,                 // the grid's columns. Only a column that can be filtered is a choice
  where: grid.getColumnState().where,       // the tree to show first. What the grid took, not what you saved
  support: options.support,                 // the server's declaration in range mode. Without it: every column, both joins, 8 levels
  onWhereChange(next) {                     // on each change. A condition with no value is left out (undefined when all are)
    const { where, ...rest } = grid.getColumnState();
    grid.setColumnState(next ? { ...rest, where: next } : rest);
  },
});
panel.setWhere(where);                      // does not call onWhereChange. The very object it just gave redraws nothing
panel.setColumns(columns);
panel.destroy();
```

- Shape. A component drawn beside the grid, placed by the consumer. createGrid does not reference the panel, so a bundle that does not import `createFilterPanel` holds neither its code nor `DEFAULT_FILTER_PANEL_MESSAGES`. The panel changes only its own tree and never touches the grid's state. Each change calls `onWhereChange` at once, unless `apply` holds it.
- Apply button. With `apply: true` the panel ends with an Apply button, and `onWhereChange` is called when it is pressed, or on Enter in a value field. Use it where the rows are slow to answer. The button is `aria-disabled` while there is nothing to apply, and the live region says `Filter applied.` (`messages.apply`, `messages.applied`). `setWhere` with another tree drops what was not applied.
- Shape (tree). The outside is always one group, so the Match choice shows even with a single condition. A `where` that is one condition shows wrapped in an `and` group. Each group has a Match choice (all, any), its conditions, Add condition, Add group, and Remove group unless it is the outermost.
- A condition. A column choice, an is or is not choice (only when `support.where.not`), the value editors, and Remove condition. The value editors are the grid's own header filter editors (text: an operator and an input, number: two bounds or an operator and a value, date: two dates or a range that moves with the day, set: the values in `options`, labelled as the header filter labels them), and with `support` only the operators that column's key lists. Where the panel has the is or is not choice, the operators leave out does not contain and is not, which are the same condition said twice.
- Numbers are read and shown by `locale`; give the grid's. Without one they are plain, `1234.5`.
- Which columns. Those not `filterable: false`, a set column only with `options`, and with `support` only a key with an operator it can use. With none, the conditions are replaced by `No column can be filtered this way` and both buttons are `aria-disabled`.
- A condition on a column it cannot offer. A `where` that holds one shows it as a row of the column header, `cannot be edited here`, and Remove condition, and it stays in the tree and goes out as it came. It is not dropped, because losing one branch of an OR would narrow the rows in silence. Remove condition on that row takes it out. If the grid cannot take the tree, `messages.whereRefused` says so.
- Limits. A join outside `support.where.groups` is not offered, and a group joined that way shows joined the first way in the list instead (the outermost group of an empty tree too). Groups nest to `support.where.depth` levels (8 without `support`). Add group of a group that can hold no more is `aria-disabled`. So a tree the panel made is never one the grid drops.
- What is sent. A condition with no value, and a group left with only those, are kept out of `onWhereChange`. They stay on screen, so a condition does not vanish while its value is being filled in. A set condition with nothing chosen counts as having no value (an empty set filter keeps no row).
- Keyboard. Native selects, inputs, and buttons throughout, so Tab alone reaches everything. Inside a condition: the column, is or is not, the value, Remove condition. Adding a condition puts focus on its column choice, adding a group on its Match choice. Removing a condition moves focus to the condition that took its place, else the one before it, else that group's Add condition.
- Announcements. The panel's live region (`role="status"`) reads the result. `Name added, 1 of 2.`, `Name removed.`, and `Match any.` come from the `FilterPanelMessages` table, and `messages` replaces some of it. The defaults are `DEFAULT_FILTER_PANEL_MESSAGES` for the panel's own text and the grid's `DEFAULT_MESSAGES` for the value editors.
- Redrawing. A value edit changes that node and nothing else, so focus is not lost while typing. A column change rebuilds only that condition's value area. `setWhere` does nothing when given a tree equal in content to the one on screen (`sameValue`, since reading it into the grid's column state makes new objects), so a wrapper that holds that value in state and passes it back as a prop does not redraw the panel. `setColumns` leaves the tree alone, so a new `columns` array on every render does not take away a condition whose value is still being filled in.
- Wrappers. React `FilterPanel`, Vue `FilterPanel` (a `whereChange` event), Svelte `FilterPanel`, Angular `fs-filter-panel` (`[(where)]`). `columns` and `where` are setters, so the panel and its focus stay, while `support`, `apply`, `locale`, `messages`, and `icons` recreate the panel on change, so do not pass a new object for them on every render.
- Bundle size (minified, gzip). `createGrid` alone is 88,371 B. Importing `createFilterPanel` as well makes it 91,457 B (+3,086 B).

## Column panel

```ts
import { createColumnPanel, createGrid } from 'flowact/grid';

const grid = createGrid(gridEl, { ...options, onColumnStateChange: (state) => panel.setColumnState(state) });
const panel = createColumnPanel(panelEl, {
  columns: options.columns,                 // the grid's columns, each one a row of the list
  columnState: grid.getColumnState(),       // what the panel shows first. Without it: every column, in their order
  onColumnStateChange: (state) => grid.setColumnState(state),   // on each change
  firstState: saved,                        // optional. What Reset goes back to. Default: the columns as they are defined
});
panel.setColumnState(state);                // does not call onColumnStateChange
panel.setColumns(columns);
panel.destroy();
```

- Shape. A component drawn beside the grid, placed by the consumer. `createGrid` does not reference the panel, so a bundle that does not import `createColumnPanel` holds neither its code nor `DEFAULT_COLUMN_PANEL_MESSAGES`. The grid and the panel share one `ColumnState`: a change in either is given to the other, and a saved state holds it all with no field of its own. Sorting, filters, groups, and the rest of the state pass through the panel as they came.
- List. Every column of `columns`, hidden ones too, in the order of the grid, with a checkbox that shows or hides it. The side of a pinned column and the names of its header bands stand beside it, and are its description for a screen reader. A column the grid adds itself, such as the checkboxes, is not in the list and keeps its place.
- Search. Finds by header and by band name. A move then goes past the next row on screen.
- Order. Drag a row by its grip, by mouse, pen, or finger. Near the edge of the list it scrolls, and Escape leaves the order as it was. Columns stay on their pinned side, and with [`bands`](#collapsing-and-moving-bands) a column goes past the whole of a collapsed band and out of one only with the band, as in the grid.
- Buttons. Move up, Move down, Pin to left, and Pin to right act on the chosen row, and a pin button pressed again unpins. In a right-to-left page each name is the side on screen. Show all shows every column. Reset brings back the order, sides, widths, and hidden columns of `firstState`, and leaves sorting and filters alone.
- The last column. At least one column of the list shows. Unchecking the last one leaves it checked and says so.
- Announcements. The panel's live region (`role="status"`) reads each result, such as `City hidden.` or `City moved up, 2 of 7.`. The texts are `ColumnPanelMessages`, and the language packs have them as `columnPanel`.

| Key | In the list |
|---|---|
| Up and down arrows, Home, End | Go through the columns. The list is one tab stop |
| Space | Shows or hides the column |
| Alt+up arrow, Alt+down arrow | Moves the column. The focus stays on it |

- Wrappers. React `ColumnPanel`, Vue `ColumnPanel` (a `columnStateChange` event), Svelte `ColumnPanel`, Angular `fs-column-panel` (`[(columnState)]`). Hold one `columnState` and give it, and the handler, to the panel and the grid. `columns` and `columnState` are setters, so the panel and its focus stay, while `firstState`, `messages`, and `icons` recreate the panel on change.
- Not for a grid with a `pivot`, whose columns come from the pivot. Its settings are in the [pivot configuration panel](#pivot-configuration-panel).
- Bundle size (minified, gzip). `createGrid` alone is 89,391 B. Importing `createColumnPanel` as well makes it 94,532 B (+5,141 B).

## Search and find

```ts
const grid = createGrid(el, {
  columns: [{ id: 'note', header: 'Note', value: (r) => r.note, searchable: false }], // Left out of the search. Default true
  search: { text: 'kim december' },        // To start with one on. Usually given through setSearch
});
input.addEventListener('input', () => grid.setSearch({ text: input.value }));
input.addEventListener('keydown', (e) => e.key === 'Enter' && grid.findNext(e.shiftKey ? -1 : 1));
```

- The rule. Every whitespace-separated word must be in one of the row's visible searched columns. So `kim december` finds a row that splits them across a name column and a date column. Case is ignored.
- The text compared is the text on screen (the value through `format` or the locale). A column that shows `2026-12-05` as `December 2026` is found by what it shows, not by the ISO value.
- A hidden column, a column with `searchable: false`, and the selection checkbox column are not read. A column drawn by `render` or `mount` is read through its `format` text, or the value's text when it has none.
- `filter` (default true) filters out the rows that do not match. With `false` nothing is filtered and the matches are only marked and found. While it filters, `messages.rowsFound(rows)` is announced.
- Marking. A cell holding a word takes `data-found`, and the cell found now takes `data-found="current"`. Only cells of matching rows take it. The colours are the two search variables in the theme section, and the current cell also takes an inset border (not colour alone).
- Finding counts in rows. `findNext(step)` makes the first `data-found` cell of the next (or previous) matching row the active cell and scrolls it into view. It wraps at the end. False when no row matches.
- `findNext` moves DOM focus only when focus is already in the grid, so Enter can be pressed again in the app's search box and the box keeps focus. The grid draws no search box and binds no key (Ctrl+F is the browser's).
- A row inside a collapsed tree or group row is found too. On reaching it the grid opens its ancestors and reports the new query through `onQueryChange`.
- `getFound()` gives `{ at, count }` counted in rows, `at` from 1, and null when no search is running. `at` is 0 before the first `findNext`. Each find announces `messages.found({ at, count }, column header, cell text)`, and `found(null, '', '')` when no row matched.
- It is not part of the column state, so a saved view never opens with rows hidden by a search typed long ago. It ANDs with the column filters, the tree `where`, and `query.filter`.
- Export and output follow the rows on screen. A filtering search exports the matching rows, and with `filter: false` every row goes out (`data-found` does not).
- Cost. The text on screen is made once per record and read again after that. Over 100,000 rows by 12 columns the first character costs about 350 ms (making the text) and each one after it about 30 ms. A record the store replaces is made again.
- When the made text goes. It stands while the visible column objects and their order are the same, so a width drag, a sort, a pin and a new search text keep it. `setColumns` resolves every definition it is given into a new column, so it makes the text again even for a column that did not change. So an app that passes a new columns array on every render gets right results and pays the cost of the first character each time. Memoize the array if a large grid keeps a search on.
- A pivot does not search. `setSearch` returns false and announces `messages.cannotSearch`.
- Range mode. When the server declares `QuerySupport.search`, the text goes out as `ServerQuery.search` and a new window opens. Every row matched, so `at` is the row number and `count` the window length. Reaching a row not received asks for its block, and a row whose own text holds no word keeps the column the user was in. Without the declaration, or with `filter: false`, `setSearch` returns false and announces `cannotSearch`. A `search` given when the grid is created is refused and announced in the same place.
- Wrappers. `search` is a setter, so the grid and its focus stay. A value equal in content changes nothing, so a new object on every render is fine. `findNext` and `getFound` are called on the instance.

## Header bands

```ts
const grid = createGrid(el, {
  columns: [
    { id: 'start', header: 'Start', value: (r) => r.start, headerBands: ['Plan'] },  // outermost first
    { id: 'end', header: 'End', value: (r) => r.end, headerBands: ['Plan'] },
    { id: 'done', header: 'Start', value: (r) => r.done, headerBands: ['Actual'] },
  ],
});
```

- `headerBands` names the bands over a column, the outermost first. Each level makes one header row above the column headers; without it the header is one row (two with a header filter row).
- The number of header rows comes from the longest `headerBands` of the definitions given, not of the columns shown, so hiding a column does not change the header's height. Only `setColumns` changes it.
- One band is the columns that sit next to each other in display order, on the same pinned side, with the same names down to that level. Dragging another column between them splits the band, and pinning one of them splits it at the side boundary. Bands do not limit where a column can move.
- A place with no name is blank: on a pinned side one `role="presentation"` cell that fills the row, and in the middle no element at all.
- A band takes no focus and has no sort and no menu, unless the grid has [`bands`](#collapsing-and-moving-bands). The column header row is `focusCell(-1, col)` however many bands there are (`-2` with a header filter row), and `aria-rowindex` and `aria-rowcount` count the band rows.
- The header cell's accessible name carries its bands first (`Plan, Start`), so two columns with the same text read apart under different bands.
- A band's name stays in view past the start-pinned columns while the grid scrolls sideways (on the right in RTL).
- A pivot draws the bands of its own column levels and ignores `headerBands`.
- Export. `gridSheet` writes the band rows in bold above the header row and merges a band of two or more columns. `freeze.rows` is the band rows + 1. Code that reads the CSV back as a table gets a single header row with `gridSheet(grid, { bands: false })`. The output scene (`gridScene`) repeats the band rows on every page.
- Gantt. The chart head grows by the `headerBands` of the task table, so the first bar still lines up with the first row.

### Collapsing and moving bands

`bands: gridBands()` puts a button and a menu on each band. The button collapses the band to the columns that stand for it, and a drag, a key, or the menu moves the band with all its columns. `gridBands` is a separate import, so a grid without it has none of its code, and its bands are as above.

```ts
import { createGrid, gridBands } from 'flowact/grid';

createGrid(el, {
  source: store,
  bands: gridBands(),
  columns: [
    { id: 'start', header: 'Start', value: (r) => r.start, headerBands: ['Plan'] },
    { id: 'end', header: 'End', value: (r) => r.end, headerBands: ['Plan'] },
    { id: 'days', header: 'Days', value: (r) => r.days, headerBands: ['Plan'], bandShow: 'always' },
  ],
  columnState: { columns: [], sort: [], filters: {}, collapsedBands: [['Plan']] },   // optional: starts with Plan collapsed
  onColumnStateChange: save,
});
```

| Action | Pointer | Keyboard |
|---|---|---|
| Collapse, expand | The button before the band's name, or the menu | Enter or Space on the band |
| Move | Drag the band, or Move left / Move right in its menu | Ctrl+Shift+left/right arrow on the band |
| Menu | The band's ⋮ button | Alt+Down arrow on the band |
| Reach a band | Click it | Up arrow from a column header. Left and right arrows, Home, and End go along the row of bands |

- `bandShow` says when a column shows: `'expanded'` (the default) while every band over it is open, `'collapsed'` while one of them is collapsed, such as a total, or `'always'`.
- A collapsed band keeps its own `'collapsed'` and `'always'` columns. Without any, it keeps those of the bands inside it, and without these its first column, so a band never vanishes. A band inside a collapsed one has no button until that one opens.
- `ColumnState.collapsedBands` holds the collapsed bands, each by its names from the outermost, as in `headerBands`. So `onColumnStateChange`, `getView`, and a saved view have them, and a name that no column has is dropped. Bands of the same names on one pinned side collapse together, also when a column stands between them.
- Hidden by a band is not hidden by the user. `hidden` of a column stays as the user set it, an open band shows what the user left in it, and the list of `Manage columns` shows the same checkboxes either way.
- The first view, `gridSheet`, `gridScene`, and the table of a Gantt (`bands` there too) have the columns on screen. `columns` of `gridSheet` still picks any column.
- A move goes past a whole band or a single column beside it. A band stays inside the band over it and on its pinned side. A refused key or drag says why in the live region, the pointer shows it during a drag, and the menu leaves the move out.
- A column moved past a collapsed band goes past the columns it hides too. A column of a collapsed band that is moved out of it takes the band along.
- A band carries `aria-expanded`, and its cell is a stop of the arrow keys: `focusCell(-2, col)` with one band row and no filter row. A collapse and a move are announced.
- The texts are `BandMessages`, with the defaults in `DEFAULT_BAND_MESSAGES`. They go in `messages`.
- Not in a pivot, which has the bands of its column levels. It leaves `collapsedBands` out of its state.

## Export

```ts
import { toCsv, toXlsx } from 'flowact/export';
import { gridSheet } from 'flowact/grid';

const csv = toCsv(gridSheet(grid, { format: 'csv' }).rows, { bom: true });   // string
const xlsx = await toXlsx({ sheets: [gridSheet(grid)] });  // Uint8Array
```

- `gridSheet(grid, options)` returns the grid as shown on screen as a `Sheet` from `flowact/export`. `format` is `'xlsx'` (default) or `'csv'` (`SheetFormat`), the writer the sheet is for. The caller writes the file with `toCsv` or `toXlsx`. Apps that do not export carry no writer in their bundle.
- Rows. A bold header row, then every derived row (sort, filter, and collapse applied, rows outside the scroll included), then the summary row last. Columns are the visible columns in display order. Hidden columns and the checkbox column are left out.
- Output text rules. Name cells (header, group rows, total names) are screen text (`messages` and `locale` applied). Value cells (record values, aggregations in group rows, the summary row and the pivot) are stored values. So in the same sheet, a group row's name is screen text and date value cells are ISO text or date cells. Grid and pivot follow the same rule.
- A record cell is the column's value. A column with `format` gives its screen text. Numbers become number cells, and empty text becomes an empty cell.
- Date columns (`type: 'date'`, `time` columns included). ISO values are written to CSV as ISO 8601 text (`YYYY-MM-DD`, `YYYY-MM-DDTHH:mm:ss`) and to XLSX as date cells (`yyyy-mm-dd`) or date-time serials (`yyyy-mm-dd hh:mm`, seconds stay in the value). All are wall-clock times in the grid `zone`. Dates that do not exist in the calendar and years outside 1900 to 9999 stay as text.
- Duration columns (`duration` columns, with a column `format` and the Gantt decimal duration notation included). CSV gets the English screen text (`1d 4h`); XLSX gets a number cell of minutes / 1440 with the `duration` format (`[h]:mm`), which Excel adds and compares. A work-based duration is work minutes, so it goes out as work hours (at 8 hours a day, `1d` of 480 minutes is `8:00` and `1d 4h` is `12:00`). `sum`, `avg`, `min`, and `max` of the summary row are the same text (CSV) and the same cell (XLSX), and `count` is a count.
- A group row puts its name and count (`North (12)`, as transformed by `messages.groupRow`) in its first cell and each column's aggregate in that column's own bold cell, by the summary row's rules, so Excel can add and sort group totals. The first column's own aggregate has no cell left and stays after the name (`North (12) · Hours sum 32`). The outline level is the group depth. A record row's level is the sum of group depth and tree depth (up to 7).
- The summary row writes aggregations as values without function names. Number aggregations are numbers, `min` and `max` of time columns are date cells, and averages are unrounded values. The tree column without an aggregation gets `Total`.
- The sheet name is `label` (`Sheet1` when absent). The header row and start-pinned columns are frozen. Column width is px divided by 7, in characters.
- Filters, lists, and currencies. `autoFilter: true` puts filter buttons on the header row, `lists: true` lets each column with `options` take only those, and `currency: { cost: 'EUR' }` writes that column's numbers as money in the grid's `locale` ([below](#a-sheet-with-filters-lists-and-currencies)).
- A grid in range mode writes its rows with [`loadAllRows`](#every-row-of-a-server).
- Advanced settings. The other `SheetOptions` pick columns, cell styles and band rows. Without it, the rules above apply.

```ts
const sheet = gridSheet(grid, {
  columns: [{ id: 'id' }, { id: 'name', header: 'Task' }, { id: 'cost', format: 'thousands-decimal' }],
  style: ({ record, column, value }) => (column === 'cost' && typeof value === 'number' && value > 1000 ? { fill: '#ffc7ce', color: '#9c0006' } : undefined),
});
```

- `columns` (`SheetColumn[]`). The columns to write, in that order. Hidden columns can be picked by id. The checkbox column is not available. A missing id or an empty array throws a `RangeError`. `header` is the header row text (the column `header` when absent). Record cells and summary cells of a column given `format` (`NumberFormat` from `flowact/export`) carry that format, and record cells use the stored value instead of the column `format` function text, so Excel computes with numbers. A duration column given a format other than `duration` keeps the value in minutes. Column width is the width from column state. Frozen columns are the run of start-pinned columns (as shown on screen) from the start. The `Total` of a tree column without an aggregation goes where the tree column went.
- `style(cell)`. Called for each record cell with `{ record, column, value }` (`value` is the stored value before formatting). The returned `CellStyle` is layered over that cell's style (date and date-time cell formats, `format` above). For a time column (`time` column), `value` is not the original record field value but the grid `zone` wall-clock text the grid stored (`2026-03-04T12:15`). It is not called for header, group, or summary rows. Colors accept only six-digit `#rrggbb` (`toXlsx` throws a `RangeError` otherwise). Scene (`Scene`) colors can be `#rrggbbaa`, so drop the last two digits when carrying over scene colors. CSV does not use styles.
- `rows: 'selected'`. Writes the selected records alone (`rowSelection`), in display order as a flat list: no group rows, outline levels or summary row, whose totals are of every record. A selected record that a filter or a folded row hides is left out, as in the sheet of every row, and one on another page is written. `toCsv(gridSheet(grid, { format: 'csv', rows: 'selected' }).rows)` is what a button for the chosen rows downloads. Every row when absent.
- `bands` (default true). False leaves the `headerBands` band rows out, so the sheet ends at its one header row and code that reads the CSV back as a table gets a single header row. A pivot sheet does not use this option.
- A group row's aggregates follow the chosen columns, their order and their `format`. The aggregate of a column left out is not written. A pivot sheet matches the screen, so it does not use options and does not check option column ids. So even a missing id gives the option-free sheet in a pivot without a `RangeError` (export code keeps working after the pivot is turned on).
- Pivot. One band row (bold) per column axis level, then a bold header row, then row axis lines in display order (sort and collapse applied), then a bold grand total line last. Columns are in display order (pinning applied), and bands are split per pinned side as on screen. Band text goes in the band's first column cell, and XLSX merges the columns the band covers. Row header cells and band text are screen text (cell names, `messages`, `locale`), and a line's tree depth is its outline level. Value cells write aggregations as values, as in the summary row rule. Numbers are number cells (averages unrounded). min and max of date columns are ISO 8601 text in CSV and date cells in XLSX. Empty cells (min, max, avg of cells with no records) are empty cells. Rows down to the header row (band row count + 1) and start-pinned columns are frozen. During a size refusal, the sheet is one cell with the refusal text. A server pivot has the same shape, and value cells are the values the server sent. During a refusal, error, or wait, the sheet is one cell with the status text. XLSX allows up to 16,384 columns per sheet, so for a pivot with more columns (for example a day column axis spanning decades) `toXlsx` splits it into several column strip sheets that repeat the row header column (the Excel limits row in the `flowact/export` README). CSV has no column limit.

### A sheet with filters, lists, and currencies

```ts
const sheet = gridSheet(grid, { autoFilter: true, lists: true, currency: { cost: 'EUR' } });
const bytes = await toXlsx({ sheets: [{ ...sheet, print: { titles: sheet.freeze, orientation: 'landscape', fit: { width: 1 } } }] });
```

- All three are off unless asked for, and a sheet without them is the same file as before. They do nothing for CSV.
- `autoFilter` covers the header row and the rows under it, not the summary row. A summary row at the top is among the rows it filters.
- `lists` offers what the cells hold: the `format` text of an option, or the option itself where the sheet writes the value. Date and duration columns and columns with `values` get no list.
- `currency` writes the number and not the column's `format` text, in record, group, and summary cells. A count stays a count. A `format` or `formatCode` in `columns` goes first. `formatCode` takes any [number format code](https://github.com/flowaction/flowact/blob/main/packages/export/README.md#looks-formulas-and-page-setup).
- A sheet is plain data, so borders, print settings, and a row with a formula are added to it before `toXlsx`. `style` returns borders, alignment, and the rest of `CellStyle` for record cells.

### Calculated columns as formulas

[Calculated columns](#calculated-columns) go out as their values. `formulas: sheetFormulas()` writes them as formulas over the cells of their row, so a cell changed in the spreadsheet changes the result there too. The value stays in the file as the result, for a program that does not calculate. `sheetFormulas` is a separate import, and `ganttSheet` takes it too. CSV has values alone.

```ts
import { gridSheet, sheetFormulas } from 'flowact/grid';
import { toXlsx } from 'flowact/export';

const bytes = await toXlsx({ sheets: [gridSheet(grid, { formulas: sheetFormulas() })] });
// [Price] / [Quantity] in row 2 is IF(OR(B2="",C2=""),"",IF(C2=0,"",B2/C2))
```

A formula names the rows of the file, so a sorted, filtered, or grouped grid and the rows of `loadAllRows` are right as they are. Text in a formula is written as a quoted constant. A formula gives the value of the grid where a spreadsheet alone would give another one:

| Case | In the grid | The formula |
|---|---|---|
| Arithmetic with an empty cell | Empty | Tests the cells first. A spreadsheet takes a blank for 0 |
| Division by zero | Empty | Tests the divisor first |
| An empty result | Empty | An empty text, which looks the same |
| `=` and `<>` of texts | Ignore case, and compare accents and widths | `EXACT` of the texts in lower case |
| `<`, `>`, `<=`, `>=` with an empty side | False | Tests the sides first |
| An empty condition in `if`, `and`, `or`, `not` | False | Compares it with `TRUE` |
| `min`, `max` | Pass over an empty value | The same, and empty when all are |
| `days`, `addDays` | Whole days | `INT` and `TRUNC`. A date constant in the formula becomes `DATE` |

A whole column stays values when its formula

- names a column the sheet leaves out (`columns`, or a hidden one),
- orders texts with `<` or `>`, as the order of texts depends on the language of the spreadsheet,
- joins a date, a time, or a yes/no value to a text, or gives a date in some rows and another kind of value in others,
- uses a number constant of more than 15 digits, a text constant over 255 characters or with a line break, or a rounding whose digits are not a constant,
- is over 8,192 characters or 64 brackets deep as a formula.

One cell stays a value, beside formulas in the other rows, when

- a cell it reads holds something else than the grid's value: a length, which is a part of a day in the file, the text of a column's `format` (give the column a `format` or `currency` in the sheet to write its number), or a cell merged away,
- a cell it reads is of another kind than the rest of its column, such as a text in a column of numbers, or the result is an error,
- a date is before March 1, 1900 or after the year 9999,
- the grid rounds a step to 15 digits and the spreadsheet does not, and that shows in the result, as in `1.1 * 1.1 - 1.21`, or `round` stands half way between two numbers because of such digits,
- it joins a number with decimals or of 16 digits or more to a text, as the decimal sign is that of the reader,
- it compares texts with capital letters whose lower case programs do not agree on, such as İ and Σ.

These are checked with the values at the time of export. After a change in the spreadsheet, it is the spreadsheet that calculates: it takes a number typed as text for a number, and digits after the 15th can differ. Totals of groups and the summary row are values.

### Looks by value in a sheet

`formatRules: sheetFormatRules` takes the looks of [formatting rules](#formatting-rules) along, of a pivot too.

```ts
import { gridSheet, sheetFormatRules } from 'flowact/grid';
import { toXlsx } from 'flowact/export';

const bytes = await toXlsx({ sheets: [gridSheet(grid, { formatRules: sheetFormatRules })] });
```

- A rule becomes a conditional format of the spreadsheet where that has the same rule, so the look follows a changed cell: a comparison, a text, a date range, the largest and smallest, the average, a scale, and a bar.
- A column takes the fills its cells have now where one of its rules has no such format: a set of values, an empty cell, or a moving date range. So does a comparison over a column with empty cells, which the spreadsheet counts as 0, and a column whose cells hold text from `format`.
- The largest, the average, a scale, and a bar are conditional formats only while the sheet has every record they are taken from. With folded groups or `rows: 'selected'` the cells have the fills of now, and no bars.
- The fills are the colors of the theme over white.

### Every row of a server

```ts
import { gridSheet, loadAllRows, RowLimitError } from 'flowact/grid';

const stop = new AbortController();
cancelButton.onclick = () => stop.abort();
try {
  const rows = await loadAllRows(grid, {
    signal: stop.signal,
    max: 200_000,
    onProgress: ({ loaded, total }) => { bar.max = total ?? 1; bar.value = total ? loaded : 0; },
  });
  if (rows.changed) warn('Rows changed while they were read.');
  const bytes = await toXlsx({ sheets: [gridSheet(grid, { rows })] });
} catch (error) {
  if (error instanceof RowLimitError) tell(`More than ${error.max} rows. Filter them first.`);
  else if (!stop.signal.aborted) tell(String(error));
}
```

- `loadAllRows(grid, options)` reads every row of the query a grid in [range mode](#range-mode) shows: its sort, filters, search, and groups. It calls the provider's `loadRows` one page after another, so the server needs nothing new. The grid does not scroll, redraw, or ask again, and the records do not go into the store.
- The result is for `gridSheet(grid, { rows })`. Groups and the branches of a tree are all open in it, whatever is folded on screen, with the server's own group values. The summary row is there when the server sent `totals`. `rows.records` is a map of the records by id for other uses.
- **All or nothing.** When a request fails, the promise rejects with the server's error, and no rows come out; retry inside `loadRows` where one failed page should not end it. `signal` rejects at once with its reason and aborts the request on its way.
- **The limit.** More than `max` records, 1,048,575 when absent (an XLSX sheet under one header row), reject with a `RowLimitError`. With a server that sends `total` that is after the first page. The rows are never cut to fit.
- **Rows that change meanwhile.** `rows.changed` is true when the server's `total` moved, a record came a second time, or the rows ended short of it. A record is in the result once, and one may be missing. A change that leaves no such trace cannot be seen. A server whose `cursor` goes on in a snapshot avoids it.
- Edits still on their way are waited for, so the file has them. Those a connection with `hold` keeps back are not in it: call `connection.flush()` first. A sort or filter set while it reads does not change what is read.
- `pageSize` (100) asks for more rows at a time, for a server that answers with more. Each group and each tree record with children takes a request of its own, so many small groups read slowly.
- Show the progress in a `progress` element with a name, give the cancel button the focus, and announce a few steps and not each page. The demo page `grid-export-all.html` does this.
- For a file of hundreds of thousands of rows, make it on the server. `flowact/export` has no DOM, so this runs in Node as it is:

```ts
import { writeFile } from 'node:fs/promises';
import { toXlsx } from 'flowact/export';

await writeFile('orders.xlsx', await toXlsx({ sheets: [{ name: 'Orders', rows: [['Id', 'Cost'], ...orders.map((o) => [o.id, o.cost])] }] }));
```

## Output (PNG, SVG, PDF, print)

```ts
import { gridScene } from 'flowact/grid';
import { paginate, readFont, toPdf, toSvg } from 'flowact/export';

const scene = gridScene(grid, { fonts: [readFont(fontBytes)] });   // Scene
const pages = paginate(scene, { size: 'A4', orientation: 'landscape' });
const pdf = await toPdf(pages);                                     // Uint8Array
const svg = toSvg(pages[0]!);                                       // string
```

- `gridScene(grid, options)` does not capture the screen DOM. It builds a draw list (`Scene` from `flowact/export`) from the grid's current state. It is a separate export, so it is not in the bundle of an app that uses only `createGrid`. PNG and print pass the same scene to `flowact/dom` helpers.
- Range. By default, every row of `getRows()` (sort, filter, and collapse applied, rows outside the scroll included) and the visible columns (checkbox column excluded). `rows: { from, to }` is a range of derived row numbers, and `rows: 'selected'` the selected records alone, flat and without a summary row, by the rules of `gridSheet`. `visible: true` takes only rows scrolled into view and unpinned columns on screen.
- Hidden grid (`display: none` or a detached host). The default scene is the same as when visible (column widths come from column state, rows from derived rows). `visible: true` throws a `RangeError`, because the host size is 0 and there is no visible area.
- Included. Pivot band rows (one header cell over the columns a band covers), header rows (header text per column alignment, with sort indicator and rank at the end), record rows, tree indent and collapse indicators, group rows (`messages.groupRow` text), the summary row (aggregation names and values, `Total` in the tree column), and, during a pivot refusal, one paragraph with that text instead of the table. Excluded. Selection, range fill, focus, the filter row, column menu buttons, resize handles, editors, popups, scrollbars. Without the column menu button, header text of end-aligned columns sits toward the end by the button's width compared with the screen.
- Text. Uses the same functions as the screen cell text rule (`screen`, `format`, then value text), plus `messages` and `locale`. For `render` and `mount` columns, when there is no scene template for that column id in `cells` (`(row, record, box) => SceneItem[] | undefined`, clipped to the cell) or it returns undefined, the text from that text rule is used. Text is one line and ends with an ellipsis when it overflows the cell. Text width is the `hmtx` width of the given font.
- Pages. Header rows repeat on each page (`repeat.top`). Start-pinned columns repeat at the start side of each page (`repeat.start`). Pages break at row and column boundaries. A wide table becomes column strip pages, and each strip starts with the pinned columns (the same shape as xlsx column strip sheets). The summary row does not stick to the bottom as on screen. It sits below the last row.
- Color and size. `theme: 'screen'` (default) uses the computed `--fs-grid-bg`, `--fs-grid-fg`, `--fs-grid-head-bg`, `--fs-grid-group-bg`, `--fs-grid-line`, `--fs-grid-note` and font size of the grid root. `'default'` uses the stylesheet defaults and 16 px. A function is asked for each variable name, and the default is used when it returns nothing. The PDF writer accepts only `#rrggbb`, `#rrggbbaa`, `rgb()`, and `rgba()`, so if CSS variables use other forms (`#fff`, color names), `toPdf` rejects them.
- RTL. The scene is mirrored left to right as on screen, and `paginate` numbers pages from the right strip. The PDF writer draws RTL scenes in bidirectional order.
- Limitations. The italic of stale aggregations (`fs-grid-stale`) is not in the scene, because `SceneText` has no font style key. Range mode throws like `gridSheet` (only loaded rows exist).

## Range mode

```ts
const connection = connect(store, provider, { getId: (r) => r.id });   // the provider has loadRows
createGrid(container, {
  source: store,
  columns,
  connection,
  support: provider.support,     // keys the server sorts, filters, and searches by
  zone: 'Asia/Seoul',            // zone that fixes the dates of a date filter. Goes to ServerQuery.zone
});
```

- With `connection.rows` (the provider has `loadRows`), the grid is in range mode. The contract is in the server connection section of the [data README](https://github.com/flowaction/flowact/blob/main/packages/data/README.md). A full-load connection, or no connection, is local mode. Server aggregation is in the aggregation and summary rows section.
- The column state's `sort`, `filters`, and `zone` become the `ServerQuery` as is. When the sort or a filter changes, the grid opens a new window and scrolls to the top. The data layer aborts in-flight requests of the previous window.
- The column state's `where` goes out as `ServerQuery.where` only when `support.where` declares all of that tree. Without the declaration, or when `refuseWhere` gives a reason, the grid sends no request and drops the tree, and `getColumnState()` has no `where`. A server that declared it but cannot answer this one query rejects `loadRows`, which shows the usual block error and `Retry`. Sending a tree without the declaration would make an adapter that does not know it return rows it did not filter.
- When `setColumnState` keeps none of the tree it was given, the live region announces `messages.whereRefused`. Both when the server refused it and when the column state rule dropped it first (an unknown column, a column the server cannot filter and so is `filterable: false` here, a malformed part, a group too deeply nested). A tree whose conditions are merely empty is not a refusal, so it empties in silence.
- A search goes out as `ServerQuery.search` only when `support.search` is true. Without the declaration, or with `filter: false`, `setSearch` returns false and announces `messages.cannotSearch`, and a `search` given at creation is refused in the same place (search section). Only the server knows which rows match, so filtering the rows received would show the result of some rows as the result of all.
- A tree the grid is created with, in `columnState`, is not announced. Nobody is looking at the live region yet, so it goes in silence, as a sort or a filter the server cannot take does, and an app reads what applies from `getColumnState().where` having none. Give the panel `grid.getColumnState().where`, not the tree you saved, and it shows only what applies.
- Until the server sends a `total` or its last page the row count is unknown, so `aria-rowcount` is `-1` and the server search result count (`messages.rowsFound`) is not announced either. The window's length is the rows received plus one empty block until then, and a reader told that number reads it as the end of the table. From `RowPage.total` or `end` on, the real count is announced (`RowWindow.counted`).
- On every scroll, the grid reports the visible rows and the overscan range through `RowWindow.show`. The data layer handles 100-row block requests, cursors, and short responses.
- A row not yet received shows as a row with `aria-busy="true"` and a single `Loading…` cell. When a block request fails, the empty rows of that block show `Rows did not load: <error>` and a `Retry` button. The button, or Enter or Space on that cell, calls `RowWindow.retry`.
- A column with a `compare` function does not sort in range mode, whatever `support` says, and gives the same reason: a function cannot be sent, and the server's own order may differ from it.
- A column whose key is not in `support` has sorting and filtering turned off. The header `title` is `The server cannot sort by <column>`, the filter cell is `No server filter` (with the reason in its title), and clicking sort makes the live region announce the reason. A text or number filter offers only the operators in `support`: `'contains'`, `'equals'`, `'startsWith'`, `'endsWith'`, `'notContains'`, `'notEquals'`, `'number'` for the two bounds, `'compare'` for the operators of a number, and `'blank'` for empty and not empty. A range that moves with the day needs only `'date'`. `No date` and `Has date` in a date column menu show only when the `support.filter` of that key has `'blank'`. The grid accepts up to `maxSort` sort keys; beyond that it refuses and announces it. Unsupported keys and operators in a saved column state are dropped on read.
- Group rows are the server's. The levels of the column state's `group` go out as `ServerQuery.group` when `support.group` takes them, and the rest are dropped, as is every level past `depth`. With `query.parent` and `support.tree: true` the records are a tree the server answers a level at a time; the function itself is not called. Every group and record starts closed, `query.expandedGroups` and `query.expanded` name the open ones, and `onQueryChange` reports them. Opening a row asks for its own rows on screen, in blocks of 100. Closing it and opening it again asks for nothing. Counts and totals of group rows are the server's, and go stale with the summary row's. Without the declaration nothing groups, whatever `query` says. The adapter's side is in [Groups and trees the server makes](https://github.com/flowaction/flowact/blob/main/packages/data/README.md#groups-and-trees-the-server-makes).
- The row count of a grouped query is known once every group of the first level has arrived, and of a tree never, so select all by query then announces no number.
- The summary row shows only when the server sends `RowPage.totals`, and uses those values as is. The grid does not aggregate the partial rows it has received. The stale marker follows the window's `totalsStale` (aggregation section). Nothing else of `query` is used. The Grid does not re-sort or filter the order the server gives.
- `gridSheet` throws without `rows`. The grid holds only the rows it received. [`loadAllRows`](#every-row-of-a-server) reads the rest for it, or build the export on the server with the same `ServerQuery`.
- `getRows().rows` is an array that reads the window directly. Rows not yet received are holes (undefined), and `count` is the window length. When a block arrives, the grid does not copy 100,000 row ids into an array.
- Set filter values come from the column's `options`. Without them, they come from the values of the records received into the store. With the default `selectAll: 'received'`, select all through the header checkbox, Ctrl/Cmd+A, or `selectAll()` picks only the rows received for the current query. It does not pick records that remain in the store from the server total or from a previous sort or filter. Rows received after that are not selected, and the header checkbox becomes indeterminate. The selection persists across sort and filter changes, as in local mode. If the selection holds rows not received for the current query, the header checkbox is indeterminate even when no received row is selected. Clicking it then adds the received rows; clicking it when checked clears everything, including rows from earlier queries. The live region announces the total number of selected rows.
- With `selectAll: 'query'`, select all becomes the query itself rather than the rows received. The value is a `GridQuerySelection`: `all.query` is the `ServerQuery` to send the server, and `all.except` holds the record ids the user took out. Taking two rows out of 100,000 gives two in `except`. Rows not yet received are in the selection too, so they are drawn checked when they arrive. The row checkbox, Space, click, the header checkbox, and `getSelection` all read the same value, and the live region announces the count of `aria-rowcount` less the rows taken out. While the server has not said how many rows the query answers with, the count is unknown, and `messages.allSelected` is announced in place of a number. Another filter, tree, or search answers with other records, so the selection is cleared and 0 is announced. A new sort answers with the same records, so it is kept and only `all.query` carries the new sort. Outside range mode, and without row selection, the option does nothing. The server runs the same query again and leaves out the ids in `except`. A record whose source `selectable` is false is in the query but not in the selection: the ones received for this query are neither drawn nor counted (records left in the store by an earlier query are not), and the server leaves out the rest, which the grid cannot know.

## Cell content

```ts
{ id: 'owner', header: 'Owner', value: (r) => r.owner,
  mount(el, { id, value, record }) {           // once, when the cell element starts showing this record
    const view = createAvatar(el, value);
    return { update: ({ value }) => view.set(value), unmount: () => view.remove() };
  } }
```

- `mount` receives a `CellContext` (`id`, `value`, `record`) and returns a `CellView` (`update(cell)`, `unmount()`).
- `render(el, value, record)` rewrites the content on every draw. `mount` is for content with a lifetime, such as a framework component, and takes precedence over `render`.
- The binding unit is the cell element plus the record id. When the same cell redraws the same record, the grid calls `update` only if the record or value changed. The grid calls `unmount` exactly once when it rebuilds the cell for row reuse (scroll), row removal, collapse and filter, a column leaving the column window, column removal and hiding, or a column state change, and on `destroy`. Cells left in hidden spare rows are also unmounted.
- The React and Vue wrappers' `cell` and `cell-<id>` slot create and remove portals and Teleports on top of this contract.
- A sparkline in a cell is a column definition that `sparklineColumn` in `flowact/chart` builds on this `render` contract. The grid does not import chart. The rules are in the sparkline column section of the [chart README](https://github.com/flowaction/flowact/blob/main/packages/chart/README.md).

## Row and cell classes

```ts
createGrid(el, {
  columns: [{ id: 'cost', header: 'Cost', value: (r) => r.cost, cellClass: (v) => (Number(v) > 900 ? 'over' : undefined) }],
  rowClass: (row, record) => (row.kind === 'group' ? 'band' : record?.blocked ? 'blocked' : undefined),
});
```

- `rowClass(row, record)` gives the classes of a row element and a column's `cellClass(value, record)` the classes of that column's cells. Several are separated by spaces, and both are read on every draw.
- Row slots and cell elements draw another record after a scroll. The grid drops the classes it wrote before on every draw, so none is left on a row or a cell that no longer matches.
- `rowClass` is called for a group row too, with `record` undefined. It is not called for a range-mode row that has not arrived, nor for a pivot. `cellClass` is not called for the checkbox column, a cell holding the editor, or a group row.
- Colors go in the class, as `--fs-grid-cell-bg` and `--fs-grid-cell-fg`. Set on the row, the cells inherit them. A plain `background` in the class is hidden behind a pinned cell, which paints its own. The selection and range colors win over these variables.
- Color alone carries no meaning (WCAG 1.4.1), so say it in the cell text or a mark as well. A screen reader does not read class names.
- Classes reach neither an export nor an output scene; `style` of `gridSheet` and `cells` of `gridScene` do that.
- `setRowClass(fn)` replaces the hook. It is a setter in the wrappers, so pass the same function between renders to avoid a redraw.

## Formatting rules

`formatRules: gridFormatRules()` gives cells a look by their value: a fill, a fill on a scale, or a bar. The rules are data in the column state, and with a dialog the user makes them from the column menu.

```ts
import { createGrid, formatRulesDialog, gridFormatRules } from 'flowact/grid';

const grid = createGrid(el, {
  source, columns,
  formatRules: gridFormatRules({ dialog: formatRulesDialog }),   // Without `dialog` the rules are the app's alone.
  columnState: { columns: [], sort: [], filters: {}, formatRules: [
    { col: 'cost', kind: 'rank', count: 10, color: 'danger', name: 'Over budget' },
    { col: 'cost', kind: 'bar', color: 'neutral' },
    { col: 'progress', kind: 'scale', colors: ['danger', 'warning', 'success'] },
    { col: 'state', kind: 'match', filter: { kind: 'set', values: ['Late'] }, color: 'warning' },
  ] },
});
```

| `kind` | Which cells | Fields |
|---|---|---|
| `match` | Those a column filter would find | `filter`, a [`ColumnFilter`](#column-state), and `color` |
| `rank` | The `count` largest numbers, up to 1,000, or with `pick: 'smallest'` the smallest. Those equal to the last one count too | `count`, `pick`, `color` |
| `average` | The numbers over or under the average | `side: 'over'` or `'under'`, `color` |
| `scale` | Every number, filled by its place between the smallest and the largest | `colors`, two or three. The second of three is halfway, and `'none'` is the background of the table |
| `bar` | Every number, with a bar from zero. One under zero has its bar on the other side | `color` |

- A color is `danger`, `warning`, `success`, `info`, or `neutral`, which follow the theme, or a `#rrggbb` of your own. A fill is the color at 32% over the background of the table, which keeps the contrast of the text over 4.5 to 1 with any color, in a light and in a dark theme.
- The first rule of a column that fills a cell fills it, and the first that draws a bar draws it over the fill. A selected cell, a flash, and a class from `cellClass` go over both.
- A look is never the only sign. A marked cell is bold, and every cell with a look says in words what it stands for, as its description to a screen reader: `Critical: one of the 10 largest`, `40% of the largest`. A rule with a `name` says the name, and a color of your own has no word, so give its rule a name.
- The largest, the average, and the ends of a scale come from every record the filters leave, on all pages and in folded groups. With rows from a server the grid does not hold them all, so there only `match` rules show.
- The dialog lists the rules of its column with buttons that order and delete them, and a form for a new one. Each change is in `onColumnStateChange` and `getView`, and announced. A table takes at most 50 rules.
- A saved rule that is malformed is dropped alone. Without `formatRules` the grid leaves the rules out of its state, and a bundle without `gridFormatRules` has none of its code. `formatRulesDialog` is a separate export too.

In a pivot `col` names a value, not a column: `value:0` for the first of `pivot.values`, `value:1` for the next, the calculated ones after them. A rule is for all cells of that value on the innermost levels, across the columns. Subtotals, totals, and `Others` have no look and are not counted, as they would be the largest every time.

```ts
createGrid(el, {
  source, columns, pivotEngine: gridPivot, pivot: { rows: ['team'], columns: [{ column: 'due', unit: 'month' }], values: [{ column: 'cost', fn: 'sum' }] },
  formatRules: gridFormatRules(),
  columnState: { columns: [], sort: [], filters: {}, formatRules: [{ col: 'value:0', kind: 'rank', count: 3, color: 'danger' }] },
});
```

[PNG, SVG, PDF, and print](#output-png-svg-pdf-print) show the looks. An XLSX file has them with [`sheetFormatRules`](#looks-by-value-in-a-sheet). The first rows of `gridFirstView` have none.

## Row heights

```ts
createGrid(el, {
  rowHeight: 32,                                   // the plain height and the least a row can be. Header rows take it too
  rowHeights: 'auto',                              // or (record) => number | 'auto'
  columns: [{ id: 'note', header: 'Note', value: (r) => r.note, wrap: true }],
});
```

- Without `rowHeights` every row is `rowHeight` high.
- `'auto'` measures the text of the `wrap: true` columns and gives the record the height it needs. A function answers in px per record, and `'auto'` from it measures that row.
- A height from the function is held between `rowHeight` and 100000 px. An answer that is not a number, such as NaN or an infinity, leaves the row at `rowHeight`.
- Only a `wrap: true` column draws over several lines; every other column stays on one and clips. The leading is `--fs-grid-wrap-leading`, 1.4 by default.
- A row that has not been on screen counts as `rowHeight` and is measured when it arrives. The row being read stays where it is: when a height above it changes, the grid moves the scroll position by as much.
- A height change recomputes the positions of all rows. Over 100,000 rows that takes about 7 ms.
- A pivot does not take row heights, and `setRowHeights` on one does nothing. Gantt rows are always `rowHeight`, so the table on the left and the bars on the right keep the same lines.
- `setRowHeights(heights)` replaces them. It is a setter in the wrappers, so pass the same function between renders to avoid measuring again (a new function leaves every height as it was and only redraws).
- An export and an output scene take the same heights. `gridScene` breaks a `wrap` column's text over the same lines.

### Wrapping a column title

```ts
createGrid(el, { headerWrap: true, columns: [{ id: 'name', header: 'Name of the project, phase or task', value: (r) => r.name }] });
```

- With `headerWrap: true` a column title breaks over as many lines as its width needs, and the title row is as tall as the tallest of them. It never goes under `rowHeight` and never over 100000 px. The leading is `--fs-grid-wrap-leading`, 1.4 by default, the same as a wrapping cell.
- Band rows and the header filter row stay `rowHeight`. Only the title row grows, and the sticky rows under it and the body move down by as much.
- Without the option a title stays on one line and clips, and every header row is `rowHeight`.
- Titles off screen are measured too, so the header does not change height as the reader scrolls sideways. That keeps one header cell mounted per column in this mode (body cells are still made a window at a time). A table with very many columns pays that in nodes, which is why it is asked for and not always on.
- Changing a column's width measures again and the row grows or shrinks. Changing the density lowers the floor with it.
- The sort mark and the column menu stay centred beside a wrapped title and are clicked in the same place. RTL is the same.
- A pinned title is the same height. The row a pointer lands on, the edge that drags the scroll, and how many rows fit on a screen are all counted from the measured header height.
- The Gantt's own table does not take it. The scale header on the right is not rebuilt when a column width changes, so the two sides would stop lining up.
- Exports and output do not use the header height.

## Row order

`rowOrder` lets the user put rows in an order of their own, kept in a field of the record.

```ts
createGrid(container, {
  source: store,                   // needs transact
  columns,
  query: { parent: (r) => r.parent },
  rowOrder: {
    field: 'rank',                 // a string field that holds the row's place
    parent: 'parent',              // optional: a move may also give a row another tree parent
    canDrop: ({ record, to }) => to.parent !== 'archive',  // optional: asked for a new parent, null for the top level
  },
});
```

- The grid adds a start-pinned column of handles (`MOVE_COLUMN`). A drag moves the row, or every selected row when the pressed one is selected, and children go with their parent. A line shows where the rows land, and a frame shows the row they go into. Escape cancels.
- A press on a handle, or Enter on its cell, opens a menu with the same moves, for a user who does not drag.
- Alt+Up and Alt+Down move the row past its neighbor. With `parent`, Alt+Left moves it out one level and Alt+Right into the row above. In a right-to-left grid Left and Right swap.
- A move writes the moved records alone, in one transaction, so one undo puts it back. The value is an order key, the same kind the Kanban uses (`keyBetween` in `flowact/kanban`). Records without a key stand last, in the order of the source, and the first move beside them gives every row of that parent a key. A service with another notation passes `field: { read, write, order }` (`RankField`).
- While a column or `query.sort` sorts the rows, nothing moves and the live region says why (`messages.moveSorted`). A locked record (`editable` of the source), a place in another group, a row's own child, and a parent `canDrop` refuses are refused too (`messages.moveRefused`).
- While the user groups the rows (`ColumnState.group`) no row moves either, and the grid says so.
- In range mode and in a pivot the option does nothing: there the server, or the pivot, orders the rows.

## Row numbers

`rowNumbers: true` adds a start-pinned column (`NUMBER_COLUMN`) that numbers the records from 1, in the order they are shown.

- The numbers follow the sort, the filters, and the search: what is shown is always 1, 2, 3 without a gap. They name a place and not a record, so show an id of the record where people need to name one.
- Group rows, and the rows of totals after a group, have no number and take none. The records of the next group count on. A folded group or parent hides its records, so the rows after it count from fewer.
- The numbers go on over the [pages](#pages): page 2 of 20 rows starts at 21. Rows pinned at the top are the first numbers and rows pinned at the bottom the last, on every page.
- In range mode a number is the place in the rows the server answered with. A row that has not arrived keeps its number free.
- Nothing sorts, filters, copies, or edits the column. The user can hide, pin, and widen it in the column state; it starts 56 px wide, which holds 99,999.
- `gridScene` draws the numbers and `gridSheet` leaves them out, since a spreadsheet numbers its own rows. A pivot has none.
- The header is named by `messages.numberColumn` for a screen reader and shows no text.

## Pinned rows

`pinnedRows` keeps records above or below the rows while those scroll, and can put the summary row at the top.

```ts
createGrid(container, { source, columns, pinnedRows: { top: ['plan'], bottom: ['input'], totals: 'top' } });
grid.setPinnedRows({ top: ['plan', 'last-year'] });
```

- `top` and `bottom` are record ids, shown in that order. A pinned record leaves its own place in the list, so it shows once. It shows whatever the filters, the search, or a collapsed parent hide, and it is not sorted. Totals, group counts, and the header checkbox still count only the records that pass the filters.
- Pinned rows are the first and the last rows of `getRows()`, so row and cell selection, copy, paste, `gridSheet`, and `gridScene` have them where the screen has them. Arrow keys pass from a pinned row to the row beside it.
- In a tree or a grouped grid a pinned record stands outside its parent and its group. Its children stay where they are.
- `totals: 'top'` puts the summary row under the header rows. The default is `'bottom'`. Sheets and PDF pages follow it, and a PDF repeats it on every page with the headers.
- Range mode and a pivot pin no records. They take `totals` alone.
- Pin fewer rows than fit in the height of the grid. The rows that scroll have only what is left.

## Group headers that stay

`stickyGroups: true` keeps the header of a group at the top of the rows while its records scroll under it. With several levels the headers of the outer groups stay above it, one row each, and the next group pushes them away.

- The header that stays is a copy for the eye. The group row keeps its own place, so `aria-rowindex`, the keyboard, and a screen reader see no second row. A press on the copy goes to the group row, and a press on its arrow opens or shuts the group.
- A focused row never stands under the headers that stay.
- It works for the groups of `query.groupBy`, those a user makes, and those a server makes in range mode. A tree parent (`query.parent`) does not stay, and a pivot has no such headers.

## Columns on a narrow screen

Give the columns a narrow grid can do without a `priority`. They leave it while it is too narrow, the highest number first, and a button at the start of each row shows their values under it.

```ts
createGrid(container, {
  source,
  columns: [
    { id: 'name', header: 'Name', value: (r) => r.name, width: 160 },
    { id: 'owner', header: 'Owner', value: (r) => r.owner, set: (r, v) => ({ ...r, owner: v }), priority: 1 },
    { id: 'due', header: 'Due', time: keyField('due', isoDate), priority: 2 },
    { id: 'note', header: 'Note', value: (r) => r.note, width: 240, priority: 3 },   // leaves first
  ],
});
```

- A column without a `priority` stays, so a grid in which no column has one scrolls sideways as before. Of columns with the same number the last one leaves first. The first column of a tree never leaves.
- The widths decide: columns leave until the rest fit the grid. They come back as it grows. `getColumnState()` does not change, and a user who makes a column wider may send another one into the detail.
- The button is the column of [row details](#row-details) (`DETAIL_COLUMN`), and it is there only while a column is left out. `openDetails`, `setOpenDetails`, and `onOpenDetailsChange` work on these details too. With a `rowDetail` of the app's own the values stand above it.
- A value shows as in its cell, with its `format`, `render`, or `mount`. One that can be edited has a button beside it (`messages.editValue`) that opens the column's editor there. Enter or Tab writes, Escape leaves the value, and the focus goes back to the button. While an editor is open no column leaves or comes back.
- The keyboard. Enter on the button opens the detail, Arrow Down moves into it, Enter goes on to the first edit button, Tab to the next, and Escape back. A screen reader reads every name and value when the focus is on the detail.
- The search reads the columns left out too, and `findNext` opens the detail of the row it goes to. `gridSheet`, `gridScene`, and `gridFirstView` have every column, whatever the screen shows.
- A column left out has no header, so its sort, filter, and total come back with it. Cell ranges, copy, and paste work on the columns shown. A pivot ignores `priority`.
- A pinned row has no detail, so what it leaves out is not in the grid. Where the grid may be narrow, leave `priority` off the columns a pinned row is read for, pin no record while it is (`setPinnedRows({})` puts the record back among the rows), or open the record in a dialog of the app's own with `onOpen`.

## A grid as tall as its rows

```ts
createGrid(container, {
  source,
  columns,
  autoHeight: true,
});
```

The grid takes the height of its rows, and the page scrolls. The header sticks to the top of the page while the rows pass under it, and the summary row sticks to the bottom.

- The container needs no height, and one it has is set aside (`height: auto`) until `destroy()`. An element of the app's own around it needs none either: with a fixed height the grid runs over its end.
- The grid sticks to the nearest element around it whose `overflow` is not `visible` or `clip`, and to the page when there is none. An element that cuts what overflows but does not scroll keeps the header from sticking, as with any `position: sticky`: give it `overflow: clip`.
- Under a bar of the app's own that stays at the top, set `--fs-grid-page-top: 56px` on the container, in px.
- The cost. Only the rows on the screen are in the page, so 100,000 rows draw as few as 100 do. Each scroll of the page is one more layout read, and the rows follow the page in the frame after it. Where the rows are taller than a browser lays out, the page is as tall as it can be and the scrollbar moves over more rows a pixel. The browser's own find sees only the rows drawn, as in any grid. A server that loads rows as they come into view loads those on the screen.
- The horizontal scrollbar stands at the bottom of the screen while the grid goes on below it.
- Keep two such grids one under the other, not one inside the other.
- The keyboard, `focusCell`, and the search scroll the page to the cell they go to. A drag to the edge scrolls the page while the grid fills it.

## Row details

`rowDetail` draws an area of the app's own under a row: a form, a list, a chart, another grid. The grid adds a start-pinned column of buttons (`DETAIL_COLUMN`) that open and shut it.

```ts
createGrid(container, {
  source,
  columns,
  rowDetail(el, { id, record }) {
    const box = document.createElement('div');
    box.textContent = record.note;
    el.append(box);
    return {
      update: (next) => void (box.textContent = next.record.note),  // the record changed
      unmount: () => {},                                            // the detail shut, or the grid went
    };
  },
  openDetails: ['a'],
  onOpenDetailsChange: (ids) => {},
});
grid.setOpenDetails(['a', 'b']);
grid.getOpenDetails();
```

In React `rowDetail` is a render function, `rowDetail={(record) => <Note record={record} />}`. In Vue it is the `rowDetail` slot (`#rowDetail="{ record }"`), in Svelte the `rowDetail` snippet (`{#snippet rowDetail({ record })}`), and in Angular an `<ng-template fsGridDetail let-record>` child (`GridDetail`).

- A detail is as tall as its content, also when that changes. It is as wide as the visible part of the grid and does not scroll sideways with the columns.
- It is drawn when its row first comes into view and stays in the page until it shuts. What the user typed in it and how far they scrolled in it is there when the row comes back, whatever the number of rows. So opening thousands of details keeps in the page all those the user has scrolled past.
- While a filter, a shut parent, or another page hides the row, the detail waits unseen. When the record is removed, the detail is taken down.
- Enter or Space on the button's cell opens and shuts it. The down arrow goes from an open row to its detail, and from there to the next row. Enter goes in to the first control and Escape comes back out. Inside, every other key belongs to the content.
- A screen reader reads a detail as a row of its own, so an open one counts in `aria-rowcount` and `aria-rowindex`.
- `gridSheet`, `gridScene`, and copy leave details out. A pinned row and a pivot have none.

## Pages

`page` shows the rows a page at a time in place of one long scroll. The buttons are the app's own; `Pagination` of the UI kit takes the same numbers.

```tsx
const [page, setPage] = useState({ page: 1, size: 50 });   // page counts from 1
const [total, setTotal] = useState(0);

<Grid source={store} columns={columns} label="Orders" page={page}
  onPageChange={(p) => { setPage({ page: p.page, size: p.size }); setTotal(p.total); }} />
<Pagination page={page.page} pageSize={page.size} total={total} onPageChange={(n) => setPage({ ...page, page: n })} />
```

`grid.setPage({ page, size })` turns the page without a wrapper, `grid.setPage(null)` shows every row again, and `grid.getPage()` gives `page`, `size`, `pages`, and `total`. `onPageChange` gives the same once after creation and then whenever the page or the total changes.

A page counts the outermost rows: records, the groups of the first level, or the roots of a tree, each with everything open in it. So a group is never cut in two, and a page of open groups holds more rows than `size`.

| Works over | What |
|---|---|
| Every page | Sort, filters, groups, totals and the summary row, `findNext`, which turns to the page of the match, the header checkbox and the selected rows, `gridSheet`, and `gridScene` |
| The page shown | `getRows`, the keyboard, cell ranges and Ctrl/Cmd+A in a grid with `cellSelection`, copy, paste, fill, dragging a row, Shift for a range of rows, and `gridScene` with `rows` or `visible` |

- A new sort, filter, search, or grouping by the user goes back to page 1. When the page shown no longer exists, the last one shows. A page asked for before a full load arrived waits for its records.
- A new page starts at its top, with the first row as the active one. An open cell edit is written first, and one whose `validate` is still running when it has answered; a value it refuses is dropped, and the live region says so.
- Pinned rows and the summary row stand on every page and are not counted.
- `aria-rowcount` counts the rows of all pages, and `aria-rowindex` gives a row's place among them.
- Alt with an arrow key takes a row past the end of its page, and the grid turns to it.
- In range mode the grid asks the server for the rows of the page shown. Without a `total` from the server, `total` is the rows received and one block more until the last page came, so it grows as the user goes on. The header checkbox takes the rows received so far, on whatever page, or the whole query with `selectAll: 'query'`.
- `getView()` holds the page. A pivot has no pages.

## Merged cells

`merge: true` on a column shows equal values in rows next to each other as one cell, with the text once.

```ts
{ id: 'region', header: 'Region', value: (r) => r.region, merge: true }
```

- Only the drawing changes. Every record keeps its own cell, so the keyboard, a selection, an edit, a paste, and a screen reader find each value, and an edit writes one record. The active cell shows its own text.
- The text stands in the first row of the run. When that row is above the view, it stands in the first row that shows whole.
- A run ends at a group row, an open detail, and a pinned row. Empty cells do not join.
- Copy, `gridSheet`, and `gridScene` write the value in every row.
- The branch column of a tree does not merge, nor does a pivot.

## A cell over several columns

`colSpan` of a column says how many of the shown columns a record's cell covers, itself first. 1 is a cell like any other.

```ts
{ id: 'jan', header: 'January', value: (r) => r.jan, colSpan: (r) => (r.onHold ? 3 : 1) }
```

- The cells it covers are not there for that record: the focus, an editor, a paste, a fill, and Delete pass them by, and their values stay as they are. A fill that starts from them, the selection summary, `selectedSeries`, and the search do not read them either. They still sort, filter, and count in the summary row, which read the record.
- A cell covers the columns shown after it on its own side (pinned at the start, unpinned, pinned at the end), in the order the user has put them. It stops before a column the grid adds and before the branch column of a tree.
- The arrow keys cross it in one step. Up and down come out of it in the column they came from.
- A cell is selected when its own column is. A range that starts or ends on a wide cell takes in every column under it. A copy writes its text once and leaves the cells it covers empty.
- A screen reader hears how many columns the cell covers (`aria-colspan`).
- `gridSheet` merges the cells of the sheet, and `gridScene` and the first HTML draw one cell. With `columns` of its own a sheet still covers only what is covered on screen, and writes the value of a covered column when the column over it is not in the sheet.
- With `merge` on the same column, equal values in rows next to each other join only when their cells cover the same columns. They stand as one block with the text once.
- An open editor whose cell another one comes to cover is closed and its draft given up, as when its column is hidden. `createPlainGrid` and a pivot read no `colSpan`.

## Flash on change

`flashChanges: true` marks a cell for a second and a half when its value changes from outside.

- From outside is whatever the user did not do in this grid: a change that arrives from the server, a refused save that puts the value back, another view over the same store, an undo, and the app's own code. An edit, a paste, a fill, a cut, and what the columns work out of them are not marked.
- The mark is a ring and a tint, and an arrow up or down when a number rose or fell, so it does not depend on color. The arrow stands in the padding of the cell. Set the tint with `--fs-grid-flash-bg` and the ring with `--fs-grid-focus`.
- With `prefers-reduced-motion: reduce` no cell is marked.
- The live region says the new value of the focused cell (`messages.cellChanged`) and of no other. A cell that is being edited follows the rule of [cell editing](#cell-editing).
- A record that comes, goes, or moves is not marked, nor is a value in a row detail, a total, or a pivot.

## Notes on cells

A user leaves a note on a cell, and the app keeps it in the record. `gridNotes` is a separate import, so a grid without notes has none of its code.

```ts
import { createGrid, gridNotes, type CellNote } from 'flowact/grid';

interface Order { id: string; name: string; qty: number; notes?: Record<string, CellNote | undefined> }

const notes = gridNotes<Order>({
  read: (r, column) => r.notes?.[column],
  write: (r, column, note) => ({ ...r, notes: { ...r.notes, [column]: note && { ...note, author: 'Ana', at: new Date().toISOString() } } }),
});
const grid = createGrid(container, { source: store, columns, notes });
grid.openNote('o12', 'qty');       // opens the note of a cell, as Shift+F2 does. False when nothing opens
```

- `CellNote` is `{ text, author?, at? }`. `at` is ISO 8601 text, shown in the grid's `zone` and `locale`. `write` gets the text alone, or `undefined` when the user deletes the note, and returns the new record. The author and the time come from the app.
- A note belongs to the record and the column. It stays with them through sorting, filtering, grouping, paging, moved columns, and rows from a server. A cell inside a merged run keeps its own.
- Each change goes through `source.transact` as one undo step. When `write` or the store throws, the note opens again with the text the user wrote and the reason.
- Without `write`, without `source.transact`, or where `source.editable` or the column's `editable` says no, a note is read and not changed. A column without `set`, such as a computed one, takes notes.
- `render(el, note)` draws the text of an open note, for links or formatted text. The author and the time stay above it. Without it the text shows as it is, with its line breaks.

| Action | Pointer | Keyboard |
|---|---|---|
| Read | Rest on the cell, or press the mark. The note stays while the pointer is on it | Shift+F2 where the note cannot be changed |
| Write | Edit in the open note | Shift+F2 on the cell |
| Save | Save, or a press outside the note | Ctrl/Cmd+Enter, or Tab out of the note |
| Give up | Cancel | Escape |
| Delete | Delete in the open note | Shift+F2, then Delete, or save an empty text |

- A finger opens a note by its mark, which is pressed in 24 x 24px. The grid has no cell menu of its own: to let a finger put the first note on a cell, call `openNote` from a menu or a button of the app.
- The mark is a corner at the top end of the cell, on the left in RTL. It shows in forced colors and in print. Set its color with `--fs-grid-note`.
- A screen reader reads `messages.openNote` with the cell, and the text when the note opens. The focus returns to the cell when the note closes.
- `gridSheet` puts the notes in the XLSX file as cell notes with their author, and `readXlsx` of `flowact/export` reads them back. The time of a note is not in the file. CSV has no notes. `gridScene` draws the marks, for PDF and pictures.
- Make `gridNotes(...)` once, outside the render of a component: a new one makes a new grid. A pivot shows no notes, and the first HTML (`gridFirstView`) has no marks until the grid starts.

## Calculated columns

A user makes a column out of the others, such as `[Price] * [Quantity]`, from the column menu. `gridCalculated` is a separate import, so a grid without it has none of its code.

```ts
import { createGrid, gridCalculated } from 'flowact/grid';

createGrid(container, {
  source: store,
  columns,
  calculatedColumns: gridCalculated(),              // { locked: true } shows the columns and lets no user change them
  columnState: {
    columns: [], sort: [], filters: {},
    calculated: [{                                  // optional: a column to start with. A saved state brings its own
      id: 'margin',
      header: 'Margin',
      expression: { kind: 'call', fn: 'divide', args: [{ kind: 'column', id: 'profit' }, { kind: 'column', id: 'revenue' }] },
      total: 'totals',
    }],
  },
  onColumnStateChange: save,
});
```

- The columns are in `ColumnState.calculated` (`{ id, header, expression, total? }`), so `onColumnStateChange`, `getView` and a saved view have them. Without the option the grid leaves them out. At most 50 are kept, and one that is malformed, too deep or too long, or that has the id of a column of the app, is dropped.
- A calculated column is a column like the others: it sorts, filters, groups, is searched, copied and exported ([as a formula](#calculated-columns-as-formulas) if you ask), and is a level or a value of a pivot, always by the same value. Its header has the formula as its description. Nobody edits its cells.
- `expression` is data, a tree that names columns by id, so a formula survives a new header or another language. `formulaText(expression, columns)` writes it as the user reads it, and `parseFormula(text, columns)` returns `{ expression }` or `{ error }`, the error with its `kind` and the part of the text it is about, from `from` to `to`.
- The column may use other calculated columns. One that leads back to itself is refused in the dialog.
- `total` is what group rows and the summary row show: `'sum'`, `'avg'`, `'min'`, `'max'` or `'count'` of the values, or `'totals'`, the formula over the sums of its columns. Use `'totals'` for a ratio: a margin of a group is its profit by its revenue, not the sum of the margins.
- Panels beside the grid take `calculatedColumns(columns, state, { zone })`, the columns with the calculated ones after them: `createFilterPanel`, `createColumnPanel`, `createPivotPanel`, `queryOf` and `selectedSeries`.
- Make `gridCalculated()` once, outside the render of a component: a new one makes a new grid. In [`flowact/gantt`](https://github.com/flowaction/flowact/blob/main/packages/gantt/README.md) the option of the same name does this for the task table.

### Formulas

A column stands in brackets by its header, `[Unit price]`. A `]` in a header is written `]]`, and the second column of one header is `[Date (2)]`. Text stands in quotes, and a quote in it is written twice. `,` or `;` separates values, and a decimal number has a point. Names of functions and columns ignore case.

| Write | Gives |
|---|---|
| `+` `-` `*` `/` `( )` | Arithmetic |
| `&` | Two values as one text |
| `=` `<>` `<` `>` `<=` `>=` | True or false. `=` between texts ignores case |
| `if(test, yes, no)` | One of two values. Without `no`, empty |
| `and(a, b)` `or(a, b)` `not(a)` | True or false |
| `round(number, digits)` `abs(number)` | A number. Half is rounded away from zero, and negative `digits` round to tens and hundreds |
| `min(a, b)` `max(a, b)` | The smallest or largest value that is not empty |
| `ifEmpty(value, other)` `isEmpty(value)` | `other` in place of an empty value, and whether a value is empty |
| `days(from, to)` `addDays(date, number)` | Whole days between two dates, and a date so many days later |
| `true` `false` `empty` | These values |

- The result is a number, a text, a date or true and false, told from the formula, and the column gets the filter and alignment for it.
- Arithmetic with an empty value is empty, and so is a division by zero, in a cell, in a total and in a pivot. `ifEmpty([Price] / [Quantity], 0)` gives 0 in place of it. `&` takes an empty value as no text, and `<` and `>` with one are false.
- A value of the wrong kind, such as a text in a sum, is `#VALUE!`, and a column that is gone is `#REF!`. Both are values: they sort, filter and export as that text and no sum counts them. The cell shows the reason in words, such as `No column "cost"`, which a screen reader reads.

### The dialog

`Add calculated column` is in the menu of every column, and `Edit formula` and `Remove calculated column` in that of a calculated one.

| Key | In the formula |
|---|---|
| typing, or ArrowDown | Lists the columns and functions that fit the word at the caret |
| ArrowDown, ArrowUp, then Enter | Picks one |
| Enter | Saves |
| Escape | Closes the list, then the dialog |

- Under the formula stands its value in the first row, or what is wrong and at which character. A screen reader hears it when the typing rests. Saving a formula with an error selects the part it is about.
- After saving, the focus is on the header of the column. A new column stands after the one whose menu made it.
- The texts are in `DEFAULT_CALCULATED_MESSAGES` (`CalculatedMessages`). Set them in `messages`.

### From a server

In [range mode](#range-mode) the rows that arrived show their calculated values. To sort, filter or group by one, the server has to compute it over all rows, so the grid sends the expressions only to a server that declares it:

```ts
const support = {
  sort: ['price', 'qty'], maxSort: 1, filter: { price: ['number'] },
  calculated: { functions: ['divide', 'multiply'], filter: ['number'], group: ['value'] },
};
```

`query.calculated` then has `{ id, expression }` for each calculated column the query names, each after those it is made of. A column that uses another function, or a column the server neither sorts nor filters, is not sortable or filterable, and its header says so. The server sends no total for a calculated column, so the dialog offers none.

### Calculated pivot values

```ts
pivot: {
  rows: ['region'],
  columns: [],
  values: [{ column: 'revenue', fn: 'sum' }],
  calculated: [{ header: 'Per hour', expression }],   // sum([Revenue]) / sum([Hours])
},
pivotEngine: gridPivot,
calculatedColumns: gridCalculated(),
```

- A value of a pivot is made of aggregates: `sum`, `avg`, `count`, `countUnique`, and `min` and `max` of one column. `sum([Price] * [Quantity])` adds up a formula of each record. `parseFormula(text, columns, { for: 'pivot' })` reads one.
- Each cell, subtotal and total computes the formula over its own records, so the total of a ratio is the ratio of the totals. A `sum` of no records is 0, as elsewhere in a pivot.
- `createPivotPanel` with `calculatedColumns: gridCalculated()` has `Add calculated value` under Values, and a button for each value that opens its formula.
- A server computes them when `support.calculated` has their functions: `PivotRequest.formulas` has `{ key, expression }` for each, and the answer holds the value of a cell under `key`. Otherwise the grid computes the pivot from the records it holds, or says that it needs all of them.

## Column state

A column whose values have an order of their own, such as Low, Medium, High, gives it in `compare`. Sorting, grouping, and a pivot by the column follow it, and empty values stay last in both directions.

```ts
const RANKS = ['Low', 'Medium', 'High'];
{ id: 'priority', header: 'Priority', value: (r) => r.priority, compare: (a, b) => RANKS.indexOf(String(a)) - RANKS.indexOf(String(b)) }
```

```ts
interface ColumnState {
  columns: { id: string; width: number; pin: 'start' | 'end' | null; hidden: boolean }[];  // pinned at the start, unpinned, pinned at the end, in that order. Display order within each side
  sort: { col: string; dir: 'asc' | 'desc' }[];                                             // priority order
  filters: Record<string, ColumnFilter>;                                                     // by column id. Combined with AND
  where?: FilterNode;                                                                        // a tree of conditions. ANDed with filters. No key at all when there is none
  group?: { col: string; unit?: 'day' | 'week' | 'month' | 'quarter' | 'year' }[];          // group levels, the outermost first. No key at all when there is none
  calculated?: CalculatedColumn[];                                                           // columns the user made. Kept with calculatedColumns. No key at all when there is none
  collapsedColumns?: string[];                                                               // folded column groups of a pivot. Kept with gridPivotFolds. No key at all when there is none
  formatRules?: FormatRule[];                                                                // looks of cells by their value. Kept with formatRules. No key at all when there is none
  collapsedBands?: string[][];                                                               // collapsed header bands by their names. Kept with bands. No key at all when there is none
}
type FilterNode =
  | { kind: 'condition'; key: string; filter: ColumnFilter; not?: boolean }                  // key is a column id. not is the exact complement
  | { kind: 'and' | 'or'; nodes: FilterNode[] };
type ColumnFilter =
  | { kind: 'text'; op: 'contains' | 'equals' | 'startsWith' | 'endsWith' | 'notContains' | 'notEquals'; value: string }  // case-insensitive
  | { kind: 'number'; min?: number; max?: number }                                           // bounds inclusive
  | { kind: 'compare'; op: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan'; value: number }
  | { kind: 'date'; from?: string; to?: string }                                             // YYYY-MM-DD, bounds inclusive
  | { kind: 'relative'; unit: 'day' | 'week' | 'month' | 'quarter' | 'year'; from: number; to: number }  // units from today's, inclusive. Kept as such
  | { kind: 'set'; values: Scalar[] }
  | { kind: 'blank'; blank: boolean };                                                       // true keeps only empty values (null, ''), false only the rest
```

- The type of a `columns` entry is `ColumnSetting`.
- `flex` on a column definition gives the column a share of the width the visible columns leave free: next to `flex: 1`, `flex: 2` takes twice as much. The share comes on top of `width`, which stays the least the column takes, and follows the size of the grid. It ends when a user sets the column's width. `ColumnState` keeps `width` alone, never the share.
- It holds only data, no functions. Save it with `JSON.stringify` and restore it as is. On restore, the grid drops unknown column ids, duplicates, invalid widths and directions, and filters with no effect, and appends new columns with their definition defaults. A saved copy is not trusted. Non-array `columns` or `sort`, null entries, and filter fields of the wrong shape are dropped without throwing. Width is at least `minWidth` and at most `MAX_WIDTH` (4000px).
- `filters` uses only own properties built with `Object.fromEntries`. A column id of `__proto__` or `constructor` does not touch the prototype, and inherited keys are not read as filters. A set filter converts its values to a `Set` for each query.
- The set filter list and the set value list of `createFilterPanel` show a value as the cell shows it, and list the values in the order of their labels; only a column that shows its values in the locale's text (a number, a date, a time) keeps the order of the value, which that text does not hold (`16.11.2026` comes before `19.10.2026` as text). The text is the locale text where there is one, else the column's `format`, else the value as it is. A column that shows labels therefore shows the same labels in its editor and in both filters. The choices of a column with `options` are named without a record, so a `format` that reads one and throws, or that names nothing, leaves the value as it is.
- One order carries the side (pin), so order and pin state cannot drift apart. Reordering happens only within one side.
- Column filters are ANDed with `query.filter`. When there is a sort key, it replaces `query.sort`.
- `where` is a tree of conditions beside the column filters, and both apply. When a column has a column filter and a condition, both filter it. Values compare by the same rules as a column filter, and `not` inverts the result, so a row with an empty value falls on one side of a condition and its `not`.
- `where` is read as untrusted JSON. A condition with no value and an empty group are dropped, and the whole tree goes when any one part names an unknown column, a column with `filterable: false`, a shape that does not fit, or 9 levels of groups or more. Dropping one branch would narrow an OR without saying so.
- A pivot applies `where` when it picks records. A date axis range still comes from the column's date filter alone, never from `where`.

### Grouping by the user

```ts
const columns = [
  { id: 'region', header: 'Region', value: (r) => r.region, groupable: true },
  { id: 'due', header: 'Due', value: (r) => r.due, type: 'date', groupable: ['month', 'year'] },
];
grid.setColumnState({ ...grid.getColumnState(), group: [{ col: 'region' }, { col: 'due', unit: 'month' }] });
```

- `groupable` on a column adds `Group by this column` to its menu, and `Ungroup` while rows are grouped by it. For a date column the items name a calendar unit, `Group by month` for `true` or one item for each unit listed. A new level goes inside those there are, and another unit takes the place of the column's own level. The menu opens by pointer, touch, and Alt+Down as before. A column without `groupable` has none of these items, and the app can still group by it through the state; `groupable: false` keeps the state from it too.
- `ColumnState.group` (`ColumnGroup[]`) takes the place of `query.groupBy` while it has a level. It is data, so it is saved with the rest of the state, and an unknown column, a second level of one column, or a unit on a column without dates is dropped on restore.
- Groups stand in the column's own order (`compare`, else the value's), and the text is the cell's. A calendar cell has the first day of the cell as its value, `YYYY-MM-DD`, and shows as the pivot shows it, in `locale` and `calendarSystem`, with weeks from `weekStart`. Empty values are one group, the last, and a value that is no date groups by itself.
- Server aggregates of a full load (`connection.aggregates`) are those of the app's own `groupBy`. While the user's levels apply, group rows show none and the summary row keeps the server's totals.
- A pivot keeps `group` in its state and does not group by it. The Gantt groups by its own `groupBy` alone.
- `query.expandedGroups` and `query.expanded` name the only open groups and records, for rows that start closed. They take the place of `collapsedGroups` and `collapsed`.

### A view from words

Three functions let a user type `late orders of last month by region` and get that table. They call no model and send nothing: the app asks the model of its choice, and the functions say what it may answer, read the answer, and put the change in words.

```ts
import { describeView, readView, viewSchema } from 'flowact/grid';

const options = { source, columns, support, formatRules };            // The options of the grid itself
const before = grid.getColumnState();

const schema = viewSchema(options, before);                            // What may change, as a JSON Schema
const answer = await askYourModel(text, schema);                       // Structured output, or the arguments of a tool
const { state, refused } = readView(options, before, answer);

grid.setColumnState(state);
describeView(options, before, state);  // ['Status: Late', 'Due: Last month', 'Grouped by Region']
refused.map((r) => r.text);            // ['There is no column "price"']
```

- `viewSchema` lists the columns by id and header, with the filters each type takes, sorting, the levels a column groups by (`groupable`), hidden columns, conditions, and with `formatRules` the formatting rules. What a user cannot do, such as sort a column with `sortable: false`, is not in it. With `support` it holds only what the server declares, so a model is not invited to ask for a filter the server refuses. `parts: ['filters', 'sort']` leaves the rest out.
- **No value of a record is in the schema.** The `options` of a column are, since the app wrote them. For a `set` column without `options`, `values: { region: ['North', 'South'] }` names its values, and those do come from records. Without them the model has to guess how a value is written. Everything in the schema goes wherever the app sends it.
- The model knows the view of now only if the app sends it too. `getColumnState()` has it, and its filters hold what the user picked or typed.
- The answer names only what it changes. `sort`, `group`, `where`, and `formatRules` each take the place of what was there, and an empty list takes it away. `filters` and `columns` change the columns they list. Every key of the schema is required and nullable, which the strict modes of model services ask for.
- Last month, today, and the last 30 days are filters that move with the day, so the model does not need to know the date. For a fixed date, tell it what day it is.
- `readView` takes the answer as untrusted data, as a value or as JSON text. What the schema does not allow is left out, listed in `refused` with its `part`, `col`, `why`, and a `text`, and the rest applies. A tree of conditions stands or falls whole. Show a `text` as text, never as HTML, since it may repeat the answer. When nothing changes, `state` is the very object given.
- `describeView` compares any two states, such as two saved views. It also names formatting rules, and says when columns moved.
- In a pivot only `filters` and `where` can change, since its sort and columns name its cells.
- The words are `messages` beside the ones of the grid (`ViewMessages`), and the language packs have them: `messages: ko.grid`.

A whole example, with a box to type in and a stand-in for the model, is in `apps/demo/src/ui-words-react.tsx` and the same for the other frameworks.

**The way back.** Keep the state from before and give it back from a button: `grid.setColumnState(before)`. Take the button away once the user changes the view by hand (`onColumnStateChange`, which `setColumnState` does not call), or it would undo that as well. A change of the view is not in the undo history of the store: Ctrl or Cmd with Z in the table takes back an edit of data, in the text box it takes back typing, and in neither the view.

### One view as data

```ts
localStorage.setItem('orders', JSON.stringify(grid.getView()));
createGrid(el, { ...options, view: JSON.parse(localStorage.getItem('orders')) });
```

- `getView()` returns a `GridView`: the column state with its groups, sort, and filters, the folded or open rows, and the pivot. A new grid given it as `view`, with the same columns and records, shows the same rows. With `rowDetail` it holds the open details, and with `page` the page. A search and a selection are not in it.
- `view` takes the place of `columnState`, `pivot`, and the folded rows of `query`. It is read when the grid is created, so the wrappers create the grid again when it changes.
- A saved view is not trusted. The state is read by the rules above, and a pivot that no longer fits the columns is dropped. A view with a pivot needs `pivotEngine`, as the option does.

## Interaction

| Action | Pointer | Keyboard |
|---|---|---|
| Sort | Click the header. Shift+click adds a key | Enter or Space on the header. With Shift, adds a key. Cycles asc, desc, none |
| Filter | Input in the filter row. A number column has two inputs, `≥` and `≤`, read by the grid's `locale`. A text that is no number there is marked invalid and filters nothing once the input is left | Enter or F2 on a filter cell enters the input, Tab moves between inputs, Escape returns to the cell |
| Resize | Drag the header's right edge. Double-click fits the widest drawn content | Resize with keyboard in the column menu, then left/right arrows (10px, 1px with Shift), Enter to commit, Escape to cancel |
| Reorder | Drag the header. A vertical marker shows the drop position | Ctrl+Shift+left/right arrow on the header, or Move left / Move right in the menu |
| Pin, hide, autosize | Column menu from the header's ⋮ button | Alt+Down arrow on the header opens the column menu |
| Column list | Manage columns in the menu. One checkbox per column | Same |

- The header row and filter row are grid rows 1 and 2, and arrow keys move continuously between them and the body. Ctrl+Home goes to the first header cell and takes the body to the top with it (the header sticks, so moving focus alone would leave the reader where they were). A click on a title to sort, a header filter, and a Tab or arrow into the header move focus only and leave the scroll position alone.
- Pinning attaches the column at the inner end of its side (the end of the left group, the start of the right group). Unpinning leaves it next to the side it left.
- The last visible column cannot be hidden.
- Left and right in the table above assume LTR. RTL is in the next section.

## Touch and screen readers

- Every one-pointer gesture takes the same path. It follows only the pointer that pressed, and when the browser takes the gesture over for a scroll (`pointercancel`) the cell range, the column move and the column resize go back to what they were before the press and the frame loop and listeners end. A finger swipe over the grid only scrolls, and once the finger leaves, the grid neither moves nor scrolls on its own.
- A finger selects rows on `click`. Nothing is selected while the finger moves, and a swipe that becomes a scroll sends no `click`, so the selection stays. A mouse and a pen select on the press.
- The checkbox column selects on `click` whatever the pointer is. A screen reader presses the box itself and the browser flips it as part of the click, so the column writes the box again from the selection once that has settled.
- A second finger press on the same cell, or a screen reader's press, opens the editor, and only when the focus is already on that cell. A screen reader's press sends `click` alone, never `dblclick` or a key, so it has no other way in. A mouse still needs a double-click.
- The expand control is a `button` with a name (`messages.toggleRow`) and `tabindex="-1"`, so it is out of the Tab order. On a row with no children it is `aria-hidden` and only holds the indent. A pointer press leaves the focus on the cell.
- A header cell always carries an `aria-label`. Without one, the column menu button's name in the same cell joins it and the header reads as `Start Start column menu`.
- Under `(pointer: coarse)` the text of the `input`, `select` and `textarea` the grid owns is at least 16px, so iOS Safari does not zoom the page in on focus, and the resize grip is 24px and the header cell's end padding grows with it, so the grip covers no part of the column menu button. The grip is `touch-action: none`, so a finger can resize too.
- Row elements are reused on a scroll, so every draw puts them back in the page in the order they are on screen, top to bottom with a row pinned over the cap first (`placeInOrder` of `flowact/dom/internal`). A screen reader walking the page meets the rows in the order they are drawn (WCAG 1.3.2). The fewest rows move (one scroll step moves the one row it recycled); the row holding focus stays, because moving it would take its focus away and commit an open editor.
- A small control is pressed in 24 x 24px at the size it draws (WCAG 2.5.8). The expand marker draws 16px and is pressed across the indent beside it, an input and a select in the filter row carry a 24px height past the row border, and the clear button grows by an `::after` box that is not drawn (the `::before` of `.fs-btn` is the hover layer and takes no pointer events).
- When the same message is announced twice in a row, the second text carries one zero-width space at its end, so a screen reader reads it again (`announce` of `flowact/dom/internal`, WCAG 4.1.3).
- `-webkit-user-select` goes next to `user-select`. Safari before 27.3 does not read the unprefixed one, and a slow drag selected the text and raised the menu.

## theme

The CSS variables of the grid and the pivot settings panel point to the shared theme tokens by default, and each has a fallback value (`var(--fs-grid-bg, var(--fs-bg, #fff))`). A page without a theme gets the default token set of `flowact/ui-css` (`TOKENS_CSS`, the `clean` values of the default preset). So tokens in that set (`--fs-bg` `#fdfdfd`, `--fs-border` `#d9d9d9`, and others) take those values, and tokens not in it (`--fs-surface-1` and others) take the fallback below. Put tokens on an ancestor element, as `applyPreset` of `flowact/theme` does, and the grid follows. A grid variable set directly wins over the token. Token names and meanings are in the `flowact/theme` README.

| Grid variable or part | Token it points to | Fallback |
|---|---|---|
| `--fs-grid-bg` | `--fs-bg` | `#fff` |
| `--fs-grid-fg` | `--fs-fg` | `#1f2328` |
| `--fs-grid-head-bg`, `--fs-grid-group-bg` | `--fs-surface-1` | `#f4f4f5`, `#fafafa` |
| `--fs-grid-line` | `--fs-border` | `#e4e4e7` |
| `--fs-grid-focus` (focus, range outline, drop position, fill handle) | `--fs-ring` | `#2563eb` |
| `--fs-grid-row-sel-bg`, `--fs-grid-range-bg` | `--fs-selection` | `#eef3fe`, `#dde7fd` |
| `--fs-grid-cell-bg`, `--fs-grid-cell-fg` (`rowClass`, `cellClass`) | None. The class gives the value | Transparent and inherited text. A pinned cell takes `--fs-grid-bg` |
| `--fs-grid-found-bg`, `--fs-grid-found-fg` (search) | `--fs-warning-subtle`, `--fs-on-warning-subtle` | `#ffefdb`, `#865900`. The current match also takes an inset border in the text colour |
| `--fs-grid-error` | `--fs-danger` | `#b91c1c` |
| `--fs-grid-note` (the mark of a [note](#notes-on-cells)) | `--fs-primary` | `#2563eb` |
| `--fs-grid-muted` | `--fs-muted-fg` | `#6b6b73` |
| Selected row text, leading bar, top and bottom lines | `--fs-on-selection`, `--fs-selection-bar`, `--fs-selection-outline`, `--fs-selection-line` | Inherited text, `0px` |
| Focus ring | `--fs-focus-width`, `--fs-focus-offset` (panel listbox) | `2px`, `1px`. Inside for a cell (`-width`) |
| Column menu, value picker, settings popup | `--fs-pop-bg`, `--fs-radius-popover`, `--fs-elev-popover`, `--fs-item-active-bg` | Default token set |
| Panel areas and item chips, drag text | `--fs-muted`, `--fs-radius-field`, `--fs-radius-control`, `--fs-card-bg`, `--fs-elev-card` | Default token set |
| Font | `--fs-font`, `--fs-text-scale`, `--fs-letter-spacing` | Inherits the page font |
| Number column (`type: 'number'`) cells | `--fs-numeric` | Inherits the page value |
| Filter group, editor input, select | `.fs-field` tokens (`--fs-field-bg`, `--fs-field-border`, `--fs-radius-field`, `--fs-field-focus`, `--fs-field-invalid`) | Default token set |

- Density. Without `rowHeight`, the row height is `Math.round(32 x --fs-density)` px (read from the container, 1 when absent). A given `rowHeight` wins.
- Theme change. When an `fs-themechange` event (bubbles) reaches the container or an ancestor, the grid reads the density again and lays rows out at the new height. Colors and fonts change through CSS inheritance without the event. `destroy()` ends the subscription.
- `theme: 'screen'` of `gridScene` reads the grid variable, then the shared token, then the default. Token values are `#rrggbb`, which the PDF writer takes.

## Icons

Buttons and toggles draw `currentColor` inline SVG icons instead of text symbols (`aria-hidden`; the button holds the name). The names drawn are `chevron-right` (tree toggle, rotated when expanded), `more-vertical` (column menu button), `arrow-up` and `arrow-down` (sort, 14px), `sort-asc`, `sort-desc`, `x`, `chevron-left` and `chevron-right`, `maximize`, `settings`, `minus` in the column menu items, `filter`, `x`, `chevron-down` in the filter group, and `arrow-up`, `arrow-down`, `more-vertical`, `x`, `grip-vertical`, `chevron-down` in the pivot panel. The `icons` option (`Partial<Record<IconName, string>>`, SVG path data or an SVG fragment) replaces some names; a missing name takes the preset icon set `applyPreset` put on an ancestor root, and without that the default `line`. Size is `--fs-icon-size` and stroke width is `--fs-icon-stroke`. Changing the preset redraws the attached icons. The option is read at creation, so changing it in a wrapper recreates the grid.

## Look

Buttons, inputs, and popups are the `flowact/ui-css` primitives and follow the interface style (`clean`, `tonal`, `crisp`, `soft`). The grid rules only fit the primitives to rows, and the data surfaces use the grid variables above.

- Column header. The name in `--fs-muted-fg` at weight 500, the sort mark as a 14px arrow with the priority number (tabular digits), and the menu button as an xs ghost icon `.fs-btn` (height is the smallest of `--fs-control-xs`, the row height less 6px, and 24px; it stops at the minimum target size so the larger xs height of a touch theme does not cut the name of a fixed-width column). Column fitting counts this button width.
- Column menu. `.fs-item` rows on a `.fs-pop` surface. A 16px leading icon slot (rows without an icon keep the slot so labels line up). Order: sort (ascending, descending, clear), separator, `No date` and `Has date` on a date column (the one chosen now is left out, filter icon), separator, pin and move, autosize, keyboard resize, manage columns, separator, hide column. The focused row is `--fs-item-active-bg`.
- Filter row. One xs input group `.fs-field` per column (height `--fs-control-xs`, at most the row height less 6px, at least 20px). A leading filter icon, and a clear button at the end while there is a value (`messages.clearFilter`; it empties the inputs and drops the filter). A text column has an operator select beside the icon (in a cell narrower than 15em it lies without text over the icon and chevron); number and date columns have two bound inputs with a separator between them (narrower than 7em for numbers or 14em for dates, the icon is dropped, and for dates the picker indicator too). With `dateGrid`, a date grid button (the same 18px ghost button as the clear button) ends the date group and the browser's picker indicator is hidden. A set column is a select trigger (icon, chosen count, chevron). The value picker popup has `.fs-item` rows with native checkboxes (`accent-color: --fs-primary`).
- Cell editor. Inputs, selects, and textareas take the focused field look (`--fs-field-focus-border` border, `--fs-field-focus` ring, `--fs-radius-field`); a rejected value takes a `--fs-danger` border and `--fs-field-invalid`. The error text is danger text on a popover surface.
- Selection. Row selection and range background are `--fs-selection`, and the 2px range edge is `--fs-grid-focus`.
- The retry button is an xs outline `.fs-btn`.
- Pivot panel. Area titles use the label font; an area is a well on a `--fs-muted` background holding chips (grip icon and name, 1px border, card shadow). A chosen chip is `--fs-selected-bg`, and an area with focus has a primary border. The toolbar has xs ghost icon buttons (0.4 opacity when not applicable). The settings popup has action `.fs-item` rows, choices are a label and a `.fs-field` select, and the date filter is the filter group above.
- Default tokens. `createGrid`, `createPivotPanel`, `createFilterPanel`, and `createColumnPanel` attach `TOKENS_CSS` to the document and the primitive sets (`BASE_CSS`, `FIELD_CSS`, `MENU_CSS`, `SURFACE_CSS`) to the container root with `adoptStyle`. The same text goes once per root.

## Rows in the first HTML

`gridFirstView(options)` gives the rows as an HTML table for a page a server sends, and the framework components do it with `firstView`. See [`flowact/first-view`](https://github.com/flowaction/flowact/blob/main/packages/first-view/README.md).

## Strict CSP

Strict CSP support: works under `style-src 'self'`. No inline styles. The default CSS is not a `<style>` element but a `CSSStyleSheet` added once per root and text to `adoptedStyleSheets` of the container's root node (the document or a shadow root), and positions and sizes are written through CSSOM (`el.style`). So the rules also reach a container inside a shadow root. Destroying one instance keeps the rules another instance on the same root uses. The Svelte wrapper sets the host height through CSSOM, not a `style` attribute in its markup.

## Right-to-left (RTL)

- The grid reads direction from the container's computed CSS `direction` when it is created. There is no option. After changing the direction, recreate the grid. In RTL, the grid element gets `dir="rtl"`.
- Display order (`GridFocus.col`, `aria-colindex`, `ColumnState.columns`) counts from the inline start regardless of direction. In RTL, the first column draws at the right end, and the whole view is the left-right mirror of LTR.
- `pin: 'start'` is the inline start side and `'end'` the end side. In RTL, a `'start'` pinned column attaches on the right and an `'end'` pinned column on the left. A saved `ColumnState` pins the same columns to the same side in either direction. A state saved before 0.5 says `'left'` and `'right'`, which are read as `'start'` and `'end'`. Anywhere else those two words throw RangeError.
- Positions use CSS logical properties (`inset-inline-start`, `inset-inline-end`, `margin-inline-start`, `padding-inline-start`). Range borders, drop markers, the resize grip, the fill handle, and tree indentation flip with them, and the collapsed row marker is `◂`. A column's `align: 'start' | 'end'` is already a logical value.
- Left and right arrows follow the visual direction. In RTL, ArrowLeft goes to the next column (left on screen). The same holds for Shift+arrow ranges, fill mode, and Ctrl+Shift+arrow reordering on the header. In keyboard resize, the column's end edge is on the left, so ArrowLeft widens it. Home goes to the row's first column (right end), End to the last column (left end). Tab order and the caret inside an editor are browser defaults.
- The pointer also follows the screen direction. The resize grip is on the header's left edge, and dragging left widens the column. Dragging a header onto the left half of another header inserts it after that column. Cell hit-testing and edge auto-scroll compute distances measured from the inline start. The column menu opens below the header's right end.
- The column menu messages `pinLeft`, `pinRight`, `moveLeft`, and `moveRight` name screen sides. In RTL, the `pinLeft` item pins the column to `'end'` (left on screen), and the `moveLeft` item moves it one step toward the end. `fillMode` and `fillTarget` receive the direction as a third argument, `rtl`. The English defaults announce `ArrowLeft` as the widening key and `ArrowRight` as the shrinking key in RTL, and describe a horizontal target as `Fill 2 columns left`. A translation table reads this argument to name the same screen side. A function that ignores the argument announces its LTR text (widening key `ArrowRight`, horizontal target `right`) in RTL too, which names the side opposite the screen direction.
- Horizontal scrolling follows the CSSOM definition of `scrollLeft` in RTL: the start is 0 and values go negative toward the end (Chrome 85 and later, Firefox, Safari).
- `gridSheet` export ignores direction. `'start'` pinned columns are frozen at the front of the sheet.
- Overflowing text keeps the start of its own direction and ends in the ellipsis. The text boxes of text cells (columns without `render` or `mount`), tree and group row names, header names, band names, and pivot panel entries are `dir="auto"`, so an English value in an RTL grid shows from the left and an Arabic or Hebrew value in an LTR grid from the right. A text cell's text sits in a `span.fs-grid-text` inside the cell; the cell content of `render` and `mount` columns is unchanged. Text that fits keeps the grid's direction and the column's `align` (`start` and `end` read in the grid's direction). Since the text box has its own direction, a band name's sticky position is `left` or `right` picked by the grid's `dir`. The output scene (`gridScene`) does the same. When the scene font cuts the text of these boxes with an ellipsis, it sits at the inner edge on the start side of the direction `textDirection` (`flowact/export`) gives it, whatever the column's `align`. Summary row text is not `dir="auto"` and keeps its place.

## Accessibility and column behavior

| Behavior | Reference |
|---|---|
| `role="grid"`, or `role="treegrid"` when there is a tree or group. `aria-level` on rows, `aria-expanded` on expandable rows | [APG treegrid pattern](https://www.w3.org/WAI/ARIA/apg/patterns/treegrid/) |
| `aria-rowcount` is the total row count including header rows, `aria-colcount` the visible column count, and drawn rows and cells carry `aria-rowindex` and `aria-colindex` | [WAI-ARIA `aria-rowcount`](https://www.w3.org/TR/wai-aria-1.2/#aria-rowcount) |
| In range mode `aria-rowcount` is `-1` while the server has not said how many rows there are | [WAI-ARIA `aria-rowcount`](https://www.w3.org/TR/wai-aria-1.2/#aria-rowcount) |
| A cell no editor opens on carries `aria-readonly="true"`. With no editable column among those shown, no cell carries it | [WAI-ARIA `aria-readonly`](https://www.w3.org/TR/wai-aria-1.2/#aria-readonly) |
| A group row shows its value, count, and aggregates in one cell (`aria-colspan` across all visible columns) | |
| The summary row is a fixed row below the body, with an aggregate function and value per column | |
| Arrow keys, Home and End, Ctrl+Home and End, PageUp and PageDown, roving tabindex, stop at edges. Header cells are cells of row 1 | [APG grid keyboard interaction](https://www.w3.org/WAI/ARIA/apg/patterns/grid/) |
| A cell holding several widgets (filter cell) is entered with Enter or F2 and left with Escape | [APG grid, navigation inside a cell](https://www.w3.org/WAI/ARIA/apg/patterns/grid/) |
| Space or Enter collapses and expands on a tree column cell or a group row. Left and right arrows only move between cells | |
| Activating a header cycles asc, desc, none. Shift adds a sort key, and the header shows its priority number | |
| `aria-sort` is on every sorted header. With multi-sort, the priority goes in the header name (`ID, sort priority 2`), because `aria-sort` has no priority | [WAI-ARIA `aria-sort`](https://www.w3.org/TR/wai-aria-1.2/#aria-sort) |
| The filter row sits below the header, with an editor per column type (text operator, number and date range, value list checkboxes) | |
| A header drag reorders columns. Pinned columns move only within their own side | |

## Selection, clipboard, fill

```ts
const grid = createGrid(container, {
  source: store,                   // paste and fill write with one store.transact. Without it, read-only
  columns: [
    { id: 'qty', header: 'Qty', value: (r) => r.qty, type: 'number',
      set: (r, v) => ({ ...r, qty: v as number | null }),          // if present, a paste and fill target
      parse: (text) => (/^\d+$/.test(text) ? Number(text) : new Error('Integers only')),  // without it, the per-type default
      format: (v) => (v === null ? '' : `${v} ea`) },               // text used for display and copy
  ],
  rowSelection: true,              // rows can be selected. Default: on with `selection` or `onSelectionChange`, unless `cellSelection` is on. false turns it off
  checkboxSelection: true,         // start-pinned checkbox column (SELECT_COLUMN). Includes rowSelection
  cellSelection: true,             // ranges, Ctrl/Cmd multi-range, fill handle
  selection: controlled,           // if given, controlled. Actions are only reported through onSelectionChange and applied through setSelection
  onSelectionChange: ({ ids }) => {},  // ids as in the other views, with anchor and ranges
  onOpen: ({ id, record, part, event }) => panel(record),  // a double click and Ctrl/Cmd+Enter. part is always 'row'
  onMenu: ({ record, x, y, event }) => (event.preventDefault(), menu(record, x, y)), // a right click, a long press, and Shift+F10
  onPaste: ({ written, errors }) => {},  // errors: { row, col, text, message }[]
});
grid.getSelection();
grid.setSelection(s);              // a selection, or the ids of the rows to select. Drops unknown ids. Does not call onSelectionChange
grid.selectAll();                  // same selection as Ctrl/Cmd+A. Reported through onSelectionChange like the key (only reported when controlled). Does nothing without a selection mode
```

```ts
interface GridSelection {
  ids: Id[];                       // selected records. Row selection
  anchor: Id | null;               // anchor record of a Shift row range
  ranges: { rows: Id[]; cols: string[] }[];  // CellRange. The last one is the active range
  all?: undefined;                 // never set. The field that tells it from GridQuerySelection
}
interface GridQuerySelection {     // select all in range mode with selectAll: 'query'
  all: { query: ServerQuery; except: Id[] };  // the query to send the server, and the records the user took out
  anchor: Id | null;
  ranges: { rows: Id[]; cols: string[] }[];
  ids?: undefined;                 // never set. It is not a list of row ids
}
grid.setSelection(EMPTY_SELECTION); // empty selection { ids: [], anchor: null, ranges: [] }
```

- `getSelection()` and `onSelectionChange` give `GridSelection | GridQuerySelection`, told apart by `if (selection.all)`. A query selection has no `ids` at all, so code that reads row ids breaks at once instead of taking it for an empty or a partial selection.
- A query selection reaches the grid the same way through `setSelection` and through the `selection` it is made with. A grid without `selectAll: 'query'`, and a query whose filters, tree, search, or zone differ from the current window's, take it as an empty row selection. A query that only sorts differently answers with the same records, so it is taken and holds the query the grid sends now. The selection the grid is made with is weighed the same way once the window opens (range mode section).
- `selection` and `setSelection` also take a plain list of row ids, which leaves no cell range. A selection saved before 0.5 holds its row ids in `rows`, and it is read.
- `onPaste` receives a `PasteResult` (`written`, `errors`), and each `errors` entry is a `CellError` (`row`, `col`, `text`, `message`).
- Given `onOpen`, a double click and Ctrl/Cmd+Enter on a row cell each report `{ id, record, part, event }` once. `part` is always `'row'`. A header row, a group row, the summary row, and a row that has not arrived open nothing, and neither does a gesture inside a control the app drew in a cell, such as an input, a button, or a link.
- Calling `event.preventDefault()` in the handler stops what the grid itself does with that gesture (the cell editor a double click opens, and the branch Ctrl/Cmd+Enter folds on the tree column). Without that call, or without `onOpen`, the grid does its own action. The `SelectionChange` and `OpenInfo` types live in [`flowact/dom`](https://github.com/flowaction/flowact/blob/main/packages/dom/README.md) and are the same across the views.
- Given `onMenu`, a right click, a long press lifted in place, and Shift+F10 or the menu key on a row cell each report `{ id, record, part, x, y, event }` once, with `part` `'row'` and `x` and `y` in client pixels, so the app draws a menu of its own there. `event.preventDefault()` keeps the browser's menu shut. The places that open nothing report nothing here either, except a button or a link in a cell, which is part of its record. The rules are in the [shared part](https://github.com/flowaction/flowact/blob/main/packages/dom/README.md#a-menu-the-app-draws).
- A range is stored as the product of record ids and column ids, not screen positions. `rows[0]` and `cols[0]` are the anchor cell, and the last entries are the opposite corner. It points to the same cells after sort, filter, and column moves, and when it appears split, only the visible parts are drawn.
- When rows or columns disappear. Deleted records and columns removed by `setColumns` are cut from ranges and `ids`, and reported through `onSelectionChange`. A range left with no rows or no columns is removed. If the anchor record is deleted, `anchor` becomes null. Records hidden by a filter or collapsed, and hidden columns, are kept, so they reappear when the filter is cleared. Copy and drawing use only visible cells.
- Drawing uses `aria-selected`, the background, and the outer border of mounted cells. There is no separate overlay layer; only virtualized cells are drawn, so off-screen parts have no DOM, and a range over pinned columns needs no special handling.
- Rows whose source `selectable(id)` is false (for example, the input row) are excluded from row selection. Click, Space, Shift range, Ctrl/Cmd+A, the header checkbox, and `setSelection` all leave them out. They also do not count in the selection count announcement or the header checkbox total.
- `aria-multiselectable="true"`. Row selection uses the row's `aria-selected`, ranges use the gridcell's `aria-selected`. Selection size, copy, and paste results are announced through a `role="status"` live region next to the grid.

| Action | Pointer | Keyboard |
|---|---|---|
| Row selection | Without `cellSelection`, a row click selects only that row, Ctrl/Cmd+click toggles, Shift+click selects a range in display order from the anchor row. Checkbox click toggles, Shift+checkbox adds a range | Space toggles, Shift+Space selects a range from the anchor row. Without `cellSelection`, Shift+Up/Down also selects a range. On an expandable tree column cell, Space collapses |
| Select all | Header checkbox. Every record that passes the filter (collapsed rows included). Indeterminate when only some are selected or a filter hides selected rows, and a click then selects all. A click when checked clears everything, including selected rows the filter hides (same as range mode) | Enter or Space on the header checkbox cell |
| Range | Drag. Auto-scroll within 32px of the edge or beyond it. Shift+click extends the active range. Ctrl/Cmd+click adds a range | Shift+arrow moves the opposite corner. An arrow without Shift clears the range |
| Copy | | Ctrl/Cmd+C. The range, else the selected rows (all visible columns), else the focused cell. TSV and an HTML table, values through `format`. A number column without one copies the number with the decimal sign of the grid's `locale` and no groups (`1234,5` in `de-DE`) |
| Cut | | Ctrl/Cmd+X, with `clipboard: { cut: true }`. Copies and then clears the cells as one undo step |
| Paste | | Ctrl/Cmd+V. Writes the TSV in display order from the top left of the active range (else the focused cell). Reaches off-screen rows. If the range is an integer multiple of the block, fills by repetition |
| Fill | Drag the handle at the bottom right corner of the active range down or right | Alt+Enter enters fill mode. Shift+Down/Right arrow extends the target and Shift+Up/Left shrinks it. Enter fills like a handle drag, Escape cancels |

- Fill mode starts from the source a handle drag would fill (the active range when it is one rectangle, else the focused cell when there is no range). If the source has no `transact` or there is no source, Alt+Enter does nothing. The target goes in one direction, rows below or columns to the right, as with a handle drag. Shift+Down extends to the next record row (skipping group rows), Shift+Right to the next data column, and a key on the other axis starts a new target on that axis. Each step draws the source and target as the selection (without announcing) and scrolls the target corner into view. Enter writes through the same function as a handle drag, so the saved values, the single transaction (one undo), the resulting selection (source and target), and the messages are the same. Enter with no target, Escape, any other key, a pointer press on the body, focus leaving the grid, a re-derive that moves source rows, a column state change, and `setSelection` end the mode without writing. Except for `setSelection`, these restore the previous selection and announce the cancel. Any other key then does its usual action (arrow keys move focus and clear the range).
- Fill mode live region messages. Start is `messages.fillMode(rows, cols, rtl)` (default `Fill mode from 2 rows by 1 column. Shift with ArrowDown or ArrowRight extends the fill, Shift with ArrowUp or ArrowLeft shrinks it, Enter fills, Escape cancels.`), each step is `messages.fillTarget(count, down, rtl)` (`Fill 3 rows down`, `Fill 2 columns right`, `Fill 2 columns left` in RTL, `Nothing to fill` with no target), save is `messages.filled(cells)` (`Filled 6 cells`, same as a handle drag), and cancel is `messages.fillCancelled` (`Fill cancelled`).
- Copying several ranges follows Excel's multiple selection rule. They are copied as one block, with the gaps removed, only when every combination of the merged rows and merged columns is selected (ranges side by side in the same rows, or stacked in the same columns). Otherwise nothing is copied and the live region announces it.
- Paste skips columns without `set` (for example, ID). Text becomes a value the same way editor text does (the editing section, "Text into a value"; hexadecimal such as `0x10` is rejected). Rejected cells keep their value and are reported in `onPaste`'s `errors`. The write is one transaction, so one Store undo reverts it all.
- A commit, paste or fill of the value a cell already holds writes nothing: `set` is not called, and no undo step or save follows. A paste still counts the cell in `written`.
- With two or more cells shown now, Delete and Backspace clear them to an empty value. They are the cells a copy takes (several ranges must line up into one block, by the Excel rule). A record a filter hides, a row in a collapsed branch, and a hidden column stay in the range but are neither cleared nor counted. The path is the one a paste of empty values takes, so the column's `parse` and `validate` run, and it is one transaction, so one undo puts it back. A cell of a column with no `set`, and a cell of a record whose source `editable` is false, is left alone and counted in neither number; a cell of a column that cannot read an empty value (`parse('')` gives an Error) is refused, as that paste is. `messages.cleared(cells, rejected)` is announced at the end (`Cleared 1 cell, 1 rejected: ...`). With one cell shown, or ranges that do not line up, an empty editor opens.
- A limit. In range mode a cell of a row that has not arrived has no record, so it is neither cleared nor counted. What is cleared is what the user sees, but it can be fewer cells than the range holds.
- Every value a paste or a fill (handle, fill mode, Ctrl/Cmd+D and +R) is about to write goes through the column's `validate`. A value the editor would refuse goes in by no path. A refused cell keeps its value, and a paste reports it in `onPaste`'s `errors` (the same `CellError` as a parse refusal, with `text` the pasted text) and a fill in `messages.filled(cells, rejected)`. Both live region texts read the first reason with the count (`Pasted 1 cell, 1 rejected: ...`, `Filled 0 cells, 1 rejected: ...`).
- Where a column's `validate` returns a promise, the gesture waits for every answer and then writes the cells that passed in one go. It announces `messages.checking` while it waits and writes nothing until then, and the write is still one transaction (one undo). An answer of `null` or of nothing (`undefined`) passes and a text rejects, as a synchronous check does.
- What happened while it waited stands. A cell another paste or fill has since started writing belongs to that newer gesture, so this one passes over it in silence (the newer one reports it) and writes the rest as it would have. A cell whose value changed, or whose record went, keeps what it has and joins the rejected cells with `messages.changedWhileChecking(header, value)`; another field of the same record changing is no obstacle. An answer that arrives after `destroy()` writes and announces nothing.
- A selection the user has moved on from is left alone: the pasted or filled range is selected only where the selection is still the one the gesture left.
- Fill continues a least-squares line, like Excel, when there are two or more numbers (1, 2 → 3, 4), and continues dates the same way when there are two or more `YYYY-MM-DD` dates. A single value or any other value repeats in order. Trailing-number increment in text (item 1 → item 2) is not done.
- If `set` or the store throws during a paste or fill write, no cell is written (the Store applies a transaction only when the write runs to the end, so there is no undo entry either). The selection stays, and the live region announces `messages.writeFailed(error)`, as in cell editing. Paste still calls `onPaste` in this case, with `written: 0` and the parse errors. The write error itself is not put in `onPaste`, because the app's `set` or store threw it.
- When the block to paste is longer than the data rows, only the rows that fit are written, and the live region announces the number of leftover rows and columns. A whole Excel column (1,000,000 rows) is handled as one transaction.
- `clipboard: { headers: true, cut: true }` adds the column headers as the first row of every copy, and turns on Ctrl/Cmd+X. `grid.copy({ headers, cut })` does the same from a button or a menu of the app's own, which a user on a touch screen needs. It resolves to false when there was nothing to copy or the browser refused the clipboard.

  ```ts
  const grid = createGrid(container, { source: store, columns, cellSelection: true, clipboard: { cut: true } });
  copyButton.onclick = () => grid.copy({ headers: true });
  ```

- A cut takes the cells a copy takes and clears those that Delete would clear, by the same rules: a cell that takes no edit is copied and keeps its value, and a cell whose column refuses an empty value is counted as rejected (`messages.cut`). The clearing is one transaction, so one undo gives every cell back. Nothing is cleared when nothing was copied. A paste does not know which row of a copy holds headers, so copy without them to paste into a grid.
- Copy and paste use `clipboardData` of the native `copy` and `paste` events. There is no permission prompt, and Ctrl/Cmd+C and V and the browser menu take the same path. Inside a filter input, the browser default applies.

## Chart link

```ts
import { createChart } from 'flowact/chart';
import { createGrid, selectedSeries } from 'flowact/grid';

const options = { source: store, columns, cellSelection: true }; // columns has the time field column 'created' and 'number' columns
const chart = createChart(chartElement, { data: { kind: 'values', records: [], time: created, series: [] } }); // empty selection at first
const link = () => chart.setData({ kind: 'values', ...selectedSeries(grid, options, 'created') });
const grid = createGrid(gridElement, { ...options, onSelectionChange: link, onRowsChange: link, onColumnStateChange: link });
```

`selectedSeries(grid, { source, columns }, time)` returns the cells of the range selection as series over time (`SelectedSeries`: `records`, `time`, `series`). `kind: 'values'` data in `flowact/chart` accepts it as is. It is a separate export that uses only public reads (`getRows`, `getSelection`, `getColumnState`), so a bundle that uses only `createGrid` does not include it.

- x. The `time` column id. For a `time` field column it reads that field; for a `type: 'date'` column it reads the ISO date text. It need not be in the selection. Any other column is a RangeError.
- Series. One per visible `'number'` column (including `duration` columns, in minutes) that has selected cells, in display column order. The name is `header`. Text, set, and date columns are not series.
- Points. One per selected cell of that column that holds a number. Empty cells and non-number values are null, so the chart drops them from that line only. Multiple ranges are merged.
- Visible cells only, as with copy. Rows hidden by a filter or collapsed, and hidden columns, are left out but stay in the range, so they come back when the filter is cleared. A column whose selected cells are all hidden by a filter stays as a series with no points, so later series keep their chart color slots. Sorting does not change a range's records, so the points stay the same (x is the time). A range selected after sorting follows the sorted display order.
- When to call it again. Selection on `onSelectionChange`, sort, filter, and data on `onRowsChange`, column hiding on `onColumnStateChange`. All three fire after the grid state changes. With a controlled selection, call it after `setSelection`. Selections in pivot and range mode are not handled (pivot has no selection).
- Wrappers. No new prop or hook. Connect through each wrapper's Grid events and engine (React `ref`, Vue `engine`, Angular `engine` from `@ViewChild`, Svelte `engine()`) and the Chart `data` prop.

### Pivot results to a chart

```ts
import { createChart } from 'flowact/chart';
import { createGrid, gridPivot } from 'flowact/grid';

const pivot = { rows: [{ column: 'due', unit: 'month' }], columns: ['status'], values: [{ column: 'cost', fn: 'sum' }] };
const chart = createChart(chartElement, { data: { kind: 'values', records: [], time: { read: () => null }, series: [] } });
const link = () => chart.setData({ kind: 'values', ...grid.getPivotSeries() });
const grid = createGrid(gridElement, { source: store, columns, pivot, pivotEngine: gridPivot, onRowsChange: link });
link(); // right after creation. onRowsChange is not called on creation
```

`getPivotSeries()` returns the currently visible pivot as values over time (`PivotSeries`: `records`, `time`, `series`). `kind: 'values'` data in `flowact/chart` accepts it as is. The values are the cells the Grid drew, so the pivot totals and the chart values match.

- Time axis. If the outermost level of the row axis is a date level, the row axis; otherwise, if the outermost level of the column axis is a date level, the column axis. One point (`PivotPoint`) per date cell line of that level (path length 1). x is the cell start, a date-only value. If a `ranges` cell start is not midnight, the value has a time, so the time shows in the chart text. Cells are in result order, and a `ranges` level is in the order of the given ranges, so they may not be in time order. The chart re-sorts them by time. If neither axis qualifies, there are no points or lines.
- Lines. One per member line of the outermost level of the other axis, followed by one total line. Each one times the number of `values` (one `count` when there are no values). The name is the member text or `messages.total` followed by the value header (`Open Cost sum`, `Total Cost sum`). It matches the text of the Grid band and header. min and max of a date column have no line, because the number is a time.
- Point values. The aggregate value of the cell where a time slot line meets a series line. Empty cells follow the Grid rule: sum and count 0, min, max, and avg null (the chart drops them from that line only). When the row axis is time, the row total column is the total line; when the column axis is time, the total row is.
- What is left out. Out-of-range, empty date, and unreadable date lines have no time, so they are not points. So the sum of the total line's points plus these lines' totals is the grand total. The grand total cell itself is not a point. Levels below the outer level (for example, assignee under month) enter as subtotal line values and do not become separate lines.
- Collapse and sort. Collapse only hides rows and leaves cell values unchanged, so the points stay the same. Sort only changes the order of sibling lines, and the chart is in time order, so it stays the same.
- Server pivot. A `loadComputed` result is also read as the Grid drew it, without recalculation.
- When empty. No pivot, a refusal (`'partial-data'`, `'too-large'`), waiting for the first server answer, or a server error yields no points or lines. While asking again, the values of the previous table.
- When to call it again. Filter, data, sort, collapse, and arrival of a server answer fire `onRowsChange`. A new `pivot` rebuilds the grid, so call it after the rebuild (wrappers: React `ref`, Vue `engine` watch, Angular after `ApplicationRef.tick()` following the input change, Svelte after `flushSync()`).

## The sum of the selected cells

```ts
const grid = createGrid(container, {
  source: store,
  columns,
  cellSelection: true,
  selectionSummary: true,                            // a line under the rows
  onSelectionSummaryChange: (s) => {                 // for a place of the app's own, with or without the line
    footer.textContent = s?.numbers ? `${s.sum} in ${s.numbers} cells` : '';
  },
});
grid.getSelectionSummary();                          // { cells, numbers, sum, average, min, max } or null
```

- Only numbers are added up. Text, dates, checkboxes, and empty cells count in `cells` and in nothing else, and the line says so: `Count 3 of 4 cells · Sum 12 · …`. Without one number it says `4 cells, no numbers`, and `average`, `min`, and `max` are null.
- The cells are those of every range that are shown now, each of them once. A row a filter hides and a hidden column are left out, as in a copy. Selected rows are no cells, so without `cellSelection` there is no summary.
- Numbers of one column are written as its cells are, by its `format` or the grid's `locale`. Numbers of several columns are written plain, or in the `locale`, with two decimals at most. `messages.selectionSummary` replaces the whole text.
- The line takes 32 px from the height of the grid and is a `role="status"`, so a screen reader reads it after the size of the selection. With `autoHeight` it stands under the last row. It is worked out again when the selection, the data, or a filter changes, once a frame at most.

## Cell editing

```ts
const grid = createGrid(container, {
  source: store,                   // editing needs transact. With undo and redo, Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y call them
  columns: [
    { id: 'qty', header: 'Qty', value: (r) => r.qty, type: 'number', set: (r, v) => ({ ...r, qty: v as number | null }),
      validate: (v) => (typeof v === 'number' && v >= 0 ? null : '0 or more') },          // error message or null
    { id: 'code', header: 'Code', value: (r) => r.code, set: (r, v) => ({ ...r, code: String(v) }),
      validate: (v) => api.check(v) },                                                  // a Promise gives a checking state
    { id: 'region', header: 'Region', value: (r) => r.region, type: 'set', options: ['North', 'South'], set },  // select
    { id: 'done', header: 'Done', value: (r) => r.done, editor: 'checkbox', set },
    { id: 'notes', header: 'Notes', value: (r) => r.notes, editor: 'multiline', set },
    { id: 'color', header: 'Color', value: (r) => r.color, editor: 'color', set },       // editor registered by the app
  ],
  editors: { color: (ctx) => myColorEditor(ctx) },  // adds to EDITORS or replaces the same name
});
```

`editable: (record) => boolean` on a column locks single cells: where it gives false no editor opens, and paste, fill, and clearing pass the cell by. `source.editable(id)` does the same for a whole record. A locked cell has `aria-readonly`.

```ts
{ id: 'price', header: 'Price', value: (r) => r.price, set, editable: (r) => !r.invoiced }
```

```ts
interface CellEditor {
  el: HTMLElement;                                   // element placed in the cell
  read(): Scalar | undefined;                        // read on commit. undefined is a partially entered value. Throwing refuses
  ownsKey?(e: KeyboardEvent): boolean;               // if true, that key does not commit or cancel (Shift+Enter in multiline)
  ownsFocus?(el: Element): boolean;                  // true when el is outside the editor but part of it: focus there keeps the edit open
  focus?(): void;                                    // default el.focus(). A control drawn later takes focus then
  aria?(attributes: Record<string, string>): void;   // if present, the name and invalid, busy, describedby go here instead of el
  destroy?(): void;                                  // once when editing ends (commit, cancel, cell gone, grid destroy)
}
type EditorFactory<R> = (ctx: EditorContext<R>) => CellEditor;  // EditorContext: { doc, column, record, value, typed: string | null, changed(), time, numbers }
// numbers: { write(value), read(text) }. A number as the column's editor writes it and reads it back: a number, null for empty text, or an Error that says why not
// time: TimeEditing { zone, calendar, messages, floating, recordZone, duration }. Values the time editor receives from the grid and the field
```

- While an edit is open, focus that lands inside the editor box, that `ownsFocus(el)` answers true for, or that lands inside an element a control of the editor names with `aria-controls` or `aria-owns` keeps the edit open. Names are followed again from there, so a list inside a list counts too. A list, popover, or date picker a kit draws under the `body` works as a cell editor, and only a kit that links nothing through ARIA needs `ownsFocus`. Focus anywhere else writes the draft.
- When a list closes and focus falls to the `body`, the edit does not end: a frame later it takes the focus back. So one click on an empty spot closes the list only, and the second click writes. Keys in a list under the `body` never reach the grid, so Enter and Escape are the list's, and the Enter and Escape after it closes commit and cancel. To leave the Enter on the button that opens the list to the kit, use `ownsKey: (e) => e.defaultPrevented`.
- For a grid in a shadow root, the root is found when the edit opens and focus is heard on both that root and the document: a move inside the tree never reaches the document, and from outside it reads as the host. An id is a name inside one tree only, so a list drawn outside that root cannot be linked with `aria-controls` and answers through `ownsFocus`.
- The editor box carries `tabindex="-1"`. WebKit gives a clicked button no focus and focuses the focusable box around it instead, so without this a click on a button inside the editor would close the edit.
- A framework editor draws its control later, so `el` is an empty host. It takes focus through `focus` after the control exists, and applies the attributes it receives through `aria` to its own control. Role and ARIA are not copied to the host, so a screen reader reads the name once.
- A cell is editable when its column has `set` and the source has `transact`. Rows whose source `editable(id)` is false (for example, a loading row) open no editor, are not cleared by Delete or Backspace, and paste and fill do not write them (they do not count in the written cell count). This is the only per-record edit lock: what `readOnly` does in the other views, the source does in the Grid ([`flowact/dom`](https://github.com/flowaction/flowact/blob/main/packages/dom/README.md#locking-edits)). To make a whole column read-only, give that column no `set`. The editor is the column's `editor` name, else the per-type default (text, number, date, and select for set). A `time` column uses `date` or `datetime`, a `duration` column uses `duration`.
- One cell is edited at a time, or one row with [`rowEditing`](#edit-a-whole-row).
- If the draft is text, it goes through "Text into a value" below. Otherwise (checkbox, select choice) it is used as is. Then `validate`. On error, the editor stays open with `aria-invalid="true"`, the message linked through `aria-describedby` and announced through the live region. Typing again removes the message, and the next commit validates again.
- Text into a value. Editor text and pasted text take the same path. The column's `parse` is the whole of it where there is one. Without it, a column with `options` matches the labels of those values first (the column's `format`, else the value as it is) and then the text of the values themselves. Matching nothing, empty text clears the cell (null) as it does for every other type, and anything else is rejected with `messages.notOption`. Empty text is the choice whose label is empty where the list holds one. Without `options`, the per-type default: number accepts a decimal with only a sign, digits, one decimal sign, and an exponent, date a `YYYY-MM-DD` that is a real date, empty text is null, and anything else is the text itself.
- Numbers are read by the grid's `locale`, typed, pasted, and in the number filters: `1.234` is 1234 in `de-DE` and 1.234 in `en-US`. Groups (also spaces, no-break spaces, and apostrophes), a hyphen or a minus sign, and brackets for a negative amount (`(1,234.50)`) are read. What the locale does not write that way is refused and not guessed at: `1.5` in `de-DE`, `1,5` in `en-US`. So are more digits than a number holds. Without a `locale`, `hourCycle`, or `calendarSystem` the grid shows plain numbers and reads them plainly first, `1234.5`, then as the runtime locale writes them.
- Units. A currency sign, a percent sign, or a word is read only where the column's own `format` writes it: `€2,001.00` in a column that shows euros, `12%` in one that shows percents (0.12). Another unit is refused, and a currency sign is taken in a column that shows none. A number with no unit is the value itself, so `12` in a percent column is 1200%.
- Dates. Besides an ISO date, a date column reads the numeric date of the locale (`12/25/2026` in `en-US`, with or without a leading 0 on the month and the day), in Latin digits and the Gregorian calendar only.
- A cell copied in a grid and pasted in the same page comes back as the same value, with the digits its `format` leaves out.
- A default date editor does not save a year below 100 that was typed (`2/15/27` in most browsers' date inputs), as the century would be a guess. The editor stays open with `messages.incomplete`.
- The grid calls the editor's `read()` only on commit. `undefined` (a partially entered value, like a half-filled date) is not written as empty; it produces an error state with `messages.incomplete`. An app editor that uses a native input directly returns `undefined` when `validity.badInput` is set.
- If `read()` throws, that draft is refused. The thrown error's `message` produces the error state, linked through `aria-describedby` and announced through the live region like other errors. This is the same promise as `read()` in the Scheduler and Kanban editors. The default `duration` editor uses this path to report the refusal reason from `flowact/time-editor` (`invalidElapsed` for `1d` in clock time), and hides the description text below the editor meanwhile, so the reason shows once.
- An Enter that ends IME composition does not commit. Safari sends a keydown after `compositionend` with `isComposing` false and only `keyCode` 229, so both are checked.
- A commit is one transaction, so one undo reverts it. If `set` or the store throws, the editor stays in the `error` state. The message is `messages.writeFailed(error)`, and the default is the thrown error's `message`. An app whose store throws errors not meant for display (for example, an engine's developer message) replaces this entry. The same applies to a write refused by `flowact/scheduling` `refuseOverlap` (store-wide overlap refusal). The editor stays open with the input kept, and the message is the developer-facing English message of `OverlapRefusal`, so an app that turns on that hook replaces `OverlapRefusal` (`resource`, `start`, `end`) with its own message in `writeFailed`.
- If a time field write throws `AmbiguousTimeError` from `flowact/time` (writing the second occurrence of a time that occurs twice in the original zone as wall-clock notation), cell editing, paste, and fill all show `timeEditorMessages.ambiguousTime(zone)` (time editor default `This time occurs twice in America/New_York and this field can save only the earlier one`) in the same place instead of `writeFailed`. Nothing is written.
- The editor is attached to the record id and column id. Its cell stays mounted like the focused row and column, so the same editor keeps the draft and focus when it scrolls off screen or when sorting moves the row.
- When another source changes the same record, the draft wins. The commit writes only this column onto the record as it is then (changes to other columns are kept). When the value of the cell being edited changes, the live region announces it. When the record is deleted or the cell disappears through filter, collapse, or column hiding, the edit is discarded and announced.

| Action | Keyboard | Pointer |
|---|---|---|
| Start | Enter, F2 (keeps the value, caret at end). A character key replaces the value with that character, and in a date cell a digit goes into the first section of the date. Firefox gives no such key to its date input, so a digit opens nothing there; use Enter or F2, or `segmentedInput`. Space opens a number cell and keeps its value. With a range selected, the cell the range was started from is edited. Backspace or Delete starts from an empty value (with two or more cells in a range they are cleared instead). On an expandable tree column cell, Enter collapses | Double-click |
| End | Escape cancels. Enter commits and moves down, Shift+Enter up, Tab right, Shift+Tab left | Clicking another cell commits and moves to that cell. Focus leaving to the header, filter, or outside the grid also commits |
| Checkbox | Space toggles and writes directly without an editor. After Enter or F2 opens the editor, Space toggles the draft | Double-click |
| Multiline | Shift+Enter inserts a line break | |
| Select | Starting with a character key picks the first choice that starts with that character. Once open, native select type-ahead | |
| Undo, redo | Outside the editor, Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl/Cmd+Y. Inside the editor, the input's undo | |
| Fill | Ctrl/Cmd+D copies the top row of the range down, Ctrl/Cmd+R copies the leftmost column right. With only one row (column) selected, it takes from the row above (column to the left) | |
| Select all | Ctrl/Cmd+A (same as `selectAll()`). With `cellSelection`, a range of all visible records and all data columns, else all rows that pass the filter | |
| Remove a cell from a range | | Ctrl/Cmd+click a selected cell. The range splits into the part without that record and the rest of that record's columns |

- If focus moves away while an invalid value remains, the editor stays with the error, and clicking another cell or starting an edit returns focus to that editor.
- During async validation, `aria-busy="true"` and a "Checking…" message. Typing during validation drops that validation. Clicks during validation are ignored.

- The default `date` editor is the browser's `input type=date` (unless `segmentedInput` is given), and the default select editor is a native `select`, so both keep the browser's keyboard behavior.

## Edit a whole row

```ts
const grid = createGrid(container, {
  source: store,
  columns: [
    { id: 'name', header: 'Name', value: (r) => r.name, set: (r, v) => ({ ...r, name: String(v) }) },
    { id: 'start', header: 'Start', value: (r) => r.start, type: 'date', set: (r, v) => ({ ...r, start: v }) },
    { id: 'end', header: 'End', value: (r) => r.end, type: 'date', set: (r, v) => ({ ...r, end: v }),
      validate: (v, r) => (String(v) >= r.start ? null : 'Ends before it starts') },   // r has the start typed beside it
  ],
  rowEditing: true,
});
grid.editRow('t12', 'end');        // opens the row by id, with the focus in a column. False when nothing opens
```

With `rowEditing`, what opens the editor of a cell (Enter, F2, a typed character, Backspace, a double click, a second tap) opens the editors of every cell of the row that takes an edit. `editRow` opens a row with or without the option, for a button of the app's own.

| Action | Keyboard | Pointer and touch |
|---|---|---|
| Next, previous editor | Tab, Shift+Tab. They go around the row | Press the editor |
| Save | Enter | The button with the check mark under the editor, or a press outside the row. Focus leaving for elsewhere saves too |
| Cancel | Escape | The button with the cross |

- A save writes the cells the user changed as one transaction, so one undo gives them all back.
- Once a cell has changed, every open cell is checked. Its `validate` gets the record with the other changes of the row in it, so a start and an end can move together, and a start that passes the end is refused on the end. One refused cell writes nothing: the row stays open, the focus goes to the first refused cell, its message stands under it, and the live region names each refused cell (`messages.rowInvalid`). A check that answers later holds the save until it answers.
- A cell with no `set`, a cell its column's `editable` refuses, and a record whose source `editable` is false have no editor. Enter on such a cell opens the others of its row.
- The editor of a column left out by [`priority`](#columns-on-a-narrow-screen) opens in the detail of the row, which opens for it. Pinned columns and cells scrolled out of view keep their editors.
- When another source changes the same record, a cell the user has changed keeps the draft, the live region says so, and the save replaces the value. A cell the user has left alone shows the new value and is not written. When one cell stops taking an edit, since its `editable` refuses it now or a [wider cell](#a-cell-over-several-columns) covers it, its editor closes, a draft in it is given up and announced, and the other editors stay. When the record, one of the columns, or the last editor goes, the edit is discarded and announced.
- Space on a checkbox cell still toggles that cell alone, and Space inside the row toggles its draft.
- A screen reader hears the name of the row, the number of cells, and the keys when the row opens, and the number of saved cells when it closes. Each editor has the name of its column.
