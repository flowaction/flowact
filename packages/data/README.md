# flowact/data

The record store, row model, period buckets, pivot, and server connection shared by every component. Records stay as the user's objects and are identified by `getId`. Every write goes through one `transact`, applies at once, notifies each subscriber once, and remains as one undo step. No DOM or framework dependency.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/data`.

Gantt, Scheduler, and Kanban take this store through the `store` option, and Grid through the `source` option. When connected to a server, Grid and Scheduler take the result of `connect` through the `connection` option. Grid and TreeGrid build rows with `deriveRows`. The provider contract is in the server connection section below.

## store

```ts
const store = createStore<Task>({
  getId: (t) => t.id,
  records: tasks,          // initial records. an empty store if omitted
  historyLimit: 100,       // number of undo steps to keep. default 100
  onListenerError: (error, tx) => report(error), // an error thrown by a subscriber. default is an unhandled promise rejection
});

const tx = store.transact((d) => {
  d.add({ id: 't9', title: 'New' });          // appends. d.add(record, index) inserts at that position, and add returns the id
  d.update('t1', { title: 'Renamed' });       // a patch object or (record) => record. id cannot change
  d.remove('t2');
});                                            // null if nothing changed
store.transact((d) => d.update('t1', patch), { origin: 'load' }); // 'load' is not kept in undo history
store.transact((d) => d.update('t1', patch), { meta: { from, to } }); // what changed outside the records. rides on undo and redo too

const off = store.subscribe((tx) => tx.changes); // once per transaction, after apply and history recording
store.beforeCommit((d, changes, origin) => {});  // before apply. values written through d go into the same transaction and undo step
store.undo(); store.redo(); store.canUndo; store.canRedo;
store.forget(tx);                                // removes it from undo and redo history (a save the server rejected)
store.forget(tx, ids);                           // removes only those records' changes; the step goes when none are left. tx itself is untouched
store.get(id); store.has(id); store.ids(); store.size; store.version;
```

- The option type of `createStore` is `StoreOptions`, and the id type is `Id` (`string | number`).
- `Change` is the net change of one record. An add has no `before`, and a remove has no `after`. An id removed and added again in the same transaction is a move and has `before`, `after`, and `from`. `index` is the `ids()` position before a remove, or after an add or move.
- `Transaction` has `changes` and `origin` (`Origin`: `'user'`, `'undo'`, `'redo'`, `'load'`), plus an optional `meta`. `TransactOptions.origin` is `'user'` (default) or `'load'`.
- `TransactOptions.meta` carries what changed outside the records along with the transaction, such as a work calendar. The undo and the redo of that transaction carry the same object as their `meta`. With a `meta` the transaction commits even when no record changed, so it takes an undo step of its own, and `connect` does not send such a transaction to `provider.save`.
- `Draft` `add` throws on a duplicate id, and `update` and `remove` throw on a missing id.
- If a `beforeCommit` hook throws, the transaction is cancelled and the store stays unchanged. Undo and redo reapply recorded changes, so they do not call hooks.
- Undo and redo leave out a change for a record that is not in the state the step left it in: one the step says it added but that is gone, one it says it removed but that is there, and one already holding that value. So undo never brings back a record the server removed, and a source is never sent a save that changes nothing. With nothing left to take back, the step is used up and the call returns `null`.
- The `before` of a change that takes a step back is the record as the store holds it now, not what the step recorded. If the save of that undo is refused, the rollback puts back what was on the screen.
- A `Transaction` does not change after it is handed to subscribers. What a load's rebase or a refused save takes out of an undo step comes out of the list history keeps for itself, so anything holding the transaction, such as an audit log or a queue, still reads what it was given.
- Calling `transact`, `undo`, or `redo` inside a write or hook throws `ReentrantTransactError` (`code: 'reentrant'`).
- `ids()` is in insertion order. It is a new array only when a transaction commits, otherwise the same array.

## Change recording

An opt-in recorder attached to a store. It appends value changes of the specified fields with timestamps. If `recordChanges` is not imported, the bundle and behavior of `createStore` stay unchanged.

```ts
const recorder = recordChanges(store, {
  fields: { status: (t) => t.status, end: (t) => t.end }, // the key is FieldChange.field, the function reads the value from the record
  now: () => Date.now() as Instant,                       // change time. default Date.now
});
recorder.since;                       // recording start time. the list covers [since, now)
recorder.changes;                     // readonly FieldChange[]. a new array per transaction that added changes
const off = recorder.subscribe((added) => {}); // changes added by one transaction. not called if nothing was added
recorder.dispose();                   // unsubscribes from the store. changes remain
```

