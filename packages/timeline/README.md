# flowact/timeline

The time axis engine shared by Gantt and the Scheduler timeline view. Pure functions with no DOM or framework dependency. Time is `Minute` (wall-clock minutes) from `flowact/scheduling`, and the row axis is `Axis` from `flowact/virtual`. User records are read through accessors, and no domain types are accepted.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/timeline`.

## API

```ts
const scale = timeScale({ start, end, zoom: ZOOM_LEVELS[1], weekStart: 1 }); // linear axis. x = (t - start) * pxPerMinute
xOf(scale, t); timeAt(scale, x);              // inverses of each other. timeAt is the minute x falls in. minuteAt is the minute before rounding
timeScale({ start, end, zoom, hideNonWorking: calendar }); // hides bottom-row cells with no working minutes at width 0
timeScale({ start, end, zoom, calendarSystem: 'persian' }); // month, quarter, year cells in that calendar. flowact/data bucketStart boundaries
fitZoom('weeks', [{ unit: 'month' }, { unit: 'week' }], 48, 91, 1200); // a ZoomLevel whose 91 days fill a pane of 1200 px, cells 48 px or wider
timeScale({ start, end, zoom, direction: 'rtl' }); // time runs right to left. x = scaleWidth - (ltr x)
spanX(scale, start, end);                     // left edge x and width of [start, end). width >= 0 in both directions
ticks(scale, left, right);                    // for each header row of the zoom, only cells overlapping [left, right)
nonWorkingRuns(scale, calendar, left, right); // shaded runs joining bottom-row cells with no working minutes. the 5th argument changes the cell unit
scaleWidth(scale);                            // total axis width (px). independent of direction
cellsIn(scale, { unit: 'week' }, left, right); // only the cells of one unit overlapping [left, right) (clipped to the axis)

const day: UnitStep = { unit: 'day' };        // step is optional
unitStart(day, t, 1);                         // start of the cell containing t. the last argument is weekStart (default 1)
addUnits({ unit: 'month' }, t, 1);            // moves by n cells. month, quarter, year clamp the date to the last day of the month
roundTo(day, t, 1);                           // nearest cell boundary. ties go to the later one
unitStart({ unit: 'month' }, t, 1, 'persian'); // last argument calendarSystem. same for addUnits and roundTo

const items = indexItems(records, { id, start, end, row }); // per-row time interval index. rebuild only when data changes
barsInView(items, scale, rowAxis, { rows, left, right });  // only bars in visible rows overlapping the x range
barVisible(x, width, left, right);                         // whether the bar's px range touches [left, right). a milestone is a point, so [left, right]

const links = indexLinks(linkRecords, rowOf);          // { id, source, target, type }, row range interval index
linksInView(links, rows, itemOf, scale, rowAxis);      // routes only links touching visible rows (no spreading)
const routes = routeLinks(linkRecords, itemOf, scale, rowAxis); // routes the whole chart at once, spreadRuns included
links.query(rows).map((l) => routes.get(l));           // cut to the visible rows or one page. screen and output get the same x
routeLink('FS', from, to);                             // orthogonal path [x0, y0, x1, y1, ...]
routeLink('FS', from, to, LINK_STUB_PX, true);        // when a row holds several bars. long horizontal runs go in the gaps between rows
spreadRuns(routes);                                    // moves vertical runs at different bar ends at least LINK_SEP_PX apart (in place)

packLanes(rowItems, start, end);                       // lanes for overlapping items in one row. lane count = maximum overlap
const lanes = assignmentLanes(assignmentField('assignees')); // the rows a record sits in (assigned resources) and moves between rows
lanes.read(task); lanes.move(task, 'p1', 'p2');         // null is the "none" row. undefined if it cannot move

