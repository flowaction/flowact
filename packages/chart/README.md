# flowact/chart

A chart that draws project time data on a time axis. It draws SVG without a framework, and the React, Vue, Angular, and Svelte wrappers wrap the same engine. The scope is in the Current scope section below. There is no value editing.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/chart`.

| ocean light | sunset dark |
| --- | --- |
| ![Stacked area, ocean light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/stacked-area-ocean-light.png) | ![Bars, sunset dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/bars-sunset-dark.png) |

| pastel light | nocturne dark |
| --- | --- |
| ![Donut, pastel light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/donut-pastel-light.png) | ![Bars, lines and candlesticks, nocturne dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/bars-lines-and-candlesticks-nocturne-dark.png) |

More samples and presets are in the [Chart gallery](https://github.com/flowaction/flowact/blob/main/docs/gallery.md#chart).

## First example

One bar per month. The page holds `<div id="app"></div>`.

```ts
import { bar, createPlot } from 'flowact/chart';

createPlot(document.querySelector<HTMLElement>('#app')!, {
  dataset: [{ month: 'Jan', orders: 120 }, { month: 'Feb', orders: 164 }, { month: 'Mar', orders: 143 }],
  x: [{ field: 'month' }],
  y: [{ label: 'Orders' }],
  series: [bar({ value: 'orders', label: 'Orders' })],
  label: 'Orders per month',
});
```

## Usage

```ts
import { createChart } from 'flowact/chart';
import { recordChanges } from 'flowact/data';
import { epochMs, isoDate, keyField, readBound } from 'flowact/time';

// Changes collected by the recorder, at their instant. `kind: 'records'` draws the time axis they span and no marks;
// `changes`, `values`, `durations`, and `bucket` draw the data
const recorder = recordChanges(store, { fields: { status: (t) => t.status } });
const chart = createChart(container, {
  data: { kind: 'records', records: recorder.changes, time: keyField('at', epochMs) },
  zone: 'America/New_York',
  label: 'Status changes',
});
recorder.subscribe(() => chart.setData({ kind: 'records', records: recorder.changes, time: keyField('at', epochMs) }));

// From a date-only field of the record
createChart(container, { data: { kind: 'records', records: tasks, time: keyField('due', isoDate) }, locale: 'ko-KR', calendarSystem: 'persian' });
chart.destroy();

// Periods (start date, last day) as reference areas and range buttons. readBound turns the last day into 00:00 of the next day, a half-open end
const [start, end] = [keyField('start', isoDate), keyField('end', isoDate)];
const ranges = timeboxes.map((t) => ({ from: start.read(t, 'UTC')!.wall, to: readBound(end.read(t, 'UTC')!, true), label: t.name }));
createChart(container, { data: { kind: 'records', records: tasks, time: keyField('due', isoDate) }, areas: ranges, rangeButtons: ranges });

// A change list as a stacked area. Record count per status value at the end of each week. Values are opaque; the consumer gives series, order, and names
createChart(container, {
  data: { kind: 'changes', changes: recorder.changes, field: 'status', unit: 'week', order: ['todo', 'doing', 'done'] },
  messages: { series: (key) => statusNames[key] },
});

// The same shape as lines. Remaining and done amounts at the end of each day in the period. The consumer gives the done test (series) and the amount (amount)
createChart(container, {
  data: { kind: 'changes', changes, field: 'closed', shape: 'line', range: sprint, amount: (id) => hours.get(id) ?? 0, series: (closed) => (closed === null ? 'remaining' : 'done') },
});

// The same change list as bars. Per week, the number of changes that entered the series in that week (done count). The consumer gives the done test (series)
createChart(container, {
  data: { kind: 'changes', changes, field: 'resolved', unit: 'week', shape: 'bar', series: (resolved) => (resolved === null ? null : 'resolved') },
});

// Histogram of the duration between two instants per record. Working minutes of the working calendar, in bins of 1 working day (480 minutes)
createChart(container, {
  data: { kind: 'durations', records: issues, start: fields.created, end: fields.resolved, bin: 480, measure: new WorkCalendar({ week }) },
});

// The same records as a calendar heatmap with one cell per day. Sum of estimated hours per due date. Without amount, the record count
createChart(container, {
  data: { kind: 'records', records: issues, time: fields.due, shape: 'calendar', amount: (issue) => (fields.estimate.read(issue) ?? 0) / 60 },
});

// Buckets computed by the server, drawn as bars as they are. The request uses the same zone, weekStart, and calendarSystem as the chart
const answer = await provider.loadComputed?.({
  kind: 'bucket', time: 'start', by: { unit: 'week', range, weekStart: 1 }, zone: 'America/New_York',
  aggregates: [{ key: 'minutes', field: 'duration', fn: 'sum' }], signal,
});
if (answer?.kind === 'bucket') createChart(container, { data: { ...answer, aggregate: 'minutes' }, zone: 'America/New_York', weekStart: 1 });

// Time axis zoom and pan (zoom slider, + and - keys) and brush. The dragged week buckets arrive as a half-open zone wall-clock range
createChart(container, {
  data: { kind: 'changes', changes, field: 'status', unit: 'week' },
  zoom: true,
  brush: true,
  onBrush: (range) => (selected = range), // null when cleared
});

// Per-record instant and per-series values as lines. One line per series, one point per record. For a Grid selection, flowact/grid selectedSeries gives this shape
const link = () => chart.setData({ kind: 'values', ...selectedSeries(grid, gridOptions, 'created') });
createGrid(gridElement, { ...gridOptions, cellSelection: true, onSelectionChange: link, onRowsChange: link, onColumnStateChange: link });
```

Cumulative flow (counts per status from a service history). Pass the change list as `changes` data with the status id as `series`, the board column order as `order`, and the status names as `messages.series`. When the history has no creation event, add one change without `before` (the first status) at the instant each record was created. A record without any history then reads as if it had been in its current column since creation.

Grid selection. Pass the `selectedSeries` result to the chart `data` from the Grid's `onSelectionChange`, `onRowsChange`, and `onColumnStateChange`, as in the last example above. Selecting three `'number'` columns draws one line per column, with a point at the instant of each record.

Grid pivot. Pass `getPivotSeries()` of a Grid pivot as `values` data unchanged. It draws one line per pivot column and one grand total line, with a point per date cell. Point values are the cells the Grid drew, and server pivot results are not recomputed either. The rules are in the chart connection section of the [Grid README](https://github.com/flowaction/flowact/blob/main/packages/grid/README.md).

Calendar heatmap. Give the due date field as `time` and the estimate as `amount`. A record whose `amount` is 0 gives its day the value 0; a day without records has no value. A due date falls in the same cell in any zone, and an instant such as the creation time falls on its day in the chart `zone`.

Burndown and burnup (remaining and done amounts within a period). Give the period as `range` and read the records as changes of the close date field: a null without `before` at the creation instant, and the close date at the close instant. `series` maps null to the remaining series and any other value to the done series, and `amount` gives the estimate (0 when absent). The done line is the burnup. A reopened record whose close date was cleared reads as never closed unless the change list holds the reopen event.

Throughput and processing time. Throughput is a bar chart (`shape: 'bar'`) of the number of changes of the resolution date field that entered the `resolved` series per week. Processing time is the histogram (`kind: 'durations'`) of the duration from `start` to `end`. Give the creation instant as `start` for lead time, or the work start instant to measure from the start of work. With range buttons, throughput narrows to the cells of the pressed range, and processing time narrows to the records that ended within it.

| option | meaning | default |
|---|---|---|
| `data` | Data to draw (`ChartData`). `kind: 'records'` takes `records` and each record's instant `time` (`TimeField`, only `read` is called). With `shape: 'calendar'` it is a calendar heatmap with one cell per day (Calendar heatmap section below). `kind: 'changes'` draws a `flowact/data` `FieldChange` list as a stacked area, lines, or bars (Stacked area, Line, and Bar sections below). `kind: 'durations'` is a histogram of the duration between two instants per record (Histogram section below). `kind: 'values'` draws one line per series from `records`, the instant `time`, and the series list `series` (`label`, `value(record)`) (Value lines section below). `kind: 'bucket'` draws a `BucketResult` computed by a server or similar as is, one bar per bucket (Server buckets section below). To change it, `setData` redraws in the same element | required |
| `zone` | IANA zone of the wall clock the axis follows | runtime zone |
| `locale`, `hourCycle` | Locale of tick text and summary names, 12 or 24 hours | runtime, locale default |
| `calendarSystem` | `Intl` calendar id. Month and year tick cells and all text follow that calendar. Values stay Gregorian | `Intl` default calendar of `locale` (`persian` for `fa-IR`) |
| `weekStart` | Weekday of week ticks and of the first row of the calendar heatmap. 0 is Sunday | 1 |
| `label` | Chart name. The start of the summary name | `messages.chart` |
| `messages` | Table that replaces part or all of `DEFAULT_MESSAGES` | English |
| `now` | `() => WallTime`, the time of the today line on the `zone` wall clock. Read again each minute | The clock, in `zone` |
| `today` | `false` hides the today line | `true` |
| `areas` | Reference areas (`ChartRange` list). To change, `setAreas` | none |
| `rangeButtons` | Range buttons (`ChartRange` list). Pressing one sets the axis range to that range; pressing it again restores it. To change, `setRangeButtons` | none |
| `zoom` | Time axis zoom and pan. A zoom slider under the axis, `+` (`=`) and `-` on the focused figure, ctrl+wheel, a pinch, and two fingers over the plot, horizontal wheel pan (Zoom section below). Changing it recreates the chart | `false` |
| `brush` | Drag over the time axis to select whole buckets (`changes`) or whole lower-row tick cells (`records`) (Brush section below). Changing it recreates the chart | `false` |
| `onBrush` | Called with the selected range (`WallRange`, half-open [from, to) on the `zone` wall clock) on each selection, and with null when cleared. In Vue and Angular, the `brush` event | none |
| `onPress` | Called with `PressInfo<R>` (`{ index, row?, event }`) on a press on a point and on Enter on the keyboard cursor. In Vue and Angular, the `press` event (pressing section below) | none |
| `drill` | A `PlotDrill<R>` made by `plotDrill({ into, load })`: a press on a mark opens the level under it ([Drill down](#drill-down-plotdrill)) | none, and no drill down code in the bundle |
| `drilled` | `readonly DrillStep[]` (`{ id, label }`). The path to the level shown | `[]`, the first level |
| `onDrillChange` | `(path) => void`. Called when the reader opens a level or goes back; not by `setDrill`. In Vue the `drillChange` event, in Angular `[(drilled)]` | none |

## Design

### Data shape

`data` is one `ChartData<R>` value whose `kind` picks the shape. Zone, calendar, and week start are chart options, so tick cells and bucket cells share the same boundaries. Instants are read in the chart `zone` with `TimeField.read`.

| `kind` | input | drawing |
|---|---|---|
| `records` (`RecordData<R>`) | Records and one `time` each | The time axis, or with `shape: 'calendar'` a calendar heatmap |
| `changes` (`ChangeData`) | A `FieldChange` list | Stacked area, or with `shape` lines or bars |
| `values` (`ValueData<R>`) | Records, one `time` each, and one value per series | Value lines |
| `durations` (`DurationData<R>`) | Records and two instants each, `start` and `end` | Histogram |
| `bucket` (`BucketData`) | Buckets computed by a server or similar | Bars |

### Time axis

The axis is linear in the wall clock of `zone`. It uses `timeScale` and `cellsIn` of `flowact/timeline` as they are. It is the same model as Gantt and Timeline view, so x matches on the same screen.

| rule | content |
|---|---|
| instant | The `zone` wall-clock position that `time.read(record, zone)` gives |
| date-only | The position of 00:00 on that day. It does not move when the zone changes |
| empty value, unreadable value | Not drawn and not counted in the summary |
| axis range | Half-open range from 00:00 of the first value's day to 00:00 of the day after the last value. If the last value is date-only, that whole day is visible. With a pressed range button, that [from, to) |
| DST transition day | A 24-hour cell of the same width as other days. The cell of the missing hour on the spring transition day (America/New_York 2026-03-08 2 AM) is empty. The two instants of the repeated hour on the fall transition day (2026-11-01 1:30 EDT and 1:30 EST) share one x. Same rule as Timeline view |
| tick level | The finest level in the table below whose cells are at least as wide as the text. If every value is date-only, hour levels are skipped |
| tick order | Both rows in date order. DOM order is the same |
| tick text | The lower row is centered in the part of the cell inside the plot; the upper row sits at the left of that part. Text wider than that part (cells only partly visible at either end of the axis) is not drawn. Text width is measured after drawing |
| invalid option | An unknown `zone` or `calendarSystem` is a RangeError from `createChart` before it attaches anything |
| calendar | One calendar for both text and month and year cell boundaries. With `calendarSystem`, that id; otherwise the `Intl` default calendar of `locale` (or the runtime locale if absent). If that id is `gregory` or `iso8601`, `undefined` is passed to the timeline. Month and year cell starts are `flowact/data` `bucketStart` cells; day, week, and hour cells stay as they are. Text is `flowact/time` `dateText` |

| lower row cell | minimum cell width | upper row cell |
|---|---|---|
| 1, 2, 3, 6, 12 hours | 44px | day |
| day | 28px | month |
| week (from `weekStart`) | 60px | month |
| month | 44px | year |
| 1, 2, 5, 10, 20, 50 ... 100,000 years | 44px | none |

Year intervals keep the cell count near width / 44px even with one outlier value (such as an epoch 0 that slipped in). With `calendarSystem`, year cells use only a 1-year interval (an `flowact/timeline` constraint). If that calendar's year cells are narrower than 44px, no text is drawn.

### Reference lines, reference areas, range buttons

`ChartRange` is `from`, `to` (`WallTime` on the `zone` wall clock), and `label`. A range is half-open [from, to). If `from < to` does not hold or it falls outside years 1 to 9999, `createChart` and the setters throw RangeError (the years a bucket cell holds). `from` and `to` have the same shape as the `ranges` of `flowact/data` buckets and the `WallRange` of `DataProvider.period`, so a bucket range only needs a `label` added before it is passed.

| rule | content |
|---|---|
| today line | A vertical line drawn at the time `now` gives. Only when inside the axis range [from, to) |
| reference area | A fill from x(from) to x(to) with `label` at the top left. Only the part overlapping the axis is drawn, and it does not widen the axis. An area whose `to` is the axis start or whose `from` is the axis end does not overlap. Two adjacent areas share one boundary x. If `label` is wider than the fill, the text is not drawn |
| range button | An `aria-pressed` button inside a `role=group` (`messages.ranges`) above the plot. Pressing it sets the axis range to [from, to) (the axis is drawn even without values) and picks the tick level again for that width. If there is no value with a time of day (date-only values or no values), hour-unit ticks are not picked, so a range shorter than a day shows a single day tick. Pressing it again returns to the day range of the values. The pressed state survives `setData`, and after `setRangeButtons` it stays if a button with the same `from`, `to`, and `label` remains |
| DST | Boundaries are wall-clock positions, so they do not turn into one instant. A record instant is inside when its `zone` wall clock falls in [from, to). At a boundary inside the repeated hour of the fall transition, the two instants (1:30 EDT, 1:30 EST) share one x, so they fall on the same side. A boundary inside the missing hour of the spring transition has no instant |
| date-only period | For a period whose end is its last day (inclusive), `readBound(end, true)` gives 00:00 of the next day as `to` |

Changing `areas` and `rangeButtons` through their setters keeps the pressed button; recreating the chart releases it. If the list has the same content, the setter does nothing. `today` has no setter, so changing it recreates the chart.

### Stacked area (`kind: 'changes'`)

`ChangeData` is `changes` (a `FieldChange` list, ascending by `at`), the field key to count `field`, the bucket size `unit` (default `'day'`), the value series `series`, and the series order `order`. For each bucket, the chart counts per series the `field` value each record holds at the end of that bucket, and stacks them. Values are opaque; status sets, done tests, and names are not in core. Cumulative flow is a recipe on top of this.

| rule | content |
|---|---|
| bucket | A calendar cell of `unit`. Boundaries follow the `zone` wall clock, `weekStart`, and `calendarSystem` (the cells of `flowact/data` `deriveBuckets`, the same `bucketStart` as tick cells). The first and last cells are not cut. The cells cover from the first wall clock to the last wall clock of `field` changes, or the pressed range button's range if there is one. The axis is all the cells, or the pressed range if there is one |
| bucket count limit | If cells exceed 100,000 (`MAX_BUCKETS`), RangeError, from `createChart` before it attaches and from `setData` before it changes anything. A pressed range button or zoom range over 100,000 cells draws no cells and its name is `messages.empty` (limitation; redraws do not throw). Zoom into that range or give a larger `unit` |
| value at the bucket end | The value at the last ms of the cell (1ms before the end). Per record, the `after` of the last change before the end; if there is no change before the end, the `before` of the first change. A change at the end instant falls into the next cell, as in `deriveBuckets` (half-open cells). So the cells match the bars that count changes per cell from the same list |
| records not counted | If the first change has no `before`, the record did not exist before that change. After a change whose `after` is undefined, the record is deleted. A record with no changes in the list is not counted, so adding a change without `before` at the creation instant counts it from then (the recipe does that) |
| `series` | Maps a value to a series key (opaque string). With null, the record exists but is in no series. By default a string value is the series as is, and other values (null included) are in none. If no cell has a record in a series (including series given only in `order`), nothing is drawn and the name is `messages.empty` |
| `order` | Series order for stacking from top to bottom. Series not listed go below, in the order first met in the list (per change, `before` then `after`). Series are collected from the whole list before drawing, so pressing a range button keeps series and colors |
| color | Slots 1 to 8 in series order (`--fs-chart-series-1` to `8`). From the 9th series the slots repeat (limitation; reduce the series or change the variables). The default 8 colors are ordered so two neighbors stay distinct under color vision deficiency. The legend writes names so series are not told apart by color alone |
| shape | Per series, a flat band (step) over cell [from, to). The band sits right above that cell's tick text, so it reads as that cell's count |
| number axis | 0 is the axis line. The interval from 1, 2, 5, 10, 20 ... that reaches the largest stacked sum within 4 lines. `locale` number text at the right end. The top 24px is room for reference area text |
| DST | Changes are stacked in list order, and a cell ends at the first change whose wall clock is at or after its end. So a later change is never counted before an earlier one. The two changes in the repeated hour of the fall transition (1:30 EDT, 1:30 EST) have the same wall clock, so they fall in the same cell and the later instant's value stays. In tz data after 2011 no transition turns back past 00:00, so all changes in a cell have wall clocks before its end. In earlier 00:01 transitions (St. John's, Goose Bay, Moncton in Atlantic Canada), a change in the repeated time after a change in the minute after 00:00 falls into the next day |
| invalid data | A `unit` that is not a `BucketUnit`, a `unit` whose cell the calendar lacks (`quarter` in `hebrew`), and an `at` a cell cannot hold (not an instant, outside years 1 to 9999) are a RangeError, from `createChart` before it attaches and from `setData` before it changes anything. So redraws (size change, range button) never throw because of data. Unreadable values in `records` are dropped, but `at` is an `Instant` the adapter already read, so a wrong one is reported as an adapter error |

Series names come from `messages.series(key)`. The legend is a list above the plot, in stack order (from the top).

### Value lines (`kind: 'values'`)

Draws as is data where one instant and one value per series are already fixed per record (Grid selected cells, pivot totals, values from record history). There are no buckets, and the chart does not add or count values. So point values equal the received values.

| rule | content |
|---|---|
| point | Per series, one point per record whose `value(record)` is a finite number. x is `time.read(record, zone)`, y is that value |
| empty value | A record whose instant is empty or unreadable drops out of every line. If the value is null, text, boolean, NaN, or infinite, it drops out of that line only, and the line joins the points before and after. A record with no value in any line is not in the axis or the summary |
| order | Ascending by instant. Records with the same instant keep `records` order. Two points at the same x join with a vertical line |
| series | `series` order is the color slot order. A series with no visible point (a column with only empty cells selected, a series whose points are only outside the pressed range or zoom) drops out of the legend and keeps only an empty line, so the color slots of later series stay. The legend names only drawn lines. The table and keyboard columns are all series. In the Grid connection, `selectedSeries` keeps a column whose selected cells are all hidden by a filter as a series without points, so the color slots of later series stay too |
| axis | Same as the `records` shape. From 00:00 of the first value's day to 00:00 of the day after the last value. Range buttons, zoom, and brush are the same. Points outside the pressed range or zoom are not drawn or counted |
| number axis | From 0 to the largest value, with the same 1, 2, 5 intervals as the stacked area. If there are values below 0, cells go below 0 too at the interval of the larger side, so a grid line falls on 0. The smallest top is 1 |
| shape | A 2px line in the series slot color. If points are on average 8px or more apart, a circle of radius 3px per point. Denser than that, only the line (sampling keeps only the min and max points per px column) |
| name, keyboard, table | The summary name is `messages.summary` (value count, first and last instants). In the table and keyboard, one record is one row, and a cell without a value is `messages.noValue` |

### Sparkline column (`sparklineColumn`)

Draws each record's value trend (history values, bucket values) as a small line or bars inside a Grid cell. These exports do not use `createChart`.

```ts
import { historyPoints, sparklineColumn } from 'flowact/chart';

const points = historyPoints(changes, 'estimate');   // FieldChange[] -> SparkPoint[] per record id
const columns = [
  ...otherColumns,
  sparklineColumn<Task>({ id: 'trend', header: 'Estimate trend', points: (r) => points.get(r.id) ?? [] }),
];

