import { connect, createStore, type Change, type FullProvider, type Id } from 'flowact/data';

interface Task {
  readonly id: string;
  /** Which service the record came from. The two connections below read it to tell their records apart. */
  readonly src: 'projects' | 'tickets';
  readonly name: string;
  readonly start: string;
  readonly end: string;
}

/** One service. `load` fills the store, and `save` is called with the records of one edit. */
function service(src: Task['src'], url: string): FullProvider<Task> {
  return {
    load: async () => (await fetch(url)).json() as Promise<readonly Task[]>,
    save: async (changes: readonly Change<Task>[]) => {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(changes.map((change) => ({ id: change.id, record: change.after ?? null }))),
      });
      // A rejected promise is a refused save: that edit, and the ones queued behind it, are rolled back.
      if (!response.ok) throw new Error(`${src} refused the save: ${response.status}`);
      return { records: (await response.json()) as readonly Task[] };
    },
  };
}

const store = createStore<Task>({ getId: (task) => task.id });
const getId = (task: Task): Id => task.id;

/**
 * Two services in one store. `owns` names the records of each, so a load of one does not clear the other's, and an
 * edit is saved by the service that holds the record. Every record must be owned by exactly one connection.
 */
const projects = connect(store, service('projects', '/api/projects'), {
  getId,
  owns: (task) => task.src === 'projects',
  onReject: (error) => report(error),
});
const tickets = connect(store, service('tickets', '/api/tickets'), {
  getId,
  owns: (task) => task.src === 'tickets',
  onReject: (error) => report(error),
});

/** The store holds both services once this resolves. Draw the views before it, and they fill in when it lands. */
export const ready = Promise.all([projects.ready, tickets.ready]);

/** Everything saved, nothing in flight: what to wait for before closing the page. */
export const saved = async (): Promise<void> => {
  await Promise.all([projects.idle(), tickets.idle()]);
};

export function close(): void {
  projects.dispose();
  tickets.dispose();
}

function report(error: unknown): void {
  console.error(error);
}