- `FieldChange` has `id`, `field`, `at` (`Instant`), and optional `before` and `after`. A field with no value is null. An added record has no `before`, and a removed record has `after` undefined. Who made the change is not recorded.
- All changes of one transaction have the same `at`, in change order and then `fields` key order. Even if the clock goes backward, `at` never becomes smaller than the previous change. Values compare with `sameValue`.
- Changes to fields not in `fields` are not recorded. Undo and redo append the reverse change and do not remove the earlier change. The recorder never removes entries, and the list has no length limit.
- A `load` transaction records only record replacements. Rollbacks of rejected saves and server response values are recorded, and adds and removes of records entering or leaving a range or period window are not. So actual server-side creates and deletes and the add and remove rollbacks of rejected saves are not kept.

## Row model

```ts
const view = deriveRows(store, {
  filter: (t) => !t.done,
  sort: [{ value: (t) => t.due, dir: 'asc' }],                  // SortKey. ties keep source order. compare?: (a, b) => number orders two values that are not empty
  groupBy: [{ value: (t) => t.region, order: ['EU', 'US'], label: (v) => `Region ${v}` }], // GroupLevel. values in order show even when empty. label is the group row text
  parent: (t) => t.parent,                                       // tree mode
  collapsedGroups: new Set(['["EU"]']),                          // group Row.key
  collapsed: new Set(['t1']),                                    // collapsed record ids
  expandedGroups: undefined,                                     // or a set: only these groups are open. `expanded` does the same for records
  aggregates: [{ key: 'cost', fn: 'sum', value: (t) => t.cost }], // fn is 'sum' | 'avg' | 'min' | 'max' | 'count' | 'countUnique', or a function of the records with no value
});
view.rows;          // Row[]: group rows and record rows in expanded order
view.count;         // number of records that pass the filter
view.totals;        // Aggregates: totals over everything
view.indexOf('t3'); // row index, -1 if absent due to filter or collapse. O(1)
```