// Anywhere, not only in a cell. A number array's x is the index
sparkline(el, [12, 15, 9, 22], { area: true });
sparkline(el, [3, -2, 5, -4], { shape: 'bar' });
```

| export | what it does |
|---|---|
| `SparkPoint` | `{ at, value }`. `at` is a finite number on one time axis (`Instant`, a bucket start, and the like); `value` is a finite number. The list is ascending by `at` (equal `at` allowed) |
| `historyPoints(changes, field)` | Passes once over a `FieldChange` list and returns a point list per record id (`Map<Id, SparkPoint[]>`). One point at `at` for each change of `field` whose `after` is a finite number, in list order. Changes to null, to another type, or to a deleted record have no point. The `before` of the first change is not a point (the list does not say when it starts) |
| `sparkline(el, points, options?)` | Replaces the content of `el` with one SVG. One line and a circle on the last point. x runs from the first `at` to the last `at`; y has the largest value at the top and the smallest at the bottom. With only one instant or one value, the middle. 2px padding inside the box. If points exceed width x 2, the line rule of the Sampling section (min and max points per px column). If the computed CSS `direction` of `el` is `rtl`, time runs right to left (read on every draw because cells are reused) |
| `sparkline(el, values, options?)` | The same function taking a number array (`number[]`). Value `i` is the point `{ at: i, value }`, so x is the index; the rest (name, form, RTL, RangeError) is as with a point list. `points` of `sparklineColumn` takes `SparkPoint[]` only, so pass a number array there as `values.map((value, at) => ({ at, value }))` |
| `sparklineColumn(options)` | Builds a Grid column definition from `id`, `header`, and `points(record)`. `render` calls `sparkline`. `value` is the last point's value (null if none) and `type: 'number'`, so sorting, number filters, and copy use that value. The minimum width (`minWidth`) is `width` + 16px cell padding; no `width` is set, so the grid widens the column to fit its header |

Invalid points. If `at` or `value` is not a finite number, or `at` is less than the previous point's, `sparkline` throws RangeError. It does not skip them, because the value count and first and last values in the name would then differ from the received list. `historyPoints` holds only finite numbers and `loadChanges` results are ascending by `at`, so passing that result as is never throws. When appending history received later, that history must be later than the existing last point; otherwise sort by `at` after merging.

Options are `width` (default 96px), `height` (default 20px), `locale` (number text in the name), `messages` (reads only `trend` and `noValue`), `shape`, and `area`. The color is `--fs-chart-series-1`. `sparklineColumn` takes the same options and passes them to each cell.

| form | drawing |
|---|---|
| `shape: 'line'` (default) | The line above and a circle on the last point |
| `area: true` | Adds to the line form a polygon that fills under the line down to the height of the lowest value, in the same color at 20% opacity. The polygon's top edge is the line's points as drawn (sampling included). The bar form ignores it |
| `shape: 'bar'` | One bar per value. Bars sit in slots that split the box width equally by the value count, in list order (`at` only sets the order), each bar 80% of its slot. The value range widens to include 0 and each bar runs from 0 to its value (negative values below 0). All zero values give zero-height bars in the middle. When slots are narrower than 2px (value count x 2 > inner box width), like the bar rule of the Sampling section, one 1px bar per px column covers the range of that column's values and 0, and an all-zero column draws nothing. No circle |

Bars follow list order, not `at` spacing. History whose time spacing means something fits the line form; bucket values at equal spacing or index values fit the bar form.

The output scene `sparklineScene` (Output section) takes the same `shape` and `area` and draws the same form: the `sparkBars` bars for the bar form, and a 20% opacity fill under the line for area.

Accessibility. The SVG is `role=img` and its name is `messages.trend(value count, first value, last value, lowest value, highest value)` (`8 values, first 3, last 5, lowest 1, highest 8`), or `messages.noValue` without points. Numbers use `Intl.NumberFormat` of `locale`. The gridcell name is this text, so a screen reader reads it with the column header.

Virtualization. The Grid calls `render` on every draw of the on-screen rows, and a cell shows another record through row reuse, so `sparkline` rewrites the content every time.

Redrawing. A cell reads `points(record)` again only when the Grid redraws that row. So if the point list grows without a record change, the consumer has to tell the Grid to redraw.

- History received later (such as an async `loadChanges` response). After appending to the point list, call `grid.setColumns(columns)` with the same column definitions. The column ids are the same, so column state stays, and all visible rows are redrawn.
- History the recorder added from edits. If the recorder (`recordChanges(store, ...)`) is created before `createGrid`, it is notified first by store subscription order. If its listener appends to the point list, the new points already exist when the Grid redraws the changed row, so nothing else needs calling. If the recorder is created after the Grid, the Grid draws with the old list before the points are appended, so `setColumns` is needed as above.

Cost. Drawing one cell passes once over all points (coordinates, min and max, name), so the cost is proportional to the history length. Drawn coordinates are at most 2 per px column, so the SVG size is bounded by the width. Reduce very long histories (100,000 points, say) to bucket values before passing.

Wrappers. Column definitions work the same way in the React, Vue, Angular, and Svelte wrappers.

### Line, amount, covered range (`shape`, `amount`, `range`)

Three optional fields of `ChangeData`. Without all three, it is the same as the stacked area. Meanings such as remaining amount, done amount, and done test are not in core; the consumer gives them through `series` and `amount`. Burndown and burnup are recipes on top of this.

| rule | content |
|---|---|
| `shape` | `'area'` (default) is the stacked area. `'line'` is one unstacked line per series. `order` is the legend and color slot order |
| line points | One point per bucket boundary. From the first cell start to the last cell end, cell count + 1 points joined by straight lines. A point's value is the value at that boundary instant (the same reading as the bucket end value of the stacked area). The first point is the value at the end of the cell before the first cell, so it carries the value from before the range. A change inside a cell shows as the slope between the points at both ends of that cell |
| line point order | Boundary order (ascending wall clock), and no two points stand at the same x. Cells are a day or longer, so the repeated hour of the fall transition (America/New_York 2026-11-01 1:00 to 2:00) is inside a cell, and there is no point inside it. Changes at that hour apply in list order, so the later instant's value stays at the next boundary point. In transitions that turn back past 00:00 too, a boundary point reads before the first change whose wall clock is at or after the boundary, as in the stacked area DST row |
| `amount` | Takes a record id and returns the amount that record adds to its series. A finite number of 0 or more. Without it, 1, so a count. A series value is the sum of the amounts of records in that series at that boundary. It is read once per record with field changes, in `createChart` and `setData`, and drawn with that value (if `amount` later gives another value, the drawing stays until the next `setData`). An invalid value is a RangeError, from `createChart` before it attaches and from `setData` before it changes anything. So drawing other cells via a range button never throws. It is independent of `shape`, so a stacked area of amounts also works |
| sum precision | Sums are kept by adding and subtracting when a record moves between series. Fractional amounts (such as 0.1) can leave floating-point residue in the last digits. Integers and binary fractions (0.5, 0.25) are exact. A series with no records is exactly 0 |
| `range` | The `zone` wall-clock range the buckets cover (such as a period). The cells are all calendar cells covering this range, and the axis is those cells too. Without it, from the first wall clock to the last of the field changes. With a pressed range button, that range. If `from < to` does not hold or it falls outside years 1 to 9999, RangeError (the same check as `ChartRange`). The first value is read from changes before the range, so the consumer passes the list without cutting it |
| number axis | For lines, instead of the stacked sum, the same 1, 2, 5 intervals as the stacked area, reaching the largest of all point values. The smallest top is 1, so with only amounts below 1 the axis goes to 1 |
| not drawn | If every drawn value (for lines, including the first point) is 0, nothing is drawn and the name is `messages.empty` |
| shape | A 2px line in the series slot color. The same legend as the stacked area writes names |

### Bar (`shape: 'bar'`)

`'bar'` of `ChangeData.shape`. Per bucket, one bar that stacks per series the number of changes inside that cell that moved a record into that series from outside it (with `amount`, the sum of amounts). The done test is the consumer's `series`, so core has no meaning of done. Throughput (done count per cell) is a recipe on top of this.

| rule | content |
|---|---|
| entering change | A change where the record's series before the change (the value the replay holds) differs from the series after it, and the after series exists. Counted if the before side is another series, a value in no series (such as null), or a record that did not exist (a first change without `before`). A change between two values in the same series (such as two done values) is not counted. Leaving a series and coming back counts again. A deleted record is in no series |
| cell | The same `deriveBuckets` cells and the same order rules as the stacked area. A change falls in the cell whose [from, to) contains its wall clock. A change at a cell end instant goes to the next cell. Changes before the covered range (`range`, pressed range button) only set the value a record holds and are not counted |
| `amount` | Adds the amount of each entering record (such as the sum of done estimates). It only adds, so it does not depend on the series emptying |
| DST | Changes in the repeated hour of the fall transition apply in list order and fall in that day's cell (the same as the stacked area DST row) |
| shape | A bar stacking the series in the middle 70% of the cell (15% empty on each side). Series at 0 are not drawn. Gaps between series are the same `--fs-chart-surface` line as the stacked area |
| number axis | Same intervals as the stacked area, up to the largest stacked sum per cell |
| not drawn | If every cell is 0, nothing is drawn and the name is `messages.empty` |

### Histogram (`kind: 'durations'`)

`DurationData<R>` is `records`, each record's first instant `start` and last instant `end` (`TimeField`, only `read` is called), the bin width `bin` (minutes), and the measuring method `measure`. Per record it measures the duration from `start` to `end`, counts per bin, and draws bars. The x axis is a duration, not an instant. The processing time distribution is a recipe on top of this.

| rule | content |
|---|---|
| bin | [k x `bin`, (k + 1) x `bin`) minutes. From 0 to the bin holding the longest duration. A duration of 0 is in the first bin; a duration equal to a bin boundary is in the upper bin. If `bin` is not a finite number above 0, or bins exceed 10,000, RangeError |
| `'wall'` (default) | The difference of the two instants on the `zone` wall clock. A day across DST is 1440 minutes, so in day bins, work that ended at the same time of day falls in the same bin |
| `'elapsed'` | The difference of the two instants. The same day is 1380 minutes on the spring transition and 1500 minutes on the fall transition. Independent of zone |
| working calendar | `flowact/scheduling` `WorkCalendar` (any value with `workBetween` works). `workBetween` of the two `Minute` values from the `zone` wall clock of the two instants, rounded down to minutes. The working calendar is on the wall clock, so, as in scheduling, the missing hour of the spring transition counts as work if it falls in working time (for daily 00:00 to 06:00 work on 2026-03-08 in New York, 300 minutes elapsed, 360 working minutes) |
| date-only value | 00:00 of that day in `zone`. `'wall'` and the working calendar use that wall clock; `'elapsed'` uses that instant (`toInstant`), so date-only durations across DST mix in 23 and 25 hour days. For day counts, `'wall'` |
| dropped records | An empty or unreadable value in either `start` or `end`, or a duration below 0. Below 0 means `end` is before `start`, or, under `'wall'` and the working calendar, two instants inside the repeated hour of the fall transition are reversed on the wall clock (from 1:50 EDT to 1:10 EST is 20 minutes elapsed, -40 minutes wall clock). Not counted in the summary either |
| reading | Read once in `createChart` and `setData`. So the bin count check throws before attaching or changing, and redraws (size change, range button) never throw |
| axis | 0 on the left, the end of the last bin on the right. The width is split evenly by the bin count. Tick cells group bins by the first count from 1, 2, 5, 10, 20 ... whose cell width is 60px or more, with left-aligned text at the cell start (lower boundary). Boundary lines are drawn only at tick cell boundaries |
| tick text | Days if `bin` is a multiple of 1440, hours if a multiple of 60, otherwise minutes. The working calendar does not use days, because its day is not 1440 minutes. Unit text from `Intl.NumberFormat` of `locale`. Ticks use `short`, the summary uses `long` |
| range button | The axis is a duration, so the axis range stays. Only records whose `end` on the `zone` wall clock is inside the pressed [from, to) are counted (the distribution of work that ended within that period). Bins are set from all records, so x stays when a button is pressed |
| reference area, today line | These are wall-clock marks, so they are not drawn and not added to the name |
| shape | A bar spanning the whole bin width. Slot 1 color; gaps between bars are a `--fs-chart-surface` line. Bins at 0 are not drawn. No legend |

### Calendar heatmap (`shape: 'calendar'`)

Optional `RecordData` fields `shape` and `amount`. Without both, the data is the same as the default `records` shape. `shape: 'calendar'` groups records by the day of their time and draws one cell per day. Cells form one column per week and one row per weekday starting at `weekStart`. Cell color is the sum of that day's values (`amount`, or the record count without it).

| Rule | Detail |
|---|---|
| Cell | The `day` cell of `deriveBuckets` in `flowact/data`. Grouped by `zone` wall-clock, so an instant falls on its day in `zone`, and a date-only value falls on its date, which is the same cell in any zone. The two instants of the overlapping fall-back hour (1:30 EDT, 1:30 EST) fall on the same day, and the spring-forward day (23 hours) is also one cell |
| Range | Every day from the day of the first value to the day of the last value (the same days as the `records` axis range). With a pressed range button, every day its [from, to) touches. A range that ends at 00:00 does not draw that day. A cell is a whole day, so a range that ends mid-day still counts all of that day's values |
| Week columns, weekday rows | The first column is the `weekStart` week that holds the first day of the range (`bucketStart('week')`). Rows follow that week's weekday order, so the first row is Monday with `weekStart` 1 and Sunday with 0. Days of the first and last week outside the range are not drawn |
| Days with no value, and 0 | A day in the range with no value at all has no value. It is a background-colored cell with a `--fs-chart-axis` border. A day with values whose sum is 0 (the day of a record with `amount` 0) has value 0 and fills with the first color level. The two differ by shape (bordered cell, filled cell) and by tooltip text |
| Unreadable dates | When `time` returns an empty or unreadable value, the record is left out and not counted in the summary (same as `records`). `createChart` throws a RangeError before attaching, and `setData` throws before changing, when a read value is outside year 1 to 9999, when the values' days spread over more than 10,000 days, or when the month or year cells of that calendar exceed the range a bucket holds (in `persian`, the year holding 0001-01-05 starts before 0000-12-25). |
| `amount` | The amount a record adds to its day. A finite number of 0 or more, and the sum of all amounts is below 1e299 (so that rounding a day's sum to 10⁻⁹ stays finite). Read once per record with a time, in `createChart` and `setData`, and a wrong value throws RangeError. So redraws (size change, range button) do not throw. Without it the amount is 1, a count. It has the same method shape as `TimeField.read`, so `RecordData<R>` is covariant in `R` |
| Calendar system | Weeks and days do not depend on the calendar. The month label (`month: 'short'`) is left-aligned text that starts at the column holding the 1st of that month, and the year label (`year: 'numeric'`) is on the line below it. Month and year starts are the `deriveBuckets` `month` and `year` cells of the chart calendar, so with `persian` they are 1 Aban and 1 Farvardin. A month or year that started before the first day of the range goes in the first column. A label wider than the space to the next label (such as the label of a month whose next month starts in the first column) is not drawn. The tooltip date also uses that calendar |
| Color levels | Of the 1, 2, 5, 10 ... steps used by the number axis, the step at which at most 4 levels reach the largest day sum. Level i is more than (i - 1) × step and at most i × step, and level 1 also holds 0. The smallest top is 1 (same as the line number axis). There are 1 to 4 levels, and the top level is always the darkest color. Exception: when every sum is 0, the one level is painted the lightest color so that 0 does not read as the largest amount. Day sums are rounded to 10⁻⁹ so that a trailing floating-point digit such as 1/60 + 549/60 + 50/60 = 10.000000000000002 does not cross a level boundary, and -0 is written as 0. The i-th of k levels takes slot ⌈4i / k⌉ of the 4-color ramp, so even a few levels spread evenly over the whole ramp |
| Default colors | Four lightness levels of one hue (blue), `#c8e1fb`, `#85b6e9`, `#3f83cb`, `#135298`. WCAG contrast between neighboring levels is 1.58, 1.85, 1.98:1, and the darkest level is 7.81:1 on white. They differ only in lightness, not hue, so the order stays visible under red-green and blue-yellow color vision deficiency and achromatopsia. Color alone does not convey a value (Accessibility section). Limitation. The two light levels (1.34:1 and 2.13:1 on white) and the border of a day with no value (`--fs-chart-axis`, 2.56:1) fall short of the 3:1 of WCAG 2.2 1.4.11. The table fallback and cell keyboard navigation give the same values as text (Accessibility section) |
| Legend | A list above the plot. First the swatch for a day with no value and `messages.noValue`, then a swatch and `messages.level(from, to)` per level. Numbers are `locale` number text |
| Size | The cell pitch is the smaller of one seventh of the plot height (minus 40px for the two label lines below) and (width - 36px) / number of weeks. A cell is 90% of the pitch and sits on top of the label lines. The left 36px holds the weekday labels (`weekday: 'short'`). When the pitch is under 12px, weekday labels appear every 2nd or 3rd row. A label wider than its space is not drawn |
| Range buttons | As in the Range row, only the days the range touches are drawn, and the summary count and color levels are set from those days. When those days have no value, only empty days are drawn and the name is `messages.empty`. A range over 10,000 days draws no cells and only counts for the name (limitation. A redraw does not throw. View such a range in the axis shape) |
| Reference areas, today line | Not drawn and not added to the name. The x axis is week columns, not time, so a range would become a staircase (same as histogram) |
| Invalid option | `createChart` and `setData` throw RangeError for a `shape` other than `'axis'` and `'calendar'` |

To count changes per day, pass a `FieldChange` list as `records` and `keyField('at', epochMs)` as `time`.

### Server buckets (`kind: 'bucket'`)

`BucketData` is the `flowact/data` `BucketResult` (`kind: 'bucket'`, `buckets`) plus one aggregate key to draw, `aggregate`. Spread the bucket answer of `DataProvider.loadComputed` into it (`{ ...answer, aggregate: 'minutes' }`). Each bucket draws one bar from its `from` to its `to`, with the `aggregate` value as its height, or `count` without it. The chart takes no records, so there is nothing for it to recompute (it accepts server computation).

| Rule | Detail |
|---|---|
| Value | `aggregates[aggregate]`, or `count` without `aggregate`. A key the server left out and null mean no value and are not filled with 0. Only keys `aggregates` holds as its own are read (an inherited key such as `constructor` means no value). A bucket with no value has no bar, and the table and point text show `messages.noValue` |
| Range | The received `from` and `to` as they are. They are `zone` wall-clock ms, so send the request with the same `zone`, `weekStart`, and `calendarSystem` as the chart. The chart cannot detect a mismatch: with another `weekStart` or calendar the bars look misaligned with the tick cells, and with another `zone` they shift. Gaps between consumer ranges (`ranges`) stay empty. The axis runs from the start of the first bucket to the end of the last bucket |
| Checks | `createChart` throws RangeError before attaching, and `setData` before changing, when `from < to` does not hold or a value is outside year 1 to 9999 (same as `ChartRange`), when buckets are out of `from` order or overlap, or when a value is neither null nor a finite number of 0 or more (bars only draw up from 0). These are boundary checks, not recomputation |
| Reading | Values and ranges are read once on receipt. Changing the passed object later does not change the drawn values |
| Zoom, range buttons | Only the buckets the axis shows are drawn and counted. The narrowest zoom is 1 hour when any bucket is shorter than a day, otherwise 1 day. Values stay as received, and the chart does not request again. A bucket that straddles an axis end goes into the table and points whole (same as `changes`) |
| Brush | Snaps to the buckets holding the drag ends. Outside a bucket or in a gap, it snaps to the bottom-row tick cell |
| Summary name | `messages.summary`. The chart name, the number of buckets with a value among those the axis shows, the start day of the first of those buckets, and the end day of the last. No sum is written. The chart does not know the aggregate function, and a sum of averages or maxima has no meaning |
| Points and table | One per visible bucket. `messages.time` (the first and last day of the bucket) and `messages.value`. There is one series, so there is no legend (same as histogram) |
| Many buckets | When buckets are narrower than 2px on average, one 1px-wide bar per px column (same as bar sampling) |

The consumer applies the rule that picks which side computes. When the method exists, call it and pass the bucket answer. When it returns null, a full load builds the same shape with `deriveBuckets` and passes it, and range mode refuses with `'partial-data'` and shows that reason instead of the chart. A reject is an error. Marking results stale after an edit and requesting again are also the consumer's job.

The chart draws one aggregate. Draw several aggregates of one answer (a sum and an average, say) with one chart each.

Limitation. Bars only (no line). Values below 0 (negative sums) are not accepted.

### Zoom, pan, zoom slider (`zoom`)

Zoom is one state (a `WallRange` or none) that shows a part of the axis range as the axis. The axis range is the range of the pressed range button, or without one, the range the data gives (`records` gives the range of value days, `changes` all buckets). The axis shows whichever comes first of zoom, pressed button, and data range. The summary name, series counts, and buckets count only what the axis shows.

| Rule | Detail |
|---|---|
| Relation to range buttons | A button sets the axis range, and zoom selects inside it. Pressing or releasing a button clears zoom. When `setRangeButtons` removes the pressed button, zoom clears too. Zooming out stops at the pressed range |
| Keyboard | On the focused drawing (`svg`, `tabindex=0`), `+` and `=` halve the visible width and `-` doubles it. The center time stays in place. Same keys as Gantt, and ignored with Alt, Ctrl, or Meta. Each press announces the visible part with `messages.shown(from, to)` in a live region (`role=status`) |
| Limits | The narrowest width is 1 hour for `records` with times and for `bucket` data with a bucket shorter than a day, and 1 day (the shortest bucket) for date-only values, `changes`, and `bucket` data with only buckets of a day or longer. Reaching the whole axis range returns to no zoom (null). Edges snap to minutes and do not go outside the axis range |
| Zoom slider | The strip below the axis is the axis range, and the window on it is the visible part. The window is `role=slider` (`messages.zoom`, `aria-valuetext` is `messages.shown`, `aria-valuenow` is the start position in the range, 0 to 100). Dragging the window pans. Dragging the grip at either end moves only that end (it stops at the narrowest width from the other end). Window keys pan by 1/10 of the width with left, right, up, and down arrows, by one width with PageUp and PageDown, and to the range ends with Home and End. Slider keys read the value text, so they are not announced again in the live region |
| Pointer | Ctrl+wheel over the plot (trackpad pinch) keeps the time under the pointer in place and doubles or halves per 100px of wheel. A horizontal wheel during zoom pans. Any other wheel is left to page scroll |
| Touch | Two fingers over the plot zoom and pan at once: the times under them stay under them. While the chart is zoomed, one finger that moves sideways pans, or brushes with `brush`, and one that moves up or down scrolls the page. Unzoomed, one finger only scrolls. What two fingers do, the zoom slider does with one |
| New data | After `setData`, zoom keeps its width and moves into the new axis range. When the new range is narrower than that width, zoom clears |
| Shapes without a time axis | The histogram axis is durations (minutes) and the calendar heatmap is week columns, so they have no zoom. The slider is hidden and keys are ignored. Their range is narrowed by range buttons |
| DST | The zoom range is also wall-clock ms, so the nonexistent hour of the spring-forward day has the same width as any other hour |

### Brush (`brush`, `onBrush`)

| Rule | Detail |
|---|---|
| Selecting | Dragging the primary pointer more than 3px over the plot brushes. The x of the two drag ends becomes axis time (to the minute, an axis end outside the plot), and the selection runs from the start of the cell holding the earlier end to the end of the cell holding the later end. A cell is a bucket of that `unit` for `changes` (`bucketStart`, `bucketEnd`, chart `weekStart`, `calendarSystem`), and the bottom-row tick cell of the current axis for `records`. So the result is always on bucket or tick boundaries |
| Event | On release, `onBrush({ from, to })` when the range differs from the previous one. A half-open [from, to) in `zone` wall-clock, the same shape as `ChartRange` and bucket `ranges`. During the drag only the drawing changes. Convert the range to instants with `toInstant` |
| Clearing | A click without a drag, or Escape on the focused drawing. `onBrush(null)` only when something was selected |
| Drawing | A translucent area (`--fs-chart-brush`) over the part of the selected range the axis shows. It stays on the same wall-clock range through zoom, pan, and new data |
| DST | Cells are wall-clock, so 1:20 AM to 3:10 AM on the spring-forward day is the three cells 1, 2, and 3 AM, [01:00, 04:00) (2 hours elapsed). A week bucket over fall-back is also one wall-clock week |
| `persian` | With month buckets, both ends of the result are the 1st of a month in that calendar (1 Aban 1405 is 2026-10-23). The values are Gregorian wall-clock ms |
| Shapes without a time axis | In histogram and calendar heatmap, dragging selects nothing |
| Touch | The drawing has `touch-action: pan-y`, so a vertical drag scrolls the page and a horizontal drag brushes |
| Keyboard | Shift with the arrow keys, Home, and End on the focused drawing. The time of the point before the point cursor moves is the selection start, and the start and new point times snap to the same cells as a pointer drag. Line points are on bucket boundaries, so the selection is the buckets between two points (up to the cell that ends at the later point). Each selection calls `onBrush` and announces the selected range with `messages.brushed` after the point text. A move without Shift, a pointer brush, a redraw from zoom, range buttons, or new data, and loss of focus keep the selection, and the next Shift takes a new start |

### Sampling

The number of points one series draws is bounded by the plot width. Cells, values, the summary name, the legend, and the number axis stay the same, and only the drawn shape shrinks. Point keyboard navigation and the table fallback (Accessibility section) read data values, not drawn points.

| Rule | Detail |
|---|---|
| px column | In LTR, x rounded down to an integer (column c is [c, c + 1)). In RTL, x rounded up to an integer minus 1 (column c is (c, c + 1]). RTL x is width minus LTR x, so a point on a column boundary (integer x) also falls in the mirror of its LTR column, and so the points and band columns of an RTL drawing are the mirror image of the LTR drawing. Below 0 goes to the first column, and width or more (a point on the last boundary) goes to the last column |
| Line | When there are more than width x 2 points, only the point with the smallest value and the point with the largest value in each column are joined, in order. When both are the same point, it is one point. In each column the line covers the column's value range vertically, so peaks and troughs are not lost |
| Stacked area, bar | When buckets are narrower than 2px on average (bucket count x 2 > width), drawing is per column. Each series spans from the lowest bottom to the highest top of the cells whose center falls in that column. Area is a polygon with one top point and one bottom point at the column center (x + 0.5). Bar is one 1px-wide bar per column, and a series whose cells in that column are all 0 is not drawn. Wide cells are drawn per cell |
| Point count | Per series, line points, area polygon points, and bar count are all at most width x 2. A sparse area has cell count x 4 and bar has cell count, so they are already within it |
| Redraw | When the width changes or on zoom, points are picked again for that width and the visible cells. When zoom makes cells wide, drawing is per cell |

The first render of two series over 100,000 day buckets takes about 120ms in Chrome.

### RTL

The direction is the computed CSS `direction` of the host (the `container` of `createChart`), read once at creation. To change direction, create the chart again.

| Rule | Detail |
|---|---|
| Time axis | Time flows right to left. Coordinate conversion lives in one place, `direction: 'rtl'` of `flowact/timeline` `timeScale` (`xOf`, `timeAt`, `cellsIn`). The x of a given time is width - x of LTR, and tick cells, the today line, reference areas, bands, lines, bars, brush, and cursor all use that x |
| Text | Text attached to the start of a tick cell (top row, histogram, heatmap month and year) and reference area names go at the right end of the cell, and number axis labels at the left end of the plot. `start` and `end` of SVG `text-anchor` follow the text direction |
| Histogram | The duration axis is also flipped. The 0 bin is on the right. It is not a time axis, but it follows the rule of flipping layout |
| Calendar heatmap | Week columns run right to left, and the weekday label gutter is on the right. Rows (weekdays) stay the same. Cells, month and year labels, and the cursor are the left-right mirror of the LTR drawing |
| Range buttons, legend, table | These are HTML, so `dir` flips them. The table has no change beyond `dir` |
| Arrow keys | Follow the visible direction. For the point cursor, ArrowLeft is the point to the left, which is the next point in time. In the calendar, ArrowLeft is the next week. The zoom slider window also pans left (later time) with ArrowLeft. Home and End, PageUp and PageDown, and ArrowUp and ArrowDown follow time order regardless of direction |
| Pointer | Brush converts the x of both drag ends to time with the same conversion, so a mirrored drag gives the same `onBrush` range as LTR. In the zoom slider, the right end of the strip is the axis start, and window and grip drags are flipped too. A horizontal wheel pan rolled to the right goes to earlier time. Ctrl+wheel keeps the time under the pointer in place |
| Sparkline | `sparkline` reads the computed `direction` of `el` on every draw (Grid cells are reused) |

Limitation. With a Latin-script locale (`en-US` and others) in an RTL host, text that starts with a digit is placed by the Unicode bidi rules (`0 hr` shows as `hr 0`, `0–10` as `10–0`). Give an RTL host the `locale` of its language (`he`, `ar`, and others).

### Accessibility

The `svg` is `role=img`, and its name is the summary text. For `records` it is `messages.summary`: the chart name, the number of records with a time inside the axis range, and their first and last times. Date-only values are written as dates, and instants as date and time. For `changes` it is `messages.changes`: the chart name, the first and last days of the buckets the axis shows, and the name (`messages.series`) and count (the sum of amounts with `amount`) of each series at the end of the last bucket, in series order. Line uses the same name. Bar uses `messages.totals`: instead of the last cell value, the sum per series of the counts that entered the cells the axis shows. Histogram uses `messages.durations`: the chart name, the counted record count, the bin width, and the axis end (with a pressed range button, only records that ended inside it count). Calendar heatmap uses the same `messages.summary` as `records` and counts only values on drawn days. Server buckets also use `messages.summary`, with the number of visible buckets that have a value (Server buckets section above). With no value it is `messages.empty`. The summary counts only what the axis shows. Pressing a range button narrows it to the values inside that range (`records`) and the buckets of that range (`changes`), and pressing again returns to the whole. Reference areas and the today line the axis shows become `messages.area` and `messages.today` text in date order and are appended to the name with `messages.marked`. An area end is written as the last day when both bounds are 00:00, otherwise as the exclusive end time of the area. Area labels and number axis labels inside the `svg` are for sighted users, and the text that is read is in the name. The legend is a list outside the `svg`, so series names and heatmap level text are read as they are. Heatmap cells do not convey value by color alone. Each cell's `title` (`messages.cell(date, value)`, with `value` null for a day with no value) gives the date and sum as text, shown as a tooltip on pointer hover, and a day with no value is a bordered cell, so it differs by shape too. Range buttons are `button` elements outside the `svg`, pressed with Tab and Enter or Space, and focus stays on the button after pressing. The drawing is always a Tab stop (`tabindex=0`), and the name is read on focus. With `zoom` it also takes `+` and `-`, and with `brush` it also takes Escape. After zoom the name counts only the visible part, and the live region announces the visible part. The zoom slider window is `role=slider`, so its value text is read. The focus outline is `--fs-chart-text` 2px. Brush also selects with Shift and arrow keys (Keyboard row of the Brush section above).

