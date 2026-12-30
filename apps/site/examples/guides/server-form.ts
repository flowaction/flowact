import { connect, createStore, type FullProvider } from 'flowact/data';

interface Task {
  readonly id: string;
  readonly name: string;
}

/** Adds one task and waits for the server. Returns the errors for the form, or nothing when the task was saved. */
export function taskForm(provider: FullProvider<Task>) {
  const store = createStore<Task>({ getId: (task) => task.id });
  const connection = connect(store, provider, { getId: (task) => task.id, onReject: (error) => console.warn(error) });

  async function add(values: Record<string, unknown>): Promise<Record<string, string> | undefined> {
    // The app makes the id, so the record can be looked up again after the save.
    const id = crypto.randomUUID();
    store.transact((draft) => draft.add({ id, name: String(values.name) }));
    await connection.idle();
    // A refused save has rolled the record back by now.
    return store.has(id) ? undefined : { save: 'The server did not take this task. Try again.' };
  }

  return { store, connection, add };
}