let s = IDLE;
s = dragStep(s, { type: 'down', x, y, grab }, { scale, snap: { unit: 'day' }, calendar });
// pending -> (past threshold) dragging -> committed | cancelled. committed.change is the change to apply
```

### type

| Group | export |
|---|---|
| Axis | `ScaleOptions` (`start`, `end`, `zoom`, `weekStart`, `calendarSystem`, `hideNonWorking`, `direction`), `TimeScale` (`origin`, `end`, `pxPerMinute`, `rows`, `weekStart`, `calendarSystem`, `hidden`, `direction`), `Direction` (`'ltr'`, `'rtl'`), `ZoomLevel` (`name`, `rows`, `pxPerDay`), `TimeUnit`, `UnitStep` (`unit`, `step`, `fiscalYearStart`), `ScaleTextCell` (`UnitStep`, `TimeSpan` and `text`), `TimeSpan`, `TickRow` (`UnitStep` and `cells`), `TickCell` (`TimeSpan` and `x`, `width`) |
| bar | `ItemAccess` (`id`, `start`, `end`, `row` accessors), `ItemIndex` (result of `indexItems`), `Viewport` (`rows`, `left`, `right`), `Bar` (`id`, `item`, `row`, `x`, `width`, `y`, `height`) |
| link | `Link` (`id`, `source`, `target`, `type`), `LinkType` (`'FS'`, `'SS'`, `'FF'`, `'SF'`), `LinkIndex` (result of `indexLinks`), `LinkItem` (`start`, `end`, `row` returned by `itemOf`, optional `reach`: the px the mark extends past its time, as a milestone diamond does; links leave and enter at that end), `LinkEnd` (`x`, `width`, `rowTop`, `rowHeight` of each end of `routeLink`, optional `y`), `RoutedLink` (`link`, `points`). `LINK_STUB_PX` (10) is the default stub length, `LINK_SEP_PX` (8) the least gap between vertical runs |
| lane | `Lanes` (`lane`: lane number per item, `count`), `LaneField` (`read`, optional `move`) |
| drag | `DragState`, `DragEvent`, `DragKey` (`'Escape'`, `'Enter'`, `'ArrowLeft'`, `'ArrowRight'`), `DragConfig` (`scale`, `snap`, `calendar`, `threshold`), `DragChange` (`committed.change`: `mode`, `id`, `start`, `end`, `row` for an item, `source`, `target`, `type` for a link), `Grab`, `ItemGrab`, `ItemDragMode` (`'move'`, `'resize-start'`, `'resize-end'`), `BarSide` (`'start'`, `'end'`), `LinkHandle` (`id`, `side`), `ItemPreview`, `LinkPreview`. `IDLE` is the initial state |

## Behavior rules

- Units are `minute`, `hour`, `day`, `week`, `month`, `quarter`, `year` with `step`. The step of minute, hour, month, and quarter must divide the parent unit evenly (15 minutes, 6 hours, 2 months). Day, week, and year steps count from the epoch. A week cell starts on `weekStart` (0 is Sunday, default Monday).
- Fiscal year (`fiscalYearStart` of a row, 1 to 12, default 1). Year and quarter cells, and month cells of a step past 1, start from that month. `{ unit: 'quarter', fiscalYearStart: 2 }` cuts at February, May, August and November. Another number, and any past 1 under a `calendarSystem`, throws a RangeError.
- Calendar system (`calendarSystem`). When set, month, quarter, and year cells are computed with `flowact/data` `bucketStart` and `bucketEnd`, passing Minute multiplied by 60,000. When not set, the cells are Gregorian. Those three units accept only step 1. `timeScale` checks each row at construction and rejects with RangeError: step 2 or more, a quarter row in a calendar whose months are not always 1 to 12 (`hebrew`, `chinese`, `dangi`, `ethiopic`, `ethioaa`, `coptic`, and others), and an id Intl does not know. `ticks` does not throw during scroll. In those three units `addUnits` does not keep the date and goes to the start of the n-th cell from the cell containing t (t unchanged when n is 0). Units of a day or less and week do not depend on the calendar. Cell boundaries and times stay in the Gregorian wall clock, and the component writes text with `flowact/time` `dateText`. Snapping and arrow movement in `dragStep` follow `scale.calendarSystem`.
- Hidden spans (`hideNonWorking`). `timeScale` joins bottom-row cells that have 0 working minutes and stores them in `TimeScale.hidden` (a time-ordered list of `HiddenSpan`, where `shift` is the hidden minutes from origin to the end of that span). The axis is linear only between hidden spans. `xOf` of a time inside a hidden span is the x of the end of that span, so the whole span folds to one x. `timeAt` and `minuteAt` do not return hidden times, and a folded x maps to the span's end time. So `timeAt(xOf(t)) == t` holds only for visible minutes. `cellsIn` and `ticks` drop width 0 cells, and the width of an upper header cell is the sum of the visible time inside it. `dragStep` converts pointer movement to time through this mapping, so dragging by one visible cell moves to the next visible cell. Keeping a drop off hidden times is done by `calendar` alignment (start to the next working time, end to the previous working end), so pass the same calendar as the hiding in `DragConfig.calendar`. If the end of the range falls in a hidden span, the width runs to the end of the last visible cell. Hidden spans are computed once for the whole range when the scale is built, and `xOf` and `timeAt` use binary search.
- Direction (`direction`). `'ltr'` and `'rtl'`, the same values as CSS `direction`, default `ltr`. Components have no option for it and read the host's computed CSS `direction` at construction. With `rtl`, `xOf` of a time is `scaleWidth - (ltr xOf)`, so the start is the right edge and the end is x 0. Hidden spans are folded in `ltr` and then flipped, so they still hold. `timeAt` and `minuteAt` flip x and read it as `ltr`, so `timeAt(xOf(t)) == t` still holds for visible minutes, and in `rtl` the pixel span of one minute runs left from `xOf(t)` to `xOf(t + 1)`. The `x` in pixel results from this package (`TickCell`, `Bar`, `nonWorkingRuns`) is always the left edge and `width` is 0 or more, so in `rtl` x is on the end-time side. Cell lists are in time order, so in `rtl` they run right to left. `linksInView` flips the `ltr` path, so the stub leaves the bar end toward the left. `dragStep` converts pointer movement through `xOf` and `minuteAt`, so a mirrored drag produces the same `change`. Mapping ArrowLeft and ArrowRight to the visual direction is the component's job.
- Growing unions. `TimeUnit` and `DragKey` may gain members in a minor release. Give a `switch` over one a `default` branch that refuses or skips what it does not know ([Compatibility and versioning](https://github.com/flowaction/flowact/blob/main/docs/compatibility.md), growing unions).
- The axis is linear. A month cell's width is proportional to the number of days in that month. There is no nonlinear axis that draws equal cell widths in month or year zoom.
- Shading is per cell. In day zoom, night hours are not shaded and only whole holidays are. In hour zoom, cells outside working hours are shaded.
- A bar is `[start, end)`. `end === start` is a milestone and is tested as one point inside the x range.
- Link paths. FS goes from end to start, SS from start to start, FF from end to end, SF from start to end. A path leaves the bar by `LINK_STUB_PX` and enters the target bar from its outer side. If the target is behind the source stub, the path turns back along the top or bottom edge of the source row. The end height is the middle of the row band, or `LinkEnd.y` when given.
- `gaps` paths. For views with several bars in a row (Timeline view). Only the two end stubs pass through the middle of a row; the horizontal run between them lies on the edge of the target row band that faces the source, so it does not cross other bars in the same row. An FS within two stubs' distance in one row is one straight line.
- Spreading vertical runs (`spreadRuns`). When vertical runs hanging from different bar ends overlap in y (or end within `LINK_SEP_PX` of each other) and are closer than `LINK_SEP_PX` in x, the later run moves away from its own end by `LINK_SEP_PX`, at most three times. Runs that share an end (fan out, fan in) move together as one trunk. A run does not move when that would turn a neighboring run around or shorten the first or last stub. A run's place depends on the other paths given with it, so it applies to all paths of the chart at once. Passing only the visible links would move runs as links scroll in and out, so `linksInView` does not apply it. `routeLinks` routes the whole chart, spreads once, and returns the result per link. A view or an output page cuts it with `LinkIndex.query`, so run x is the same on screen and on the page. Two scales of the same zoom give the same paths shifted by the origin difference. For 100,000 links it takes about 100 ms in Chrome, so after data or scale changes the Gantt screen draws the visible links with `linksInView` (unspread paths) in the first frame and replaces them with the `routeLinks` result in the next task.
- Lanes are half-open intervals, so adjacent items share one lane. A zero-length item occupies its own single minute.
- Drag states are `idle`, `pending`, `dragging`, `cancelled`, `committed`. If the pointer is released within `threshold` (default 4px), it is a click and returns to `idle`. Escape or a `cancel` event in `pending` and `dragging` gives `cancelled`. A finished state accepts a new `down` or `grab` like `idle`.
- Drag preview. Pointer movement is converted to time and snapped to the nearest boundary of the `snap` unit. With `calendar`, the start snaps to the next working time and the end to the previous working end, and a move keeps the working-time length. A resize stops at the opposite edge. A move follows the `row` of the `move` event.
- Keyboard. A `grab` event picks up the focused bar directly. ArrowLeft and ArrowRight move it one snap step at a time and skip non-working time. One step counts from the step that contains the moving edge. Counting from the nearest boundary would move a start past the middle of a step (12:00, 13:00) by two steps. Enter commits and Escape cancels.
- This package does not write data and does not call the scheduler. Applying `committed.change` to the store and running scheduling is Gantt's job.