Point keyboard navigation and table fallback. Both read the same point list. A point is one value that the shape draws, and only what the axis shows counts (same as the summary name).

| Shape | Points | Table columns |
|---|---|---|
| `records` | One per value inside the axis range, in time order | One `messages.time`. Date-only values as dates, instants as date and time |
| `changes` stacked area | One per visible bucket. The value is the per-series count at the bucket end | `messages.time` (the first and last day of the bucket, or that day for one day), one per series (legend order) |
| `changes` line | One per bucket boundary (bucket count + 1). The value is the per-series count at that boundary | `messages.time` (boundary time, a date when 00:00), one per series |
| `changes` bar | One per visible bucket. The value is the per-series count that entered that cell | Same as area |
| histogram | One per bin. No points when nothing was counted (same as the summary) | `messages.duration` (lower and upper end with `messages.span`), `messages.value` |
| Server buckets | One per visible bucket. The value is the received value. No points when no bucket has a value | `messages.time` (the first and last day of the bucket), `messages.value` (`messages.noValue` for no value) |
| Calendar heatmap | One per drawn day, in date order. Days with no value are points too | `messages.time`, `messages.value` (`messages.noValue` for a day with no value) |

| Rule | Detail |
|---|---|
| Keyboard | On the focused drawing, ArrowRight and ArrowLeft go to the next and previous point (the reverse in an RTL host, RTL section), and Home and End to the first and last point. The first arrow pressed goes to the first point for a forward key and to the last point for a backward key. In the calendar, days are week columns of 7 rows, so ArrowUp and ArrowDown move one day within the week column, and ArrowLeft and ArrowRight move one week (the WAI-ARIA grid pattern, with no wrap to the next column at a column end). At an end the cursor stays in place and announces that point again. Ignored with Alt, Ctrl, or Meta |
| Live value | Each move is announced in a live region (`role=status`). `changes`, histogram, and server buckets use `messages.point(time, per-series values)`, the calendar uses `messages.cell` like the cell tooltip, and `records` uses the time text |
| Cursor | A `--fs-chart-text` 2px outline at the point (`fs-chart-cursor`). Line and `records` points get a 6px-wide vertical band, buckets and bins the whole cell, and the calendar that day's cell. Hidden while the drawing has no focus, and the position is kept. After a redraw (zoom, range button, new data) it stays at the same time: the first point at or after that time, or the last point if none. Histogram keeps the same bin |
| Table fallback | A `details` element that is the next sibling of the chart root (`fs-chart-table`, summary text `messages.table`). The root has a fixed height and clips overflow, so the table is outside the root. It is a native disclosure, opened with Tab and Enter or Space, and rows are built only on open, so a closed table has 0 rows. The `caption` is the chart name, column headers are `th scope=col`, and the first cell of each row is `th scope=row` (`td` for `records`, which has no value column). While open, it is rebuilt from the visible points on every redraw |
| Value text | Numbers use the default `Intl.NumberFormat` of `locale` (up to the third decimal place), and dates use the same `locale`, `hourCycle`, and `calendarSystem` as axis labels |
| Sampling | Points and the table read data values. A 100,000-bucket line passes all 100,001 points by keyboard even though it draws at most width x 2 points per series. Point text is built only on a move, so it adds no first-render cost |

Limitation. An open table has one row per value, so opening it on a 100,000-bucket chart builds 100,000 rows. While open, every draw (size change, zoom, `setData`) rebuilds all rows.

### Output (`chartScene`, `sparklineScene`)

Turns the chart as currently drawn on screen into an `flowact/export` scene. Split the scene into pages with `paginate`, and write it with `toSvg`, `toPdf`, and the `flowact/dom` PNG and print helpers.

```ts
import { chartScene, sparklineScene } from 'flowact/chart';
import { paginate, readFont, toSvg } from 'flowact/export';

const scene = chartScene(chart, { fonts: [readFont(bytes)] }); // theme 'screen', title defaults to the chart name
const svg = toSvg(scene);
const pages = paginate(scene, { size: 'A4' });
// sparkline inside a table scene cell
const items = sparklineScene(points, { x, y, width: 96, height: 20 }, { direction: 'rtl', locale: 'ko-KR', shape: 'bar' });
```

| Put in the scene | Same as the screen |
|---|---|
| Legend | Screen legend items and colors. Drawn as scene items (color box and text), not HTML, wrapping lines at the plot width |
| Plot | Drawn again at the last plot size, so the same grid lines, number axis, line and band points, bars, dots, calendar cells, reference areas, today line, and reference lines land in the same places. Sampling is the same function, so the same points remain |
| Range | The range the screen shows. The zoom range, or the pressed range button without one, or the data range without either |
| Tick label thinning | Instead of on-screen `getComputedTextLength`, a label is dropped when its `hmtx` width from `fonts` exceeds the cell space |
| Table fallback | A title paragraph and a table after the drawing. The same header and cell text as the screen table, and row header cells are `header`. Page break positions (`bands.rows`) are row boundaries |
| RTL | Mirrored like the screen. The scene `direction` is `'rtl'`, and table columns and the legend also start from the right |

Left out. Range buttons, zoom slider, brush, keyboard cursor, live region, and cell tooltips. A scene text cannot stroke the white outline of number axis labels (`paint-order: stroke`), so a surface-colored rectangle 1.5px larger than the text box (an `artifact` group) sits under each label instead. A number over a band or bar reads as it does on screen. Call the scene function in the browser where the chart lives. Colors follow `theme`, either the CSS variables of the chart root or the code defaults, and the defaults are the same values as the screen CSS. `visible` changes nothing (the scene already covers the screen range). A hidden chart (`display: none` or a detached host) has a last plot size of 0, so only the legend and table fallback are drawn, without a plot. When you need the plot, make the chart visible before the call. `Scene.missing` lists only characters in drawn text, once per character (tick labels dropped for not fitting a cell are not counted). `toPdf` draws RTL scenes in bidirectional order.

### Excel value table and image (`chartSheet`)

Turns the rows the screen table fallback currently holds into an `flowact/export` sheet. Write it with `toXlsx({ sheets: [sheet] })`. For the chart image, the caller in the browser draws `chartScene` with `flowact/dom` `toPng` and passes the PNG bytes. The chart package does not depend on `flowact/dom`.

```ts
import { chartScene, chartSheet } from 'flowact/chart';
import { toPng } from 'flowact/dom';
import { readFont, toXlsx } from 'flowact/export';

const scene = chartScene(chart, { fonts: [readFont(bytes)] });
const png = new Uint8Array(await (await toPng(scene)).arrayBuffer());
const xlsx = await toXlsx({ sheets: [chartSheet(chart, { png, width: Math.ceil(scene.width), height: Math.ceil(scene.height) })] });
```

| Cell | Value |
|---|---|
| Header row | Screen table header text (bold), first row frozen. The sheet name is the chart name |
| Rows | One per screen table row. Points, buckets, cells, or days in the range the screen shows (zoom, pressed range button, data range, in that order) |
| First cell | Time. A date cell at 00:00, otherwise a date-time cell. A bucket gives its first day (the screen text gives the first and last day). Outside the Excel years (1900 to 9999), ISO 8601 text. Histogram gives bin text (the screen text) |
| Value cells | One column per series, numbers as stored (the screen text is rounded to the default digits of `Intl.NumberFormat`). An empty cell where the screen text is no value |
| Image | When `image` is given, placed one column past the right of the table, in the second row below the frozen header row (so it does not cross the freeze line). `alt` defaults to the chart image name (`aria-label`) |

The display width and height take the scene px size (when the `scale` of `toPng` enlarges the PNG pixels, the visible size in Excel stays the same). A chart with `display: none` has a last plot size of 0, so its scene has no plot. Build the image from a visible chart.

### CSS variables

| Variable | Meaning | Default |
|---|---|---|
| `--fs-chart-height` | Chart height. The width fills the host | `240px` |
| `--fs-chart-text` | Tick label color, focus outline and keyboard cursor, table text, range button text and pressed button background | `#44546f` |
| `--fs-chart-rule` | Bottom-row cell boundary line color, table row boundaries | `#e2e8f0` |
| `--fs-chart-axis` | Axis line and top-row cell boundary line color, border of range buttons and of heatmap days with no value | `#94a3b8` |
| `--fs-chart-area` | Reference area color | `#eef2ff` |
| `--fs-chart-today` | Today line color | `#ea580c` |
| `--fs-chart-series-1` to `--fs-chart-series-8` | Slot colors for stacked area series, line, and bar. Histogram uses slot 1 | `#257de0`, `#f47230`, `#00b894`, `#f2a600`, `#ee7fac`, `#008a17`, `#6a4ce2`, `#ec4647` |
| `--fs-chart-heat-1` to `--fs-chart-heat-4` | Ramp slots of the calendar heatmap color levels, lightest first | `#c8e1fb`, `#85b6e9`, `#3f83cb`, `#135298` |
| `--fs-chart-surface` | Gaps between bands, number axis label outline, background of heatmap days with no value, zoom slider window, range button background and pressed button text | `#fff` |
| `--fs-chart-grade` | The lightest grade behind a bullet | `#f1f5f9` |
| `--fs-chart-brush` | Brush face (opacity 0.2) and outline | `#257de0` |

`--fs-chart-height` includes the range button row and the legend. Range buttons are `--fs-chart-text` text on a `--fs-chart-surface` background, and a pressed button swaps the two colors. So a dark theme that changes only those two variables keeps text readable on both kinds of button.

Shared theme tokens (the `--fs-*` variables `flowact/theme` sets on the page root). When a variable of `createChart`, `createPlot`, or the sparkline is not given, it reads the token below, and when the token is missing too it uses the default in the table above. So a page without a theme looks the same, and a preset on the page root carries every chart with it. A variable given directly wins over the token. The output scene (`theme: 'screen'`) reads in the same order.

| Variable | Token |
|---|---|
| `--fs-chart-series-1` to `8` | `--fs-chart-1` to `8` |
| `--fs-chart-heat-1` to `4` | `--fs-seq-3`, `--fs-seq-5`, `--fs-seq-7`, `--fs-seq-9` (also the default colorMap of the heatmap kind) |
| `--fs-chart-text` | `--fs-muted-fg`. Range button and toolbar button text is `--fs-fg` |
| `--fs-chart-surface` | `--fs-bg`. Button background is `--fs-surface-1`, hover is `--fs-surface-3` |
| `--fs-chart-rule`, `--fs-chart-axis` | `--fs-border`, `--fs-border-strong` |
| `--fs-chart-area`, `--fs-chart-grade`, `--fs-chart-brush` | `--fs-muted`, `--fs-muted`, `--fs-primary` |
| `--fs-chart-today` | `--fs-time-today`. The line width is `--fs-time-today-width` |
| `--fs-chart-rise`, `--fs-chart-fall` | `--fs-success`, `--fs-danger` |
| Pressed range button | Background `--fs-primary`, text `--fs-on-primary` |

Shape tokens. The legend, tooltip, toolbar, range buttons, table, and empty-data text read `--fs-font` and `--fs-text-scale`; text inside the figure reads only `--fs-font` (figure text is measured at 11px to place it, so it takes no scale). Toolbar buttons are the ghost `.fs-btn` of `flowact/ui-css` (sm, square when icon only) and the toolbar surface is `--fs-toolbar-*`; range buttons are a `.fs-seg` segmented control (the pressed button takes `--fs-seg-active-*`); on a page without a theme both attach `TOKENS_CSS` (the `clean` values) to the document. The zoom slider corner is `--fs-radius-control`, legend swatches are round dots, and toggle items use `--fs-radius-item` and `--fs-focus-ring`. The tooltip is a popover surface (`--fs-pop-bg`, `--fs-radius-popover`, `--fs-elev-popover`, values in tabular figures), with the `clean` values on a page without a theme. The focus outline of the figure and of the zoom slider window is `--fs-focus-width` and `--fs-ring` (else `--fs-chart-text`). Their offset stays inset at `-2px`, because the root clips what overflows. The button minimum height and the toolbar gap scale with `--fs-density`.

Preset change (`fs-themechange`). `createPlot` and `createChart` redraw when they hear it. A font change measures text widths again, and the canvas renderer repaints with the new colors. The motion time of `plotAnimation` is 300ms x `--fs-motion`, and 0 means no motion.

### Strict CSP

Strict CSP support: works under `style-src 'self'`. No inline styles. The default CSS is not a `<style>` element but a `CSSStyleSheet` added once per root and text to `adoptedStyleSheets` of the container's root node (the document or a shadow root), and positions and sizes are written through CSSOM (`el.style`). So the rules also reach a container inside a shadow root. Destroying one instance keeps the rules another instance on the same root uses. Series colors are SVG `fill` and `stroke` presentation attributes, not `style` attributes, and so is the sparkline. A presentation attribute loses to any CSS rule, so change series colors through the `--fs-chart-series-*` variables.

### Scales, ticks, stacking, colors

The rules the axes, stacking, and color maps of `createPlot` share. An axis option, stack, or `colorMap` that cannot be drawn throws `ScaleError`, a `RangeError` whose `reason` is one of `not-finite`, `log-domain`, `option`, `too-many-ticks`, `thresholds`, `colors`.

