# Component gallery

What each component does, and how it looks in the [presets](presets.md). The main samples show six presets, the others one light and one dark. Each sample is drawn whole, at its own size.

The titles are the sample names of the demo page `theme-gallery.html?view=samples`, which redraws the same samples in another preset, brightness, or density. `node tools/component-screenshots.mjs` and `node tools/readme-screenshots.mjs` take the pictures.

[Grid](#grid) · [Gantt](#gantt) · [Scheduler](#scheduler) · [Kanban](#kanban) · [Timeline](#timeline) · [Chart](#chart) · [Graph](#graph) · [Time editor](#time-editor) · [Controls](#controls) · [Basic UI](#basic-ui) · [Example screens](#example-screens) · [Schedule files](#schedule-files) · [Output](#output) · [Right to left and locale](#right-to-left-and-locale) · [One data set in every view](#one-data-set-in-every-view)

## Grid

Package [`flowact/grid`](../packages/grid/README.md).

- Rows and columns are virtual. Tree data and row grouping work together.
- Columns pin, resize, reorder, hide, and sort by several at once. Header filters take text, a set of values, or dates. The column state is one serializable value.
- Row and cell range selection, clipboard paste, a fill handle, undo and redo.
- Summary rows are computed locally or shown as the server sent them. In range mode the server sorts, filters, and sends rows as they scroll into view.
- Export to CSV and XLSX. A selected range or a pivot result can feed a chart.
- Pivot fields are dragged in a panel. Date columns group by month, quarter, or year. A pivot computed by the server is not recomputed.

### Grid

| frost light | graphite dark |
| --- | --- |
| ![Grid, frost light](screenshots/components/grid-frost-light.png) | ![Grid, graphite dark](screenshots/components/grid-graphite-dark.png) |

| paper light | nocturne dark |
| --- | --- |
| ![Grid, paper light](screenshots/components/grid-paper-light.png) | ![Grid, nocturne dark](screenshots/components/grid-nocturne-dark.png) |

| nature light | dense dark |
| --- | --- |
| ![Grid, nature light](screenshots/components/grid-nature-light.png) | ![Grid, dense dark](screenshots/components/grid-dense-dark.png) |

### Grid with aggregates

| paper light | nocturne dark |
| --- | --- |
| ![Grid with aggregates, paper light](screenshots/components/grid-with-aggregates-paper-light.png) | ![Grid with aggregates, nocturne dark](screenshots/components/grid-with-aggregates-nocturne-dark.png) |

### Grid with checkboxes

| nature light | dense dark |
| --- | --- |
| ![Grid with checkboxes, nature light](screenshots/components/grid-with-checkboxes-nature-light.png) | ![Grid with checkboxes, dense dark](screenshots/components/grid-with-checkboxes-dense-dark.png) |

### Grid time columns

| frost light | graphite dark |
| --- | --- |
| ![Grid time columns, frost light](screenshots/components/grid-time-columns-frost-light.png) | ![Grid time columns, graphite dark](screenshots/components/grid-time-columns-graphite-dark.png) |

### Grid sparklines

| paper light | nocturne dark |
| --- | --- |
| ![Grid sparklines, paper light](screenshots/components/grid-sparklines-paper-light.png) | ![Grid sparklines, nocturne dark](screenshots/components/grid-sparklines-nocturne-dark.png) |

### Pivot with its panel

| frost light | graphite dark |
| --- | --- |
| ![Pivot with its panel, frost light](screenshots/components/pivot-with-its-panel-frost-light.png) | ![Pivot with its panel, graphite dark](screenshots/components/pivot-with-its-panel-graphite-dark.png) |

| paper light | nocturne dark |
| --- | --- |
| ![Pivot with its panel, paper light](screenshots/components/pivot-with-its-panel-paper-light.png) | ![Pivot with its panel, nocturne dark](screenshots/components/pivot-with-its-panel-nocturne-dark.png) |

| nature light | dense dark |
| --- | --- |
| ![Pivot with its panel, nature light](screenshots/components/pivot-with-its-panel-nature-light.png) | ![Pivot with its panel, dense dark](screenshots/components/pivot-with-its-panel-dense-dark.png) |

### Grid range and its chart

| frost light | graphite dark |
| --- | --- |
| ![Grid range and its chart, frost light](screenshots/components/grid-range-and-its-chart-frost-light.png) | ![Grid range and its chart, graphite dark](screenshots/components/grid-range-and-its-chart-graphite-dark.png) |

### Pivot and its chart

| paper light | nocturne dark |
| --- | --- |
| ![Pivot and its chart, paper light](screenshots/components/pivot-and-its-chart-paper-light.png) | ![Pivot and its chart, nocturne dark](screenshots/components/pivot-and-its-chart-nocturne-dark.png) |

### Grid time editor

A date cell open in its editor, above the smallest, largest, and count of each column.

![Grid with a date and time editor open over a cell](screenshots/grid-time-editor.png)

## Gantt

Packages [`flowact/gantt`](../packages/gantt/README.md) and [`flowact/scheduling`](../packages/scheduling/README.md).

- One component holds the task grid and the timeline. Bars move, resize, and take progress by dragging. Zoom runs from hours to years.
- Links of all four kinds (FS, SS, FF, SF) with lag, created by dragging. Milestones, summary tasks, split tasks, rollup.
- Automatic scheduling forward and backward, constraints, critical path, and slack. Working calendars belong to a task or to a resource.
- Baselines, deadlines, markers, and an overlay of an alternative schedule.
- Resource assignment with a load panel, marks for overallocation, and leveling.
- A WBS column, a predecessor text column, a row for new tasks, grouping, and loading by branch.

### Gantt

| ocean light | midnight dark |
| --- | --- |
| ![Gantt, ocean light](screenshots/components/gantt-ocean-light.png) | ![Gantt, midnight dark](screenshots/components/gantt-midnight-dark.png) |

| soft light | plum dark |
| --- | --- |
| ![Gantt, soft light](screenshots/components/gantt-soft-light.png) | ![Gantt, plum dark](screenshots/components/gantt-plum-dark.png) |

| sunset light | terminal dark |
| --- | --- |
| ![Gantt, sunset light](screenshots/components/gantt-sunset-light.png) | ![Gantt, terminal dark](screenshots/components/gantt-terminal-dark.png) |

### Gantt with resource load

| ocean light | midnight dark |
| --- | --- |
| ![Gantt with resource load, ocean light](screenshots/components/gantt-with-resource-load-ocean-light.png) | ![Gantt with resource load, midnight dark](screenshots/components/gantt-with-resource-load-midnight-dark.png) |

| soft light | plum dark |
| --- | --- |
| ![Gantt with resource load, soft light](screenshots/components/gantt-with-resource-load-soft-light.png) | ![Gantt with resource load, plum dark](screenshots/components/gantt-with-resource-load-plum-dark.png) |

| sunset light | terminal dark |
| --- | --- |
| ![Gantt with resource load, sunset light](screenshots/components/gantt-with-resource-load-sunset-light.png) | ![Gantt with resource load, terminal dark](screenshots/components/gantt-with-resource-load-terminal-dark.png) |

### Gantt with groups, split tasks and WBS

| sunset light | terminal dark |
| --- | --- |
| ![Gantt with groups, split tasks and WBS, sunset light](screenshots/components/gantt-with-groups-split-tasks-and-wbs-sunset-light.png) | ![Gantt with groups, split tasks and WBS, terminal dark](screenshots/components/gantt-with-groups-split-tasks-and-wbs-terminal-dark.png) |

### Gantt with an alternative schedule

| ocean light | midnight dark |
| --- | --- |
| ![Gantt with an alternative schedule, ocean light](screenshots/components/gantt-with-an-alternative-schedule-ocean-light.png) | ![Gantt with an alternative schedule, midnight dark](screenshots/components/gantt-with-an-alternative-schedule-midnight-dark.png) |

### Gantt, right to left

| soft light | plum dark |
| --- | --- |
| ![Gantt, right to left, soft light](screenshots/components/gantt-right-to-left-soft-light.png) | ![Gantt, right to left, plum dark](screenshots/components/gantt-right-to-left-plum-dark.png) |

## Scheduler

Package [`flowact/scheduler`](../packages/scheduler/README.md).

- Day, week, month, year, agenda, week agenda, day timeline, units, resource day and week timelines, grid, and a custom range.
- Events are dragged, resized, and edited. Recurring events (RRULE) have exception dates, and one part of a series can change alone.
- The display zone changes while each record keeps its own zone.
- Slots outside a resource's availability are shaded, and overlapping assignments can be refused.
- Loading by range, a replaceable event editor, an Excel table, and iCalendar files.

### Scheduler week

| soft light | nocturne dark |
| --- | --- |
| ![Scheduler week, soft light](screenshots/components/scheduler-week-soft-light.png) | ![Scheduler week, nocturne dark](screenshots/components/scheduler-week-nocturne-dark.png) |

| sunset light | ocean dark |
| --- | --- |
| ![Scheduler week, sunset light](screenshots/components/scheduler-week-sunset-light.png) | ![Scheduler week, ocean dark](screenshots/components/scheduler-week-ocean-dark.png) |

| paper light | plum dark |
| --- | --- |
| ![Scheduler week, paper light](screenshots/components/scheduler-week-paper-light.png) | ![Scheduler week, plum dark](screenshots/components/scheduler-week-plum-dark.png) |

### Scheduler units

| sunset light | ocean dark |
| --- | --- |
| ![Scheduler units, sunset light](screenshots/components/scheduler-units-sunset-light.png) | ![Scheduler units, ocean dark](screenshots/components/scheduler-units-ocean-dark.png) |

### Scheduler month

| soft light | nocturne dark |
| --- | --- |
| ![Scheduler month, soft light](screenshots/components/scheduler-month-soft-light.png) | ![Scheduler month, nocturne dark](screenshots/components/scheduler-month-nocturne-dark.png) |

| sunset light | ocean dark |
| --- | --- |
| ![Scheduler month, sunset light](screenshots/components/scheduler-month-sunset-light.png) | ![Scheduler month, ocean dark](screenshots/components/scheduler-month-ocean-dark.png) |

| paper light | plum dark |
| --- | --- |
| ![Scheduler month, paper light](screenshots/components/scheduler-month-paper-light.png) | ![Scheduler month, plum dark](screenshots/components/scheduler-month-plum-dark.png) |

### Scheduler year

| soft light | nocturne dark |
| --- | --- |
| ![Scheduler year, soft light](screenshots/components/scheduler-year-soft-light.png) | ![Scheduler year, nocturne dark](screenshots/components/scheduler-year-nocturne-dark.png) |

### Scheduler resource timeline

| sunset light | ocean dark |
| --- | --- |
| ![Scheduler resource timeline, sunset light](screenshots/components/scheduler-resource-timeline-sunset-light.png) | ![Scheduler resource timeline, ocean dark](screenshots/components/scheduler-resource-timeline-ocean-dark.png) |

### Scheduler agenda

| paper light | plum dark |
| --- | --- |
| ![Scheduler agenda, paper light](screenshots/components/scheduler-agenda-paper-light.png) | ![Scheduler agenda, plum dark](screenshots/components/scheduler-agenda-plum-dark.png) |

## Kanban

Package [`flowact/kanban`](../packages/kanban/README.md).

- Columns and swimlanes. Cards move by pointer, keyboard, and a long press on touch.
- Work in progress limits with a mark when a column passes its limit. Columns and lanes collapse.
- Virtual cards within a column, multiple selection, undo and redo.
- Relation marks between cards and a replaceable card editor.

### Kanban

| pastel light | midnight dark |
| --- | --- |
| ![Kanban, pastel light](screenshots/components/kanban-pastel-light.png) | ![Kanban, midnight dark](screenshots/components/kanban-midnight-dark.png) |

### Kanban with a full board

| pastel light | midnight dark |
| --- | --- |
| ![Kanban with a full board, pastel light](screenshots/components/kanban-with-a-full-board-pastel-light.png) | ![Kanban with a full board, midnight dark](screenshots/components/kanban-with-a-full-board-midnight-dark.png) |

| sand light | graphite dark |
| --- | --- |
| ![Kanban with a full board, sand light](screenshots/components/kanban-with-a-full-board-sand-light.png) | ![Kanban with a full board, graphite dark](screenshots/components/kanban-with-a-full-board-graphite-dark.png) |

| ocean light | retro dark |
| --- | --- |
| ![Kanban with a full board, ocean light](screenshots/components/kanban-with-a-full-board-ocean-light.png) | ![Kanban with a full board, retro dark](screenshots/components/kanban-with-a-full-board-retro-dark.png) |

### Kanban with short cards

| ocean light | retro dark |
| --- | --- |
| ![Kanban with short cards, ocean light](screenshots/components/kanban-with-short-cards-ocean-light.png) | ![Kanban with short cards, retro dark](screenshots/components/kanban-with-short-cards-retro-dark.png) |

### Kanban card editor

Enter on a card opens its editor.

![Kanban card editor with title, points, status, and team](screenshots/kanban-editor.png)

## Timeline

Package [`flowact/timeline-view`](../packages/timeline-view/README.md).

- Several items share one lane. A lane comes from a resource, a plain field, or the hierarchy.
- Period bands and dependency lines. Records without dates wait in a list and get dates when dragged in.
- Editing by drag and keyboard, shaded or hidden non-working time, virtual rows.
- Workload mode draws the load of each lane per period and marks what passes the capacity. It can sum any field.

### Timeline

| nature light | graphite dark |
| --- | --- |
| ![Timeline, nature light](screenshots/components/timeline-nature-light.png) | ![Timeline, graphite dark](screenshots/components/timeline-graphite-dark.png) |

| frost light | sunset dark |
| --- | --- |
| ![Timeline, frost light](screenshots/components/timeline-frost-light.png) | ![Timeline, sunset dark](screenshots/components/timeline-sunset-dark.png) |

| pastel light | midnight dark |
| --- | --- |
| ![Timeline, pastel light](screenshots/components/timeline-pastel-light.png) | ![Timeline, midnight dark](screenshots/components/timeline-midnight-dark.png) |

### Workload

| nature light | graphite dark |
| --- | --- |
| ![Workload, nature light](screenshots/components/workload-nature-light.png) | ![Workload, graphite dark](screenshots/components/workload-graphite-dark.png) |

| frost light | sunset dark |
| --- | --- |
| ![Workload, frost light](screenshots/components/workload-frost-light.png) | ![Workload, sunset dark](screenshots/components/workload-sunset-dark.png) |

| pastel light | midnight dark |
| --- | --- |
| ![Workload, pastel light](screenshots/components/workload-pastel-light.png) | ![Workload, midnight dark](screenshots/components/workload-midnight-dark.png) |

## Chart

Package [`flowact/chart`](../packages/chart/README.md).

- Time charts gather the history of value changes into periods: cumulative flow, burndown and burnup, throughput, lead time, and a heatmap by date.
- `createPlot` draws bar, range bar, bullet, box plot, waterfall, histogram, line, trend line, area, range area, pie, donut, scatter, bubble, radar, radial bar, radial line, gauge, category heatmap, funnel, sankey, treemap, sunburst, and candlestick. Several kinds and a second y axis share one plot.
- Tooltip, a cursor over several plots, highlight, legend, zoom, error bars, reference marks, toolbar, and animation are separate functions. A bundle holds only those you call. A test keeps `createPlot` with `bar` under 18.5 KiB gzip and each further kind or function at 5 KiB or less.
- SVG by default. `plotCanvas()` draws the marks on one canvas when there are many.
- Points take keyboard focus, and every chart carries a table of the same data.

### Bars

| ocean light | nocturne dark |
| --- | --- |
| ![Bars, ocean light](screenshots/components/bars-ocean-light.png) | ![Bars, nocturne dark](screenshots/components/bars-nocturne-dark.png) |

| pastel light | sunset dark |
| --- | --- |
| ![Bars, pastel light](screenshots/components/bars-pastel-light.png) | ![Bars, sunset dark](screenshots/components/bars-sunset-dark.png) |

| sand light | terminal dark |
| --- | --- |
| ![Bars, sand light](screenshots/components/bars-sand-light.png) | ![Bars, terminal dark](screenshots/components/bars-terminal-dark.png) |

### Bars over and under plan

| pastel light | sunset dark |
| --- | --- |
| ![Bars over and under plan, pastel light](screenshots/components/bars-over-and-under-plan-pastel-light.png) | ![Bars over and under plan, sunset dark](screenshots/components/bars-over-and-under-plan-sunset-dark.png) |

### Horizontal bars

| sand light | terminal dark |
| --- | --- |
| ![Horizontal bars, sand light](screenshots/components/horizontal-bars-sand-light.png) | ![Horizontal bars, terminal dark](screenshots/components/horizontal-bars-terminal-dark.png) |

### Range bars

| ocean light | nocturne dark |
| --- | --- |
| ![Range bars, ocean light](screenshots/components/range-bars-ocean-light.png) | ![Range bars, nocturne dark](screenshots/components/range-bars-nocturne-dark.png) |

### Lines

| pastel light | sunset dark |
| --- | --- |
| ![Lines, pastel light](screenshots/components/lines-pastel-light.png) | ![Lines, sunset dark](screenshots/components/lines-sunset-dark.png) |

### Stacked area

| ocean light | nocturne dark |
| --- | --- |
| ![Stacked area, ocean light](screenshots/components/stacked-area-ocean-light.png) | ![Stacked area, nocturne dark](screenshots/components/stacked-area-nocturne-dark.png) |

| pastel light | sunset dark |
| --- | --- |
| ![Stacked area, pastel light](screenshots/components/stacked-area-pastel-light.png) | ![Stacked area, sunset dark](screenshots/components/stacked-area-sunset-dark.png) |

| sand light | terminal dark |
| --- | --- |
| ![Stacked area, sand light](screenshots/components/stacked-area-sand-light.png) | ![Stacked area, terminal dark](screenshots/components/stacked-area-terminal-dark.png) |

### Bars, lines and candlesticks

| ocean light | nocturne dark |
| --- | --- |
| ![Bars, lines and candlesticks, ocean light](screenshots/components/bars-lines-and-candlesticks-ocean-light.png) | ![Bars, lines and candlesticks, nocturne dark](screenshots/components/bars-lines-and-candlesticks-nocturne-dark.png) |

### Donut

| ocean light | nocturne dark |
| --- | --- |
| ![Donut, ocean light](screenshots/components/donut-ocean-light.png) | ![Donut, nocturne dark](screenshots/components/donut-nocturne-dark.png) |

| pastel light | sunset dark |
| --- | --- |
| ![Donut, pastel light](screenshots/components/donut-pastel-light.png) | ![Donut, sunset dark](screenshots/components/donut-sunset-dark.png) |

| sand light | terminal dark |
| --- | --- |
| ![Donut, sand light](screenshots/components/donut-sand-light.png) | ![Donut, terminal dark](screenshots/components/donut-terminal-dark.png) |

### Scatter

| sand light | terminal dark |
| --- | --- |
| ![Scatter, sand light](screenshots/components/scatter-sand-light.png) | ![Scatter, terminal dark](screenshots/components/scatter-terminal-dark.png) |

### Bubbles

| ocean light | nocturne dark |
| --- | --- |
| ![Bubbles, ocean light](screenshots/components/bubbles-ocean-light.png) | ![Bubbles, nocturne dark](screenshots/components/bubbles-nocturne-dark.png) |

### Radar

| pastel light | sunset dark |
| --- | --- |
| ![Radar, pastel light](screenshots/components/radar-pastel-light.png) | ![Radar, sunset dark](screenshots/components/radar-sunset-dark.png) |

### Radial bars

| sand light | terminal dark |
| --- | --- |
| ![Radial bars, sand light](screenshots/components/radial-bars-sand-light.png) | ![Radial bars, terminal dark](screenshots/components/radial-bars-terminal-dark.png) |

### Gauge

| ocean light | nocturne dark |
| --- | --- |
| ![Gauge, ocean light](screenshots/components/gauge-ocean-light.png) | ![Gauge, nocturne dark](screenshots/components/gauge-nocturne-dark.png) |

### Funnel

| pastel light | sunset dark |
| --- | --- |
| ![Funnel, pastel light](screenshots/components/funnel-pastel-light.png) | ![Funnel, sunset dark](screenshots/components/funnel-sunset-dark.png) |

### Sankey

| sand light | terminal dark |
| --- | --- |
| ![Sankey, sand light](screenshots/components/sankey-sand-light.png) | ![Sankey, terminal dark](screenshots/components/sankey-terminal-dark.png) |

### Treemap

| ocean light | nocturne dark |
| --- | --- |
| ![Treemap, ocean light](screenshots/components/treemap-ocean-light.png) | ![Treemap, nocturne dark](screenshots/components/treemap-nocturne-dark.png) |

### Candlesticks

| pastel light | sunset dark |
| --- | --- |
| ![Candlesticks, pastel light](screenshots/components/candlesticks-pastel-light.png) | ![Candlesticks, sunset dark](screenshots/components/candlesticks-sunset-dark.png) |

### Cell heatmap

| sand light | terminal dark |
| --- | --- |
| ![Cell heatmap, sand light](screenshots/components/cell-heatmap-sand-light.png) | ![Cell heatmap, terminal dark](screenshots/components/cell-heatmap-terminal-dark.png) |

### Reference lines and ranges

| ocean light | nocturne dark |
| --- | --- |
| ![Reference lines and ranges, ocean light](screenshots/components/reference-lines-and-ranges-ocean-light.png) | ![Reference lines and ranges, nocturne dark](screenshots/components/reference-lines-and-ranges-nocturne-dark.png) |

### Legend with a hidden series

| pastel light | sunset dark |
| --- | --- |
| ![Legend with a hidden series, pastel light](screenshots/components/legend-with-a-hidden-series-pastel-light.png) | ![Legend with a hidden series, sunset dark](screenshots/components/legend-with-a-hidden-series-sunset-dark.png) |

### Zoom slider

| sand light | terminal dark |
| --- | --- |
| ![Zoom slider, sand light](screenshots/components/zoom-slider-sand-light.png) | ![Zoom slider, terminal dark](screenshots/components/zoom-slider-terminal-dark.png) |

### Cumulative flow

| ocean light | nocturne dark |
| --- | --- |
| ![Cumulative flow, ocean light](screenshots/components/cumulative-flow-ocean-light.png) | ![Cumulative flow, nocturne dark](screenshots/components/cumulative-flow-nocturne-dark.png) |

### Burndown and burnup

| pastel light | sunset dark |
| --- | --- |
| ![Burndown and burnup, pastel light](screenshots/components/burndown-and-burnup-pastel-light.png) | ![Burndown and burnup, sunset dark](screenshots/components/burndown-and-burnup-sunset-dark.png) |

### Throughput

| sand light | terminal dark |
| --- | --- |
| ![Throughput, sand light](screenshots/components/throughput-sand-light.png) | ![Throughput, terminal dark](screenshots/components/throughput-terminal-dark.png) |

### Lead time

| ocean light | nocturne dark |
| --- | --- |
| ![Lead time, ocean light](screenshots/components/lead-time-ocean-light.png) | ![Lead time, nocturne dark](screenshots/components/lead-time-nocturne-dark.png) |

### Date heatmap

| pastel light | sunset dark |
| --- | --- |
| ![Date heatmap, pastel light](screenshots/components/date-heatmap-pastel-light.png) | ![Date heatmap, sunset dark](screenshots/components/date-heatmap-sunset-dark.png) |

### Sparkline forms

| sand light | terminal dark |
| --- | --- |
| ![Sparkline forms, sand light](screenshots/components/sparkline-forms-sand-light.png) | ![Sparkline forms, terminal dark](screenshots/components/sparkline-forms-terminal-dark.png) |

### 100,000 points

Two series of 100,000 daily points, sampled per screen pixel.

![Line chart of two series over many years](screenshots/chart-points.png)

### Radial lines

Radial bars, bars with the value as the angle, and closed radial lines.

![Three polar charts side by side](screenshots/chart-radial.png)

### Tooltip

The values of three teams under the pointer.

![Bar chart with a tooltip that lists three values](screenshots/chart-tooltip.png)

## Graph

Package [`flowact/graph`](../packages/graph/README.md).

- Nodes are records of a store. Connectors are a list inside a record or a store of their own.
- The PERT network reads dates, slack, and the critical path from the same store as the Gantt and writes the same edits.
- Layered, tree, and orthogonal layouts, with recipes for flowcharts, org charts, and mind maps.
- Connecting by drag or keyboard, a node editor and palette, groups that collapse, zoom, pan, and fit to screen.

### PERT network

| plum light | midnight dark |
| --- | --- |
| ![PERT network, plum light](screenshots/components/pert-network-plum-light.png) | ![PERT network, midnight dark](screenshots/components/pert-network-midnight-dark.png) |

| soft light | nature dark |
| --- | --- |
| ![PERT network, soft light](screenshots/components/pert-network-soft-light.png) | ![PERT network, nature dark](screenshots/components/pert-network-nature-dark.png) |

| paper light | retro dark |
| --- | --- |
| ![PERT network, paper light](screenshots/components/pert-network-paper-light.png) | ![PERT network, retro dark](screenshots/components/pert-network-retro-dark.png) |

### Flowchart

| soft light | nature dark |
| --- | --- |
| ![Flowchart, soft light](screenshots/components/flowchart-soft-light.png) | ![Flowchart, nature dark](screenshots/components/flowchart-nature-dark.png) |

### Org chart

| plum light | midnight dark |
| --- | --- |
| ![Org chart, plum light](screenshots/components/org-chart-plum-light.png) | ![Org chart, midnight dark](screenshots/components/org-chart-midnight-dark.png) |

| soft light | nature dark |
| --- | --- |
| ![Org chart, soft light](screenshots/components/org-chart-soft-light.png) | ![Org chart, nature dark](screenshots/components/org-chart-nature-dark.png) |

| paper light | retro dark |
| --- | --- |
| ![Org chart, paper light](screenshots/components/org-chart-paper-light.png) | ![Org chart, retro dark](screenshots/components/org-chart-retro-dark.png) |

### Mind map

| plum light | midnight dark |
| --- | --- |
| ![Mind map, plum light](screenshots/components/mind-map-plum-light.png) | ![Mind map, midnight dark](screenshots/components/mind-map-midnight-dark.png) |

### Node shapes

| soft light | nature dark |
| --- | --- |
| ![Node shapes, soft light](screenshots/components/node-shapes-soft-light.png) | ![Node shapes, nature dark](screenshots/components/node-shapes-nature-dark.png) |

## Time editor

Package [`flowact/time-editor`](../packages/time-editor/README.md).

- Every component uses these editors for its dates and times. All input works from the keyboard.
- A date, a time with a zone, a floating time, an interval, a duration in work units (`1d 4h`) or clock time, and a recurrence rule.
- A calendar popup with non-working days, week numbers, shortcuts, and several months at once. Times come from a list or a clock face, in 12 or 24 hours.

### Time editors

| frost light | graphite dark |
| --- | --- |
| ![Time editors, frost light](screenshots/components/time-editors-frost-light.png) | ![Time editors, graphite dark](screenshots/components/time-editors-graphite-dark.png) |

| soft light | plum dark |
| --- | --- |
| ![Time editors, soft light](screenshots/components/time-editors-soft-light.png) | ![Time editors, plum dark](screenshots/components/time-editors-plum-dark.png) |

| sand light | ocean dark |
| --- | --- |
| ![Time editors, sand light](screenshots/components/time-editors-sand-light.png) | ![Time editors, ocean dark](screenshots/components/time-editors-ocean-dark.png) |

### Calendar popup

Week numbers on the left and non-working days shaded.

![Calendar popup of one month](screenshots/time-editor-date-grid.png)

### Interval over two months

![Calendar popup with two months side by side](screenshots/time-editor-range-grid.png)

### Clock face

![Time picker with a clock face](screenshots/time-editor-clock.png)

## Controls

The same buttons, fields, and menus sit inside every component. Their styles come from [`flowact/ui-css`](../packages/ui-css/README.md). They are also components of their own ([`flowact/ui`](../packages/ui/README.md)).

### Controls in context

| soft light | graphite dark |
| --- | --- |
| ![Controls in context, soft light](screenshots/components/controls-in-context-soft-light.png) | ![Controls in context, graphite dark](screenshots/components/controls-in-context-graphite-dark.png) |

| ocean light | plum dark |
| --- | --- |
| ![Controls in context, ocean light](screenshots/components/controls-in-context-ocean-light.png) | ![Controls in context, plum dark](screenshots/components/controls-in-context-plum-dark.png) |

| pastel light | terminal dark |
| --- | --- |
| ![Controls in context, pastel light](screenshots/components/controls-in-context-pastel-light.png) | ![Controls in context, terminal dark](screenshots/components/controls-in-context-terminal-dark.png) |

### Buttons

| ocean light | plum dark |
| --- | --- |
| ![Buttons, ocean light](screenshots/components/buttons-ocean-light.png) | ![Buttons, plum dark](screenshots/components/buttons-plum-dark.png) |

### Groups and toggles

| pastel light | terminal dark |
| --- | --- |
| ![Groups and toggles, pastel light](screenshots/components/groups-and-toggles-pastel-light.png) | ![Groups and toggles, terminal dark](screenshots/components/groups-and-toggles-terminal-dark.png) |

### Inputs

| soft light | graphite dark |
| --- | --- |
| ![Inputs, soft light](screenshots/components/inputs-soft-light.png) | ![Inputs, graphite dark](screenshots/components/inputs-graphite-dark.png) |

### Select and menu

| ocean light | plum dark |
| --- | --- |
| ![Select and menu, ocean light](screenshots/components/select-and-menu-ocean-light.png) | ![Select and menu, plum dark](screenshots/components/select-and-menu-plum-dark.png) |

### Checkbox, radio, switch

| pastel light | terminal dark |
| --- | --- |
| ![Checkbox, radio, switch, pastel light](screenshots/components/checkbox-radio-switch-pastel-light.png) | ![Checkbox, radio, switch, terminal dark](screenshots/components/checkbox-radio-switch-terminal-dark.png) |

### Badges

| soft light | graphite dark |
| --- | --- |
| ![Badges, soft light](screenshots/components/badges-soft-light.png) | ![Badges, graphite dark](screenshots/components/badges-graphite-dark.png) |

### Tabs

| ocean light | plum dark |
| --- | --- |
| ![Tabs, ocean light](screenshots/components/tabs-ocean-light.png) | ![Tabs, plum dark](screenshots/components/tabs-plum-dark.png) |

### Toolbar

| pastel light | terminal dark |
| --- | --- |
| ![Toolbar, pastel light](screenshots/components/toolbar-pastel-light.png) | ![Toolbar, terminal dark](screenshots/components/toolbar-terminal-dark.png) |

### Calendar

| soft light | graphite dark |
| --- | --- |
| ![Calendar, soft light](screenshots/components/calendar-soft-light.png) | ![Calendar, graphite dark](screenshots/components/calendar-graphite-dark.png) |

### Card

| ocean light | plum dark |
| --- | --- |
| ![Card, ocean light](screenshots/components/card-ocean-light.png) | ![Card, plum dark](screenshots/components/card-plum-dark.png) |

### Popover, tooltip, dialog

| pastel light | terminal dark |
| --- | --- |
| ![Popover, tooltip, dialog, pastel light](screenshots/components/popover-tooltip-dialog-pastel-light.png) | ![Popover, tooltip, dialog, terminal dark](screenshots/components/popover-tooltip-dialog-terminal-dark.png) |

### Small parts

| soft light | graphite dark |
| --- | --- |
| ![Small parts, soft light](screenshots/components/small-parts-soft-light.png) | ![Small parts, graphite dark](screenshots/components/small-parts-graphite-dark.png) |

## Basic UI

More than 100 components for the rest of an app, with the same names in [React](../packages/ui-react/README.md), [Vue](../packages/ui-vue/README.md), [Svelte](../packages/ui-svelte/README.md), and [Angular](../packages/ui-angular/README.md). The pictures show a part of them. They follow the same presets as the views above.

### Forms

Text, choices, numbers, and labels in a `Field`, which ties the label, the hint, and the error to the control.

| ocean light | graphite dark |
| --- | --- |
| ![Forms, ocean light](screenshots/components/forms-ocean-light.png) | ![Forms, graphite dark](screenshots/components/forms-graphite-dark.png) |

### Dates and times

A date, a range, a date with its time, a time, and a month, and the calendar on its own.

| soft light | midnight dark |
| --- | --- |
| ![Dates and times, soft light](screenshots/components/dates-and-times-soft-light.png) | ![Dates and times, midnight dark](screenshots/components/dates-and-times-midnight-dark.png) |

### Dialog

A form in a dialog. `AlertDialog`, `Sheet`, and `Drawer` open the same way.

| nature light | plum dark |
| --- | --- |
| ![Dialog, nature light](screenshots/components/dialog-nature-light.png) | ![Dialog, plum dark](screenshots/components/dialog-plum-dark.png) |

### Menu, popover, command list

The command list also opens over the page with a shortcut.

| ocean light | graphite dark |
| --- | --- |
| ![Menu, popover, command list, ocean light](screenshots/components/menu-popover-command-list-ocean-light.png) | ![Menu, popover, command list, graphite dark](screenshots/components/menu-popover-command-list-graphite-dark.png) |

### Navigation

A sidebar, a breadcrumb, tabs, steps, pages, a tree, an accordion, and a segmented choice.

| soft light | midnight dark |
| --- | --- |
| ![Navigation, soft light](screenshots/components/navigation-soft-light.png) | ![Navigation, midnight dark](screenshots/components/navigation-midnight-dark.png) |

### Notices and progress

Four tones, bars and circles, a placeholder while data loads, and an empty state.

| nature light | plum dark |
| --- | --- |
| ![Notices and progress, nature light](screenshots/components/notices-and-progress-nature-light.png) | ![Notices and progress, plum dark](screenshots/components/notices-and-progress-plum-dark.png) |

### Data display

A card with a list of facts, figures with their change, people, tags, and code.

| ocean light | graphite dark |
| --- | --- |
| ![Data display, ocean light](screenshots/components/data-display-ocean-light.png) | ![Data display, graphite dark](screenshots/components/data-display-graphite-dark.png) |

### Chat

Messages, a prompt with files, and the steps of a running task.

| soft light | midnight dark |
| --- | --- |
| ![Chat, soft light](screenshots/components/chat-soft-light.png) | ![Chat, midnight dark](screenshots/components/chat-midnight-dark.png) |

## Example screens

Whole screens of an app, made of several views on one store with the basic components around them. They run in the demo page `ui-screens-react.html`.

### Roster

A week of shifts by person, the hours as a pivot, and the people planned against the people needed. A shift given to somebody changes all three.

| soft light | midnight dark |
| --- | --- |
| ![Roster, soft light](screenshots/screen-roster-light.png) | ![Roster, midnight dark](screenshots/screen-roster-dark.png) |

### Factory

Orders on machines as a timeline, the same steps as a tree table, and a diagram of what feeds what. A notice names two steps on one machine and moves one of them.

| ocean light | graphite dark |
| --- | --- |
| ![Factory, ocean light](screenshots/screen-factory-light.png) | ![Factory, graphite dark](screenshots/screen-factory-dark.png) |

### Plans

A Gantt, a board, a table, and a calendar on the same records, over the load of every team. One filter reaches all of them.

| paper light | plum dark |
| --- | --- |
| ![Plans, paper light](screenshots/screen-plans-light.png) | ![Plans, plum dark](screenshots/screen-plans-dark.png) |

### Dispatch

The visits of the day by technician, with the work nobody has yet beside them and the same visits as a table.

| ocean light | plum dark |
| --- | --- |
| ![Dispatch, ocean light](screenshots/screen-dispatch-light.png) | ![Dispatch, plum dark](screenshots/screen-dispatch-dark.png) |

### Deliveries

Three charts, a table, and a pivot. A press on a bar keeps the deliveries of that day.

| nocturne light | midnight dark |
| --- | --- |
| ![Deliveries, nocturne light](screenshots/screen-analysis-light.png) | ![Deliveries, midnight dark](screenshots/screen-analysis-dark.png) |

### Staffing

An organization chart, the people of the part you pick, and where each of them is booked.

| nature light | graphite dark |
| --- | --- |
| ![Staffing, nature light](screenshots/screen-staffing-light.png) | ![Staffing, graphite dark](screenshots/screen-staffing-dark.png) |

## Schedule files

Packages [`flowact/mspdi`](../packages/mspdi/README.md) and [`flowact/icalendar`](../packages/icalendar/README.md).

- Microsoft Project XML is read and written. Tasks, hierarchy, dependencies, constraints, working calendars, and assignments become store records. A file nobody edited is written back byte for byte.
- iCalendar (RFC 5545) files are read and written, and Gantt tasks export as events.
- Both take text or bytes. Neither takes a URL or sends a request.

![A Microsoft Project XML file open in a Gantt and a Grid](screenshots/mspdi.png)

## Output

Packages [`flowact/export`](../packages/export/README.md) and [`flowact/dom`](../packages/dom/README.md).

- Every view becomes a scene without the DOM. A scene splits into pages that repeat the headers and pinned columns, then goes out as SVG, PDF, PNG, or print.
- The PDF writer embeds only the glyphs a page uses, and draws right-to-left text in bidirectional order with Arabic joining.
- Grid, Gantt, Scheduler, and charts also write Excel tables. All of it runs in the browser.

![First page of a Gantt written as SVG](screenshots/output.png)

| Timeline | Chart |
| --- | --- |
| ![Timeline with lanes, bands, and dependency lines written as SVG](screenshots/output-timeline-view.png) | ![Cumulative flow chart with its legend and table written as SVG](screenshots/output-chart.png) |

## Right to left and locale

- Components read the CSS `direction` of their host and mirror themselves. There is no option to set.
- `locale`, `hourCycle`, and `calendarSystem` (calendars other than Gregorian) are options. Built-in text is English. A [language pack](../packages/locales/README.md) puts all of it in another language, and an app passes a text of its own as a message table.

![Gantt in a right-to-left page](screenshots/rtl.png)

| Scheduler | Timeline |
| --- | --- |
| ![Scheduler week in a right-to-left page](screenshots/rtl-scheduler.png) | ![Timeline in a right-to-left page](screenshots/rtl-timeline-view.png) |

## One data set in every view

`apps/demo/reference.html` reads one fixture through an adapter and shows it in Grid, Gantt, dependency network, Scheduler, Kanban, Timeline, Workload, and a cumulative flow chart. An edit in one view shows in the others.

![The same records in a Grid and a Gantt](screenshots/reference.png)
