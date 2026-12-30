# Server-computed fixture

Five variants of one project with 1,000 records. Each holds values that a server may send and that a local calculation would work out differently. The tests check that flowact shows such values exactly as they were sent.

| Variant | What the server sends |
|---|---|
| `off-calendar` | Tasks that start or end outside working hours, on weekends, or overnight |
| `link-violation` | Tasks that start before the task they wait for has ended |
| `duration-mismatch` | A `duration` that differs from the working time between start and end |
| `date-only-mix` | Dates without a time next to date-times with several kinds of offset |
| `summary-rollup` | Summary dates that differ from the range of their children |

The work calendar is Monday to Friday, 09:00 to 12:00 and 13:00 to 18:00, with three holidays, in `America/New_York`. `node fixtures/server-computed/generate.ts` writes the JSON files. `harness.ts` holds the helpers the tests share.
