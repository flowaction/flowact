// Jira Cloud issue and sprint times, the issue assignee, issue links and the changelog.
// Reference adapter.
import type { FieldChange, Relation, RelationField } from '@flowact/data';
import type { Instant } from '@flowact/recurrence';
import type { AssignmentField } from '@flowact/scheduling';
import { isoDate, isoDateTime, keyDuration, keyField, seconds, workUnits, type DurationField, type TimeField } from '@flowact/time';
import { withEntries } from './relations.ts';

export interface JiraIssue {
  readonly id: string;
  readonly key: string;
  readonly fields: Record<string, unknown>;
}

interface Tracking {
  readonly originalEstimate?: string;
  readonly originalEstimateSeconds?: number;
}

/**
 * Issue times. `start` is the instance's start-date custom field and `due` the date-only `duedate`; `created`, `updated`
 * and `resolved` are offset date-times. `estimate` is the original estimate in working minutes: it reads the seconds and
 * writes the unit string and the seconds together.
 */
export function jiraIssueFields(o: { readonly startField: string; readonly hoursPerDay: number; readonly daysPerWeek: number }) {
  const units = workUnits(o);
  const secondsField = keyDuration<JiraIssue>(['fields', 'timetracking', 'originalEstimateSeconds'], seconds, 'work');
  const estimate: DurationField<JiraIssue> & { readonly basis: 'work' } = {
    basis: 'work',
    read: (r) => secondsField.read(r),
    write(r, minutes) {
      const t = r.fields.timetracking as Tracking | undefined;
      if (minutes === null) return t === undefined ? r : { ...r, fields: { ...r.fields, timetracking: { ...t, originalEstimate: null, originalEstimateSeconds: null } } };
      return {
        ...r,
        fields: { ...r.fields, timetracking: { ...t, originalEstimate: units.format(minutes, t?.originalEstimate), originalEstimateSeconds: seconds.format(minutes, t?.originalEstimateSeconds) } },
      };
    },
  };
  return {
    start: keyField<JiraIssue>(['fields', o.startField], isoDate),
    due: keyField<JiraIssue>(['fields', 'duedate'], isoDate),
    created: keyField<JiraIssue>(['fields', 'created'], isoDateTime),
    updated: keyField<JiraIssue>(['fields', 'updated'], isoDateTime),
    resolved: keyField<JiraIssue>(['fields', 'resolutiondate'], isoDateTime),
    estimate,
  };
}

/** Agile API sprint dates, offset date-times with a colon. */
export const jiraSprintFields: Record<'start' | 'end' | 'complete', TimeField<Record<string, unknown>>> = {
  start: keyField('startDate', isoDateTime),
  end: keyField('endDate', isoDateTime),
  complete: keyField('completeDate', isoDateTime),
};

/** A user object as issues carry it in `fields.assignee`. */
export interface JiraUser {
  readonly accountId: string;
  readonly [k: string]: unknown;
}

/** The distinct assignees of `issues`, first seen first. The contract has no user list, so these are the resources. */
export function jiraUsers(issues: readonly JiraIssue[]): JiraUser[] {
  const byId = new Map<string, JiraUser>();
  for (const r of issues) {
    const u = r.fields.assignee as JiraUser | null | undefined;
    if (u && !byId.has(u.accountId)) byId.set(u.accountId, u);
  }
  return [...byId.values()];
}

/**
 * `fields.assignee` as assignments, resource id `accountId`. Jira holds one assignee and no units, so `max` is 1 and
 * units are not written. A write puts the user object from `users` (or the one already there) and `null` for none;
 * turning it into the server's `{ accountId }` is the provider's job.
 */
export function jiraAssignee(users: readonly JiraUser[]): AssignmentField<JiraIssue> & { readonly max: 1 } {
  const byId = new Map(users.map((u) => [u.accountId, u]));
  return {
    max: 1,
    read(r) {
      const u = r.fields.assignee as JiraUser | null | undefined;
      return u ? [{ resource: u.accountId }] : [];
    },
    write(r, assignments) {
      if (assignments.length > 1) throw new RangeError(`${r.key}: Jira holds one assignee, got ${assignments.length}`);
      const id = assignments[0]?.resource;
      const now = r.fields.assignee as JiraUser | null | undefined;
      if (id === undefined) return now == null ? r : { ...r, fields: { ...r.fields, assignee: null } };
      if (now?.accountId === id) return r;
      const user = byId.get(id as string);
      if (!user) throw new RangeError(`${r.key}: no Jira user ${String(id)}`);
      return { ...r, fields: { ...r.fields, assignee: user } };
    },
  };
}

