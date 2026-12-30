// Service relations as graph edges. monday needs none: its dependency column
// reads through `listEdges(store, id, mondayDependency(column))`.
import type { Store } from '@flowact/data';
import type { EdgeAccessor, GraphEdge } from '@flowact/graph';
import type { AsanaTask } from './asana.ts';
import type { ClickUpTask } from './clickup.ts';
import type { JiraIssue } from './jira.ts';

/**
 * A read-only accessor over the edges `of` reads from each record, in store order. An edge both of its records list
 * reads once, where it is first met.
 */
function serviceEdges<R>(store: Store<R>, of: (record: R) => readonly GraphEdge[]): EdgeAccessor {
  let version = -1;
  let edges: GraphEdge[] = [];
  const refused = () => ({ kind: 'read-only' }) as const;
  return {
    read() {
      if (store.version !== version) {
        const seen = new Set<string>();
        edges = store.ids().flatMap((id) => of(store.get(id)!).filter((e) => !seen.has(e.id) && seen.add(e.id)));
        version = store.version;
      }
      return edges;
    },
    subscribe: (listener) => store.subscribe(listener),
    writable: false,
    connect: refused,
    disconnect: refused,
    setKind: refused,
  };
}

interface JiraLink {
  readonly id: string;
  readonly type: { readonly name: string };
  readonly inwardIssue?: { readonly id: string };
  readonly outwardIssue?: { readonly id: string };
}

/**
 * `fields.issuelinks` as edges: the link `id` is the edge id, the issue the link is outward from is the source, the
 * type `name` is the kind. Both issues of a link list it under the same `id`, so it reads once.
 */
export function jiraEdges(store: Store<JiraIssue>): EdgeAccessor {
  return serviceEdges(store, (issue) =>
    ((issue.fields.issuelinks as JiraLink[] | undefined) ?? []).map((l) => ({
      id: l.id,
      ...(l.outwardIssue ? { source: issue.id, target: l.outwardIssue.id } : { source: l.inwardIssue!.id, target: issue.id }),
      kind: l.type.name,
    })),
  );
}

/**
 * `dependencies` and `linked_tasks` as edges: a dependency runs from `depends_on` to `task_id`, a link from `task_id`
 * to `link_id`. The kind is the list key, the id `${source}>${target}>${kind}`, so a relation both tasks list reads once.
 */
export function clickupEdges(store: Store<ClickUpTask>): EdgeAccessor {
  const edge = (source: string, target: string, kind: string): GraphEdge => ({ id: `${source}>${target}>${kind}`, source, target, kind });
  return serviceEdges(store, (t) => [
    ...((t.dependencies as { task_id: string; depends_on: string }[] | undefined) ?? []).map((d) => edge(d.depends_on, d.task_id, 'dependencies')),
    ...((t.linked_tasks as { task_id: string; link_id: string }[] | undefined) ?? []).map((l) => edge(l.task_id, l.link_id, 'linked_tasks')),
  ]);
}

/**
 * `dependencies` and `dependents` as edges from the task waited on to the waiting one, id `${source}>${target}`, so a
 * dependency both tasks list reads once. No kind: Asana has one.
 */
export function asanaEdges(store: Store<AsanaTask>): EdgeAccessor {
  const edge = (source: string, target: string): GraphEdge => ({ id: `${source}>${target}`, source, target });
  const list = (t: AsanaTask, key: string) => (t[key] as { gid: string }[] | undefined) ?? [];
  return serviceEdges(store, (t) => [...list(t, 'dependencies').map((d) => edge(d.gid, t.gid)), ...list(t, 'dependents').map((d) => edge(t.gid, d.gid))]);
}
