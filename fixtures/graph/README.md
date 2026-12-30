# Graph fixtures

Three hand-written diagrams that the tests of `flowact/graph` and the diagram recipes of the demo read. All names and text are made up. The field names (`shape`, `lane`, `reportsTo`, `role`, `branch`, `see` and so on) exist only here.

| File | What it is | Fields |
|---|---|---|
| `flowchart.json` | 9 `nodes` and 10 `edges`, with lanes, a loop, one edge to a missing node, and one edge without a source | `shape` is the kind, `lane` the parent. `x`, `y`, `w`, and `h` are the position and size. An edge has `from`, `to`, and `label` |
| `org-chart.json` | 11 people in a tree, with one dotted-line report, one missing parent, and two people who report to each other | `role` is the kind, `reportsTo` the parent. `dotted` lists the extra reports |
| `mind-map.json` | 10 topics on both sides of a root, with references between branches | `parent` is the parent, `size` a nested object. `see` lists the references, and `branch` is the side of a first-level topic |