- The query type is `RowQuery`, the result type is `DerivedRows`, and aggregate function names are `AggregateFn`.
- `RowSource` needs only `ids()` and `get(id)`. `Store` fits as is.
- `Row` is `kind: 'group'` (`key`, `depth`, `value`, `count`, `collapsed`, `aggregates`) or `kind: 'record'` (`id`, `group`, `level`, `hasChildren`, `expanded`, `context`). `context` is an ancestor kept to hold the position of a descendant record that passes the filter.
- A record whose parent is missing or filtered out, or that is caught in a parent cycle, is a root. So `rows`, `count`, and `totals` cover the same records.
- Aggregates skip `null` values. `count` is the number of non-`null` values. `Scalar` is `string | number | boolean | null`, and an empty value (`null`) sorts last. NaN goes after values and before `null`. That is its place in group order and ascending sort. In descending sort NaN comes first (`null` is last in both directions).
- `GroupLevel.label(value)` is the text that shows a group value. `deriveRows` does not call it; `Row.value`, `Row.key`, and the order stay the `value` as is. The group row text of the Grid and the Gantt task grid and the group row cell of the grid `gridSheet` use it. A pivot value level (`kind: 'value'`) takes no `label` (type `Omit<GroupLevel<R>, 'label'>`). For an example of grouping by date period, see the Grouping by date period section of the [grid README](https://github.com/flowaction/flowact/blob/main/packages/grid/README.md#grouping-by-date-period).
- Each call recomputes everything. O(n log n).
- Growing unions. The `kind` of `Row` and `AggregateFn` may gain members in a minor release. Give a `switch` over one a `default` branch that refuses or skips what it does not know ([Compatibility and versioning](https://github.com/flowaction/flowact/blob/main/docs/compatibility.md), growing unions).

## Period buckets

```ts
const { buckets } = deriveBuckets(store.ids().map((id) => store.get(id)!), {
  time: (t) => field.read(t, zone)?.wall,                         // wall-clock ms to group by. null or undefined falls in no bucket
  by: { unit: 'week', weekStart: 1, range: { from, to } },        // calendar unit. or { ranges: [{ from, to }, ...] }
  aggregates: [
    { key: 'cost', fn: 'sum', value: (t) => t.cost },            // Aggregate
    { key: 'owners', fn: 'countUnique', value: (t) => t.owner }, // number of distinct non-null values
    { key: 'late', fn: (records) => records.filter(isLate).length }, // custom. receives the bucket's records in input order
  ],
});
buckets[0]; // { from, to, count, aggregates }. ascending from, no overlaps
bucketStart('month', t); // start of the cell containing t. half-open [start, bucketEnd)
bucketEnd('month', t);   // end of the cell containing t = start of the next cell
bucketStart('month', t, { calendarSystem: 'persian' }); // start of the month cell in the calendar system. the value stays Gregorian wall-clock ms
```

- Boundaries are computed in Gregorian wall-clock ms. No zone is taken. A DST transition day is still one day [00:00, next day 00:00). Convert an instant to the component `zone` wall clock in `time` (`toWall(at, zone)`). A date-only value is 00:00 of that day, so it falls in the same bucket in every zone, and a floating value uses its wall clock as is.
- Units are `day`, `week`, `month`, `quarter` (January, April, July, October), and `year`. `weekStart` is 0 (Sunday) to 6, default 1. Otherwise RangeError.
- Input and results are within [0000-12-25, 10000-01-08) wall-clock ms. Outside that, or NaN, throws RangeError. Values in years 1 to 9999 do not throw for any unit or `weekStart`.
- `calendarSystem` is an `Intl` calendar id (`persian`, `hebrew`, `japanese`, and others). Default Gregorian. It changes only the dates of month, quarter, and year cells. Day and week stay the same. Boundaries are read from the date parts of `Intl.DateTimeFormat`, and no calendar data is loaded. A month starts on the day whose day part is 1. A year starts in the month whose month part is 1 (for `hebrew`, when the year part changes, for `chinese` and `dangi`, when `relatedYear` changes). A quarter starts in the month whose month part is 1, 4, 7, or 10. Quarter accepts only calendars whose months are always 1 to 12. `hebrew`, `chinese`, `dangi`, `ethiopic`, `ethioaa`, `coptic`, and others throw RangeError regardless of t. An id Intl does not know (`foo`) and a malformed id also throw RangeError. `gregory` and `iso8601` are the same as Gregorian.
- Boundaries follow Intl as is. So for `japanese`, `buddhist`, and `roc`, dates before 1582-10-15 are Julian, and the October 1582 cell has 21 days. Cells match Gregorian from November 1582 for month and from 1583 for quarter and year. If a cell of another calendar crosses the end of the range, it throws RangeError (for example, the start of the month containing `persian` year 1 month 1 day 1 is 0000-12-22, and the end of `persian` year 9378 is 10000-03-20).
- Computing cells for `chinese` and `dangi` takes about 10 times longer than for other calendars.
- A calendar unit emits every cell, unclipped, from the cell containing `range.from` up to the first boundary at or after `range.to`. If `from` equals `to`, the list is empty. If `from` is later, RangeError.
- Consumer ranges become buckets as given. Each range must have `from < to`, ascending `from`, and no overlaps, otherwise RangeError. Values in gaps fall in no bucket.
- Empty buckets are kept. For a set with no values, `count`, `countUnique`, and `sum` are 0, `min`, `max`, and `avg` are null, and custom is called with an empty array. A bucket `sum` is 0 when there are no non-null values, so the sum of bucket sums equals the total sum. The `sum` of `deriveRows` stays null.
- O(n log b) for n records and b buckets.

## pivot

Groups records by the levels of a row axis and a column axis and aggregates per cell. A display computation with no editing.

```ts
const query: PivotQuery<Task> = {
  rows: [{ kind: 'value', value: (t) => t.owner, order: ['kim', 'lee'] }], // value level. a GroupLevel without label
  columns: [{
    kind: 'date',
    time: (t) => { const v = due.read(t, zone); return v === null ? null : v?.wall; }, // null is an empty date, undefined is an unreadable date
    by: { unit: 'month' },                                    // a calendar unit without range. or BucketBy ({ unit, range }, { ranges })
  }],
  values: [{ key: 'cost', fn: 'sum', value: (t) => t.cost }], // BucketAggregate. without it cells have only count
  maxCells: 1_000_000,                                        // cell count limit. default 1,000,000
};
const pivot = derivePivot(store.ids().map((id) => store.get(id)!), query);
pivot.rows;         // row axis lines (member paths). path [] is the grand total, shorter than the level count is a subtotal. pre-order
pivot.columns;      // column axis lines
pivot.cells[i][j];  // { count, aggregates }. the cell of records in both rows[i] and columns[j]
pivotFixedCells(query); // number of cells that exist even with 0 records
```

- The query type is `PivotQuery`, the level type is `PivotLevel`, the result type is `PivotResult` (`kind: 'pivot'`), the line member type is `PivotMember`, and the cell type is `PivotCell`.
- A value level member (`kind: 'value'`) is the `Scalar` that `value` returns, and equality is `Map` key comparison. Order is the same as `deriveRows` groups. Values in `order` come first and appear even without records. Other values are sorted and appended, with NaN after members that have values and null last. A value repeated in `order` throws RangeError.
- Date level members are bucket cells (`kind: 'bucket'`, `from`, `to`) and three special members. Cell boundaries are `bucketStart` and `bucketEnd` as is, and the `weekStart` and `calendarSystem` of `by` are passed through. A calendar unit without `range` emits only cells that contain values, in time order. With `range` or `ranges`, it emits the same cells as `deriveBuckets`, empty cells included.
- Special members come after the date cells in the order `outside`, `empty`, `unreadable`. `outside` is a finite value that falls in no cell at a `range` or `ranges` level (including values outside the bucket range). `empty` is `time` null. `unreadable` is undefined, a non-finite number, or, at a level without `range`, a value whose cell start or end is outside the bucket range [0000-12-25, 10000-01-08). The three become lines only when they have records.
- Fixed members (a value level's `order`, the cells of a `range` or `ranges` level) appear under every parent line. Other members appear only when there are records under that parent.
- Cell values apply the aggregates directly to the records in the cell. All cells without records are one shared object, with `count`, count, countUnique, and sum 0, min, max, and avg null, and custom called once with an empty array. The grand total cell's `count` is the number of input records, and the `count` and sum of sibling lines add up to the parent line.
- Lines and cells do not depend on input order. Only custom aggregates receive a cell's records in input order.
- Configuration errors throw RangeError before any record is read. `weekStart`, an unknown `calendarSystem`, quarter in a calendar without quarters, an invalid `range` or `ranges` (including when the end of the cell covering `range.to` is outside the bucket range), a `by` that has both `unit` and `ranges`, a duplicate in `order`, a duplicate `values` key, and a `maxCells` that is not an integer from 1 to `Number.MAX_SAFE_INTEGER`. The same errors apply with 0 records. `range: undefined` counts as a calendar unit without range.
- If the cell count (row lines x column lines, not multiplied by the number of values) exceeds `maxCells`, it throws `PivotSizeError` (`RangeError`, `code: 'pivot-size'`, `maxCells`). It checks once with the fixed cell count before reading records, and once after reading records before building lines and cells. When exceeded, no aggregate function is called and no partial result is returned.
- `pivotFixedCells` is exact up to `maxCells`, and beyond that is some number greater than `maxCells`. The range cell list stops at `maxCells` + 1. Configuration errors are the same RangeError as `derivePivot`.
- For n records, a row levels, and b column levels, assignment is O(n(a+b)), and each record goes into the lists of (a+1)(b+1) cells. A pivot of owner x due month over 10,000 records takes about 3 ms.

### The largest members of a level

`deriveTopPivot` is `derivePivot` with a `keep` on any level. It is a separate export, so a bundle with `derivePivot` alone does not hold it.

```ts
const pivot = deriveTopPivot(records, {
  rows: [{ kind: 'value', value: (t) => t.owner, keep: { count: 10, by: 'cost' } }],
  columns: [],
  values: [{ key: 'cost', fn: 'sum', value: (t) => t.cost }],
});
pivot.rows.at(-1); // [{ kind: 'others' }]
```

- `PivotKeep` is `count`, `by` (the key of a value; default the record count), `pick` (`'largest'` or `'smallest'`), and `others`: `'group'` for one member (`kind: 'others'`, last) with all the other records, `'hide'` for no line while the totals count them, and `'drop'` to leave their records out of the totals.
- Each axis ranks its members over every record, whatever the other axis drops. An inner level ranks under each outer member, Others among them. A member whose aggregate is null ranks last either way, and the order of the members decides between equal ones and stays the order of the lines.
- A level with a `keep` has no fixed members: a listed value or a range cell without records gets no line.
- A `count` that is no positive integer, and a `by` that names no value, throw RangeError before any record is read.

## Server connection

```ts
const connection = connect(store, provider, {
  getId: (t) => t.id,
  owns: (t) => t.src === 'a',          // optional. The records this connection takes (Several sources). Without it, all of them
  onReject: (error, reverted) => {},   // after reverting a rejected save, with the list of reverted transactions
});
await connection.ready;   // after the first load is in the store (immediately for a range provider)
connection.complete;      // the full load is in the store. otherwise computations across many records are wrong
connection.pending;       // number of saves without a response yet
await connection.idle();  // when every queued save has a response
connection.aggregates; connection.aggregatesStale; connection.subscribe(() => {}); // server aggregates
connection.refresh();     // forgets received rows and periods and requests the visible part again. store records remain
connection.dispose();     // stops syncing. queued saves are not sent and in-flight requests are aborted. rows and period no longer ask the server
```

- The type of the third argument of `connect` is `ConnectOptions`, and the result type is `Connection`.
- User edits (including undo and redo) apply immediately and are saved in commit order. One save at a time. The server response is authoritative, so returned records replace local records through `load`. When `save` rejects, that edit and the edits queued after it are reverted and removed from undo history.
- A view shows the store, and it says "Saved" when the edit is in the store, before the server has answered. It cannot know that the server refused, so tell the user in `onReject`, in an element with `role="alert"`: the view only draws the old value again.
- `pending` is a number read when asked for, and no event says that it changed. To show "Saving", read it after a store change (`store.subscribe`, called after `connect`) and again when `idle()` resolves.
- What happens after the save answered is not a failed save. An error thrown by `onReject` or by a store subscriber does not roll the queue back: it goes to the page through `reportError` where there is one, otherwise as an uncaught error, and the queue goes on. An edit made from inside `onReject` joins the running drain, so no save goes out twice and `idle()` waits for all of it.
- `SaveResult.refused` (`SaveRefusal[]`: `id`, `error`) is the answer of a server that took the save but not those records. Only that record's change in this save and the edits queued for that record are rolled back and dropped from the queue; the edits queued for every other record go on and are saved. Undo history loses only the changes that were withdrawn, so the other records of one transaction stay in the step. `onReject` is called once per `refused` entry, with that entry's `error` and the transactions holding that record's part only. An id this save did not carry is ignored. A `refused` on a push is not read.
- `refused` follows only the records it names. Another record that points at one of them (a parent, a predecessor) is not followed, because the connection cannot know which fields hold an id. A server where one refusal has to undo other records as well, such as a scheduling cascade, rejects the `save` instead of answering with `refused`.
- An answer never overwrites an edit that is still waiting to be saved. When a record returned by a save, or pushed by the server, still has an edit of its own in the queue, the screen keeps the user's value and the connection remembers what the server said about it. Once every edit of that record has been saved, the remembered value is dropped, because those saves are the server's newer state. A refused record is remembered in the same place, so putting it in the `records` or `removed` of the same answer sends the rollback to that value.
- A rollback lands on the last thing the server said about the record, and on the value from just before the edit when it never said anything. So for the screen to match the server, a refusal has to carry what the server holds now (in `records`, or in `removed` when it is gone; a push does the same). Without it the screen goes back to the value from before the edit, which may differ from what changed on the server meanwhile.
- The provider's shape decides the mode. `FullProvider` has `load()` (an array of records or a `LoadResult`). `RangeProvider` has at least one of `loadRows(RowRequest)` and `loadPeriod(PeriodRequest)` (with neither, only save and push). `load` and the range methods cannot coexist (blocked by types). Both have `save(changes)` from `Saving` and optional `subscribe(push)`. `DataProvider` is the union of the two.
- `connection.rows(ServerQuery)` is available when there is `loadRows`. It returns a `RowWindow` (`length`, `counted` (whether `length` is the server's own count: false until a `total` or the last page), `end`, `totals`, `totalsStale`, `id(i)`, `error(i)`, `show(start, end)`, `retry()`, `insert(i, id)`, `subscribe`, `dispose`) and requests in units of 100 rows. The server response is a `RowPage` (`records`, `end`, `cursor`, `total`, `totals`). Grid range mode uses it.
- `connection.loadRows(request)` is the provider's own `loadRows`: one page as the server answers it, which changes neither the store nor the rows shown. `loadAllRows` of [`flowact/grid`](https://github.com/flowaction/flowact/blob/main/packages/grid/README.md#every-row-of-a-server) reads with it and with `connection.getId`.
- `connection.period(range, zone, overlaps)` is available when there is `loadPeriod`. It requests only spans that are neither received nor in flight, and removes store records that overlap a requested span but are missing from the response. Scheduler period mode uses it.
- `ServerQuery` has `sort` (`SortItem[]`: `col`, `dir`), `filters` (a `ColumnFilter` per key, AND), and `zone`. `ColumnFilter` has `kind` `'text'` (`op` is `contains`, `equals`, `startsWith`, `endsWith`, `notContains`, or `notEquals`), `'number'`, `'compare'` (a number and an `op`: `equals`, `notEquals`, `greaterThan`, or `lessThan`), `'date'`, `'set'`, `'blank'`, or `'relative'`. The `not` operators keep every record their opposite leaves out, the empty ones included, so in SQL add the null rows back. `'blank'` with `blank: true` keeps only values that are null or empty text, and with `false` keeps the rest (blank text, unreadable date text, and NaN count as values), whatever the column type. `FilterSupport` is derived from `ColumnFilter`: a text operator by its name, any other filter by its `kind`, so `'compare'` is all four operators of a number.
- `{ kind: 'relative', unit, from, to }` is a range of dates that moves with the day, for a state that is saved: this week is `{ unit: 'week', from: 0, to: 0 }`. A server never gets one. The grid turns it into `{ kind: 'date', from, to }` first, so `'date'` is the declaration it needs. `relativeDates(filter, { zone, weekStart?, calendarSystem?, now? })` does the same for an app that sends queries of its own.
- `RangeProvider.support` (`QuerySupport`: `sort`, `maxSort`, and `filter` with `FilterSupport[]` per key) tells which sorts and filters the server handles. Without it the server handles nothing.
- `ServerQuery.where` is a tree of conditions joined with AND and OR, ANDed with `filters`. A `FilterNode` is a condition (`FilterCondition`: `kind: 'condition'`, `key`, `filter`, optional `not`) or a group (`FilterGroup`: `kind` `'and'` or `'or'`, `nodes`). `not` is the exact complement of its filter, every record the filter rejects including the ones with an empty value, so a record falls on one side of a condition and its `not`, never both. A SQL adapter that writes only `NOT (...)` drops the null rows, so it has to add them back.
- How much of a tree the server takes is `QuerySupport.where` (`WhereSupport`: `groups`, the number of groups that may nest `depth`, optional `not`). A condition's operators come from the `filter` list of its key. `refuseWhere(where, support)` returns the first part the server cannot take as a `WhereRefusal` (`reason` is one of `'where'`, `'key'`, `'filter'`, `'not'`, `'group'`, `'depth'`, with `key` where one applies) and null when it takes all of it. Without the declaration the whole tree is refused. An adapter that does not know the tree ignores the key and returns rows it did not filter, so a caller that gets a refusal sends no `where` at all.
- `ServerQuery.search` is text to find across the record, ANDed with the filters: every whitespace-separated word must be somewhere in the record, case ignored. `QuerySupport.search` says whether the server takes it. Without the declaration the caller does not send the key at all. For the same reason as the tree, an adapter that does not know the key ignores it and returns rows it did not search.
- Server aggregates are `ServerAggregates` (`totals`, `groups`). They are sent in `load`, save responses (`SaveResult`), and push.
- Server history is read through the optional method `loadChanges(ChangeRequest)` in both modes. The result is the same `readonly FieldChange[]` as the recorder, in ascending `at`. `ChangeRequest` has optional `ids`, `fields`, `from`, and `to` (`Instant`, half-open [from, to)) and `signal`. The span the result fully covers is [`from`, `to ?? now`), and a field without history has 0 changes. A consumer or component calls it directly. `connect` does not call it or keep results.
- Server-computed buckets and pivots come through the optional method `loadComputed(ComputeRequest)` in both modes. The result is `ComputeResult | null`. The members of both aliases are split by `kind`. `BucketRequest` (`kind: 'bucket'`, the time field key `time` to group by, `by` (`BucketBy`, `zone` wall-clock ms), `zone`, optional `query` (only the filters of `ServerQuery` are used), `aggregates` (`FieldAggregate[]`: result key `key`, field key `field`, `fn` is an `AggregateFn` or `'countUnique'`), `signal`) has the result `BucketResult` (the same shape as `deriveBuckets`). `PivotRequest` (`kind: 'pivot'`, `rows` and `columns` are `PivotFieldLevel[]`, `zone`, optional `query`, `aggregates`, `signal`) has the result `PivotResult` (the same shape as `derivePivot`). A `PivotFieldLevel` is a value level with a field key `field` instead of an accessor (optional `order`) or a date level (`by`). The structural checks Grid runs before drawing the result are in the server pivot item of the [grid README](https://github.com/flowaction/flowact/blob/main/packages/grid/README.md). Custom aggregates are functions, so they are not sent. A received result is used as is and not recomputed (0 aggregate function calls). A key the server omits is an empty cell. null is not an error. It means the server does not compute this request, and if any part cannot be computed, the whole request gets null. In that case and when the method is missing, local rules apply: full load and local mode use `deriveBuckets` or `derivePivot`, and range mode uses the refusal reason `'partial-data'`. A reject is an error and is not replaced by a local computation. The components that use this without a public helper (chart, Grid pivot) apply these rules. `connect` does not call it.

### Groups and trees the server makes

A server that pages rows can also group or nest them. It says so in `support`, and gets the path of the branch with each request.

```ts
const provider: RangeProvider<Order> = {
  support: { sort: ['cost'], maxSort: 1, filter: {}, group: { keys: { region: ['value'], due: ['month', 'year'] }, depth: 2 } },
  async loadRows({ query, parent, start, count, signal }) {
    if (query.group && parent!.length < query.group.length) {
      // SELECT region, COUNT(*), SUM(cost) ... GROUP BY region, one page of groups
      return { records: [], groups: [{ value: 'EU', count: 250_000, rows: 40, aggregates: { cost: 9_100_000 } }], end: true };
    }
    return { records, end }; // the records below parent, such as WHERE region = 'EU' AND due in March 2026
  },
  save,
};
```

- `QuerySupport.pivot` (`PivotSupport`) says which later parts of a `PivotRequest` the server computes. `keep: true` takes `PivotFieldLevel.keep`, a `PivotKeep` whose `by` is the key of one of `aggregates` or `formulas`; without it a pivot that has one is not asked for. `collapsedColumns: true` takes `PivotRequest.collapsedColumns`, the column lines that show collapsed, whose lines below may be left out of the answer. Each is an array of member keys: a value as it is, a date cell by its start, a special date member by its `kind`, and Others as `['others']`. Without it the key is not sent.
- `QuerySupport.group` (`GroupSupport`) lists the keys the server groups by, for each whether by the whole value (`'value'`) and by which calendar units, and how many levels at most (`depth`). `QuerySupport.tree: true` says it answers records by parent. Without them no request carries `query.group`, `query.tree`, or `parent`, so an adapter written before them works as it did.
- `ServerQuery.calculated` (`CalculatedField[]`: `id` and `expression`) has the columns a user made out of others that the query sorts, filters or groups by, each after those it is made of. `QuerySupport.calculated` (`CalculatedSupport`) says which functions the server computes, by which filters it filters the result, and whether it groups by it. Without the declaration no request has the key, and nothing is sorted, filtered or grouped by such a column. An `Expression` is a tree of plain data: `{ kind: 'value', value }`, `{ kind: 'column', id }`, `{ kind: 'call', fn, args }`, and in `PivotRequest.formulas` `{ kind: 'total', fn, of }` for an aggregate. A server gives what the grid gives: a number with an empty value or a division by zero is empty, `=` between texts ignores case, `<` and `>` with an empty value are false, and `round` takes half away from zero.
- `RowRequest.parent` is the path to the rows asked for, `[]` at the top: the values of `query.group` from the outermost level down, then, with `query.tree`, record ids, each the parent of the next. `start` and `count` count the rows directly below it.
- While the path is shorter than `query.group`, the answer is `groups` (`RowGroup[]`) and `records` is empty. A group carries its `value`, the `count` of records in it at every depth, its `aggregates`, and `rows`, how many groups are directly below it, when the server knows. For a level with a `unit` the value is the first day of the cell, `YYYY-MM-DD`. A `GroupItem` carries `weekStart` and `calendarSystem` where they are not Monday and Gregorian.
- In a tree, `children` gives the number of children of each record of the page, in the order of `records`. A record without a number opens nothing.
- `connection.rows(query, { parent, count })` is the window of one branch, in blocks of 100 rows as any other, and `count` is what the row above said it holds. A closed branch keeps its window: call `show(0, 0)`, and opening it again asks for nothing it has. The Gantt loads a branch the same way, by the `parent` filter key.
- Group rows read with `RowWindow.group(i)`, child counts with `children(i)`, and `indexOf(key)` finds a record by id or a group by `Row.key`. Counts and totals are the server's and are never added up here. After an edit `totalsStale` is true, and `refresh()` asks again.
- A server that is asked for groups and answers with records only fails those rows with an error, rather than showing records as groups.

### Saving in batches

With `hold: true` the connection keeps the user's edits until the app says so, for a screen with a Save button.

```ts
const connection = connect(store, provider, { getId: (t) => t.id, hold: true });
const count = () => (saveButton.disabled = connection.pending === 0); // records with an edit not saved yet
store.subscribe(count);
saveButton.onclick = () => connection.flush().then(count, showError); // one save for every held edit
cancelButton.onclick = () => connection.discard();                    // back to what the server holds
```

- `flush()` sends one `save` with one change a record: a record edited three times goes out once, from its first value to its last. An edit undone before it was sent is not sent at all. The promise resolves once the server has answered. Edits made while it is out are held for the next `flush`.
- A server that takes only some of the records answers with `refused`, as for any save: those records go back, `onReject` is called for each, and the rest are saved.
- A save the server rejects whole keeps every edit held, and `flush()` rejects with the error. The app sends them again with another `flush()`, or drops them with `discard()`. Without `hold` a rejected save is rolled back at once, as described above.
- `discard()` takes back every edit not sent yet, in one load, and drops it from undo history. Each record shows what the server last said about it. A save already out goes on.
- Held edits survive a push, a page of rows, and `refresh()`: the record stays as the user sees it, and the connection remembers the server's value for `discard()`.
- `flush()` and `discard()` exist without `hold` too. `flush()` is then `idle()`, and `discard()` takes back the edits still waiting behind the save in flight.
- `dispose()` drops held edits without sending them. Call `flush()` before it when they matter.

### Several sources

Call `connect` on one store more than once to bring records of several services onto one screen. Give every connection an `owns`, and let those functions name exactly one owner for each record.

- A connection with no `owns` takes every record. That is the setup for one connection on a store. Two connections that take the same record save it twice, and a record none of them takes is never saved.
- A full load removes only its own records that the answer left out. Records another source put in stay. A period load is the same.
- When one transaction touches records of two sources, each source saves its own part. They do not commit together, so one of them can be refused alone.
- A refused save rolls back its own records only, and the changes it withdrew leave that step of history at once. A transaction the connection saved whole takes the whole step with it, and one it shared with another source leaves the other source's part, so the user still has the one undo step. A later undo then takes back only the edits that are left and sends the source that refused nothing. This holds for records the rollback's load cannot speak for, such as one added and removed again while the saves were queued.
- The owner of a new record is whatever `owns` says. Put the value that names the source in the record when it is created.
- A record cannot change source. A user transaction that changes its owner is refused before it commits with `OwnerChangeError` (`code: 'owner-change'`, `id`), and the store stays as it was. Two servers cannot commit one transaction together, so depending on which answers first and which refuses, the record would be lost from both or the screen would differ from what the servers hold. To move one, do what the message says: add a copy to the new source, and remove the original only after that save was accepted. If either half is refused, the record is still in at least one place and the screen holds what the servers hold. The check reads the changes as they stand when that connection's hook runs, so a `beforeCommit` hook the app adds after `connect` can still write an owner change. A load or a push is the server's own word and is never refused.
- Ids are the store's key, so they must not collide between sources. Where server ids do collide, the app tells them apart before they are stored (by putting the source name in front, for example).
- A row range (`rows`) is a window bound to one server order, so it belongs to one connection. One window never mixes the rows of several sources.
- Growing unions. The `kind` of `ColumnFilter` and the `fn` of `FieldAggregate` may gain members in a minor release. Give an adapter's `switch` a `default` branch. Where the contract has a refusal, as `loadComputed` does, answer `null`; where it has none, refuse the request ([Compatibility and versioning](https://github.com/flowaction/flowact/blob/main/docs/compatibility.md), growing unions).

## helper

| export | Behavior | Used by |
|---|---|---|
| `historyKey(e: HistoryKeyEvent)` | `'undo'` for Ctrl/Cmd+Z, `'redo'` for Ctrl/Cmd+Shift+Z and Ctrl/Cmd+Y, `null` otherwise or when Alt is pressed | Undo shortcuts in Grid, Gantt, Kanban |
| `sameValue(a, b)` | Field value comparison. Date by time, arrays and plain objects by items, everything else by `Object.is` | When Scheduler and Kanban editors write only changed fields |

## Field accessors

| export | Shape | Used by |
|---|---|---|
| `FieldOf<R, V>` | A key of `R` whose value type is `V` or that may have no value (`undefined`, optional property). The type for giving a field by key name | The key side of places that take `RecordField`. Kanban `column`, `lane`, `rank`, `relations`. scheduling `TaskFieldMap`, `DateField`, `assignmentField`. Gantt `name`, `progress`. Scheduler `assignments`. Timeline `valueLanes`, `parentLanes`, Timeline view `predecessors` |
| `RecordField<R, V>` | `{ read(record), write(record, value) }`. `read` returns `undefined` when there is no value, and `write` returns a copy. Reads and writes a nested value such as `record.meta.state.name` instead of a key | `kind`, `parent`, `constraint`, `calendar`, `name`, `progress` in Gantt and scheduling. `column`, `lane`, `rank` in Kanban. Timeline `valueLanes`, `parentLanes` |
| `Relation` | `{ source, kind? }`. `source` is the id of the related record, and `kind` is an opaque string the adapter passes | Relation display |
| `RelationField<R>` | `RecordField<R, readonly Relation[]>`. Reads and writes a record's relation list at once | Relation display |

Relations are used only for display and editing. They are not read as scheduling dependencies (`Predecessor`). Service-specific relation names (link type names, relation field names, and so on) belong in the adapter.

Full signatures are in [`api/data.api.md`](https://github.com/flowaction/flowact/blob/main/api/data.api.md).