/** An issue link type as `GET /rest/api/3/issueLinkType` lists it: the phrase each side of a link shows. */
export interface JiraLinkType {
  readonly id?: string;
  readonly name: string;
  readonly inward: string;
  readonly outward: string;
}

interface JiraLink {
  readonly type: JiraLinkType;
  readonly inwardIssue?: { readonly id: string };
  readonly outwardIssue?: { readonly id: string };
}

const linkRelation = (l: JiraLink): Relation => (l.inwardIssue ? { source: l.inwardIssue.id, kind: l.type.inward } : { source: l.outwardIssue!.id, kind: l.type.outward });

/**
 * `fields.issuelinks` as relations: the other issue's `id`, and as `kind` the phrase this issue shows for the link, the
 * type's `inward` when the other issue is the inward one, else its `outward`. A write keeps each link that stays as it
 * was and adds a link of type `added` per new relation: inward when its kind is `added.inward`, else outward. A new
 * relation of any other kind is a RangeError, since only `added` is known.
 */
export function jiraIssueLinks(added: JiraLinkType): RelationField<JiraIssue> {
  return {
    read: (r) => ((r.fields.issuelinks as JiraLink[] | undefined) ?? []).map(linkRelation),
    write(r, relations) {
      const fields = withEntries(r.fields, 'issuelinks', linkRelation, relations, ({ source, kind = added.outward }): JiraLink => {
        if (kind !== added.outward && kind !== added.inward) throw new RangeError(`${r.key}: no link type for ${kind}`);
        return { type: added, [kind === added.outward ? 'outwardIssue' : 'inwardIssue']: { id: String(source) } };
      });
      return fields === r.fields ? r : { ...r, fields };
    },
  };
}

/**
 * One field change in a changelog entry: `from` and `to` are the raw values, `fromString` and `toString` their text.
 * `fieldId` is the id the issue holds the value under, and `field` the display name. Data Center sends `field` only,
 * and so does Cloud for `Link`, `Parent` and `WorklogId`, so an item may carry either name.
 */
export interface JiraChangeItem {
  readonly fieldId?: string;
  readonly field?: string;
  readonly from: string | null;
  readonly fromString: string | null;
  readonly to: string | null;
  readonly toString: string | null;
}

/** A changelog entry: the items changed together at `created`. */
export interface JiraChangelog {
  readonly created: string;
  readonly items: readonly JiraChangeItem[];
}

/** An item side as the issue holds it at `fields[fieldId]`. Fields not listed take `to`, else `toString`. */
const JIRA_VALUES: Readonly<Record<string, (raw: string | null, text: string | null) => unknown>> = {
  labels: (_, text) => (text ? text.split(' ') : []),
  status: (id, name) => (id === null ? null : { id, name }),
};
const plainValue = (raw: string | null, text: string | null) => raw ?? (text || null);

/**
 * The changelog of issue `issueId` as changes, oldest first. `field` is the item's `fieldId`, or its `field` when the
 * response carries no `fieldId`; `before` and `after` take the form the issue holds at `fields[fieldId]`, so a field's
 * last `after` equals the issue's value. Entries may come in either order (the changelog endpoint is oldest first,
 * `expand=changelog` newest first); the items of one entry share its `created` and keep their order.
 * An entry whose `created` is not a readable time, or that holds an item with neither name, is not read: it goes to
 * `unread` whole, so one such entry does not cost the caller the rest of the changelog.
 */
export function jiraChanges(issueId: string, histories: readonly JiraChangelog[]): { readonly changes: FieldChange[]; readonly unread: JiraChangelog[] } {
  const changes: FieldChange[] = [];
  const unread: JiraChangelog[] = [];
  for (const h of histories) {
    const created = isoDateTime.parse(h.created, 'UTC');
    const names = h.items.map((i) => i.fieldId ?? i.field);
    if (!created || names.includes(undefined)) {
      unread.push(h);
      continue;
    }
    const at = created.wall as number as Instant;
    h.items.forEach((i, k) => {
      const field = names[k]!;
      const value = JIRA_VALUES[field] ?? plainValue;
      changes.push({ id: issueId, field, at, before: value(i.from, i.fromString), after: value(i.to, i.toString) });
    });
  }
  return { changes: changes.sort((a, b) => a.at - b.at), unread };
}
