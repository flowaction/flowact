# flowact/virtual

Virtualization window math and grid keyboard navigation. Pure functions that handle one axis at a time and do not read the DOM. The same `Axis` serves grid rows and columns, Gantt rows, and the timeline row axis.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/virtual`.

Used by the `flowact/dom` virtual list, Grid (two-axis renderer, `moveFocus`, `mountIndices`), Gantt (row axis, load index), and `flowact/timeline` (row axis `Axis`, link index).

## API

```ts
const rows = fixedAxis(10_000, 32);                 // same-size items
const cards = measuredAxis([48, 64, 40]);           // a size per item
const resized = resizeItem(rows, 5, 80);            // new axis. fixed becomes measured at the first different size. input is unchanged
axisExtent(rows);                                   // total length (px)
itemStart(rows, 10);                                // start of item 10. itemStart(axis, count) is the total length
itemAt(rows, 1234);                                 // item containing px. clamped to [0, count - 1], 0 for an empty axis

const scroll = createScrollAxis(rows, ROW_OVERSCAN_PX); // one scroll axis. panes that scroll together share one (Gantt grid and timeline)
scroll.setViewport(600); scroll.setScroll(3200);    // NaN throws RangeError. scroll is clamped to the axis range, a negative viewport becomes 0
scroll.range();                                     // { start, end }: items in the window and overscan (half-open)
scroll.subscribe(() => render(scroll.range()));     // only when range() changes or setAxis gets a different axis
scroll.setAxis(resized);

mountIndices(scroll.range(), [focusedRow, editingRow]); // adds rows to mount even outside the window, sorted and deduplicated

const cap = createScrollCap();                      // holds a length a browser will not lay out inside one it will
cap.resize(axisExtent(rows), 600);                  // content length and scrollport. a negative viewport becomes 0, NaN throws RangeError
cap.extent;                                         // length to give the canvas. the content length while it is under MAX_EXTENT_PX
cap.read(el.scrollTop);                             // after the element scrolled. write cap.element to the element when it differs
cap.go(itemStart(rows, 9_000));                     // move to a content position
cap.position; cap.offset;                           // content position at the near edge, and what to place items at: `itemStart - offset`

moveFocus({ row: 3, col: 2 }, 'PageDown', { rows: 100, cols: 8, pageRows: 20 }); // one APG grid keyboard step. stops at the edge, does not wrap

const links = indexIntervals([{ id: 'a', lo: 2, hi: 9 }, { id: 'b', lo: 12, hi: 15 }]); // lo and hi inclusive. lo > hi or NaN throws RangeError
links.query({ start: 0, end: 10 });                 // ids whose [lo, hi] overlaps [start, end), in lo order. O(log n + k)
```

| export | Kind |
|---|---|
| `Axis` | `{ kind: 'fixed', count, size }` or `{ kind: 'measured', count, offsets }`. `offsets[i]` is the start of item i, `offsets[count]` is the total length |
| `IndexRange` | `{ start, end }` half-open |
| `ScrollAxis` | `axis`, `scroll`, `viewport`, `range()`, `setAxis`, `setScroll`, `setViewport`, `subscribe` |
| `CellFocus` | `{ row, col }` |
| `NavKey` | `'ArrowUp'`, `'ArrowDown'`, `'ArrowLeft'`, `'ArrowRight'`, `'Home'`, `'End'`, `'PageUp'`, `'PageDown'`, `'CtrlHome'`, `'CtrlEnd'` |
| `Interval<Id>`, `IntervalIndex<Id>` | Input and result of `indexIntervals` (`size`, `query(window)`) |
| `ROW_OVERSCAN_PX` | 400. One wheel step. With this much overscan there is no blank frame between renders |
| `COLUMN_OVERSCAN_PX` | 150. Horizontal scroll is rare and cells are wide, so this keeps the DOM cell count down |
| `ScrollCap` | `extent`, `offset`, `position`, `element`, `resize`, `read`, `go`. `createScrollCap(maxExtent?)` |
| `MAX_EXTENT_PX` | 8,388,608. Under the length at which a browser stops laying out an element (17,895,688 px in Firefox, the lowest) or keeping a sticky one in place (8,947,848 px in Firefox). At a 32 px row that is 262,144 rows |

Full signatures are in [`api/virtual.api.md`](https://github.com/flowaction/flowact/blob/main/api/virtual.api.md).

## Known limitations

- `resizeItem` recomputes the trailing offsets of a measured axis in O(n).
