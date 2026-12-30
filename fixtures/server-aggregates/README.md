# Server aggregates fixture

Six records grouped by `column` and then `kind`, with the totals a server would send for them. The tests of `flowact/data` read it.

| Field | Content |
|---|---|
| `groupBy` | The order of the group levels. A group key is the JSON of the values in this order, such as `["a","task"]` |
| `records` | The records. `start` is a date without a time |
| `aggregates` | The `ServerAggregates` of the first load. The `start` value is the wall-clock milliseconds of the date |
| `edit` | One edit: the `duration` of `r1` becomes 10 |
| `afterEdit` | The `ServerAggregates` that come back when the edit is saved |