| Rule | Detail |
|---|---|
| Even ticks | The smallest step among 1, 2, 5 x 10^e that covers the domain within `tickCount` intervals. Tick values are made from integer step counts, so a 0.1 step gives 0.3 without 0.30000000000000004. The default `tickCount` is one per 50px of range |
| log | A domain that touches or crosses 0 is `log-domain`. `nice` takes both ends to powers of 10. Ticks are 1, 2, 5 x 10^e when they fit, else every k-th power of 10, and linear ticks when fewer than two remain. Values of 0 or less have no position |
| symlog | `sign(v) * ln(1 + abs(v))`. It puts 0 at 0 and mirrors negative values. Ticks are 0 and the powers of 10 on both sides, every k-th from the largest exponent. Linear ticks when the domain lies within 0 to 10 |
| sqrt | Signed square root. Ticks and `nice` are as for linear |
| One value | When both domain ends are equal, linear, sqrt, and symlog take half the value above and below it (-1 to 1 for 0), and log takes one tenth to ten times |
| band | Step = range length / (category count + `gap`). The gaps between bands and at both ends are all step x `gap`. The default `gap` is 0.2 |
| Tick label thinning | Two labels overlap when their centers are closer than half the sum of their lengths + 4px. The smallest k that keeps every k-th label from the first, so the labels kept are evenly spaced |
| Stack offset | `none` stacks on from the end of the series before, and negative values go down. `diverging` puts positive values above 0 and negative ones below. `expand` divides `diverging` by the sum of absolute values, so each category sums to 1. 0 and missing values (NaN, infinite) are at 0 with height 0 under `diverging` and `expand` |
| Stack order | `appearance` puts the series whose largest value comes first at the bottom, `ascending` the series with the smallest sum, `descending` the largest. Ties keep the given order |
| colorMap | `continuous` spreads the colors evenly over `min` to `max` and mixes them in Oklab (the same as the CSS `color-mix` default); outside both ends it is the end color. Colors are `#rgb` and `#rrggbb` only. `piecewise` gives `colors[k]` from `thresholds[k]` to `thresholds[k + 1]`; the last cell includes its upper end, and values outside are unknown (the map's `unknown` color, else the series color; to cover everything put `-Infinity` and `Infinity` at the ends). `ordinal` gives `colors[k]` to `values[k]` and repeats the colors when they run out |

## General chart (`createPlot`)

A container that draws several kinds over category and number axes, or over the rotation and radius axes of polar coordinates. Time axis aggregation (cumulative flow, burndown, histogram, and so on) stays with `createChart` above. The kinds are in the Kinds section below. The polar kinds (radar, radialBar, radialLine) draw on the polar axes below.

```ts
import { bar, createPlot } from 'flowact/chart';

const plot = createPlot(container, {
  dataset: weeks, // [{ week: 'Week 1', design: 12, build: 30, test: 6 }, ...]
  x: [{ field: 'week', label: 'Week' }],
  y: [{ label: 'Hours' }],
  series: [bar({ value: 'design', label: 'Design' }), bar({ value: 'build', label: 'Build' }), bar({ value: 'test', label: 'Test' })],
  label: 'Hours logged per week',
});
plot.setDataset(nextWeeks);
plot.destroy();
```

### Container options and instance

| key | Type | Default |
|---|---|---|
| `series` | `readonly Series<R>[]` (required). Values a kind factory (`bar`) makes. Series of one plot share its axes | none |
| `dataset` | `readonly R[]`. The rows every series reads through its fields | `[]` |
| `x`, `y` | `readonly (PlotAxis<R, 'bottom' \| 'top'> \| TimeAxis<R>)[]`, `readonly PlotAxis<R, 'start' \| 'end'>[]` (Axes below) | With a kind on axes, one band x axis and one linear y axis |
| `rotation`, `radius` | `readonly RotationAxis<R>[]`, `readonly RadiusAxis<R>[]` (Polar axes below) | With a polar kind, one band rotation axis over a whole turn and one linear radius axis |
| `label` | The start of the image's name, the caption of the wide table | `messages.plot` |
| `locale` | BCP 47. Number text (`Intl.NumberFormat`) | runtime |
| `messages` | `Partial<PlotMessages>` (Messages below) | `DEFAULT_PLOT_MESSAGES` |
| `loading` | Shows `messages.loadingText` instead of the image; the name is `messages.loading` | `false` |
| `legend` | `boolean \| PlotLegend`. `true` is a row of items above the plot (swatch and text), `false` no legend. A `PlotLegend` from `plotLegend(options?)` places it on a side or in a column, draws the continuous colorMap ramp, and makes toggle buttons (`position`, `direction`, `toggle` of `PlotLegendOptions`; legend and hiding section below) | `true`, and no `plotLegend` code in the bundle |
| `hidden` | `readonly (string \| PlotItem)[]`. Series ids and category points not drawn | `[]` |
| `onHiddenChange` | `(hidden) => void`. When a `plotLegend` toggle changes the hidden list | none |
| `onLegendClick` | `(item: PlotLegendClick) => void`. Makes every item of a `plotLegend` legend a button. Not called with a `true` legend | none |
| `overlay` | `(layout: PlotLayout) => readonly PlotMark[]`. Marks drawn over the kinds and axes (a regression line, for example), in the px of `layout`, mirrored with the plot in RTL | none |
| `highlight` | A `PlotHighlight` made by `plotHighlight(options?)`. Highlights the point under the pointer or the keyboard cursor and fades the rest. `options` is a `PlotHighlightOptions` (`scope`, `fade`, `axis`; Highlight section below) | none: the pointer and the keyboard highlight nothing, and no highlight code in the bundle |
| `highlighted` | `PlotItem \| null`. The highlighted point (controlled state). Drawn only with `highlight` | none |
| `onHighlightChange` | `(item: PlotItem \| null) => void`. A highlight the pointer or the keyboard made. Called only with `highlight`; setters do not call it | none |
| `renderer` | A `PlotRenderer` made by `plotCanvas(limits?)`. Draws the kinds' marks on one canvas once they pass its limits (Canvas renderer section below) | none: SVG at every size, and no canvas code in the bundle |
| `animation` | A `PlotAnimation` made by `plotAnimation()`. Animates the first draw and changes of rows, series, axes, and loading (Animation section below). Always off when the user prefers reduced motion (`prefers-reduced-motion: reduce`) | none: the final frame only, and no animation code in the bundle |
| `references` | A list of `PlotReference` values made by `referenceLine`, `referenceArea`, and `referencePoint` (References and toolbar section below) | none, and no reference code in the bundle |
| `toolbar` | A `PlotToolbar<R>` made by `plotToolbar(tools, options?)`: a row of buttons above the legend (References and toolbar section below) | none, and no toolbar code in the bundle |
| `zoom` | A `PlotZoom` made by `plotZoom()`. Runs the `zoom` and `brush` options of the x and y axes (Zoom, pan, brush section below) | none: an axis with `zoom` or `brush` throws `RangeError`, and no zoom code in the bundle |
| `zoomed` | `readonly PlotRange[]`. The views of axes with zoom | none: every axis whole |
| `onZoomChange` | Called with every zoomed axis's view when the user zooms or pans; not by `setZoom` | none |
| `onBrush` | Called with each new selection (`PlotRange`) of the brush axis, and with null when it is cleared | none |
| `tooltip` | A `PlotTooltip` made by `plotTooltip(options?)`. Shows the values under the pointer and at the keyboard's point (Tooltip section below) | none: no tooltip, and no tooltip code in the bundle |
| `tooltipContent` | `(ctx: TooltipContext) => Node \| string \| null`. Content in place of the default title and value lines. Null shows no tooltip at that point | none |
| `tooltipItem` | `PlotItem \| null` (`{ series: id, index }`). The point whose tooltip shows without a pointer or the keyboard | `null` |
| `onTooltipItemChange` | `(item: PlotItem \| null) => void`. Called when the pointer, a key, or Escape shows the tooltip of another point or hides it. Not called for `tooltipItem` and `setTooltipItem` | none |
| `cursor` | `plotCursor()`, the same one in several plots: see [One cursor over several plots](#one-cursor-over-several-plots) | none |
| `onPress` | Called with `PressInfo<R>` (`{ series?, index, row?, event }`) on a press on a mark and on Enter on the keyboard cursor. In Vue and Angular, the `press` event (pressing section below) | none |

`plotLegend` in `legend`, `renderer`, `references`, `toolbar`, `zoom`, `highlight`, and `animation` take factory values, so their code enters only the bundles that call the factory. `createPlot` with `bar` is about 20 KiB minified and gzipped.

| member | Meaning |
|---|---|
| `update(options)` | Applies a `PlotUpdate<R>` (any of `series`, `dataset`, `x`, `y`, `rotation`, `radius`, `loading`, `hidden`, `animation`, `references`, `highlighted`, `zoomed`, `tooltipItem`, `cursor`, `drilled`) as one change: checks the next series, rows, and axes together, then draws once. An axis and the series on it can be added or removed together. A key given as undefined goes back to its default. A series list of the same kinds with shallowly equal options keeps the old list, and an update with nothing else draws nothing new |
| `setDataset(rows)` | Draws new rows with the same series and axes |
| `setSeries(series)` | Replaces the series list. A list of the same kinds with shallowly equal options draws nothing new (the image stays when a wrapper passes a new array each render) |
| `setAxes({ x?, y?, rotation?, radius? })` | Replaces only the axis lists given |
| `setLoading(on)` | Turns the loading state on and off |
| `setHidden(list)` | `update({ hidden: list })`. Replaces the hidden series and points; works without `plotLegend`. Does not call `onHiddenChange` |
| `setHighlight(item)` | `update({ highlighted: item })`. With `highlight`, highlights the point, or clears it for null. Does not call `onHighlightChange` |
| `setZoom(zoom)` | `update({ zoomed: zoom })`. Zooms as the `zoomed` option does, without calling `onZoomChange` |
| `setTooltipItem(item)` | `update({ tooltipItem: item })`. With `tooltip`, shows the tooltip of that point, or hides it for null. Draws nothing new. Does not call `onTooltipItemChange` |
| `setDrill(path)` | Shows the level at `path`, loaded anew even when it shows now. Does not call `onDrillChange` |
| `layout()` | The last draw's `PlotLayout` (`area`, `center`, `rtl`, `x(id?)` and `y(id?)` giving each axis's value-to-px function, `rotation(id?)` giving a value's angle in degrees, and `radius(id?)` giving its px from the center). Null before a draw or at size 0. The px and angles are left to right, before the mirror |
| `destroy()` | Removes the root and the table and disconnects the `ResizeObserver`. Calling it twice is fine |

Marks (`PlotMark`) for `overlay` are `rect` (`radius`), `line`, `path` (`M`, `L`, `C`, `Z` only), `circle`, `text` (`anchor` `start`, `middle`, or `end`, `baseline`), and `clip` (marks cut to a box). A color is CSS color text or one `var(--name, fallback)`. Coordinates are left-to-right px, and the plot mirrors them in RTL.

The setters are `update` with one key. Code that changes several options at once (one render of a framework wrapper, for example) calls `update` once. Separate setters called in turn throw `RangeError` when an axis list and the series on it are removed together and the axes go first, or added together and the series go first.

When options, rows, or axes cannot be drawn, `createPlot`, `update`, and the setters throw `RangeError` before mounting or changing anything, and the screen keeps its previous state: a reference naming an axis id not there, an empty `plotToolbar` list, two series with one id, a second axis without an id, two axes with one id, a series naming a missing axis, series of different coordinates (axes and none), two kinds without axes, a log axis domain reaching 0 (`ScaleError`), a bar given a non-band x axis or a band y axis, two rows for one bar category, a rotation axis longer than one turn or of length 0, a radius axis without 0 <= `inner` < `outer` <= 1, a polygon grid on a rotation axis that is not band or point.

### Dataset and fields

`Field<R, V>` is a row key or a `(row, index) => V | null | undefined` function. A factory called inside series without a type argument (`bar({ value: 'design' })`) takes any key; give the row type (`bar<Week>({ ... })`) to check keys against `Week`. `createPlot` and the setters read every row on the spot; a resize does not read them again. A number value is a finite `number` only; `null`, `undefined`, `NaN`, infinities, and non-numbers are empty (no bar, `messages.noValue` in the table).

### Data connection (Grid, server computed values)

Grid and server values connect through recipes. Neither `createPlot` nor the Grid imports the other.

| Connection | Rules |
|---|---|
| Grid selected cells | The `records` of `selectedSeries(grid, options, time)` are the dataset, and each of its `series` is `bar({ value: (r) => line.value(r), label: line.label })`. The band axis field is the row name. `records` follow the Grid row order, so a sort reorders the bands and rows a filter hides drop out. `time` must be a time or date column id; it only drops out of the series and is not drawn |
| Grid pivot | One band per date cell of `getPivotSeries()`. The band name is the text the Grid writes for that cell (`Jan 2025` for `month`, `Q1 2025` for `quarter`), put on the row when the row is read. One bar per line (the total line included), side by side. The total line and average, min, and max values mean nothing stacked, so they are not stacked |
| Server computed values | The cells of the answer to a `loadComputed` pivot request go to the dataset rows as sent, one series per pivot column. Leave out the total line first in the result. A cell without the aggregate key is empty, not 0. Switching to a local computation on null is the consumer's rule (Server buckets section) |

| Rule | Content |
|---|---|
| Redraw | On the Grid's `onSelectionChange`, `onRowsChange`, `onColumnStateChange`, and after a new pivot, one `update({ series, dataset })`. It checks the series and rows together and draws once. Band names go on the rows when they are read, so the axis field reads no page state (such as the current pivot unit) |
| Limits | A Grid without a time or date column cannot read its selection through `selectedSeries`. A pivot without a date level outermost gets empty `getPivotSeries()`. |

### Axes (`PlotAxis`)

| key | Meaning | Default |
|---|---|---|
| `id` | What a series' `x`, `y` names | `x` or `y` for the first axis of a list; required from the second |
| `scale` | `band`, `point`, `linear`, `log`, `symlog`, `sqrt` | `band` for x, `linear` for y |
| `field` | A band or point axis's category of each row (text or number), a number axis's position of each row | For band and point axes, the row's place, from 1 |
| `categories` | A band or point axis's categories and their order. Without it, the `field` values in order of first appearance. Rows of other categories are not drawn | none |
| `min`, `max` | Ends of a number axis's domain. Without them, the axis joins its series' `extent` | none |
| `domainLimit`, `tickCount`, `tickInterval` | As `numberScale` takes them | `nice`, one per 50px, none |
| `reverse` | Reverses the range | `false` |
| `position` | `bottom`, `top` for x; `start` (left in LTR), `end` for y. `none` draws no axis but keeps the scale. Several axes on one side stack outward in list order | `bottom`, `start` |
| `label` | The axis title, and the first column head of the wide table on a category axis | none |
| `format` | Value text of ticks, the table, and announcements | Categories as they are, numbers in the `locale` |
| `size` | px of the axis band | x 28 (44 with a title), y 48 |
| `groups` | Outer rows of a multi-level band axis: functions from a category to its parent key (`bandGroups`) | none |
| `zoom` | `true` or a `PlotAxisZoom`: zoom, pan, and a zoom slider under an x axis. Needs the plot option `zoom: plotZoom()` (Zoom, pan, brush section below) | `false` |
| `brush` | Selects a range of the axis by drag or Shift and an arrow key. Needs the plot option `zoom: plotZoom()` (Zoom, pan, brush section below) | `false` |

| Rule | Detail |
|---|---|
| Layout | The drawing area is what the axis bands leave. A side without an axis keeps 8px. A y axis title adds a 16px row above the area and is written horizontally above the axis (the scene has no rotated text) |
| Grid | When the first x and first y axes are number axes, a line (`--fs-chart-rule`) crosses the area at each tick. Band and point axes have no grid |
| Tick text | The band's middle, the point, or the tick value. Overlapping text keeps every kth label (`fitLabels`). A band or point axis skips, before making or measuring any text, the neighbouring categories that even the shortest label (0 px on x, one line on y) could not sit 4 px apart from, so 10,000 categories make and measure at most one label per 4 px of axis, and kept labels are at most 4 px and one category wider apart than the densest even spacing. x text is pushed inside the plot |
| No domain | A number axis with no values to draw is not drawn |

### Polar axes (`RotationAxis`, `RadiusAxis`)

The axes of polar kinds. A rotation axis runs around the circle; a radius axis runs from the center out. Both share the keys of `PolarAxis<R>`: `id` (default `rotation`, `radius`), `scale` (default `band` for rotation, `linear` for radius), `field`, `categories`, `min`, `max`, `domainLimit`, `tickCount` (one per 50 px of radius, per 50 degrees of rotation), `tickInterval`, `reverse`, and `format` work as in the axes section above. `label` heads a category axis's table column and is not drawn. `position: 'none'` draws no axis line, ticks, or labels, and keeps the scale and the grid.

| Key | Axis | Meaning | Default |
|---|---|---|---|
| `start`, `end` | Rotation | Angles in degrees where the axis starts and ends. 0 is 12 o'clock, clockwise. With `end < start` the axis runs counter-clockwise. At most one turn, not of length 0 | 0, `start` + 360 |
| `inner`, `outer` | Radius | Where the axis starts and ends, as a share of the outer circle's radius, 0 <= `inner` < `outer` <= 1 | 0, 1 |
| `grid` | Radius | The first radius axis's grid at its ticks. `circle` draws circles (arcs), `polygon` polygons through the first rotation axis's categories (radar). `polygon` needs a band or point rotation axis | `circle` |

| Rule | Detail |
|---|---|
| Layout | The center is midway across. The outer radius is the largest that fits the rotation axes' arcs and the center, centered, in the height less 24 px at the top and bottom and in the width less 24 px at each side. A half turn (-90 to 90) puts the center at the bottom and uses the whole height. When a rotation label would cross a side edge the radius shrinks, but not below half its first value. `layout().area` is the square around the outer circle, and `center` is its middle |
| Band rotation | One step per category = arc length / category count. The gap between bands is 0.2 of a step and half that at each end, so the gaps are even around a whole turn. A category's angle is its band's middle (`layout().rotation()`). The first category sits half a step past `start` |
| Point rotation | Over a whole turn, step = 360 / category count; the first category is at `start` and the last does not fall on the first (radar). Over less than a turn, the first and last categories sit at the two ends |
| Number rotation | The domain spans `start` to `end`. Over a whole turn the last tick falls on the first, and its label is dropped |
| Grid | When the first radius axis is a number axis, a circle or polygon at each nonzero tick (`--fs-chart-rule`). A spoke at each tick of the first rotation axis (band middle, point, number tick) from the first radius axis's inner end to the outer circle. Both under the series |
| Axis marks | A rotation axis draws its line on the outer circle (a polygon with the polygon grid), ticks, and labels outside the circle. Labels above and below are centered; labels at the sides extend away from the circle. Overlapping labels keep every kth one (`fitLabels`). A radius axis draws its line and labels along the spoke at the first rotation axis's `start`, with labels on that spoke's counter-clockwise side (outside the arc when the arc is less than a turn) |
| RTL | The center is midway across, so the container's mirror (`width - x`) turns every angle the other way (clockwise becomes counter-clockwise). `layout()` angles are left to right |
| Pointer | Outside the outer circle there is no point. The category nearest the pointer's angle is found first, then the point of that category nearest the pointer |

A time axis is a `timeAxis(options)` value in the `x` list. It is a factory value rather than a `scale: 'time'` string, so the time code enters only a bundle that imports `timeAxis`.

| key | Meaning | Default |
|---|---|---|
| `time` | `Pick<TimeField<R>, 'read'>`. Each row's time (as `time` of `createChart` `records`). Rows without one are not on the axis | required |
| `id`, `position` (`bottom`, `top`, `none`), `label`, `size` | As in `PlotAxis` | `x`, `bottom`, none, 42 (58 with a title) |
| `zone` | IANA zone values are read and drawn in | runtime |
| `calendarSystem`, `hourCycle` | Calendar of tick text and month and year cells, hour notation | Defaults of the plot `locale` |
| `weekStart` | First day of week ticks (0 is Sunday) | 1 |
| `min`, `max` | Axis ends as `WallTime`. Without them, the whole days the values cover | none |

Ticks are the same two rows as the `createChart` time axis (`timeScale`). Each lower-row cell has a tick line and centered text; the upper unit row has text at the cell start; text that does not fit its cell is not drawn. As the first x axis it draws a grid line at each lower-row cell boundary. `layout().x(id)` takes a `WallTime` number. In the y list it throws `RangeError`.

### Common series options

Every factory takes these. Kind options are in the kind section.

| key | Meaning | Default |
|---|---|---|
| `id` | Unique in the plot | The kind's name and the list place (`bar-1`) |
| `label` | Legend, table head, announcements, summary name | `messages.series(place)` |
| `color` | A CSS color or `var(--name, fallback)` | Slot color `--fs-chart-series-1` to `8` |
| `format` | `(value: number) => string`. Value text of the table, announcements, and summary name | `Intl.NumberFormat(locale)` |
| `x`, `y` | Axis ids of a kind on axes | The first axis of each list |
| `rotation`, `radius` | Axis ids of a polar kind (`PolarOptions`) | The first axis of each list |
| `messages` | The kind's messages | English |

### Accessibility

| Rule | Detail |
|---|---|
| Structure | Root `div.fs-plot` holds the legend (an HTML list), the image box (SVG `role=img`, `tabindex=0`, `aria-label`; the empty and loading text is `aria-hidden`), and a live region (`role=status`). The root's next sibling is the table fallback `details` |
| Name | `messages.summary(name, parts)`, with `parts` each series' `describe` text in series order. With no value to draw, `messages.empty(name)`; while loading, `messages.loading(name)` |
| Keyboard | On the focused image, ArrowRight and ArrowLeft go to the next and previous point in the series (reversed in an RTL host), PageDown and PageUp a tenth of the series' points (at least 1) forward and back, Home and End to the series' first and last point, Ctrl+Home to the first series' first point, Ctrl+End to the last series' last point, ArrowDown and ArrowUp to the nearest category's point in the next and previous series (skipping series without points). A series without categories (scatter, a line on a number or time axis) goes to the point nearest in x. The first key goes to the first series' first point when it moves forward, and to the last series' last point when it moves back (ArrowLeft, ArrowUp, PageUp). At an edge the cursor stays. With Alt or Meta the key is ignored, and Ctrl is taken only with Home and End. Heatmap (cells), treemap, and sunburst (parents and children) have their own arrow keys |
| Live value | Each move announces the point, by default `messages.point(series name, point label, value text)`, so a bar says "Week 2, Build: 34" |
| Cursor | An `fs-chart-cursor` outline on the point. Hidden without focus. After a redraw it stays on the same series id and point: a treemap cursor stays on its node and a heatmap cursor on its cell when new values reorder them |
| Table fallback | When every series has its points on the same band or point axis, one wide table (caption: the plot's name; first column: the axis `label` or `messages.category`; a column per series, `messages.part(series, head)` for a series of several values). An empty cell is `messages.noValue`. Otherwise one table per series in the same `details` (caption: the series' name). Made only while open; closed, it holds no table. Empty data and loading hold no table either |
| Color | Series are named by the legend text and the table heads, never by color alone |

### RTL, CSS, messages

| Rule | Detail |
|---|---|
| RTL | The container's computed CSS `direction` is read once at creation. The whole plot is mirrored left to right, and arrow keys are reversed. The legend and table are HTML and flip with `dir`. `layout()` px are left to right, before the mirror |
| Text direction | Each svg text, legend text, table caption, and cell takes the direction of its first strong letter, as `dir=auto` does. So "3 reviews" on an RTL page does not read "reviews 3", and "3 סקירות" on an LTR page does not put the digit first |
| Long y labels | A y tick label wider than the axis (`size`, default 48px) is cut to the axis less the 6px tick and gap, as its first letters and `…`. When not even one letter fits it is left out. Its first letter is never cut off outside the plot |
| Locale | Numbers are `Intl.NumberFormat(locale)` text, shares (pie, funnel) use `style: 'percent'`, and time axis dates use `dateText`. Axis ticks, value labels, legend steps, tables, the gauge's value text, and the values in summary names all use the locale's digits. The default English messages write counts (such as "5 values") in ASCII digits, so pages in other languages give message tables in that language |
| CSS | Default styles go once per root into `adoptedStyleSheets` of the container's root node, the document or a shadow root, as in `createChart`. No `<style>` element and no `style` attribute, so it works under a strict CSP (`style-src 'self'`) (Strict CSP section above). SVG colors are presentation attributes, where CSS variables resolve. The root class is `fs-plot` |
| CSS variables | Height `--fs-chart-height` (240px by default, legend included), series slots `--fs-chart-series-1` to `8`, axis lines `--fs-chart-axis`, grid `--fs-chart-rule`, text `--fs-chart-text`, brush selection `--fs-chart-brush`. Names and defaults as in the CSS variables section above |
| Messages | Container text is `PlotMessages` (`plot`, `summary`, `empty`, `emptyText`, `loading`, `loadingText`, `table`, `category`, `series`, `part`, `point`, `noValue`, `zoom`, `shown`, `brushed`), with English defaults `DEFAULT_PLOT_MESSAGES`. Kind text is the factory's `messages` option (bar: `BarMessages` `describe`, defaults `DEFAULT_BAR_MESSAGES`). `partMessages` of the plot sets the texts of every kind at once, by kind (`{ bar: {...}, toolbar: {...} }`), and the factory's own `messages` win |

### Zoom, pan, brush (`zoom`, `brush`)

```ts
import { bar, createPlot, plotZoom } from 'flowact/chart';

const plot = createPlot(container, {
  dataset: months,
  x: [{ field: 'month', zoom: true, brush: true }],
  y: [{ zoom: { min: 5 } }],
  series: [bar({ value: 'closed' })],
  zoom: plotZoom(),
  zoomed: [{ axis: 'x', from: 6, to: 18 }],
  onZoomChange: (zoom) => other.setZoom(zoom), // links two charts; setZoom calls no onZoomChange, so they do not loop
  onBrush: (range) => grid.filter(range),
});
```

Toolbar zoom buttons are `PlotTool`s that call `setZoom`. The view they start from comes from `onZoomChange` and the buttons' own values.

```ts
let shown = { axis: 'x', from: 0, to: months.length };
const zoomBy = (plot: Plot<Month>, factor: number) => {
  const width = Math.min(months.length, Math.max(1, Math.round((shown.to - shown.from) * factor)));
  const from = Math.min(Math.max(0, Math.round((shown.from + shown.to - width) / 2)), months.length - width);
  shown = { axis: 'x', from, to: from + width };
  plot.setZoom(width === months.length ? [] : [shown]);
};
createPlot(container, {
  // ...
  zoom: plotZoom(),
  onZoomChange: (zoom) => (shown = zoom.find((r) => r.axis === 'x') ?? { axis: 'x', from: 0, to: months.length }),
  toolbar: plotToolbar([
    { label: 'Zoom in', run: (plot) => zoomBy(plot, 0.5) },
    { label: 'Zoom out', run: (plot) => zoomBy(plot, 2) },
    { label: 'Reset zoom', run: (plot) => zoomBy(plot, Infinity) },
  ]),
});
```

| Rule | Behavior |
|---|---|
| Turning it on | The plot option `zoom: plotZoom()`, plus `zoom: true \| PlotAxisZoom` and `brush: true` on an x or y axis (`PlotAxis`, `timeAxis`). An axis with `zoom` or `brush` and no `plotZoom()` makes `createPlot`, `update`, and the setters throw `RangeError` before drawing. Polar axes have neither. `PlotAxisZoom` is `min` (narrowest view in axis values; default 1 category, 2 on a point axis, an hour on a time axis, a hundredth of a number axis's drawn length; 0 or less is the default), `slider` (zoom slider under an x axis, default `true`; `plotOverview()` draws the whole plot small in it, see below), and `filter` (`keep` by default, or `discard`) |
| Values (`PlotRange`) | `{ axis, from, to }`. `axis` is an x axis id, else a y axis id. Category places, half-open `[from, to)`, on a band or point axis; wall-clock ms on a time axis; numbers on a number axis. A range of an axis without zoom is ignored. A range outside the axis or narrower than `min` moves in and widens |
| Controlled state | The `zoomed` option, `setZoom(zoom)` (the same as `update({ zoomed: zoom })`), and `onZoomChange(zoom)`. The event fires only on user actions and gives every zoomed axis's view; `[]` when back at `0` or the whole axis |
| Keys | On the focused image, `+` (`=`) halves the visible width, `-` doubles it, `0` shows the whole axis. Every zoomable axis changes around its middle, and the first axis's view is announced with `messages.shown` |
| Pointer | Ctrl+wheel and a trackpad pinch keep the value under the pointer and double or halve per 100px of wheel. A horizontal wheel pans zoomed x axes. With no brush axis, a drag over the plot pans. Other wheels scroll the page. A band axis moves only by whole categories, so small wheel deltas add up until they make one |
| Touch | Two fingers over the plot zoom every axis with `zoom` and pan at once: the values under them stay under them. One finger pans the zoomed axes, or brushes. Where it has nothing to pan, it scrolls the page: everywhere while the whole axis shows, and up and down while only x axes are zoomed (`touch-action`). What two fingers do, the zoom slider, toolbar buttons with `setZoom`, and the keys do too. A plot whose y axis alone zooms has no slider, so give it buttons |
| Zoom slider | Under an x axis, as wide as the plot area. The window is the part shown, a `role=slider` named by `messages.zoom(axis label)`, with `messages.shown` as `aria-valuetext`. Dragging the window pans; each grip moves its edge. Arrow keys pan 1/10 of the window (at least one category on a band axis), PageUp and PageDown a window, Home and End to the ends. In RTL it starts at the right |
| Drawing | A band or point axis keeps all its categories and stretches its range so the categories in view fill the area. A number axis's domain is the view (`strict`); a time axis ticks the view. Series marks and value labels are inside the area `clip` along a zoomed direction. Tick labels outside the area are not drawn |
| Log, symlog, sqrt axes | Zoom and pan are computed in the space the axis's scale draws evenly. `+` and `-` keep the middle of the drawn view, ctrl+wheel keeps the value under the pointer in place, and a drag or a horizontal wheel pan follows the pointer. The zoom slider's track and window are shares of the drawn axis, so arrow keys pan a tenth of the drawn width and window and grip drags move in even drawn steps. A given `min` sets the narrowest view to the length that `min` is drawn at the axis's low end. On a log axis, a range starting at 0 or below is the whole axis. Values (`PlotRange`) stay in axis values. On linear, band, point, and time axes the values are the drawn space, so the same rules hold |
| Keyboard points | With `keep`, the table and the keyboard path hold every point. When the cursor moves to a point outside the view, the view pans to it (`onZoomChange`) |
| `discard` | Rows outside the view are left out and the rest read again, so other axes' domains (a value axis fits the values in view), the table, the keyboard path, and the image's name count only rows in view. A row's place is its band or point category, its number axis `field` number, or its time; rows without one stay. The zoomed axis keeps its categories and range. A field function's `index` is the row's place among the rows kept |
| Brush | A drag over the plot of more than 3px, or Shift with an arrow, Home, or End. One axis brushes: the first x axis with brush, else the first y axis. A band or point axis selects whole categories, a time axis whole tick cells, a number axis the values dragged. `onBrush(range)`, null when cleared; one call per drag. A click or Escape clears it. The selection (`--fs-chart-brush`) stays on the same values across zoom and new data. With the keyboard it runs from the value of the point where the Shift moves began to the new point's value, announced after the point with `messages.brushed`. On touch the image has `touch-action: pan-y`, so a horizontal drag brushes |
| Output | `plotScene` draws the same view and `discard` rows as the screen, with the series marks in the same clip |

#### Overview strip (`plotOverview`)

A zoom slider with the whole plot drawn small in it, so the reader sees what is outside the part shown.

```ts
import { createPlot, line, plotOverview, plotZoom, timeAxis } from 'flowact/chart';

createPlot(container, {
  dataset: days,
  x: [timeAxis({ time: keyField('on', isoDate), zoom: { slider: plotOverview() } })],
  series: [line({ value: 'orders', label: 'Orders' })],
  zoom: plotZoom(),
  zoomed: [{ axis: 'x', from: april, to: july }],
});
```

| Rule | Content |
|---|---|
| Turning it on | `slider: plotOverview(options?)` in the `zoom` of an x axis, in place of `true`. It is a zoom slider, so the keys, `zoomed`, `onZoomChange`, `setZoom`, `min`, and `discard` are as above, and it follows a zoom from the plot, the app, or another plot. An axis without it has the plain slider or none |
| Picture | The marks of every series on that axis over the whole of it, with the plot's y axes fitted to the values, without axes, labels, or references. Hidden series are not in it. It is drawn again for new rows, series, axes, or width, not for a zoom |
| Moving | A drag of the window with a pointer or a finger, its keys (arrows, PageUp, PageDown, Home, End), or a press on the strip beside it, which centers the window there |
| Resizing | A drag of an edge, `+`, `-`, and `0` on the window, or the two buttons, which halve and double the part shown. So no one has to drag |
| Buttons | Beside the strip, under the y axis, where that axis is at least 48px wide, else under the strip's end. 24px by 24px |
| Screen reader | The window is the slider above with its name and its range as the value. The picture is hidden from it, since the table has the values. A press and a button announce the range |
| Height | 40px, and 28px more with the buttons underneath, out of the plot's height |
| Output | `plotScene` has the strip and its window under the image, without the buttons |
| Messages | `OverviewMessages` (`zoomIn`, `zoomOut`), defaults `DEFAULT_OVERVIEW_MESSAGES`, as `messages` of `plotOverview` or `partMessages.overview` |

Limit. The picture is SVG even with `plotCanvas`, so an axis with more than about 10,000 bars or points has as many small elements in its strip. Use the plain slider there.

### Canvas renderer (`plotCanvas`)

```ts
import { bar, createPlot, plotCanvas } from 'flowact/chart';

createPlot(container, { dataset: days, series: [bar({ value: 'hours' })], renderer: plotCanvas() });
```

| Rule | Detail |
|---|---|
| Turning it on | `renderer: plotCanvas(limits?)`. A factory value like the time axis (`timeAxis`), so only a bundle that imports it carries the canvas code. `limits` is `CanvasLimits` (`points` default 100,000, `sizedPoints` 10,000, `rects` 10,000). A limit that is not a number 0 or more throws `RangeError` |
| Decision | Every draw counts the marks of the series. Past `points` bulk points (a scatter draws its points in bulk past 10,000), `sizedPoints` bulk points sized one by one (bubbles), or `rects` rectangles drawn one per data point (bars, heatmap cells, treemap nodes), the whole series layer goes on one canvas; otherwise the plot is SVG. Lines, areas, and sampled bar columns do not count |
| Layers | In the plot box, bottom to top: a grid SVG (`fs-plot-under`), the canvas (`fs-plot-canvas`), and the plot SVG (axes, value labels, overlay, cursor, `role=img`). The first two are `aria-hidden`. Text of the series stays in the plot SVG, so find (Ctrl+F) still reaches it |
| What stays the same | The name, keyboard points and live text, cursor, and table fallback come from the data points, as with SVG |
| Painting | Device pixel ratio times the px, at the same CSS size as the SVG. Colors resolve CSS variables at paint time |
| Repaint | Every draw (size, data, setters), and on a `matchMedia` change of `prefers-color-scheme`, `forced-colors`, or `resolution`. A CSS variable changed outside media (a theme switched by class) keeps the old color until the next draw; SVG changes at once |
| Difference from SVG | The same data drawn as SVG and on canvas match on screen within 1 device px. Marks on the canvas layer cannot be selected or queried in the SVG DOM |

Limit. A 10,000 cell heatmap or treemap is not past the default `rects` limit, so it draws as SVG even with `plotCanvas()`. Give a lower `rects` to draw it on canvas.

### Legend and hiding

```ts
import { bar, createPlot, line, plotLegend } from 'flowact/chart';

const plot = createPlot(container, {
  dataset: weeks,
  series: [bar({ id: 'build', value: 'build', label: 'Build' }), line({ id: 'plan', value: 'plan', label: 'Plan' })],
  legend: plotLegend({ position: 'end', toggle: true }),
  hidden: ['plan'],
  onHiddenChange: (hidden) => save(hidden),
});
plot.setHidden([]);
```

| Item | Content |
|---|---|
| Turning it on | `legend: true` (default) is a row of items above the plot: swatch and text only, line swatches drawn as squares, a continuous ramp entry as its text with an empty swatch. `legend: plotLegend(options?)` brings the place, direction, ramp, toggles, and click buttons, and only a bundle that calls it carries that code. `false` shows no legend |
| Place | `position` of `plotLegend` is `top` (default), `bottom`, `start`, or `end`. `start` and `end` follow the host's `direction`, so they swap sides in RTL. `direction` is `row` (wraps) or `column` (stacks); the default is `row` above or below and `column` at a side. A side legend takes at most 40% of the width and scrolls past that. A `toolbar` keeps the top row wherever the legend sits, and zoom sliders stay under the plot box. The grid of a side legend gives its own row only to the first two zoom sliders. With three or more x axes that zoom, the third slider and later ones overlap the second (limit) |
| Toggle | With `plotLegend({ toggle: true })`, series items are `button`s (`aria-pressed`) that click, Enter, and Space hide and show. Focus stays on the button across the redraw. A hidden item's swatch is a hollow ring in its series color (not color alone); its text is not struck. Off by default |
| Hiding | `hidden` holds series ids and, for kinds colored by category (pie, funnel), `PlotItem` points (`{ series, index }`, the index counting the series' rows with a category, fixed whatever is hidden. `highlighted`, `tooltipItem`, and their events count the same way, so an index names the same point after a point is hidden). A hidden series leaves before its kind reads, so stacks, shares, and number axis domains are of the rest, and it leaves the table, points, summary name, and keyboard. Its legend item stays so it can come back. Hiding a pie category hides it in every ring. Unknown ids are ignored. With every series hidden, the empty-data text shows and the legend stays |
| Controlled state | `hidden`, `setHidden(list)`, and `update({ hidden })` work without `plotLegend`, and none of them calls `onHiddenChange`; only a `plotLegend` toggle calls it with the new list. A hidden series is read alone for its legend items, so reading costs what it costs when shown |
| Line swatch | In a `plotLegend` legend, line (without area) and radialLine get a short line swatch, the rest a square. A `true` legend draws every swatch as a square |
| Color legend | A `colorMap` on bar, heatmap, or treemap shows a color legend in place of the series swatch. `continuous` is, in a `plotLegend` legend, one ramp (`role=img`, named `messages.step(min, max)`) with an evenly spaced tick at each colorMap color, both ends included; in a `true` legend, its text with an empty swatch. `piecewise` is an item per step (`step`, `below`, `above` texts), `ordinal` an item per value. Color legend items are not toggles; treemap top-level items are not either |
| Click event | With `onLegendClick` and a `plotLegend` legend, every item is a `button` and each press gives `{ series, index, label }`, `index` being the item's place among the series' legend items (a category, a color step). A toggle item changes the hidden list after the event. The continuous ramp is not a button. A `true` legend has no buttons, so it never calls it |
| Wrappers | `hidden` is a setter, sent through `update`. React and Svelte take `onHiddenChange` and `onLegendClick` props, Vue emits `hidden-change` and `legend-click`, Angular has `hiddenChange` and `legendClick` outputs. `onLegendClick` turns items into buttons, so it is passed only when a listener exists at creation. A new `plotLegend(...)` value in `legend` recreates the plot, so make it once outside the render |

### Animation (`animation`)

```ts
import { bar, createPlot, plotAnimation } from 'flowact/chart';

const plot = createPlot(container, { dataset: weeks, series: [bar({ value: 'hours' })], animation: plotAnimation() });
plot.setDataset(nextWeeks); // the bars move from their old heights to the new ones over 300ms
createPlot(other, { dataset: weeks, series: [bar({ value: 'hours' })] }); // no animation
```

| Rule | Behavior |
|---|---|
| Turning it on | `animation: plotAnimation()`. Default none. A factory value like the time axis (`timeAxis`) and `plotCanvas`, so only a bundle that calls it carries the animation code. Even with it, when the user prefers reduced motion (`prefers-reduced-motion: reduce`, read through `matchMedia` on each draw), or without `matchMedia` or the Web Animations API, the plot draws the final frame only |
| When | The first draw and `update` (`setDataset`, `setSeries`, `setAxes`, `setLoading` included). `update({ animation: undefined })` turns it off and `update({ animation: plotAnimation() })` on. A resize and a zoom or pan (`setZoom` and an `update` of `zoomed` alone included, since they follow the pointer or a linked chart) draw again without motion. A `ResizeObserver` call at the size already drawn (the first observe, for example) does not draw again |
| Pairing | The marks of the last draw and the new one pair by identity. A mark with `item` by its series id, its point's `key` (else its index), and its kind. Other shapes (grid, axis lines, a line series' line and area, overlay) by kind, `fill`, and `stroke`. Shapes of one identity pair in order. Text and `clip` have none and change at once |
| Motion | A paired `rect` moves `x`, `y`, `width`, `height`, `rx`; a `circle` `cx`, `cy`, `r`; a `line` by a `transform` that maps the new segment's box onto the old one; a `path` its `d` when the command structure is the same; all their `opacity`. An unpaired shape fades in from opacity 0 (every shape on the first draw). A `path` of another command structure (a pie slice whose arc passed 90 degrees and gained a `C`, a line with another number of points) and colors change at once, and a mark that is gone leaves at once. 300ms, `cubic-bezier(0.66, 0, 0.34, 1)` |
| DOM | Each draw writes the SVG attributes of the unanimated draw list at once. The motion is Web Animations on those elements (CSS properties of `Element.animate`), so code that reads attributes never sees a frame in between. No script runs per frame and nothing outside the plot box changes layout. WebKit has no CSS `d` animation, so there a path morph alone uses an SVG `<animate>` element inside the path, removed when it ends. Neither is blocked by a strict CSP (`style-src 'self'`) |
| Off | A draw whose series layer is on the canvas (`plotCanvas` past its limits), a draw with bulk scatter points, and a draw of more than 1,000 marks (axes, grid, and text included) do not move. The output scene and the Excel values are always the final list |
| Interrupted | A draw while a change plays starts from the last draw's end state, so fast changes jump once from the frame on screen |

### Tooltip (`plotTooltip`)

```ts
import { bar, createPlot, plotTooltip } from 'flowact/chart';

const series = [bar({ id: 'design', value: 'design', label: 'Design' }), bar({ id: 'build', value: 'build', label: 'Build' })];
const follower = createPlot(other, { dataset: weeks, series, tooltip: plotTooltip({ trigger: 'none', position: 'plot' }) });
createPlot(container, {
  dataset: weeks,
  series,
  tooltip: plotTooltip(), // every series' value at the week under the pointer
  onTooltipItemChange: (item) => follower.setTooltipItem(item), // the second plot shows the same week
});
```

| Rule | Detail |
|---|---|
| Turning on | `tooltip` takes a value `plotTooltip(options?)` makes. Without it there is no tooltip and no tooltip code in the bundle. An unknown `trigger`, `position`, or `sort` value throws `RangeError` |
| `trigger` | `axis`: every series' value at the category of the pointer or the keyboard's point (one row of the wide table). `item`: the one point hit. `none`: no pointer or key opens it, only `tooltipItem` and `setTooltipItem` (with the default trigger's rows). The default is `axis` when every shown series has its points on one band or point axis (the wide table's condition), else `item`. `axis` without such an axis acts as `item` |
| Finding the category | On a cartesian band or point axis, the category under the pointer; outside the plot area there is none. On a polar rotation axis, the category nearest the pointer's angle. On radialBar's radius bands with values as angles, the category of the ring under the pointer, so the tooltip does not open between rings |
| Finding the point | Bars, candles, slices, cells, nodes, and links: the point whose shape holds the pointer (a ring's hole is outside). Scatter: the closest point within `hitRadius`. Line: the point closest in x, of the series closest in y. Radar and radialLine: by the pointer's angle. A shape holding the pointer comes first, then a scatter point, then a line point; ties go to the point drawn on top. With `plotHighlight` on too, the tooltip and the highlight name the same point. SVG and canvas layers give the same answer |
| Rows | `TooltipContext` holds `item` (the pointer's or the keyboard's point, the one the highlight lights; under the axis trigger, when that point is not among the rows (no point there, an excluded series), the first row's point), `label` (the point's category or x as text, through the axis `format` as the table row head), and `rows`. A `TooltipRow` holds the series id, the point index (null where the series has no point at the category), the series name, the drawn color, the value heads, the values, and the value texts. Value texts use the series `format`, as the table cells do, and `messages.noValue` for none. A series of several values gets a line per value, named `messages.part(series, head)` |
| `sort`, `exclude` | `sort` is `none` (series order, default), `ascending`, or `descending`, by the first value, with rows without a value last. `exclude` lists series ids to leave out; their points open no tooltip |
| `position` | `pointer` (default): beside the pointer. `item`: beside the point (under the axis trigger, the box around the category's points). `plot`: at the top of the plot area beside the middle of the point or of the category's points. A tooltip opened without a pointer (keyboard, `setTooltipItem`) goes beside the point under `pointer` |
| Placement | Opens 8px after its anchor in the reading direction (right in LTR, left in RTL), or before it where it would cross the edge. Opens down from the anchor's top, or up from its bottom where it would cross the bottom. Clamped inside the plot box. Content a framework renders later is placed again through a `ResizeObserver` once it has a size |
| Content | By default a title (`label`) and a line per value (a `fs-chart-swatch` color, the name, the value) in `div.fs-chart-tooltip`. The title, each name, and each value are `dir="auto"`, so each takes the direction of its first strong letter (as the legend and tables do; "3 reviews" on an RTL page does not read "reviews 3"). When `tooltipContent(ctx)` returns a node, that node; text, that text; null, no tooltip at that point. A pointer moving over the same point moves the tooltip without making its content again |
| Controlled state | `tooltipItem` is the point open at creation, and `setTooltipItem(item)` (`update({ tooltipItem })`) changes it. It draws nothing new and only moves the tooltip. Under the axis trigger a point not among the rows (an excluded series) gives way to the first row's point. A point not shown hides it. It is a state apart from `highlighted`. When a controlled page passes back the point `onTooltipItemChange` gave it, the tooltip stays beside the pointer |
| Keyboard | Point keyboard navigation (Accessibility section above) opens the point's tooltip. Escape on the focused plot closes an open tooltip and takes the key (`preventDefault`); the same Escape clears a brush too. With no tooltip open and no brush, Escape goes on to the page. Escape closes a tooltip the pointer opened wherever the focus is. When the plot loses focus, a tooltip a key opened closes. A point Escape closed opens again only once the pointer is over another point |
| Pointer, touch | `pointermove` and `pointerdown` open it. It closes when a mouse or pen leaves the plot box. A touch tooltip stays after the finger lifts and changes on a tap elsewhere in the plot (an empty spot closes it). The pointer over the tooltip keeps it open (WCAG 1.4.13). Touch has no finger offset either (limit). The tooltip opens 8px after the touch point in the reading direction, as for a mouse (Placement row above) |
| Accessibility | The tooltip is `aria-hidden="true"`. Screen readers hear the same point from the keyboard navigation's live region; the tooltip repeats what the screen shows. Color is not the only cue (series name text) |
| CSS | `.fs-chart-tooltip` (border `--fs-chart-axis`, background `--fs-chart-surface`, text `--fs-chart-text`). It uses only the adopted stylesheet and CSSOM (`style.left`, `style.top`, swatch `style.background`), so it works under a strict CSP |
| Wrappers | React `renderTooltip` (portal), the Vue `tooltip` slot, Angular `<ng-template fsPlotTooltip let-tip>`, and the Svelte `tooltipContent` snippet render the content as framework components in the caller's tree (each wrapper README). `tooltip` recreates, `tooltipItem` is a setter, `onTooltipItemChange` a callback |

### Drill down (`plotDrill`)

A press on a bar, a slice, or another mark, or Enter on it, opens the level under it. A path above the plot goes back to any level, and Backspace goes back one.

```ts
import { bar, createPlot, plotDrill } from 'flowact/chart';

createPlot(container, {
  label: 'Orders',
  dataset: regions, // [{ name: 'North', orders: 44, cities: [{ name: 'Oslo', orders: 35 }, ...] }, ...]
  x: [{ field: 'name' }],
  series: [bar({ value: 'orders', label: 'Orders' })],
  drill: plotDrill<Region>({
    into: ({ row }) => (row?.cities ? { id: row.name, label: row.name } : null),
    load: ([region], { rows }) => ({ dataset: rows.find((r) => r.name === region.id)?.cities ?? [] }),
  }),
});
```

A level from a server, with axes and series of its own:

```ts
load: async (path, { signal }) => ({
  dataset: await (await fetch(`/orders?in=${path.map((step) => step.id).join('/')}`, { signal })).json(),
  x: [timeAxis({ time: keyField('day', isoDate) })],
  series: [line({ value: 'orders', label: 'Orders' })],
}),
```

The path is plain data. Save what `onDrillChange` gives and pass it as `drilled` the next time:

```ts
createPlot(container, { ...options, drilled: JSON.parse(saved), onDrillChange: (path) => save(JSON.stringify(path)) });
```

| Rule | Content |
|---|---|
| `into(mark, path)` | Gets what `onPress` gets of the mark, without the event, and the path it is on. Gives the step the mark opens, or null for a mark with nothing under it, whose press goes to `onPress`. A press that opens a level does not. It is asked for each mark the pointer or the keyboard comes to, so keep it quick |
| `load(path, { rows, signal })` | Gives the level at `path` (`DrillLevel`: `series`, `dataset`, `x`, `y`, `rotation`, `radius`, `references`), or a Promise of it. An option left out is the plot's own, so an empty list, such as `rotation: []`, takes one away. `rows` is the plot's own `dataset`. `signal` aborts when the reader goes elsewhere before the level has come, and what comes late is not drawn |
| Loading | The plot shows its loading state, and the path and Backspace already go back |
| Failure | A Promise that fails, or a level that cannot be drawn, shows `messages.failed` with a button that calls `load` again. The message is announced. A `TypeError`, `ReferenceError`, or `SyntaxError`, which is a mistake in code, also goes to the page as an uncaught error |
| `drilled`, `setDrill`, `onDrillChange` | The reader's moves are reported, before a level that loads has come. `update({ drilled })` with the path shown does nothing, so an app may give back the path it got; `setDrill` loads it again, for a level whose server data changed |
| New rows | `update` of `dataset`, `series`, or an axis changes the first level. A level `load` gave at once is made again from a new `dataset`; one that came from a Promise stays |
| Other state | A zoom, a highlight, a tooltip, and hidden slices end with their level, and their change events say so. A hidden series stays hidden on levels that have its id |
| Keyboard | The focus stays on the plot. On a new level the first arrow key goes to its first point; back on the level above, the cursor is on the mark that was opened. Backspace on the first level does nothing |
| Screen reader | A mark with a level under it is read with `messages.opens`, such as "Oslo, Orders: 35. Enter opens it". The level that shows is announced, as "Oslo, level 3". The path is a `nav` named `messages.path` |
| Name, table, output | The plot's name has the path in it ("Orders, North, Oslo"): the image, the table's caption, the title of `plotScene`, and the sheet of `plotSheet` are of the level shown. The path's buttons and a failure's message are not in an output |
| Marks without an element | As for `onPress`, a pointer finds no mark in points drawn in bulk or on a canvas; the keyboard does |
| Messages | `DrillMessages` (`path`, `name`, `opened`, `opens`, `failed`, `retry`), defaults `DEFAULT_DRILL_MESSAGES`, as `messages` of `plotDrill` or `partMessages.drill` |

### One cursor over several plots

Plots with the same months, days, or numbers on an axis show where the reader is in any of them: a dashed line in each, and the tooltip of each that has one. Make one cursor and pass it to every plot:

```ts
const cursor = plotCursor();
const x = [{ field: 'month' }];
createPlot(upper, { dataset: months, x, series: [bar({ value: 'sold', label: 'Sold' })], tooltip: plotTooltip(), cursor });
createPlot(lower, { dataset: months, x, series: [line({ value: 'price', label: 'Price' })], tooltip: plotTooltip(), cursor });
```

| Rule | Content |
|---|---|
| Axis | A plot follows on its first x axis, or on its first y axis where the categories are there. A category goes to the plots that have it, a wall-clock time to those with a time axis, and a number to those with a number axis. The plots need not have the same rows, width, or zoom. A polar plot and a pie take no part |
| Pointer, touch | The category under the pointer. On a time or number axis the point of a line or a range area nearest to it, else the place itself. A tap keeps it shown until a tap elsewhere, as for the tooltip |
| Keyboard | The point the keyboard cursor is on |
| Tooltip | Of the same series id where the plot has it there, else of the first series with a point. On a time or number axis the nearest point of a line or a range area. `onTooltipItemChange` is called only in the plot the reader is in |
| Putting it away | Escape, the pointer leaving, and the focus leaving, in every plot at once |
| Screen reader | Only the plot with the focus speaks |
| Unlinking | `update({ cursor: undefined })`, another cursor in its place, or `destroy()`. The plot's listeners go with it |
| Output | The line is not in the PDF, the images, or the sheet |

With `zoomed` and `onZoomChange` the same plots also zoom together ([Zoom, pan, brush](#zoom-pan-brush-zoom-brush)).

### Output (`plotScene`)

Turns the plot as currently drawn into an `flowact/export` scene. Every kind, drawn as SVG or on canvas, goes out to SVG, PDF, PNG, and print the same way.

```ts
import { plotScene } from 'flowact/chart';
import { paginate, readFont, toPdf, toSvg } from 'flowact/export';
import { printPages, toPng } from 'flowact/dom';

const scene = plotScene(plot, { fonts: [readFont(bytes)] }); // theme 'screen', title defaults to the plot label
const svg = toSvg(scene, { fonts: 'embed' });
const pdf = await toPdf(paginate(scene, { size: 'A4' }));
const png = await toPng(scene); // needs img-src blob: under a strict CSP
printPages(paginate(scene));
```

| Put in the scene | Content |
|---|---|
| Legend | A `paragraph` group above the figure. The screen legend items, drawn with the screen's swatches and text, wrapping lines at the plot width. The plain list (`legend: true`) draws color boxes and text (a ramp entry too gets an empty box and its text). A `plotLegend` legend draws a line series' swatch as a 14×2 px line, a continuous color map entry as the screen ramp's color steps (`SceneRect`s of the color map read at 9 places, in a `figure` group named by the ramp text, at least 120 px wide) with its ticks spread end to end under it, and a toggle's hidden series or category item with a hollow ring swatch in its color (no strike-through). Limits. The `position` and `direction` of `plotLegend` are not followed, the legend is always a row above the figure, and the ramp has no 2 px rounded ends |
| Figure | A `figure` group named by the screen svg's `aria-label`. Drawn again at the last draw size, with the grid, series, axes, labels, and overlay in the same order. Only text widths are measured with the `hmtx` of `fonts` |
| Mark mapping | `rect` to `SceneRect`, `line` to `SceneLine` (a line without stroke is not drawn, as on screen), `path` to `ScenePath`, `circle` to a `ScenePath` of four `C` curves, `clip` to `SceneClip`, `text` to `SceneText` (`central` takes its baseline from the font ascent and descent), bulk scatter points to one circle `ScenePath` or square `SceneRect` per point. Coordinates are rounded to 0.01 px, the same numbers as the SVG attributes |
| Table fallback | After the figure, a caption paragraph and a `table` group (`row`, `header`, `cell`) per table, with the screen table heads and cell text. Wide tables or a table per series, the heatmap matrix, and the sankey node and link tables match the screen. Page cut points (`bands.rows`) are below the legend, below the figure, and at row boundaries, so A4 pages never split a row |
| Colors | Follow `theme`, either the CSS variables of the plot root or the code defaults, converted to the `#rrggbb` and `rgb()` the PDF writer reads (in a browser any CSS color through a canvas, without a DOM `#rgb` spelled out) |
| RTL | Mirrored like the screen. The scene `direction` is `'rtl'` and text `anchor` swaps as in the screen svg. When a table is wider than the figure, the figure sits at the right edge. `toPdf` draws in bidirectional order |

Left out. The keyboard cursor, tooltip, focus outline, loading text, animation frames (SVG attributes always hold the final values, so the scene takes the final list), and the canvas element itself. A plot of size 0 (hidden host) gives the legend and tables without a figure. A loading plot gives an empty figure. When the screen font and the scene font measure text differently, layout that depends on text width (polar radius, the room for funnel side labels, dropping text that does not fit) is decided again with the scene font. Call the scene function in the browser where the plot lives. A bundle with only `plotScene` carries no `createPlot`, and a `createPlot` bundle carries no `plotScene`.

### Excel value table (`plotSheet`)

Turns the plot's table fallback into a `flowact/export` sheet. Cells hold values, not screen text, so Excel computes and sorts them regardless of locale. The browser caller passes the picture as a PNG it made.

```ts
import { plotScene, plotSheet } from 'flowact/chart';
import { readFont, toXlsx } from 'flowact/export';
import { toPng } from 'flowact/dom';

const scene = plotScene(plot, { fonts: [readFont(bytes)] });
const png = new Uint8Array(await (await toPng(scene)).arrayBuffer());
const xlsx = await toXlsx({ sheets: [plotSheet(plot, { png, width: Math.ceil(scene.width), height: Math.ceil(scene.height) })] });
// Values only, without a picture: plotSheet(plot). Reads no DOM
```

| On the sheet | Details |
|---|---|
| Tables | The tables the screen table fallback opens now (wide table, a table per series, the heatmap matrix, the sankey node and link tables, the treemap path table, the gauge value table). Hidden series and points outside the zoom drop out as they do from the screen tables |
| Layout | One table: a bold head row and value rows, with the head row frozen. Several: per table an empty row (none before the first), a bold caption row, the head row, and value rows. The sheet name is the plot label |
| Value cells | A number is a number cell holding the stored value (digits not passed through `format`, share columns as 0 to 1). No value is an empty cell |
| Category and x cells | A band or point axis category keeps its own value (text as text, a number category as a number). A number axis x is a number cell. A time axis x is a date cell at 00:00, else a date-time cell, and ISO text outside Excel's years (the `chartSheet` rule). Pie and funnel categories, sankey nodes, treemap paths, and scatter color categories are text cells |
| Picture | The second argument `{ png, width, height, alt? }`. It sits right of the widest table, one column apart, at the second row. Without `alt` it is named by the screen svg's `aria-label` |

A bundle with only `plotSheet` carries no `createPlot`, and a `createPlot` bundle carries no `plotSheet`. Cell values sit in the same rows and columns as the screen table text.

### Highlight and fade (`highlight`)

Highlights the point under the pointer or the keyboard cursor and fades the rest. To link two plots, one plot's `onHighlightChange` calls the other's `setHighlight`. `setHighlight` and `update({ highlighted })` call no event, so two plots that call each other do not echo.

```ts
import { bar, createPlot, line, plotHighlight } from 'flowact/chart';

const bars = createPlot(a, { ...opts, series: teams.map((t) => bar({ ...t, value: t.id })), highlight: plotHighlight({ scope: 'series', fade: 'global', axis: 'band' }), onHighlightChange: (item) => lines.setHighlight(item) });
const lines = createPlot(b, { ...opts, series: teams.map((t) => line({ ...t, value: t.id })), highlight: plotHighlight({ fade: 'series', axis: 'line' }), onHighlightChange: (item) => bars.setHighlight(item) });
```

| Item | Behavior |
|---|---|
| Turning it on | `highlight: plotHighlight(options?)`. `options` is a `PlotHighlightOptions` (`scope`, `fade`, `axis` below). Default none. Without it the pointer and the keyboard highlight nothing, `highlighted` and `setHighlight` draw nothing, and `onHighlightChange` is never called. The keyboard cursor and its live text, the table fallback, and the image's name stay in the container without `plotHighlight` |
| `scope` | `item` (default) highlights the point alone and outlines its marks in `--fs-chart-text` at 2 px. Points without a mark of their own (a sampled line, bulk scatter points) get an outline at their place. `series` highlights the whole series. `none` highlights nothing |
| `fade` | `none` (default); `series` fades the rest of the point's series; `global` fades every series mark not highlighted. A faded mark's `opacity` is 0.3 times its own (an SVG presentation attribute) |
| `axis` | `none` (default); `band` fills the point's category on its category axis, one step wide, with `--fs-chart-area` (under the grid); `line` draws a dashed line through the category's middle (above the series). Cartesian axes add a label with the category's text on the axis (`--fs-chart-text` background, `--fs-chart-surface` text). On a rotation category axis, as in radar, the band is a sector from the center to the outer circle and the line is the category's spoke; on a radius category axis, a ring and a circle. Polar axes add no label, since the axis text already names the category. A point without a category axis (scatter, pie) has no axis highlight |
| Controlled state | `highlighted?: PlotItem \| null` (`{ series: series id, index: point index }`, in table row order; for pie and funnel the row index `hidden` uses). `setHighlight(item)`, `update({ highlighted })`. A point not drawn draws nothing, and the state stays |
| Event | `onHighlightChange(item \| null)`: when the pointer moves to another point or leaves the plot, when the keyboard cursor moves, and when focus leaves the image. Not for the same point |
| Finding | The pointer finds a point as the tooltip does (Finding the point in the Tooltip section above), and with both on they name the same point |
| Lines | Series fade reaches the lines and areas of a line series and the polygons of a radar |
| Canvas | When the series layer is on a canvas, the canvas is not painted again. Fade does not apply; the outline, axis line, and label go on the svg above, and the band on the grid svg under the canvas (`fs-plot-under`) |
| Animation | A highlight changes attributes of the drawn elements and does not draw again, so it plays no change animation (`animation`) |
| Points outside the zoom view | When `setHighlight` or `highlighted` names a point outside the zoom view, the outline and the axis line draw outside the zoom clip (limit). The pointer does not reach points outside the view, and the keyboard cursor pans to a point outside the view so that it shows, so neither of them causes it |
| CSP | Every mark is SVG presentation attributes and the class `fs-plot-highlight`. No `style` attribute and no `<style>` element |

### Error bars

A whisker shows how far a value may be off. `bar`, `line`, and `scatter` take it in `error`.

```ts
createPlot(container, {
  label: 'Seconds to open a page',
  dataset: pages, // [{ page: 'Home', mean: 1.2, spread: 0.3 }, ...]
  x: [{ field: 'page' }],
  series: [bar({ value: 'mean', label: 'Seconds', error: errorBars({ margin: 'spread' }) })],
});
```

| option | Meaning | Default |
|---|---|---|
| `margin` | How far the value may be off either way, such as a standard deviation or half a confidence interval. Its sign is not read | none |
| `low`, `high` | In place of `margin`, the ends themselves, as values of the axis: `errorBars({ low: 'least', high: 'most' })`. The smaller is the low one. With one of them the whisker goes to that side only | none |
| `color` | The whiskers' color | The text color on bars, the point's color on a line and a scatter |
| `messages` | `ErrorBarMessages` (`value`, `low`, `high`, `say`) | `DEFAULT_ERROR_BAR_MESSAGES` |

| Rule | Content |
|---|---|
| Direction | Along the value axis: upright, or along x for bars on a band y axis. On a scatter the whiskers are of y |
| Value axis | Holds the ends of the whiskers. On a log axis an end of 0 or below goes to the low end of the axis |
| No error | A row without a finite number for it has no whisker |
| Stacks | A series with both `stack` and `error` is a `RangeError` |
| Labels | A bar's `labelPlacement: 'outside'` puts its text where the whisker is. Use `center`, or show the values in the tooltip |
| Many points | Past 2 points per px the whiskers are drawn as px columns |
| Points, tooltip, table | The low and the high end are two more values of the point, and two more columns. Announced as "Home, Seconds: 1.2, from 0.9 to 1.5" |

### References and toolbar (`referenceLine`, `plotToolbar`)

```ts
import { bar, createPlot, plotToolbar, referenceArea, referenceLine, referencePoint } from 'flowact/chart';

createPlot(container, {
  dataset: months,
  x: [{ field: 'month' }],
  series: [bar({ value: 'orders', label: 'Orders' })],
  references: [
    referenceArea({ y: [60, 80], label: 'Target band', labelAt: 'start' }),
    referenceLine({ y: 85, label: 'Goal', dash: [4, 3] }),
    referenceLine({ x: 'Jun', label: 'Release' }),
    referencePoint({ x: 'Dec', y: 92, label: 'Peak' }),
  ],
  toolbar: plotToolbar([
    { label: '3 months', run: (plot) => plot.setDataset(months.slice(-3)) },
    { label: 'All', run: (plot) => plot.setDataset(months) },
  ]),
});
```

| Rule | Detail |
|---|---|
| Turning on | `references` and `toolbar` are factory values, as the time axis (`timeAxis`) and `plotCanvas` are, so their code enters only a bundle that imports them. Cartesian plots only. Axis ids are checked when `createPlot` and the setters read the rows, with a `RangeError` for one not there (a plot without series has no axes, and checks and draws nothing) |
| `referenceLine` | One of `{ x }` or `{ y }` (a number, a time axis's wall value, or a category). `axis` (default the first axis of that direction), `label`, `labelAt`, `color` (default `--fs-chart-text`), `dash` (px list, default solid). A 1px line from end to end of the area; a category's at its band's middle. A value outside the area or a category not on the axis is not drawn |
| `referenceArea` | `{ x: [a, b] }` or `{ y: [a, b] }`, ends in either order. A category end covers its band and half the gap on each side, so neighboring categories' areas meet. Cut to the area box; not drawn when wholly outside. Color `--fs-chart-area` (`color` replaces it) |
| `referencePoint` | `{ x, y }`, `xAxis`, `yAxis`. A 4px radius dot with a surface-colored stroke. Not drawn outside the area |
| Labels | `labelAt` is `start`, `middle`, or `end` (default `end` for lines and areas, `middle` for points). A horizontal line's label is at its left, middle, or right, 5px above the line (below it where the area's top would cut it). A vertical line's is at its top, middle, or bottom, 5px right of the line (left of it at the area's right edge). An area's is centered in the band. A point's is 10px above it, starting at, centered on, or ending at the point. 12px text, left out where it does not fit (the text rule). Mirrored with the plot in RTL, so `start` is on the right |
| Layers | Areas go under the grid; lines, points, and every label go over the series and under the axes. References do not count toward the `plotCanvas` limits |
| `plotToolbar` | A list of `PlotTool<R>` (`label`, `run(plot)`, `icon`) and `options.messages`, `options.icons` (`ToolbarMessages` with `toolbar(plot name)`, default `DEFAULT_TOOLBAR_MESSAGES`, "<name> tools"). `button`s in `div.fs-plot-toolbar` (`role=toolbar`, `aria-label`), the root's first child. A click, Enter, or Space calls `run(plot)`. Buttons align to the end (right in LTR, left in RTL). Given an `icon` (`zoom-in`, `zoom-out`, `reset`, `download`), the button becomes an icon and `label` becomes `aria-label` and `title` (Icons section below) |
| Toolbar keyboard | Roving tabindex: one button is in the tab order (the first at the start, then the last one focused or pressed). ArrowRight and ArrowLeft go to the next and previous button in visible order, wrapping (reversed in an RTL host); Home and End go to the first and last. Ignored with Alt, Ctrl, or Meta. Tab leaves the toolbar for the image |
| Button recipes | A range button calls `setDataset` (above) or the zoom state's setter; an export button calls an output function (`plotScene`). Zoom buttons (in, out, reset) are `PlotTool`s calling the zoom setter too, and the toolbar holds no zoom code. There is no pressed state (`aria-pressed`) |
| Changing | `references` changes through `update({ references })`, which checks the axis ids again and draws once. The four wrappers send this prop to `update` and do not recreate the plot. `toolbar` has no setter, so a wrapper recreates the plot when it changes; do not pass a new `plotToolbar(...)` on every render |

### Kinds

Each kind's options, drawing, point order, table columns, and name.

#### bar

Bars. Value field `value` (a number per row). Of the two axes a series is on, the band one is the category axis and the number one the value axis: a band x axis gives vertical bars, a band y axis horizontal bars (there is no direction option; two band axes or none is a `RangeError`). A band y axis runs bottom up, and the axis `reverse` puts the first category on top. One bar per category; bar and rangeBar series on the same category axis split the band into slots side by side, and bar series with the same `stack` text share one slot, stacked. A slot is band width / (slots + (slots - 1) x 0.1) wide with 0.1 of a slot between slots. A bar runs from 0 to its value (from the axis's low end on a log axis), and a value past the value axis's domain stops at its end. An empty value draws no bar.

```ts
createPlot(container, {
  dataset: weeks, // [{ week: 'Week 1', design: 3, build: 6, test: -2 }, ...]
  x: [{ field: 'week' }],
  series: [bar({ value: 'design', stack: 'team' }), bar({ value: 'build', stack: 'team', labels: 'total' }), bar({ value: 'test', stack: 'team', radius: 3 })],
});
createPlot(container, {
  dataset: weeks,
  x: [{ scale: 'linear' }],
  y: [{ scale: 'band', field: 'week', reverse: true }],
  series: [bar({ value: 'build', labels: 'value', labelPlacement: 'outside' })],
});
```

| option | Meaning | Default |
|---|---|---|
| `value` | The row's value. A value that is not a finite number draws no bar | required |
| `stack` | Bar series on one category axis with the same text stack in one slot, by the stacking rules above (`stackOffset`, `stackOrder` below) | not stacked |
| `stackOffset` | `diverging` (positive values up from 0, negative values down from 0), `none` (each series starts where the one below ends; a negative value steps back down), `expand` (divided by the category's sum of magnitudes, so it spans 1). The stack's first series sets it; another value on a later series is a `RangeError` | `diverging` |
| `stackOrder` | Which series is at the base: `none` (series order), `reverse`, `appearance` (the series whose largest value comes first), `ascending` (smallest sum), `descending`. Same rule as `stackOffset` | `none` |
| `labels` | Value labels. `'value'` writes the value with the series `format`; a function `(value, category) => string \| null \| undefined` gives the text (none for null or an empty string); `'total'` puts the stack's sum at each category past the stack's end (the top or right end for a sum of 0 or more, the bottom or left end otherwise). `'total'` draws only where its series has a value, so give it to one series with a value at every category | none |
| `labelPlacement` | `center`: the bar's middle. `outside`: 4 px past the value end, moved inside by the value end when that would leave the plot area. A label that fits in neither place is not drawn (it fits with its text plus 4 px each side along the bar and the 11 px font or its width across). `'total'` always follows the `outside` rule | `center` |
| `colorMap` | Each bar's fill from its value (`ColorMap<number>`: continuous, piecewise, ordinal). A value the map does not name takes the map's `unknown`, else the series `color` | series `color` |
| `radius` | px corner radius of the value end (at most half the bar's shorter side). In a stack only the outer piece of each side is a rounded `path`; the others stay `rect` | 0 |
| `minSize` | px a bar is at least long, grown away from 0. Not for a value of 0 or a stacked bar | 0 |
| `error` | `errorBars(options)`: whiskers, see [Error bars](#error-bars). Not with `stack` | none |
| `messages` | `BarMessages` (`describe`, `start`, `end`, `range`) | `DEFAULT_BAR_MESSAGES` |

| Rule | Content |
|---|---|
| Label colors | Outside text uses `--fs-chart-text`, text inside a bar `--fs-chart-surface`. Labels draw above every series' marks and the axes |
| Sampling | When a bar is narrower than 1 px (10,000 categories, say), each series draws one 1 px `rect` per px column of the category axis, from the lowest end to the highest end of the bars in it. `colorMap`, `radius`, and labels do not apply then. Points, the table, and the keyboard stay one per category |
| Points | Category order, one per category with a value. Values are those before stacking. Announced as "Week 1, Design: 3" |
| Keyboard | The default (on horizontal bars too, ArrowRight and ArrowLeft move to the next and previous category of the series, ArrowDown and ArrowUp to the next and previous series) |
| Table | The wide table. Its first column is the category axis `label` (the y axis for horizontal bars) |
| Legend | One square swatch per series. A `colorMap` legend is in the Legend and hiding section |
| Name | `messages.describe(series, value count, first, last, lowest, highest)`. Default "Design: 5 values, first 12, last 4, lowest 4, highest 15" |
| Errors | Two rows for one category, a different `stackOffset` or `stackOrder` within a stack, and series of one stack on different value axes are `RangeError`. A `colorMap` that does not work is a `ScaleError` |

#### rangeBar

Bars from a start value to an end value. Value fields `start` and `end`. It is the bar kind (its default id is `bar-n` too), so it takes slots beside the bar series on the same category axis, and its direction, `colorMap` (whose value is `end - start`), `radius` (all four corners), `minSize` (grown both ways from the middle, also for `start == end`), and `messages` work as for bar. It has no `stack`. A row with either value empty draws no bar; `start > end` is a `RangeError`. The value axis domain does not take 0.

```ts
createPlot(container, {
  dataset: phases, // [{ phase: 'Design', start: 0, end: 12 }, ...]
  x: [{ scale: 'linear', label: 'Day' }],
  y: [{ scale: 'band', field: 'phase', reverse: true }],
  series: [rangeBar({ start: 'start', end: 'end', label: 'Span', labels: 'value', labelPlacement: 'outside' })],
});
```

| Rule | Content |
|---|---|
| Labels | `labels` (`'value'`, or a function as for bar, called once per end) labels both ends. `outside` puts each past its end (inside by that end when that leaves the plot), `center` inside by each end. Each label fits against its half of the bar |
| Points | Category order, with the values `start` and `end`. Announced through `messages.range(start text, end text)`, as "Design, Span: 0 to 12" |
| Table | Two columns per series in the wide table (`messages.part(series, start)`, by default "Span: Start" and "Span: End") |
| Name | `messages.describe(series, value count, first start, last end, lowest start, highest end)` |

#### bullet

A value against its target, one bar per category, with grades such as poor, fair, and good behind it. It says in one line what a gauge needs a dial for. The axes, the direction, and the bar's place in its band are those of bar.

```ts
createPlot(container, {
  label: 'Goals of the shop',
  dataset: goals, // [{ goal: 'Orders', now: 71, plan: 80, low: 40, fair: 70, good: 100 }, ...]
  x: [{ scale: 'linear' }],
  y: [{ scale: 'band', field: 'goal', reverse: true }],
  series: [bullet({ value: 'now', target: 'plan', label: 'Now', ranges: [{ to: 'low', label: 'Low' }, { to: 'fair', label: 'Fair' }, { to: 'good', label: 'Good' }] })],
});
```

| option | Meaning | Default |
|---|---|---|
| `value` | The row's value, a bar from 0. A row whose value is not a finite number draws nothing | required |
| `target` | The row's target, a line across the bar | none |
| `ranges` | The grades from the lowest up, each a `to` field, a `label`, and a `color`. A grade starts where the one before it ends, the first at 0. Without a color they are greys of the theme, lighter with each grade (`--fs-chart-axis`, `--fs-chart-rule`, `--fs-chart-grade`) | none |
| `messages` | `BulletMessages` (`describe`, `value`, `target`, `say`) | `DEFAULT_BULLET_MESSAGES` |

| Rule | Content |
|---|---|
| Shapes | The grades take the whole band, the bar 0.4 of it, and the target 0.7. The value axis holds 0, the values, the targets, and the grades |
| Points and keyboard | One per category with a value, as for bar. Announced as "Orders, Now: 71, target 80" |
| Table | A column for the value, one for the target, and one per grade |
| Name | `messages.describe(series, value count, how many reach their target)` |

#### boxPlot

How values are spread, one box per category: the box holds the middle half, the line in it is the median, the whiskers reach the ends, and a value far from the rest is a point of its own. The axes, the direction, and the box's place in its band are those of bar, so several series stand side by side.

Give the numbers you have, one row per category:

```ts
createPlot(container, {
  label: 'Days to close a request',
  dataset: teams, // [{ team: 'North', low: 1, q1: 3, mid: 4, q3: 6, high: 9, far: [14] }, ...]
  x: [{ field: 'team' }],
  series: [boxPlot({ low: 'low', q1: 'q1', median: 'mid', q3: 'q3', high: 'high', outliers: 'far', label: 'Days' })],
});
```

Or give the raw values, and it works the numbers out from every row of a category:

```ts
createPlot(container, {
  label: 'Days to close a request',
  dataset: requests, // [{ team: 'North', days: 3 }, { team: 'North', days: 5 }, { team: 'South', days: 2 }, ...]
  x: [{ field: 'team' }],
  series: [boxPlot({ values: 'days', label: 'Days' })],
});
```

| option | Meaning | Default |
|---|---|---|
| `low`, `q1`, `median`, `q3`, `high` | The row's five numbers. Numbers out of order are put in order. A row without all five draws nothing, and two rows of one category throw | required without `values` |
| `outliers` | The row's list of values past the whiskers, each a point | none |
| `values` | The row's value, or a list of them. What is not a finite number is left out | required without the five numbers |
| `messages` | `BoxPlotMessages` (`describe`, `low`, `q1`, `median`, `q3`, `high`, `outliers`, `outliersOf`, `say`) | `DEFAULT_BOX_PLOT_MESSAGES` |

| Rule | Content |
|---|---|
| Quartiles from `values` | The `n` values are sorted and counted from 0. A quartile is the value at place `(n - 1) * p`, with `p` 0.25, 0.5, and 0.75. Between two places it lies on a straight line between their values. This is what `QUARTILE.INC` gives in a spreadsheet: 7, 15, 36, 39, 40, 41 have the quartiles 20.25, 37.5, and 39.75. For another rule, give the five numbers |
| Whiskers from `values` | To the lowest and the highest value within 1.5 times the height of the box from it. Values past that are outliers |
| Value axis | Holds the boxes, the whiskers, and the outliers. It does not start at 0 |
| Many categories | Boxes under 1 px wide are drawn as px columns from the lowest to the highest value |
| Points and keyboard | One per box, as for bar. Announced as "North, Days: median 4, box 3 to 6, whiskers 1 to 9, outlier 14". Past five outliers it says how many |
| Table | The five numbers and the count of outliers, and a second table with each outlier |
| Name | `messages.describe(series, box count, lowest median, highest median)` |

#### waterfall

How a sum came about: each bar starts where the last one ended. The axes and the direction are those of bar, and the changes add up in the order of the category axis.

```ts
createPlot(container, {
  label: 'From last month to this one',
  dataset: steps, // [{ step: 'Last month', euros: 820 }, { step: 'Rent', euros: -300 }, ..., { step: 'This month', all: true }]
  x: [{ field: 'step' }],
  series: [waterfall({ value: 'euros', total: 'all', label: 'Balance', labels: 'value' })],
});
```

| option | Meaning | Default |
|---|---|---|
| `value` | The row's change. A row whose value is not a finite number changes nothing and draws no bar | required |
| `total` | `true` for a row that shows the sum so far, from 0. Its `value` is not read | none |
| `riseColor`, `fallColor` | Colors of a change of 0 or more and of one below 0. A total takes `color` | `--fs-chart-rise`, `--fs-chart-fall` |
| `labels` | Text past each bar's end: `'value'`, or a function `(value, category)` as for bar | none |
| `connectors` | Lines from the end of each bar to the next one | `true` |
| `radius`, `minSize` | As for bar. `radius` rounds all four corners | 0 |
| `messages` | `WaterfallMessages` (`describe`, `change`, `sum`, `say`, `rise`, `fall`, `total`) | `DEFAULT_WATERFALL_MESSAGES` |

| Rule | Content |
|---|---|
| Points and keyboard | One per bar, as for bar. Announced as "Rent, Balance: -300, sum 520", a total as "This month, Balance: total 610" |
| Table | Two columns, the change and the sum after it. A total has no change (`messages.noValue`) |
| Legend | The colors in use: increase, decrease, total. None is a toggle |
| Name | `messages.describe(series, bar count, the sum before the first bar, the sum after the last)` |

#### line

```ts
import { createPlot, line } from 'flowact/chart';

createPlot(container, {
  label: 'Hours logged per week',
  dataset: weeks, // [{ week: 'Week 1', design: 12, build: 30, test: 6 }, ...]
  x: [{ field: 'week', label: 'Week' }],
  y: [{ label: 'Hours' }],
  series: ['design', 'build', 'test'].map((k) => line({ value: k, label: k, area: true, curve: 'monotoneX', stack: 'hours' })),
});
```

Lines and areas. On a band or point x axis one value per category; on a number x axis the axis `field` is x; on a time axis (`timeAxis`) its `time` is x. Points are drawn in x order. Rows on a number or time axis are sorted by x (rows at one x keep data order); rows without an x are not drawn.

| Key | Type | Default |
|---|---|---|
| `value` | `Field<R, number>`. Not a finite number: an empty value | required |
| `curve` | `LineCurve`. `linear` (straight), `monotoneX` (a curve that never overshoots between two points), `natural` (a natural cubic spline through every point), `step` (rise in the middle), `stepBefore` (rise first), `stepAfter` (rise last). Steps start at the first point and end at the last | `linear` |
| `marks` | Marks on the points, drawn only while points are 8 px or more apart on average | `true` |
| `shape` | `MarkerShape` (`circle`, `square`, `diamond`, `cross`, `star`, `triangle`) | by series place, cycling (tells series apart without color) |
| `connectNulls` | Joins the points on either side of an empty value | `false` (the line breaks) |
| `area` | Fills between the line and `baseline`: solid with `stack`, else at opacity 0.2 so what is drawn behind shows | `false` |
| `baseline` | The area's bottom: a number, `'min'` (the value axis's low end), `'max'` (its high end) | the band below in a stack, else 0 (`'min'` on a log axis) |
| `stack` | Line series with the same text stack. They must share x and y axes | no stack |
| `stackOffset`, `stackOrder` | Core `StackOffset` (`none`, `expand`, `diverging`), `StackOrder`. Only the stack's first series sets them; a later series giving another value throws `RangeError` | `none` |
| `labels` | `'value'` (written by `format`) or `(value, index) => string`. Value text above each point, under the same spacing rule as `marks`; overlapping labels keep every kth one (`fitLabels`) | none |
| `error` | `errorBars(options)`: whiskers, see [Error bars](#error-bars). Not with `stack` | none |
| `messages` | `Partial<LineMessages>` | `DEFAULT_LINE_MESSAGES` |

| Rule | Behavior |
|---|---|
| Curves | `monotoneX` is a cubic Hermite curve with Steffen (1990) tangents, so no segment leaves the range of its two points and peaks are level. `natural` is a natural spline solved per coordinate (first and second derivatives continuous at inner points, second derivative 0 at both ends) with the Thomas algorithm |
| Empty values | The line and area break there; `connectNulls` joins them. On a category axis a category without a row is empty too. A point standing alone between empty values gets a mark even with `marks` off |
| Area | Per run, the top curve, then back along the base, closed. A stacked area's base is the top of the band below (same curve). A number `baseline` and the default 0 join the value axis domain; `'min'` and `'max'` follow the domain |
| Stacking | Core `stack` per category (per row with an x on number and time axes). Empty values count as 0. `expand` makes each x sum to 1. Under `expand` and `diverging`, a 0 point sits on the stack below it (the line does not drop to 0). The line is the band top |
| Layers | Every line series' area first, then lines and marks, so an area never covers another series' line. The last line series in the list draws all lines |
| Many points | Over 2 x the area width, each run draws the lowest and highest point of each px column, joined straight. No marks or labels. The keyboard and table read every point. |
| Points | Points with a value, in x order. On band and point axes, up and down moves and the wide table include the series |
| Table | Band and point axes: the wide table (empty cells `noValue`). Number and time axes: one table per series (x, value). Stacked series keep their own values, not shares |
| Legend | One swatch per series |
| Name | `messages.describe(series, count, first, last, lowest, highest)`. Default "Opened: 6 values, first 12, last 11, lowest 7, highest 18" |
| RTL | Mirrored with the plot. The same curve when x runs down, as on a `reverse` axis |
| Errors | `RangeError`: a y axis that is not a number axis, two rows for one category, an unknown `curve`, a `baseline` that is not finite, other axes or another `stackOffset` or `stackOrder` within one stack |

On band axes a step runs from the first point to the last and does not extend to the band edges.

#### trendLine

Where the values of a series are heading: a straight line through them, or with `window` their moving average.

```ts
import { bar, createPlot, trendLine } from 'flowact/chart';

createPlot(container, {
  label: 'Orders per month',
  dataset: months, // [{ month: 'January', orders: 10 }, ...]
  x: [{ field: 'month' }],
  series: [
    bar({ value: 'orders', label: 'Orders' }),
    trendLine({ value: 'orders', label: 'Trend' }),
    trendLine({ value: 'orders', label: 'Three-month average', window: 3 }),
  ],
});
```

| option | Meaning | Default |
|---|---|---|
| `value` | The `value` of the series the line goes with | required |
| `window` | How many places in a row each point is the mean of, the point's own included. A whole number above 1. A place is a category of a band or point axis, else a row in x order | none: one straight line, the least squares fit |
| `connectNulls` | Joins the points on either side of an empty value | `false` |
| `messages` | `LineMessages` (`describe`) | `DEFAULT_LINE_MESSAGES` |

The axes are those of line, and so are the legend entry, the keys, the table column and the name.

| Rule | Content |
|---|---|
| Empty values | No value, no point: the line breaks there, or passes over it with `connectNulls`. An empty value in a window is left out of its mean |
| Start of a moving average | The first point is at the first full window |
| Too few values | A straight line needs values at two places on x. With fewer the series is empty |
| Log y axis | A straight line ends where it would reach 0 |
| Zoom | It is worked out from every row. With `filter: 'discard'` it is worked out from the rows in view |
| Press | `onPress` and `onMenu` get no `row`, since a point comes from several |
| Errors | `RangeError`: a `window` that is not a whole number above 1, a y axis that is not a number axis, two rows for one category |

#### pie

Pie and donut. A kind without axes: it takes no `x` or `y` and uses the whole plot area. Mixing another kind into the same plot throws `RangeError`. Several pie series are rings (see rings below).

```ts
import { createPlot, pie } from 'flowact/chart';

createPlot(container, {
  dataset: hours, // [{ type: 'Design', now: 12, last: 18 }, ...]
  series: [
    pie({ category: 'type', value: 'last', label: 'Last sprint', innerRadius: '35%', outerRadius: '62%', padAngle: 2, cornerRadius: 4, labels: 'percent' }),
    pie({ category: 'type', value: 'now', label: 'This sprint', innerRadius: '66%', padAngle: 2, cornerRadius: 4, labels: 'percent' }),
  ],
  label: 'Hours by work type',
});
```

| Key | Meaning | Default |
|---|---|---|
| `category` | The row's slice name (text or a finite number, required). A row without one has no slice and no table row. Two rows with the same category in one series throw `RangeError` | none |
| `value` | The row's value (0 or more, required). A negative value throws `RangeError`. An empty value draws no slice and has a `messages.noValue` table row | none |
| `innerRadius`, `outerRadius` | px, or text such as `'50%'`: a share of the largest radius that fits the area (half the shorter side less 4 px) | 0 and `'100%'` for one series; several split into rings (below) |
| `padAngle` | Degrees between neighbouring slices. The gap is even in width from the inside out | 0 |
| `cornerRadius` | px rounding of the four slice corners, shrunk on a thin slice until it fits | 0 |
| `startAngle`, `endAngle` | Degrees, 0 at 12 o'clock, clockwise. `endAngle < startAngle` runs counter-clockwise. At most a full turn apart | 0, 360 |
| `labels` | Text on each slice: `'value'` (series `format`), `'percent'` (share), `'category'`, or `(slice: PieSlice) => string` (`category`, `value`, `share` from 0 to 1) | none |
| `minLabelAngle` | A slice whose value spans fewer degrees draws no label (the table keeps it) | 10 |
| `color` | One color for every slice. Without it, the category's slot color | category slot |
| `messages` | `PieMessages` (`describe`, and `share`, the table's share column head). Default `DEFAULT_PIE_MESSAGES` | English |

| Rule | Detail |
|---|---|
| Angles | Each of the n slices with a value takes `padAngle` (0 when n is 1, at most 1/n of the span) and the rest, `\|endAngle - startAngle\| - n x padAngle`, is shared in proportion to the values. Slices follow row order from `startAngle`. Zero and empty values span 0 |
| Gap | A slice edge is the line parallel to its boundary radius, `sqrt(inner² + outer²) x sin(padAngle / 2)` px inside it. Under a half turn, edges that meet before the inner radius end at that point. Past a half turn, each edge runs to its foot beside the center (that many px from the center, square to its radius) and turns toward the center; with an inner radius, the inner arc joins the two feet. A slice the gap swallows is not drawn |
| Corners | Each corner is a circle touching the edge and the arc. Its radius is the least of `cornerRadius`, (outer - inner) / 2, and the value that keeps its center on its side of the slice's middle radius. A pie's center point (inner radius 0) is not rounded. A full-turn slice is a circle (two for a donut) |
| Labels | Centered text at the slice's middle angle, halfway between the inner and outer radius. Its color is black or white, whichever contrasts more with the slice color (hex, or the hex fallback of `var(--name, hex)`); `--fs-chart-text` for other colors |
| Rings | Pie series go from the inside out in series order. Without radii they split the largest radius evenly (series k of n spans k/n to (k+1)/n). Given radii replace the split. A category has the same color in every ring (category order is first appearance in ring order). The legend lists each category once |
| Points | Per series in row order (from the start angle in the running direction), with the value and its share. The share text is `Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })` |
| Keyboard | Left and right move to the next and previous slice in the ring, up and down to the same category in the inner and outer ring (the default moves). A row without a value is a stop too and announces "No value" |
| Table | One table per ring (caption: the series name). Columns: category (`messages.category`), the series name (value), `messages.share` (share). A series whose total is 0 draws as empty data |
| Name | `messages.describe(series, rows with a value, total, largest slice, its share)`, for example "This sprint: 5 slices, total 72, largest Build at 47.2%" |
| RTL | The RTL mirror turns the angles counter-clockwise. Arrow keys follow the visible direction |

#### histogram

How many rows have a value in each range of numbers. For lengths of time between two dates, use [`createChart` with `kind: 'durations'`](#histogram-kind-durations).

```ts
import { createPlot, histogram } from 'flowact/chart';

createPlot(container, {
  label: 'Order values',
  dataset: orders, // [{ euros: 34 }, ...]
  x: [{ scale: 'linear', label: 'Euros' }],
  y: [{ label: 'Orders' }],
  series: [histogram({ value: 'euros', label: 'Orders', binWidth: 10, labels: 'value' })],
});
```

The x axis is `linear` and the y axis a number axis.

| option | Meaning | Default |
|---|---|---|
| `value` | The number each row puts in a bin. A value that is not a finite number is not counted | required |
| `bins` | About how many bins. Their width is 1, 2, or 5 times a power of ten, so the edges are short numbers. Bins over whole numbers are at least 1 wide | by how many values there are |
| `binWidth` | The width of a bin. The edges are its multiples. Not with `bins` | none |
| `labels` | `'value'` writes each count past its bar's end, a function its own text | none |
| `stack`, `labelPlacement`, `radius`, `minSize` | As for bar. `labelPlacement` starts as `'outside'` here | none, `'outside'`, `0`, `0` |
| `messages` | `HistogramMessages` (`describe`, `range`, `bin`) | `DEFAULT_HISTOGRAM_MESSAGES` |

| Rule | Content |
|---|---|
| Edges | A bin holds values from its first edge up to, but not including, its second. A highest value on an edge gets a bin of its own |
| Empty bins | A bin between others with no value counts 0. It has a point and a table row |
| Several histograms | On one x axis they share their bins, which the first `bins` or `binWidth` among them sets, and their bars stand side by side, or stack |
| Points and keyboard | One per bin, as for bar. Announced as "10 to under 20, Orders: 2", with the numbers as the x axis writes them |
| Table | A table per series: the range of each bin, headed by the x axis `label` or `messages.bin`, and its count |
| Press | `onPress` and `onMenu` get no `row`, since a bin counts several |
| Name | `messages.describe(series, values, bins, from, to, most)`. Default "Orders: 15 values in 8 bins from 0 to 80, most from 20 to 30: 4" |
| Errors | `RangeError`: another x axis than `linear`, a y axis that is not a number axis, `bins` and `binWidth` together, two histograms on one x axis that ask for other bins, more than 10,000 bins |

Few counts can put ticks between whole numbers. `tickInterval: 1` on the y axis avoids that.

#### rangeArea

The band between a low and a high value: the coldest and the warmest hour of a day, or how far a forecast can be off. The axes are those of line, so the band and a line share their points.

```ts
createPlot(container, {
  label: 'Temperature in May',
  dataset: days, // [{ day: 'May 1', mean: 12, low: 7, high: 16 }, ...]
  x: [{ field: 'day', scale: 'point' }],
  series: [
    rangeArea({ low: 'low', high: 'high', label: 'Night to day', color: 'var(--fs-chart-series-1, #257de0)' }),
    line({ value: 'mean', label: 'Mean', color: 'var(--fs-chart-series-1, #257de0)' }),
  ],
});
```

List the band before the line, and the line is drawn over it. Give both the same `color` when they belong together.

| option | Meaning | Default |
|---|---|---|
| `low`, `high` | The row's two ends. The smaller is the low one, whichever field holds it. A row without both is empty | required |
| `curve`, `connectNulls` | As for line, for both edges | `'linear'`, `false` |
| `messages` | `RangeAreaMessages` (`describe`, `low`, `high`, `range`) | `DEFAULT_RANGE_AREA_MESSAGES` |

| Rule | Content |
|---|---|
| Shapes | A fill at 0.2 opacity with a 1 px line along each edge. A range alone between empty ones is an upright line |
| Value axis | Holds the lows and the highs. It does not start at 0 |
| Many points | Past the width of the plot it draws the points that keep the lowest and the highest of both edges in each column |
| Points and keyboard | One per range, as for line. Announced as "May 1, Night to day: 7 to 16" |
| Table | Two columns per series |
| Name | `messages.describe(series, range count, lowest low, highest high)` |

#### scatter

Points of two number values, and bubbles. A cartesian kind whose x and y axes must be number axes (`linear`, `log`, `symlog`, `sqrt`). The default x axis is a band, so give `x: [{ scale: 'linear' }]`. With `z` the points are bubbles (a size each). It can share a plot with other cartesian kinds (line and so on).

```ts
import { createPlot, plotCanvas, scatter } from 'flowact/chart';

createPlot(container, {
  dataset: tasks, // [{ team: 'Mobile', estimate: 8, logged: 11, files: 4 }, ...]
  x: [{ scale: 'linear', label: 'Estimate (h)' }],
  y: [{ label: 'Logged (h)' }],
  series: [
    scatter({ xValue: 'estimate', yValue: 'logged', label: 'Tasks' }),
    scatter({ xValue: 'estimate', yValue: 'logged', z: 'files', marker: 'diamond', colorMap: { type: 'piecewise', thresholds: [-Infinity, 10, Infinity], colors: ['#2f8a4b', '#c23030'] } }),
  ],
  renderer: plotCanvas(), // a canvas past 100,000 points (bulk points below)
});
```

| key | Meaning | Default |
|---|---|---|
| `xValue`, `yValue` | The row's x and y (`Field<R, number>`). A row where either is not a finite number has no point. The common series keys `x` and `y` are axis ids, hence these names | Required |
| `z` | The bubble value (`Field<R, number>`). With it the point size follows the `size` map. A point with an empty `z` is `size.min` across and shows `noValue` in the table | None (every point one size) |
| `colorValue` | The value `colorMap` reads (`Field<R, number \| string>`). Text values suit an ordinal map | `z`, else `yValue` |
| `marker` | `MarkerShape` (`circle`, `square`, `diamond`, `triangle`, `cross`, `star`) | `circle` |
| `size` | A number is every point's diameter in px. `{ min, max, scale }` maps `z` to diameters. `scale` is `area` (area in proportion to `z`: diameter = `max x sqrt(z / largest z)`, `min` below that), `log`, or `linear` (smallest `z` to largest onto `min` to `max`) | 8 without `z`, `{ min: 4, max: 32, scale: 'area' }` with it |
| `colorMap` | A color per point (`ColorMap<number \| string>`: continuous, piecewise, ordinal). A value the map does not name takes the map's `unknown`, else the series `color` | Series `color` |
| `hitRadius` | px from a point's center at which a pointer still finds it. | Point radius + 8 |
| `format` | Text of `z` (and the `z` column in the table and announcements). x and y text use each axis `format` (else plot-locale numbers). A number `colorValue` uses plot-locale numbers | Plot-locale numbers |
| `error` | `errorBars(options)`: whiskers, see [Error bars](#error-bars), on y | none |
| `messages` | `Partial<ScatterMessages>` (`describe`, column heads `x`, `y`, `z`, `color`, announcement `point`, color legend steps `step`, `below`, `above`) | `DEFAULT_SCATTER_MESSAGES` |

| Rule | Detail |
|---|---|
| Size domain | The smallest and largest `z` are taken over the scatter series that size points by `z` on the same `size.scale`, so bubble sizes compare across series. A series with a number `size` adds no `z`. `area` needs the series' `z` to be 0 or more and `log` above 0, else `RangeError` |
| Bubbles | Sizes differ point to point, so bubbles draw at `opacity` 0.7 and overlaps show through |
| Bulk points | Up to 10,000 scatter points over the plot, each point is its own SVG element. Past 10,000, each series draws its points in bulk, and markers other than `square` draw as circles. A plot with `renderer: plotCanvas()` draws its series layer on one canvas once bulk points pass 100,000, or sized points pass 10,000 (Canvas renderer section above). The canvas code is in the bundle only when turned on |
| Bulk colors | In a plot past 10,000 points, a continuous `colorMap` takes 16 steps. Piecewise and ordinal maps stay as they are |
| Out of domain | A point outside a domain set by the axis `min` and `max` still draws where it falls (as a line point does), so the drawing, pointer, keyboard, and table hold the same points |
| Points | x ascending, then y (one place keeps data order) |
| Announcement | `messages.point(series, [[x head, x text], [y head, y text], ...])`. Default "Platform: Estimate (h) 8, Logged (h) 11". Heads are the axis `label`, else `messages.x`, `messages.y` |
| Pointer | The closest point within `hitRadius` of its center |
| Keyboard | The default. Left and right step in x order within a series, up and down go to the point nearest in x in the previous and next series |
| Table | A table per series. Caption: the series name. Columns: x head, y head, `z` (`messages.z`), `colorValue` (`messages.color`) |
| Legend | A square swatch per series without `colorMap`. With one, the map's entries (piecewise with `step`, `below`, `above`; ordinal by value; continuous at five stops), written as the table writes the value the map reads |
| Name | `messages.describe(series, points, lowest x, highest x, lowest y, highest y)`. Default "Platform: 20 points, x from 2 to 30, y from 2 to 36" |
| RTL | Mirrored with the plot |
| Errors | `RangeError`: x or y axes that are not number axes, a number `size` of 0 or less, a `size` without `0 <= min <= max`, an unknown `size.scale`, a negative `hitRadius`, the size domain rules above. A `colorMap` that does not fit is a `ScaleError` |

#### gauge

```ts
import { createPlot, gauge } from 'flowact/chart';

createPlot(container, {
  label: 'Sprint 14',
  series: [gauge({ value: 72, startAngle: -110, endAngle: 110, cornerRadius: '50%', label: 'Sprint completion', format: (v) => `${v}%` })],
});
```

One value as an arc (no axes). It reads no rows; `value` is a number. A plot holds one gauge and nothing else.

| Key | Type | Default |
|---|---|---|
| `value` | `number \| null`. Not a finite number: no value arc, and the plot is empty | required |
| `min`, `max` | The range. `min < max` | 0, 100 |
| `startAngle`, `endAngle` | Degrees, 0 at 12 o'clock, clockwise. An end below the start runs counterclockwise. They differ by more than 0 and at most 360 | 0, 360 |
| `innerRadius`, `outerRadius` | `GaugeLength` (px number or text such as `'80%'`). A % is a share of the largest radius that fits the area. The inner radius never exceeds the outer | `'80%'`, `'100%'` |
| `cornerRadius` | px or a % of the ring's thickness. Shrinks to half the thickness and to what the arc's span allows | 0 |
| `text` | `(value, min, max) => string`. The text in the middle. Empty text draws none | `format(value)` |
| `messages` | `Partial<GaugeMessages>` | `DEFAULT_GAUGE_MESSAGES` |

| Rule | Behavior |
|---|---|
| Drawing | A track (`--fs-chart-rule`), then the value arc (series slot color) from the start angle to the value angle (`startAngle + (value - min) / (max - min) x (endAngle - startAngle)`). A corner is a circle of radius `cornerRadius` tangent to the arc and the radial edge. The box holding the arc and its center is fitted into the area (less 4 px on each side) and centered |
| Middle text | Weight 600, size half the inner radius (11 to 28 px). Text wider than 1.6 inner radii shrinks, down to 11 px. When the center is on the bottom edge (a half gauge), the text moves up into the area. Out of range, it still shows the given value |
| Out-of-range value | The arc stops at the nearer end and `aria-valuenow` is that end. `valueText` says so, as in "130%, above the maximum 100%", and that text goes into `aria-valuetext`, the table cell, the name, and the live text |
| Accessibility | The svg is `role=meter` with `aria-valuenow` (the value clamped into range), `aria-valuemin`, `aria-valuemax`, `aria-valuetext` (`valueText`). With no value it is `role=img` named by `messages.empty`. One point: the arrows, Home, and End go to it and announce the same text as the name. The cursor is the track outline |
| Table | One. Caption the series name, head `messages.measure` and the series name, rows value, minimum, maximum |
| Legend | None |
| Name | `messages.describe(series, valueText, min, max)`. Default "Sprint completion: 72%, from 0% to 100%" |
| RTL | The RTL mirror reverses the direction of rotation |
| Errors | `RangeError`: two gauges, a gauge mixed with another kind, `min >= max` or a range that is not finite, equal start and end angles or more than 360 degrees apart, a negative or unreadable radius |
| Messages | `GaugeMessages`. Table texts `measure`, `value`, `min`, `max`. `valueText(value, place, min, max)` (`place` -1 below, 0 inside, 1 above). `describe(series, value, min, max)` |

#### radar

```ts
import { createPlot, radar } from 'flowact/chart';

createPlot(container, {
  label: 'Delivery metrics by quarter',
  dataset: metrics, // [{ metric: 'Throughput', q1: 24, q2: 31, max: 40 }, ...]
  rotation: [{ field: 'metric', scale: 'point', label: 'Metric' }],
  radius: [{ grid: 'polygon', tickCount: 4, position: 'none' }],
  series: [radar({ value: 'q1', label: 'Quarter 1', max: 'max', fill: true, ticks: true }), radar({ value: 'q2', label: 'Quarter 2', max: 'max', fill: true })],
});
```

A polar kind that compares values on metrics with different ranges as closed polygons. The metrics are the categories of a band or point rotation axis, one row per metric. Each value sits on the radius axis at its share (0 to 1) of its metric's range. On a whole-turn point axis the first metric is at 12 o'clock. A band axis also works (the first metric half a step round).

| Key | Type | Default |
|---|---|---|
| `value` | `Field<R, number>`. The metric row's value. Not a finite number: empty | required |
| `min` | `number \| Field<R, number>`. The low end of each metric's range. One number for all metrics, or a field read from the metric's row | 0. A metric value below 0 lowers it, made round |
| `max` | `number \| Field<R, number>`. The high end of each metric's range | The metric's highest value over all radar series, made round (5 tick intervals, `niceLinear`) |
| `fill` | Fills the polygon, see-through (opacity 0.2) | `false` |
| `marks` | Marks on the values | `true` |
| `shape` | `MarkerShape` | By the series' place in the list (as line) |
| `ticks` | Writes each metric's range values at the radius axis ticks along its spoke | `false` |
| `messages` | `Partial<RadarMessages>` | `DEFAULT_RADAR_MESSAGES` |

| Rule | Behavior |
|---|---|
| Range | Radar series on one rotation axis share one range per metric. The low end is the lowest `min` any of them gives, the high end the highest `max`. Only an end no series gives takes its default, so series order does not change a range |
| Placement | A value v's share is t = (v - low) / (high - low), clamped to 0 to 1. A value outside its range sits at the nearer end (the center or the outer circle); the table and announcements keep the real value. A zero-length range puts values at the center. The radius is the same share of the radius axis domain, so it lines up with the grid. The radius axis domain is 0 to 1 unless the axis says otherwise |
| Drawing | Per series, a closed `path` (stroke width 2) through the metrics with a value, in metric order. A metric without a value is skipped and its neighbours are joined. A single value draws its mark only. With `fill`, every series' fill comes first; then the last radar series in the list draws all outlines and marks, so a fill never covers another outline |
| Grid | Radius axis `grid: 'polygon'` draws polygons through the metrics, `circle` circles (polar axes section). The number of rings is the radius axis `tickCount` |
| Range values | Written once per rotation axis by the first series that sets `ticks`: at each radius tick except the center, the same share of the metric's range, in the series' `format`. On the spoke's counterclockwise side, 4 px off (10 px when centered above or below), 10 px text. A text box that crosses the outer circle moves in along the spoke until it is inside, clear of the spoke label outside the circle. Thinned by `fitLabels`. The radius axis labels read shares 0 to 1, so `position: 'none'` goes well with `ticks` |
| Points | Per series, the metrics with a value in order |
| Keyboard | Left and right step through metrics, up and down go to the nearest metric of another series (default moves). A metric without a value is no stop |
| Table | One wide table. First column the rotation axis `label` or `messages.category`, a value column per series, `messages.noValue` for an empty value |
| Legend | A square per series |
| Name | `messages.describe(series, metrics with a value, the highest metric against its range, its value, the high end of its range)`. Default "Quarter 1: 6 metrics, highest On-time tasks at 82 of 100" |
| RTL | The RTL mirror turns the metrics counterclockwise |
| Errors | `RangeError`: a rotation axis that is not band or point, a radius axis that is not a number axis, two rows for one metric, a `min` or `max` number that is not finite, a metric whose low end is above its high end |

#### radialBar, radialLine

Polar bars and lines. Options extend `PolarOptions` (`rotation` and `radius` axis ids). Axes are in the polar axis section above.

```ts
import { createPlot, radialBar, radialLine } from 'flowact/chart';

// Value as radius: one sector per category of a band rotation axis; one `stack` stacks.
createPlot(container, {
  label: 'Hours by weekday',
  dataset: days, // [{ day: 'Mon', build: 6, review: 2 }, ...]
  rotation: [{ field: 'day', label: 'Day' }],
  series: [radialBar({ value: 'build', label: 'Build', stack: 'hours' }), radialBar({ value: 'review', label: 'Review', stack: 'hours' })],
});

// Value as angle: one ring per category of a band radius axis.
createPlot(container, {
  dataset: teams, // [{ team: 'Core', done: 82 }, ...]
  rotation: [{ scale: 'linear', min: 0, max: 100, end: 270 }],
  radius: [{ field: 'team', scale: 'band', inner: 0.2 }],
  series: [radialBar({ value: 'done', label: 'Done', cornerRadius: 4 })],
});

// A closed, filled line.
createPlot(container, {
  dataset: months, // [{ month: 'Jan', opened: 14 }, ...]
  rotation: [{ field: 'month', scale: 'point' }],
  radius: [{ min: 0 }],
  series: [radialLine({ value: 'opened', label: 'Opened', closed: true, area: true })],
});
```

`radialBar` options.

| Key | Type | Default |
|---|---|---|
| `value` | `Field<R, number>`. Not a finite number: no bar | required |
| `stack` | radialBar series on one band axis with the same text stack in one slot | not stacked |
| `stackOffset`, `stackOrder` | Core `StackOffset`, `StackOrder`. The stack's first series sets them; another value on a later series is a `RangeError` | `diverging`, `none` |
| `gap` | The space between neighbouring bars of one category, as a share of a bar's width, from 0 up to but not 1. The first radialBar series on the band axis sets it; another value on a later series is a `RangeError` | 0.1 |
| `cornerRadius` | px radius of the bar's four corners, shrunk until it fits (as for pie) | 0 |
| `messages` | `Partial<RadialMessages>` | `DEFAULT_RADIAL_MESSAGES` |

`radialLine` options.

| Key | Type | Default |
|---|---|---|
| `value` | `Field<R, number>`. Not a finite number: an empty value, and the line breaks there | required |
| `closed` | Joins the last point to the first. Not when a category is empty | `false` |
| `area` | Fills between the line and the radius of value 0 (the nearer end when 0 is outside the domain), at opacity 0.4 | `false` |
| `curve` | `linear` (straight), `natural` (a natural cubic spline through every point; a closed line gets a closed spline whose first and second derivatives also meet at its first point) | `linear` |
| `marks` | Marks on the points | `true` |
| `shape` | `MarkerShape` | by the series' place in the list, as line |
| `messages` | `Partial<RadialMessages>` | `DEFAULT_RADIAL_MESSAGES` |

| Rule | Behavior |
|---|---|
| Direction | For radialBar, the band axis of the two is the category axis. A band rotation axis and a number radius axis: the value is the radius (the bar takes its category band's angle and runs from the value nearer the center to the outer one). A band radius axis and a number rotation axis: the value is the angle (the bar takes its category ring and runs from the angle of value 0 to the value's angle). Two band axes or none is a `RangeError`. radialLine takes only a band or point rotation axis and a number radius axis |
| Slots | The radialBar series on one band axis (a stack counts once) split each band into slots. A slot is band width / (slots + (slots - 1) x `gap`) wide, and slots are slot width x `gap` apart. The gap between categories is the axis's band gap (0.2 of a band step) |
| Bars | Annular sectors. Values past the value axis's domain stop at its end. On a log axis a bar standing on 0 stands on the axis's low end. A bar of value 0 is not drawn but keeps its point and table row (its cursor is the arc or spoke it stands on) |
| Stacking | Core `stack`, per category. `diverging` steps negative values down from 0, `none` steps back from the bar below, `expand` sums to 1 at each category |
| Lines | A point sits at its category's angle (a band's middle, or the point) and its value's radius. Straight segments are chords |
| Area | An open line goes from its last point down to the radius of 0, then along that circle back to its first angle (through the center when 0 is the center). A closed line is one loop; when the radius of 0 is off the center, that circle runs against the line so the nonzero fill leaves its inside empty |
| Layers | In series order. Each radialLine draws its area, its line, then its marks |
| Points | In category order. On one category axis, up and down moves and the wide table include the series |
| Pointer | radialBar by the bar's shape, radialLine by the pointer's angle |
| Table | A wide table on one category axis (first column the axis `label` or `messages.category`). Stacked series show their own values |
| Legend | One swatch per series |
| Name | `messages.describe(series, count, first, last, low, high)`. Default "Build: 6 values, first 6, last 1, lowest 1, highest 8" |
| RTL | The RTL mirror reverses the direction of rotation |
| Errors | `RangeError`: axes that do not fit (see Direction), two rows of one category, a `gap` outside 0 up to 1, two `gap` values on one band axis, a stack with another `stackOffset`, `stackOrder`, or value axis, an unknown `curve` |

Limits. The gap between categories is fixed at the axis band gap of 0.2. No `colorMap` and no value labels. No radialLine stacking, `baseline`, `connectNulls`, or step and monotone curves.

#### heatmap

Category heatmap. One cell per pair of categories of two band axes (x and y both `scale: 'band'`), filled with the color of the value field `value`. Date cells on a time axis belong to `createChart`'s calendar heatmap (`shape: 'calendar'`), separate from this kind.

```ts
createPlot(container, {
  dataset: hours, // [{ team: 'Design', day: 'Mon', hours: 6 }, ...]
  x: [{ field: 'day', label: 'Day' }],
  y: [{ scale: 'band', field: 'team', label: 'Team', reverse: true }],
  series: [heatmap({ value: 'hours', label: 'Hours', labels: true })],
});
```

| Option | Meaning | Default |
|---|---|---|
| `value` | The row's value. Its cell is the row's x axis category and y axis category | Required |
| `colorMap` | `ContinuousColorMap` or `PiecewiseColorMap` (Scales, ticks, stacking, colors section above). Continuous colors are `#rgb` or `#rrggbb` only. A value outside the map takes the `unknown` color, else the series `color` | At most 4 piecewise steps on the even grid (the 1, 2, 5 steps of a number axis) covering the lowest to highest value, colored `--fs-chart-heat-1` to `4` (the same 4 colors as `createChart`). Fewer steps take the darker colors. A single value takes the darkest |
| `labels` | Value text in the middle of each cell. Skipped in a cell under 13px high or narrower than the text width + 4px. Text is black or white, whichever contrasts more with the cell color (a `var()` color is judged by its fallback) | `false` |
| `messages` | `HeatmapMessages` (`describe`, `cell`, `step`, `below`, `above`) | `DEFAULT_HEATMAP_MESSAGES` |

| Rule | Content |
|---|---|
| Cells | Draws all x category count x y category count cells. A cell spans the full band step of both axes, 1px apart. No grid lines on band axes |
| Cells without a value | A row with an empty value and a cell without a row draw the `--fs-chart-surface` fill with a 1px `--fs-chart-axis` line (as the calendar heatmap). Table and announcements read `messages.noValue` |
| Errors | `RangeError` when x or y is not a band axis, or a cell has two rows. `ScaleError` when a map's colors and thresholds do not match |
| Points | Row first (y category order, x category order inside). Cells without a value are points too. `label` is `messages.cell(x text, y text)` (default "Design, Mon"), the announcement is "Design, Mon, Hours: 6" |
| Keyboard | The kind's own keys. ArrowLeft and ArrowRight go to the cell left and right on screen, ArrowUp and ArrowDown to the cell above and below on screen (following axis `reverse` and RTL), staying in place at an edge. Home and End keep the default (first cell, last cell) |
| Table | One matrix table. Caption is the series name, the first column head is the y axis `label` or `messages.category`, column heads are x categories, rows follow y category order. Never part of a wide table |
| Legend | A swatch and range text per color step (`messages.step(low, high)`, `below` when the low end is `-Infinity`, `above` when the high end is `Infinity`). A continuous map shows the colors and value text of five values splitting `min` to `max` in four. With cells without a value, an empty swatch and `messages.noValue`. Value is not conveyed by color alone (table, announcements, optional value text) |
| Name | `messages.describe(series, cell count, cells with a value, lowest, highest)` |
| Renderer | One rectangle per cell, so a plot given `renderer: plotCanvas()` draws on canvas past 10,000 cells (Canvas renderer section above) |

#### funnel

Funnel and pyramid. A kind without axes: it takes no `x` or `y` and uses the whole plot area. Each row is one section, placed in row order. A plot holds one funnel series.

```ts
import { createPlot, funnel } from 'flowact/chart';

createPlot(container, {
  label: 'Release 3.2 pipeline',
  dataset: stages, // [{ stage: 'Proposed', items: 120 }, { stage: 'Planned', items: 84 }, ...]
  series: [funnel({ category: 'stage', value: 'items', label: 'Work items', gap: 4, cornerRadius: 4 })],
});
```

| key | Meaning | Default |
|---|---|---|
| `category` | The row's section name (text or a finite number, required). A row without one has no section and no table row. Two rows with the same category throw `RangeError` | none |
| `value` | The row's value (0 or more, required). Negative throws `RangeError`. An empty value leaves its place empty, and the table and announcements read `messages.noValue` | none |
| `curve` | `'linear'`, `'linear-sharp'`, `'step'`, `'pyramid'`, `'step-pyramid'` (curve table below) | `'linear'` |
| `gap` | px between sections. A gap past the length shrinks until the sections have zero length | 0 |
| `cornerRadius` | Corner rounding in px. With `gap` 0 only the corners no neighbouring section touches, above 0 every corner | 0 |
| `variant` | `'filled'` (category color fill), `'outlined'` (a 1.5 px line of the same color over a 0.2 opacity fill) | `'filled'` |
| `orientation` | `'vertical'` (top down), `'horizontal'` (across from the start side; from the right under RTL) | `'vertical'` |
| `direction` | Where a pyramid's apex is. `'increasing'` at the first section, `'decreasing'` at the last, `'auto'` at the first when the first value is at most the last. No effect on value curves | `'auto'` |
| `labels` | Section text. `'value'` (series `format`), `'percent'` (share of the first section), `'category'`, `(section: FunnelSection) => string` (`category`, `value`, `share`), `false` | `'value'` |
| `labelPlacement` | `'center'` (the section's middle), `'outside'` (6 px right of the section when vertical, under it when horizontal) | `'center'` |
| `color` | One color for every section. Without it, the category's slot color | category slot |
| `messages` | `FunnelMessages` (`describe`, and `share`, the table's share column head). Default `DEFAULT_FUNNEL_MESSAGES` | English |

| Curve | Shape |
|---|---|
| `linear` | Section i is a trapezoid whose start edge is its value's width and whose end edge is the next section's. The last section, and a section before an empty value, ends at its own width |
| `linear-sharp` | As `linear`, but the last section ends in a point |
| `step` | A rectangle of its value's width per section |
| `pyramid` | Whatever the values, the area holds one triangle and each section is a slice of it. `direction` places the apex |
| `step-pyramid` | The k-th section from the apex is a rectangle k/n wide |

| Rule | Detail |
|---|---|
| Layout | The length, the area less 4 px each side, is split evenly between the sections (`gap` included). The widest cross width is the area's less 8 px, centered. On value curves a width is value / largest value x the widest width |
| Corners | Each corner is a circle touching both edges. Its radius is `cornerRadius`, shrunk to at most half of each edge. A zero-width edge counts as one vertex. |
| Labels | A center label is dropped when its width + 4 px exceeds the section's middle width or the section is under 13 px long. Its color is black or white, whichever contrasts more with the section color (hex, or the hex fallback of `var(--name, hex)`); `outlined` uses `--fs-chart-text`. Outside labels narrow both sides by their room, so the funnel stays centered |
| Points | Row order, with the value and its share of the first section. The share text is `Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })` |
| Keyboard | Left and right move to the next and previous section (default moves). One series, so up and down stay. A row without a value is a stop and announces "No value" |
| Table | One (caption: the series name). Columns: category (`messages.category`), the series name (value), `messages.share` (share of the first section). With a first value of 0 the share is `messages.noValue` |
| Legend | A square per category |
| Name | `messages.describe(series, sections with a value, first value, last value)`. Example "Work items: 5 sections, first 120, last 18". Without a positive value the plot is empty |
| RTL | Mirrored with the plot. Vertical funnels swap left and right; horizontal ones run right to left |
| Errors | `RangeError`. A negative value, a repeated category, an unknown `curve`, more than one funnel series, mixing with another kind |

#### sankey

A flow diagram. Each dataset row is one link (`source`, `target`, `value`), and nodes are made from the link ends. A kind without axes: it takes no `x` or `y` and uses the whole plot area. A plot takes one sankey series (two throw `RangeError`), and mixing another kind into it throws `RangeError`.

```ts
import { createPlot, sankey } from 'flowact/chart';

createPlot(container, {
  dataset: hours, // [{ from: 'Atlas', to: 'Design', hours: 20 }, ...]
  series: [sankey({ source: 'from', target: 'to', value: 'hours', label: 'Hours', nodes: ['Beacon', 'Atlas'], labels: 'both' })],
  label: 'Hours by project, team, and work',
});
```

| Key | Meaning | Default |
|---|---|---|
| `source`, `target` | The row's link source and target node id (text or a finite number, required) | none |
| `value` | The row's link value (0 or more, required). A negative value throws `RangeError` | none |
| `nodes` | Node ids, made first in this order; nodes only in links follow in the order they first appear. A listed node without links is still a node (totals 0) | none |
| `nodeLabel` | `(id) => string`. The node's name in labels, tables, and announcements | the id as text (a number in the plot's locale) |
| `nodeWidth` | Node width (px, finite, over 0) | 16 |
| `nodeGap` | Gap between neighbours in a column (px, finite, 0 or more). When the gaps would take over half the height, they shrink to half | 8 |
| `align` | How nodes get columns. `'left'`: the longest path from a node without links in. `'right'`: the longest path to a node without links out, counted from the right edge. `'justify'`: left, with every end node that has links in moved to the last column. `'center'`: left, with every start node that has links out moved to the column just before its nearest target | `'justify'` |
| `iterations` | Layout rounds (a whole number, 0 or more) | 32 |
| `linkColor` | A link's color: `'source'` (its source node's) or `'target'` (its target node's) | `'source'` |
| `labels` | Text beside each node: `'name'`, `'value'` (the larger of its totals in and out, by the series `format`), `'both'` (`messages.label(name, value)`, by default "Test 30"), `false`, or `(node: SankeyNode) => string` (`id`, `name`, `incoming`, `outgoing`) | `'name'` |
| `color` | One color for every node | the node's slot color (in the order nodes are made) |
| `messages` | `SankeyMessages` (`describe`, `link`, `flows`, `label`, `nodeTable`, `linkTable`, and the column heads `node`, `incoming`, `outgoing`, `source`, `target`). Default `DEFAULT_SANKEY_MESSAGES` | English |

| Rule | Detail |
|---|---|
| Rows | A row whose source, target, or value is empty makes no link and no node. Two rows between the same two nodes are two links |
| Cycles | Links that form a cycle throw `RangeError`. The message names the cycle's nodes in order, from the one made first in the cycle back to it (for example "sankey sankey-1 has a cycle: Plan -> Build -> Review -> Plan"). A link from a node to itself is a cycle |
| Columns | By `align`. Columns spread evenly across the area: the first at the left edge, the last at the right edge (inside a 4 px border) |
| Order in a column | Nodes are ordered to lower the value-weighted link crossings, starting from data order. A link across several columns holds a place in each column it crosses |
| Heights | A node is as tall as the larger of its totals in and out times one scale: the largest that fits the fullest column (link places included) with its gaps in the height (inside the 4 px border). A link is as thick as its value times the same scale, so the links on one side of a node add up to that side's total times the scale. When the totals differ, the smaller side's links start at the node's top |
| Layout rounds | Each column starts stacked with its gaps, the spare height shared out evenly; then `iterations` rounds move the nodes, keeping the column order and gaps, to where their links run most level. The same input gives the same layout |
| Links | A band between two `C` curves from the source's right edge to the target's left edge, as thick at every x. Through a column it crosses, it runs level along its place. A node's links leave in the height order of the places they go to and arrive in that of the places they come from, so they do not overlap. The fill is the `linkColor` node's color at `opacity` 0.4 |
| Labels | 6 px right of a node whose middle is in the left half of the area, else 6 px left of it, at the node's middle height. A label wider than the free width between columns, or within 12 px of the label above in its column, is dropped |
| Points | Nodes (in column order, top to bottom in a column), then links (in their source node's point order, then their target's). A node's `label` is its name, its value the larger total, and its announcement, through `messages.flows`, "Test, Hours: in 25, out 30". A link's `label` is `messages.link(source, target)` (by default "Atlas to Build"), its announcement "Atlas to Build, Hours: 40" |
| Keyboard | The default moves. Left and right step through the nodes and then the links, Home and End go to the first node and the last link. With one series, up and down stay |
| Tables | Two. The node table (caption `messages.nodeTable(series)`, columns `node`, `incoming`, `outgoing`) and the link table (caption `messages.linkTable(series)`, columns `source`, `target`, and the series name for the value), both in point order. Never part of a wide table |
| Legend | None (the legend is hidden). Labels, tables, and announcements name the nodes |
| Name | `messages.describe(series, nodes, links, total flow)`. The total flow adds up what leaves the nodes without links in, for example "Hours: 8 nodes, 13 links, total flow 127" |
| Empty data | When the link values add up to 0, the plot is empty (no marks, no tables) |
| RTL | The RTL mirror makes the flow run right to left. Arrow keys follow the visible direction |

The columns and order are fixed when the rows are read, so a resize keeps the point order.

#### treemap

Hierarchical areas. A kind without axes, one dataset row per node. It reads the hierarchy through the `node` and `parent` fields and draws it in the squarified layout, leaf areas proportional to values (Bruls, Huizing, and van Wijk, 2000). A plot holds one treemap.

```ts
import { createPlot, treemap } from 'flowact/chart';

createPlot(container, {
  label: 'Hours by phase and task',
  dataset: tasks, // [{ id: 'Build', name: 'Build' }, { id: 'Build/API', phase: 'Build', name: 'API', hours: 48 }, ...]
  series: [treemap({ node: 'id', parent: 'phase', value: 'hours', category: 'name', label: 'Hours', padding: [3, 1] })],
});
```

| option | Meaning | Default |
|---|---|---|
| `node` | The row's node id (non-empty text or a finite number, unique in the series; ids match as text, so `1` and `'1'` are one node). A row without one draws nothing. | required |
| `parent` | The parent node id. Missing or empty text makes a top-level node | required |
| `value` | A leaf row's value (0 or more). Not a finite number: a leaf without a value. A parent's value is the total of its leaves, and a parent row's own value is not read | required |
| `category` | The node's name (text or a number, a number written in the plot locale) | node id |
| `padding` | px between neighbouring nodes and from their parent's inner edge. One number for every level, or an array per level from the top (the last value carries to deeper levels) | 1 |
| `labels` | Node text. `true` writes the name, a function (`TreemapNode`: `id`, `name`, `value`, `depth`, `leaf`) its text, an empty text none. `false` writes no text | `true` |
| `colorMap` | `ContinuousColorMap` or `PiecewiseColorMap`. Leaf colors by leaf value. A value outside the map takes `unknown`, else the default color below | top-level ancestor's slot color |
| `color` | One color for every leaf | top-level slot |
| `messages` | `TreemapMessages` (`describe`, `trail`, `path`, `step`, `below`, `above`) | `DEFAULT_TREEMAP_MESSAGES` |

| Rule | Detail |
|---|---|
| Layout | Siblings largest first (ties in row order). Rows go along the shorter side of the box that is left; a row closes when the next value would raise its worst aspect ratio. The last row fills what is left, so rounding leaves no gap. The top level fills the area less 2 px on each side. |
| Padding | Nodes of level d keep the d-th `padding` value between each other and from their parent's inner edge (below its head). Areas are proportional to values in the boxes before padding |
| Labels | A parent at least 32 px high whose text width + 8 px fits writes its name in a 16 px head line on top, and its children sit below it. A leaf writes its name at its top left only when it is at least 16 px high and the text width + 8 px fits. Text that does not fit is left out. Leaf text is black or white, whichever contrasts more with the cell color |
| Colors and shapes | Parents are a `--fs-chart-surface` fill with a 1 px `--fs-chart-axis` line; leaves a color fill with a 1 px `--fs-chart-surface` line. Deeper nodes come later, so they draw on top |
| Zero and empty leaves | Area 0, so no cell is drawn, placed last among siblings. The point, table row, and keyboard stop remain (an empty value reads `messages.noValue`). A parent whose leaves all have no value has none either. A series with a total of 0 is empty data |
| Points | Depth-first preorder (a parent, then its children, larger values first). `label` is `messages.trail(names from the top)` (default "Build / API"); the value of a parent is its total |
| Keyboard | Kind keys. ArrowRight and ArrowLeft go to the next and previous sibling, ArrowUp to the parent, ArrowDown to the first child. At an end the cursor stays. Home and End are the default (first point, last point). It announces "Build / API, Hours: 48" |
| Table | One table. The caption is the series name; the columns are `messages.path` (the trail) and the series name (the value). Rows are in point order, so the trails show the hierarchy |
| Legend | Each top-level node's name and slot color. The slot is the node's place in row order, so a change of values keeps its color. With `colorMap`, the color step legend as in heatmap |
| Name | `messages.describe(series, leaf count, total, largest top-level node)`. For example "Hours: 12 leaves, total 194, largest Build" |
| Errors | `RangeError`: more than one treemap, two rows with one node id, a missing parent, a cycle of parents (a node its own parent included), a negative leaf value |
| Renderer | Each node is one rectangle, so a plot given `renderer: plotCanvas()` draws on canvas past 10,000 (Canvas renderer section above). Text stays SVG |
| RTL | Mirrored with the plot |

#### sunburst

A hierarchy as rings: the top level in the middle, each level a ring further out, each node over the angle of its share. It takes the rows, options, colors, table, keys, and messages of [treemap](#treemap). Choose it to show the levels, and treemap to compare sizes.

```ts
createPlot(container, {
  label: 'Hours by phase and task',
  dataset: tasks, // the rows of the treemap example
  series: [sunburst({ node: 'id', parent: 'phase', value: 'hours', category: 'name', label: 'Hours', innerRadius: '20%' })],
});
```

| option | Meaning | Default |
|---|---|---|
| `node`, `parent`, `value`, `category`, `labels`, `colorMap`, `color`, `messages` | As for treemap | |
| `innerRadius` | The hole in the middle, in px or a share of the radius such as `'20%'` | 0 |

| Rule | Detail |
|---|---|
| Layout | Clockwise from 12 o'clock, siblings largest first. Every ring is equally deep |
| Colors | A node takes the slot color of its top-level node. With `colorMap` the leaves take the map's colors and the parents are a `--fs-chart-surface` fill |
| Labels | Level text in the middle of each node. Text too long for its place keeps its first letters and an ellipsis, and is left out when not one letter fits |
| Empty nodes | A node without a value draws nothing. Its table row and keyboard stop remain, and the cursor is a line where it would start |

#### candlestick

One candle per category of a band x axis. Four value fields, `start`, `max`, `min`, `end` (name them for your data, such as open, high, low, close, through `messages`). The wick `line` spans `min` to `max` at the middle of the category band; the body `rect` spans `start` to `end` and is the band width times `width` wide (over 0 and at most 1, default 0.6). With `end >= start` the candle rises: a `--fs-chart-rise` (default `#008a17`) outline and a hollow body (`--fs-chart-surface` fill). With `end < start` it falls: a `--fs-chart-fall` (default `#ec4647`) outline and a filled body. Hollow and filled bodies tell the two apart without color. `start == end` draws a 1 px body centred on the value. A row with any of the four values empty draws no candle. A row without `min <= start, end <= max`, two rows for one category, and a `width` out of range throw `RangeError`. The series `color` is not used, and candlestick series on one x axis do not split the band (they overlap).

| key | Meaning | Default |
|---|---|---|
| `start`, `max`, `min`, `end` | `Field<R, number>`. The candle's four values | required |
| `width` | Body width as a share of the category band | `0.6` |
| `format` | `(value, part) => string`. `part` is `'start'`, `'max'`, `'min'`, or `'end'` (`CandlePart`), so each value can read differently. Table, announcements, image name | `Intl.NumberFormat(locale)` |
| `messages` | `Partial<CandlestickMessages>`. `start`, `max`, `min`, `end` (column heads and value names in announcements), `value(head, text)`, `rise(series)`, `fall(series)` (legend text), `describe(series, count, first, last, low, high)` | `DEFAULT_CANDLESTICK_MESSAGES` (English) |

When bodies are narrower than 1 px, candles are not drawn one by one: rising and falling candles each go through px columns, one 1 px wide `rect` per column from the lowest `min` to the highest `max` of the candles in it. So each direction draws at most as many marks as the plot is px wide, and falling columns draw over rising ones. Points, the keyboard, and the table read every candle regardless. Points are in category order. The table is the wide table with four columns per series (`messages.part(series, head)`, such as "Price: Open"). Announcements name each value: "Day 1, Price: Open 42, High 45, Low 41, Close 44". The legend has a rising and a falling entry per series. With `plotLegend({ toggle: true })`, both entries hide and show the whole series (limit). Pressing the falling entry also hides the rising candles. The name is `messages.describe(series, candle count, first start, last end, lowest min, highest max)`. Horizontal candles (a band y axis) are not supported (`RangeError`).

```ts
createPlot(container, {
  dataset: days, // [{ day: 'Day 1', open: 42, high: 45, low: 41, close: 44 }, ...]
  x: [{ field: 'day', label: 'Day' }],
  series: [candlestick({ start: 'open', max: 'high', min: 'low', end: 'close', label: 'Price', messages: { start: 'Open', max: 'High', min: 'Low', end: 'Close' } })],
});
```

### Composing general charts

A recipe for several kinds in one plot. It rests on three container rules: the series list order is the draw order (bottom first), a series' `x` and `y` pick its axes by id, and series on the same band x axis share its category bands. Every series reads the one dataset through its fields.

Bars (left axis) and a line (right axis). The second y axis gets an `id` and `position: 'end'`, and the line's `y` names that id.

```ts
import { bar, createPlot, line } from 'flowact/chart';

const percent = new Intl.NumberFormat(locale, { style: 'percent' });
createPlot(container, {
  label: 'Monthly amount and rate',
  dataset: months, // [{ month: 'Jan', amount: 120, rate: 0.31 }, ...]
  x: [{ field: 'month', label: 'Month' }],
  y: [{ label: 'Amount' }, { id: 'rate', position: 'end', label: 'Rate', format: (v) => percent.format(Number(v)) }],
  series: [bar({ value: 'amount', label: 'Amount' }), line({ value: 'rate', label: 'Rate', y: 'rate', format: (v) => percent.format(v) })],
});
```

Candles, amount bars, and a moving average line share one band axis. The amount bars read the right axis, the candles and the average the left. The bars come first in the list, so the candles and the line draw over them.

```ts
import { bar, candlestick, createPlot, line } from 'flowact/chart';

createPlot(container, {
  label: 'Daily value, amount, and average',
  dataset: days, // [{ day: 'Day 1', start: 42, max: 45, min: 41, end: 44, amount: 1200, average: null }, ...]
  x: [{ field: 'day', label: 'Day' }],
  y: [{ label: 'Value', min: 25 }, { id: 'amount', position: 'end', label: 'Amount', max: mostAmount * 3, domainLimit: 'strict' }],
  series: [
    bar({ value: 'amount', label: 'Amount', y: 'amount' }),
    candlestick({ start: 'start', max: 'max', min: 'min', end: 'end', label: 'Value' }),
    line({ value: 'average', label: 'Three-day average' }),
  ],
});
```

| Rule | Detail |
|---|---|
| Two y axes | Each axis's domain joins only the values of the series on it. Values on one axis do not change the other's ticks. The axis `format` writes ticks; the series `format` writes the table, announcements, and the name |
| Draw order | Series list order. In one band, a later series draws over an earlier one |
| Band sharing | Only bar and rangeBar split a band into slots. Candle bodies and line points sit at the band middle, whatever the bar slot count. A single bar series fills the band |
| Amount bars at the bottom | An amount axis `max` of three times the largest amount with `domainLimit: 'strict'` makes the largest bar 1/3 of the height. A lower value axis `min` lifts the candles. There is no separate pane or axis split option |
| Moving average | A dataset value here: the three-day mean of `end` on each row from the third day, and `null` on the first two (no line point, `noValue` in the table). [`trendLine`](#trendline) works it out from the rows |
| Grid | Drawn at the first y axis's ticks only. The second axis's ticks may not line up with it |
| Table | Every series gives categories on the same band axis, so one wide table. Columns follow series order (four for a candlestick, such as "Value: Start") |
| Keyboard | ArrowDown and ArrowUp move between bars, candles, and line at the same category. A series without a point there (the average's first two days) takes the nearest category |
| RTL | The whole plot is mirrored, so the `start` axis is on the right and the `end` axis on the left |
| Errors | Mixing kinds on axes with kinds without axes (such as pie) in one plot, or naming a missing axis id, throws `RangeError` with nothing mounted or changed |

## Pressing and menus (`onPress`, `onMenu`)

`createChart` and `createPlot` use the same option name and the same payload, so an app opens its own screen from the pressed point.

```ts
createPlot(host, { series, dataset: rows, onPress: ({ series, index, row, event }) => open(row) });
createChart(host, { data, onPress: ({ index, row, event }) => open(row) });
```

| Item | Meaning |
|---|---|
| Gesture | A click on a mark (a press that travels more than 4px before its release is a brush or pan drag, not a press) and Enter on the point the keyboard cursor is on. Each calls the handler once |
| `series` | The id of the series the point belongs to, in a plot. A chart draws one mark a point of its own table, so it is left out |
| `index` | The point's place in its series (the same value as `PlotItem.index`, counting hidden points). In a chart it is the order the table alternative shows, after a zoom has narrowed it |
| `row` | The `dataset` row the point was read from. Left out where one mark adds several rows up or has none (a plot's sankey node, a heatmap cell no row names, a gauge; a chart's bucket, histogram bin and calendar day) |
| `event` | The `click` or `keydown` event |
| How a plot finds it | The mark element under the pointer is read back to its point, so a pie slice and a sankey ribbon answer for their own shape. A kind that draws its points in bulk (a scatter past its limit) and a `plotCanvas` layer have no element per point, so a pointer press reports nothing there. The keyboard cursor still does |
| How a chart finds it | A press inside the box the keyboard cursor outlines is that point. A `records` axis draws no mark, but its points have their places, so a press on one reports that record |
| Chart data forms with a `row` | `kind: 'records'` (axis) and `kind: 'values'`. Every other form is a cell that adds several records up, so it is left out |

`onMenu` asks the app for a menu on a mark: a right click, a long press lifted in place, and Shift+F10 or the menu key on the point the keyboard cursor is on. It gets what `onPress` gets, found the same way, and `x` and `y` in client pixels. `event.preventDefault()` keeps the browser's menu shut. The gestures are those of the [other views](https://github.com/flowaction/flowact/blob/main/packages/dom/README.md#a-menu-the-app-draws). A mark has no record id, so `series`, `index` and `row` stand in for the `id` and `record` of those views.

```ts
createPlot(host, { series, dataset: rows, onMenu: ({ row, x, y, event }) => (event.preventDefault(), menu(row, x, y)) });
```

## Icons

Buttons and toggles draw `currentColor` inline SVG icons instead of text symbols (`aria-hidden`; the button carries the name). The names drawn are `chevron-right` (table `summary`), and `zoom-in`, `zoom-out`, `reset`, `download` (the `icon` of a `plotToolbar` tool; given, the button becomes an icon and `label` becomes `aria-label` and `title`). `plotDrill` draws `chevron-right` in its path, and `plotOverview` `zoom-in` and `zoom-out`. The `icons` option (`Partial<Record<IconName, string>>`, SVG path data or an SVG fragment) overrides some names; a name it leaves out comes from the preset icon set that `applyPreset` put on an ancestor root, and failing that the default `line`. Size `--fs-icon-size`, stroke width `--fs-icon-stroke`. Changing the preset redraws the attached icons. The option is read at creation, so changing it in a wrapper creates the chart again.

## Current scope

- Time axis, two-row ticks, `role=img` and summary name, React, Vue, Angular, and Svelte wrappers. `records` draws only the axis (`shape: 'calendar'` is the calendar heatmap).
- Today line, reference areas, range buttons that change the axis range.
- Stacked area, legend, number axis, and cumulative flow recipe for `changes` data.
- Line (`shape`), per-record amount (`amount`), covered range (`range`) of `changes`, and the burndown and burnup recipe.
- Bar of `changes` (`shape: 'bar'`, changes that entered a series within a cell), duration histogram (`kind: 'durations'`, wall-clock, elapsed, working calendar), and the throughput and processing time distribution recipes.
- Calendar heatmap of `records` (`shape: 'calendar'`, `amount` sum per day), color level legend, cell tooltips, and the due time recipe.
- Time axis zoom and pan, zoom slider, live announcement of keyboard zoom, brush events snapped to bucket and tick cells.
- Per-series sampling by px column for large data.
- Point keyboard navigation and live values, table fallback of the same data, keyboard brush.
- In an RTL host, flips the time axis, brush, zoom slider, arrow keys, histogram, and calendar heatmap.
- `kind: 'bucket'`, which draws a `BucketResult` computed by a server or elsewhere as bars without recomputing.
- Lines of a fixed value per record (`kind: 'values'`) and the Grid selection range recipe.
- Recipe that draws Grid pivot results (`getPivotSeries()`) as `values`.
- Sparklines inside Grid cells (`sparkline`, `sparklineColumn`, `historyPoints`). Points with instants or number arrays (index x), in line, area, and bar forms.
- Size follows the plot width through `ResizeObserver`.
- Output scenes of the screen chart and sparklines (`chartScene`, `sparklineScene`).
- An Excel sheet holding the table fallback rows and the chart PNG (`chartSheet`).
- The general chart scales (band, point, linear, log, symlog, sqrt, time), ticks, stacking, and color maps.
- The general chart container `createPlot` (dataset and fields, several axes by axis id, time axis `timeAxis`, palette, empty data and loading, `layout()` and overlay, point keyboard navigation with up and down series moves, a wide table or a table per series, live region, RTL mirror, adopted stylesheet) and the kinds bar, rangeBar, bullet, boxPlot, waterfall, line, trendLine, histogram, rangeArea, pie, scatter, gauge, radar, radialBar, radialLine, heatmap, funnel, sankey, treemap, sunburst, and candlestick.
- General chart polar coordinates (band, point, and number rotation axes, radius axes, start and end angles, circle and polygon grids, RTL angle mirror).
- The general chart canvas renderer (`plotCanvas`: the series layer on one canvas past its limits, repainted on media changes).
- General chart animation (`plotAnimation`: motion and fade-in on the first draw and on changes, reduced motion, and off).
- General chart overview strip (`plotOverview`: the whole plot small in the zoom slider).
- General chart drill down (`plotDrill`: levels from rows at hand or a Promise, a path back, saved state, failure and retry).
- General chart tooltip (`plotTooltip`: axis, item, and none triggers, pointer, item, and plot positions with edge flipping, sorting and excluded series, a content function and wrapper templates, the keyboard point and Escape, controlled state and its change event).

## Source notice

The icon paths in `src/icons.ts` come from Lucide `lucide-static` 1.94.0 (ISC), a copy that `tools/icons.mjs` makes from the `line` set of `flowact/theme`. Icons derived from Feather (chevrons, `x`, `plus`, `calendar`, `clock`, and others) are MIT. The tarball `LICENSE` text follows.

```text
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
