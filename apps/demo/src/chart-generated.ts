/**
 * `?generate=N` on the chart recipe pages: N Jira issues from a fixed pseudo-random sequence in place of the reference
 * fixture's ten, so throughput, lead time, cumulative flow, burndown and the heatmap have enough data to show a shape.
 * A quarter of the issues are the backlog, created in the first two weeks from 2026-06-01 (UTC); the others are created
 * over the 26 weeks, each on a weekday between 13:00 and 21:00. A team starts them in creation order, one every 0.5 to
 * 1.5 times the gap that would spread them over 20 weeks, so the backlog drains; a started issue moves from In Progress
 * to In Review and Done after waits of a few days. A move after 2026-11-30 does not happen, so the issues of the last
 * weeks are still open. An issue is resolved when it reaches Done, is due 2 to 15 days after
 * its start, and has an original estimate of 1 to 16 hours. The issues carry the fixture's fields, so the recipes
 * read them as they read the fixture; the status changes, with the creation as the first, feed the cumulative flow, and
 * the `resolved` changes (null from the creation, true from the resolution) and the estimate hours feed the burndown.
 */
import type { ChartRange } from '@flowact/chart';
import type { FieldChange } from '@flowact/data';
import type { Instant, WallTime } from '@flowact/recurrence';
import type { JiraIssue } from '@flowact/reference';
import { rng } from './rng.ts';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const START = Date.UTC(2026, 5, 1);
const END = START + 26 * 7 * DAY;
const STATUSES = [
  { id: '1', name: 'To Do' },
  { id: '3', name: 'In Progress' },
  { id: '4', name: 'In Review' },
  { id: '5', name: 'Done' },
] as const;
/** Mean wait in days before each move after the start: In Progress to In Review, In Review to Done. */
const WAITS = [3, 1.5];
const ESTIMATES = [1, 2, 3, 4, 6, 8, 12, 16];

export interface Generated {
  readonly issues: readonly JiraIssue[];
  readonly statusChanges: readonly FieldChange[];
  readonly resolved: readonly FieldChange[];
  readonly hours: ReadonlyMap<string, number>;
  /** The 26 weeks, on the wall clock. */
  readonly range: ChartRange;
}

const offsetTime = (t: number): string => new Date(t).toISOString().replace('Z', '+0000');

function generate(n: number): Generated {
  const random = rng(1);
  const issues: JiraIssue[] = [];
  const statusChanges: FieldChange[] = [];
  const resolved: FieldChange[] = [];
  const hours = new Map<string, number>();
  const days = Array.from({ length: n }, () => {
    const day = Math.floor(random() * (random() < 1 / 4 ? 14 : 26 * 7));
    return START + (day % 7 >= 5 ? day - (day % 7) + 4 : day) * DAY + (13 + random() * 8) * HOUR;
  }).sort((a, b) => a - b);
  const gap = (20 * 7 * DAY) / n;
  let free = START;
  for (let i = 0; i < n; i++) {
    const id = String(50_001 + i);
    const created = days[i]!;
    statusChanges.push({ id, field: 'status', at: created as Instant, after: STATUSES[0] });
    const start = Math.max(created + HOUR, free);
    let at = start;
    free = at + gap * (0.5 + random());
    let s = 0;
    for (const mean of [0, ...WAITS]) {
      if (s > 0) at += -Math.log(1 - random()) * mean * DAY + HOUR;
      if (at >= END) break;
      statusChanges.push({ id, field: 'status', at: at as Instant, before: STATUSES[s], after: STATUSES[s + 1] });
      s++;
    }
    const done = s === STATUSES.length - 1;
    const estimate = ESTIMATES[Math.floor(random() * ESTIMATES.length)]!;
    hours.set(id, estimate);
    resolved.push({ id, field: 'resolved', at: created as Instant, after: null }, ...(done ? [{ id, field: 'resolved', at: at as Instant, before: null, after: true }] : []));
    issues.push({
      id,
      key: `GEN-${i + 1}`,
      fields: {
        summary: `Generated issue ${i + 1}`,
        created: offsetTime(created),
        resolutiondate: done ? offsetTime(at) : null,
        duedate: new Date(start + (2 + Math.floor(random() * 14)) * DAY).toISOString().slice(0, 10),
        status: STATUSES[s],
        timetracking: { originalEstimateSeconds: estimate * 3600 },
      },
    });
  }
  return { issues, statusChanges: statusChanges.sort((a, b) => a.at - b.at), resolved, hours, range: { from: START as WallTime, to: END as WallTime, label: 'Generated issues' } };
}

const n = Number(new URLSearchParams(location.search).get('generate'));
/** The generated data under `?generate=N` (N a positive integer), else undefined. */
export const generated: Generated | undefined = Number.isInteger(n) && n > 0 ? generate(n) : undefined;
