/** A talk that changes the view of a Grid. Nothing here knows a framework or a model, and nothing is sent from here. */
import { describeView, readView, viewSchema, type ColumnState, type Grid, type ViewOptions } from '@flowact/grid';

/** Calls the model of your choice, from your server, and gives its answer. The schema goes in as its structured output or as the input of a tool. */
export type AskModel = (text: string, schema: object, view: ColumnState, signal: AbortSignal) => Promise<unknown>;

export interface Line {
  readonly id: number;
  readonly mine: boolean;
  /** What was asked, what changed, or why nothing did, a sentence each. */
  readonly said: readonly string[];
  /** What the answer asked for that the table does not do. Plain text, which may repeat the answer: never draw it as HTML. */
  readonly refused: readonly string[];
  readonly done: boolean;
  /** There while the change can be taken back, and whether it is. */
  readonly undone?: boolean;
}

export interface ViewTalk {
  ask(text: string): Promise<void>;
  stop(): void;
  /** Takes the last change back, or makes it again. */
  turn(): void;
  /** Call it from `onColumnStateChange`: once the user changed the view by hand, going back would undo that too. */
  changed(): void;
}

export function createViewTalk<R>(grid: () => Grid<R>, options: ViewOptions<R>, askModel: AskModel, draw: (lines: readonly Line[], busy: boolean) => void): ViewTalk {
  let lines: readonly Line[] = [];
  let next = 0;
  let waiting: AbortController | undefined;
  /** The last change, both ways. */
  let last: { readonly id: number; readonly before: ColumnState; readonly after: ColumnState } | undefined;
  const put = (line: Line) => {
    lines = lines.some((one) => one.id === line.id) ? lines.map((one) => (one.id === line.id ? line : one)) : [...lines, line];
    draw(lines, waiting !== undefined);
  };
  const changed = () => {
    if (!last) return;
    const { undone: _, ...line } = lines.find((one) => one.id === last!.id)!;
    last = undefined;
    put(line);
  };
  return {
    changed,
    async ask(text) {
      const { signal } = (waiting = new AbortController());
      put({ id: ++next, mine: true, said: [text], refused: [], done: true });
      const id = ++next;
      put({ id, mine: false, said: ['Reading the request'], refused: [], done: false });
      let said: readonly string[];
      let refused: readonly string[] = [];
      let change: typeof last;
      try {
        const view = grid().getColumnState();
        const answer = await askModel(text, viewSchema(options, view), view, signal);
        // An askModel that goes on after it was stopped changes nothing.
        signal.throwIfAborted();
        // The user may have sorted or filtered while the model was at it.
        const before = grid().getColumnState();
        const read = readView(options, before, answer);
        refused = read.refused.map((one) => one.text);
        said = describeView(options, before, read.state);
        if (said.length) {
          grid().setColumnState(read.state);
          change = { id, before, after: read.state };
        } else said = ['The table stays as it is.'];
      } catch {
        said = [signal.aborted ? 'Stopped. The table stays as it is.' : 'No answer came. Try again.'];
      }
      waiting = undefined;
      // One change at a time can go back.
      if (change) changed();
      last = change ?? last;
      put({ id, mine: false, said, refused, done: true, ...(change && { undone: false }) });
    },
    stop: () => waiting?.abort(),
    turn() {
      if (!last) return;
      const line = lines.find((one) => one.id === last!.id)!;
      grid().setColumnState(line.undone ? last.after : last.before);
      put({ ...line, undone: !line.undone });
    },
  };
}
