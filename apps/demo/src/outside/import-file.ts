/**
 * Brings an Excel or CSV file into a store in three steps: the file, its columns, its rows. It keeps where the user is,
 * and nothing here knows a framework. Nothing is saved before `save`, which writes all records as one undo step.
 */
import { createStore, type Id, type Store } from '@flowact/data';
import { type CheckedRow, checkRow, checkRows, ImportError, importQuestions, importRefusal, matchColumns, readTable } from '@flowact/export';
import type { ImportErrorCode, ImportField, ImportMatch, ImportMessages, ImportPlan, ImportQuestion, ImportReading, ImportReadings, ImportRow, ImportTable, ImportValue, ReadTableOptions } from '@flowact/export';
import type { ColumnDef } from '@flowact/grid';

/** A row while the user looks it over. */
export interface DraftRow extends ImportRow {
  readonly checked: CheckedRow;
  /** Had a problem at some time, so a row that was just put right does not leave the list of rows with problems. */
  readonly had: boolean;
}

export interface ImportState {
  readonly step: 'file' | 'columns' | 'rows' | 'done';
  readonly name: string;
  /** What runs now, and how far it is from 0 to 100, or null while nobody knows. */
  readonly busy: { readonly label: string; readonly done: number | null } | null;
  /** Why the file was refused, or why nothing was saved. */
  readonly refused: string;
  readonly table: ImportTable | null;
  readonly sheet: string;
  readonly match: ImportMatch;
  readonly questions: readonly ImportQuestion[];
  readonly readings: ImportReadings;
  /** What the user still has to do before the rows can be checked. */
  readonly missing: readonly string[];
  readonly rows: Store<DraftRow> | null;
  readonly columns: readonly ColumnDef<DraftRow>[];
  /** Rows with problems now. */
  readonly wrong: number;
  readonly onlyWrong: boolean;
  /** The user said that the rows with problems come in too. */
  readonly withWrong: boolean;
  /** How many records `save` wrote, and whether they can still be taken back as one step. */
  readonly saved: number;
  readonly canUndo: boolean;
}

export interface FileImportOptions<R> {
  readonly fields: readonly ImportField[];
  readonly store: Store<R>;
  /** A record from the values of a row. A value is null where the cell is empty or has a problem. */
  readonly toRecord: (values: Readonly<Record<string, ImportValue>>) => R;
  /** Starts `import-worker.ts`. Without it the page reads the file itself, and a large workbook holds the page for that time. */
  readonly worker?: () => Worker;
  readonly locale?: string;
  /** The `fileImport` texts of a language pack. */
  readonly messages?: Partial<ImportMessages>;
}

export interface FileImport {
  readonly fields: readonly ImportField[];
  readonly state: ImportState;
  subscribe(changed: () => void): () => void;
  choose(file: File | undefined): Promise<void>;
  chooseSheet(name: string): Promise<void>;
  /** The column of the file a field comes from, by index, or null for none. */
  setColumn(key: string, column: number | null): void;
  answer(key: string, reading: ImportReading): void;
  check(): Promise<void>;
  setOnlyWrong(on: boolean): void;
  setWithWrong(on: boolean): void;
  save(): void;
  undo(): void;
  /** To the step before. What the user put right in the rows stays. */
  back(): void;
  /** The value of an answer or a cell, in words. */
  text(value: ImportValue, type?: ImportField['type']): string;
}

const START: ImportState = {
  step: 'file', name: '', busy: null, refused: '', table: null, sheet: '', match: {}, questions: [], readings: {}, missing: [],
  rows: null, columns: [], wrong: 0, onlyWrong: false, withWrong: false, saved: 0, canUndo: false,
};
/** Lets the page draw that something runs before the work starts. */
const drawn = () => new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done)));

/** `readTable` in a worker, which ends with its answer or when nobody waits for it any more. */
const readBeside = (worker: Worker, file: File, options: ReadTableOptions, signal: AbortSignal) =>
  new Promise<ImportTable>((done, fail) => {
    worker.onmessage = ({ data }: MessageEvent<{ table?: ImportTable; code?: ImportErrorCode; message?: string }>) => {
      worker.terminate();
      if (data.table) done(data.table);
      else fail(data.code ? new ImportError(data.code, data.message!) : new Error(data.message));
    };
    worker.onerror = ({ message }) => fail(new Error(message));
    signal.addEventListener('abort', () => (worker.terminate(), fail(signal.reason)));
    worker.postMessage({ file, options });
  });

export function createFileImport<R>({ fields, store, toRecord, worker, locale = 'en-US', messages }: FileImportOptions<R>): FileImport {
  let state = START;
  let file: File | undefined;
  let run = new AbortController();
  let unwatch = () => {};
  const listeners = new Set<() => void>();
  const set = (next: Partial<ImportState>) => {
    state = { ...state, ...next };
    for (const changed of listeners) changed();
  };
  /** Ends what runs. */
  const start = () => {
    run.abort();
    run = new AbortController();
    return run.signal;
  };
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' });
  const time = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' });
  const text: FileImport['text'] = (value, type) => {
    if (value === null) return '';
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (typeof value === 'number') return value.toLocaleString(locale, { maximumFractionDigits: 15 });
    if (type !== 'date' || !/^\d{4}-\d\d-\d\d(T|$)/.test(value)) return value;
    const [date, clock] = value.split('T');
    return clock ? time.format(Date.parse(`${date}T${clock.slice(0, 8)}Z`)) + clock.slice(8) : day.format(Date.parse(value));
  };
  const plan = (): ImportPlan => ({ fields, match: state.match, readings: state.readings, ...(messages && { messages }) });

  /** A match with the questions it leaves open. An answer stays while its field keeps its column. */
  const matched = (table: ImportTable, match: ImportMatch, kept: ImportReadings = {}): Partial<ImportState> => {
    const questions = importQuestions(table.rows, fields, match);
    const readings: ImportReadings = Object.fromEntries(questions.flatMap(({ key, suggested }) => (kept[key] ?? suggested ? [[key, (kept[key] ?? suggested)!]] : [])));
    return { match, questions, readings, missing: toDo(match, questions, readings) };
  };
  const toDo = (match: ImportMatch, questions: readonly ImportQuestion[], readings: ImportReadings) => [
    ...fields.filter((field) => field.required && !(field.key in match)).map((field) => `Choose the column for ${field.label}`),
    ...questions.filter(({ key }) => !readings[key]).map(({ key, type }) => `Say how the ${type}s of ${fields.find((field) => field.key === key)!.label} are written`),
  ];

  const read = async (sheet?: string) => {
    const signal = start();
    set({ ...START, name: file!.name, busy: { label: `Reading ${file!.name}`, done: null } });
    await drawn();
    try {
      const options = sheet === undefined ? {} : { sheet };
      const table = await (worker ? readBeside(worker(), file!, options, signal) : readTable(file!, options));
      if (signal.aborted) return;
      set({ ...matched(table, matchColumns(table.columns, fields)), step: 'columns', busy: null, table, sheet: sheet ?? '' });
    } catch (error) {
      if (signal.aborted) return;
      set(START);
      set({ refused: importRefusal(error, messages) });
    }
  };

  const draft = (row: ImportRow, checked: CheckedRow, had = false): DraftRow => ({ row: row.row, cells: row.cells, checked, had: had || checked.problems.length > 0 });
  /** The columns of the rows step: the number in the file, what is wrong, and a column for each field that has one. */
  const columnsOf = (): readonly ColumnDef<DraftRow>[] => [
    { id: 'row', header: 'Row', value: (r) => r.row, type: 'number', width: 90, pin: 'start' },
    {
      id: 'problems', header: 'Problems', width: 320, wrap: true, sortable: false,
      value: (r) => r.checked.problems.map(({ key, message }) => `${fields.find((field) => field.key === key)!.label}: ${message}`).join('. ') || (r.had ? 'Put right' : ''),
      cellClass: (_, r) => (r.checked.problems.length ? 'import-problem' : undefined),
    },
    ...fields.filter(({ key }) => key in state.match).map(({ key, label, type = 'text', options }): ColumnDef<DraftRow> => {
      const at = state.match[key]!;
      const wrong = (r: DraftRow) => r.checked.problems.some((problem) => problem.key === key);
      const names = new Map(options?.map((one) => (typeof one === 'string' ? [one, one] : [one.value, one.label])));
      return {
        id: key, header: label, width: type === 'text' ? 200 : 150, sortable: false,
        type: type === 'boolean' ? 'set' : type,
        ...(type === 'number' && { align: 'end' }),
        ...(type === 'boolean' ? { options: [true, false] } : options && { options: [...names.keys()] }),
        // What was read, or the text of the file where that has a problem.
        value: (r) => (wrong(r) ? (r.cells[at] ?? null) : r.checked.values[key]!),
        format: (value) => names.get(String(value)) ?? text(value, type),
        cellClass: (_, r) => (wrong(r) ? 'import-wrong' : undefined),
        set: (r, value) => {
          const cells = Object.assign([...r.cells], { [at]: value });
          return draft({ row: r.row, cells }, checkRow({ row: r.row, cells }, plan()), r.had);
        },
      };
    }),
  ];

  return {
    fields,
    get state() {
      return state;
    },
    subscribe(changed) {
      listeners.add(changed);
      return () => void listeners.delete(changed);
    },
    async choose(next) {
      unwatch();
      file = next;
      if (next) return read();
      start();
      set(START);
    },
    chooseSheet: (name) => read(name),
    setColumn(key, column) {
      const { [key]: _, ...match } = state.match;
      const { [key]: __, ...readings } = state.readings;
      set(matched(state.table!, column === null ? match : { ...match, [key]: column }, readings));
    },
    answer(key, reading) {
      const readings = { ...state.readings, [key]: reading };
      set({ readings, missing: toDo(state.match, state.questions, readings) });
    },
    async check() {
      const signal = start();
      const { rows } = state.table!;
      const label = `Checking ${rows.length.toLocaleString(locale)} rows`;
      set({ busy: { label, done: 0 }, refused: '' });
      await drawn();
      let checked: readonly CheckedRow[];
      try {
        checked = await checkRows(rows, plan(), { signal, onProgress: (done, total) => set({ busy: { label, done: (done / total) * 100 } }) });
      } catch (error) {
        if (signal.aborted) return;
        set({ busy: null });
        throw error;
      }
      const draftRows = createStore<DraftRow>({ getId: (r) => r.row, records: rows.map((row, i) => draft(row, checked[i]!)) });
      draftRows.subscribe(({ changes }) => {
        const count = (r: DraftRow | undefined) => (r?.checked.problems.length ? 1 : 0);
        set({ wrong: changes.reduce((sum, { before, after }) => sum + count(after) - count(before), state.wrong), refused: '' });
      });
      const wrong = checked.filter((r) => r.problems.length).length;
      set({ step: 'rows', busy: null, rows: draftRows, columns: columnsOf(), wrong, onlyWrong: wrong > 0, withWrong: false });
    },
    setOnlyWrong: (onlyWrong) => set({ onlyWrong }),
    setWithWrong: (withWrong) => set({ withWrong }),
    save() {
      const rows = state.rows!;
      const chosen = rows.ids().map((id: Id) => rows.get(id)!.checked).filter((r) => state.withWrong || !r.problems.length);
      let added: readonly Id[] = [];
      try {
        store.transact((to) => void (added = chosen.map(({ values }) => to.add(toRecord(values)))));
      } catch (error) {
        // The store took none of them.
        return set({ refused: `Nothing was imported. ${(error as Error).message}` });
      }
      set({ ...START, step: 'done', name: state.name, saved: chosen.length, canUndo: true });
      // After another change the last step is not this one. What a server sends is no step, but it may take all of the
      // records out, and the step goes with them.
      unwatch = store.subscribe(({ origin }) => {
        if (origin === 'load' && added.some((id) => store.has(id))) return;
        unwatch();
        set({ canUndo: false });
      });
    },
    undo() {
      unwatch();
      void store.undo();
      set({ saved: 0, canUndo: false });
    },
    back() {
      start();
      if (state.step !== 'rows') return set({ ...START });
      const rows = state.rows!;
      set({ step: 'columns', busy: null, refused: '', rows: null, table: { ...state.table!, rows: rows.ids().map((id) => rows.get(id)!) } });
    },
    text,
  };
}

export const STEPS = [
  { value: 'file', label: 'File' },
  { value: 'columns', label: 'Columns' },
  { value: 'rows', label: 'Rows' },
];
export const counted = (count: number, one: string) => `${count.toLocaleString('en-US')} ${one}${count === 1 ? '' : 's'}`;

/** The heading, which takes the focus when it changes, since the button that was pressed is gone then. */
export const titleOf = ({ step, name, saved }: ImportState): string =>
  step === 'file' ? 'Choose a file' : step === 'columns' ? `Match the columns of ${name}` : step === 'rows' ? `Check the rows of ${name}` : saved ? `${counted(saved, 'row')} imported` : 'The import was taken back';

/** The choices for a field: each column of the file, and those that another field has are off. */
export const columnItems = ({ table, match }: ImportState, key: string) => [
  { value: '', label: 'Not in the file' },
  ...(table?.columns ?? []).map((label, at) => ({ value: String(at), label, disabled: match[key] !== at && Object.values(match).includes(at) })),
];
/** The first cells of the column a field has, so a user sees that it is the right one. */
export const samples = ({ table, match }: ImportState, key: string): string => {
  const at = match[key];
  return at === undefined || !table ? '' : table.rows.slice(0, 3).map(({ cells }) => String(cells[at] ?? '')).filter(Boolean).join(', ');
};
export const asks = (flow: FileImport, { key, type }: ImportQuestion): string => `How are the ${type}s in ${flow.fields.find((field) => field.key === key)!.label} written?`;
/** The answers to a question: what the first cell in doubt is then. */
export const answers = (flow: FileImport, { text, type, choices }: ImportQuestion) =>
  choices.map(({ reading, value, problems }) => ({
    value: reading,
    label: type === 'number' ? `Decimals come after a ${reading}: ${text} is ${value ?? 'no number'}` : value === null ? `${text} is no date` : `${text} is ${flow.text(value, type)}`,
    ...(problems > 0 && { description: `${counted(problems, 'cell')} cannot be read this way` }),
  }));
export const found = ({ wrong, rows }: ImportState): string => (wrong ? `${counted(wrong, 'row')} of ${rows!.size.toLocaleString('en-US')} ${wrong === 1 ? 'has' : 'have'} problems` : `No problems in ${counted(rows!.size, 'row')}`);
/** Rows that `save` writes now. */
export const ready = ({ rows, wrong, withWrong }: ImportState): number => (rows?.size ?? 0) - (withWrong ? 0 : wrong);
/** For the grid of the rows. Keep one value while `onlyWrong` stays. */
export const ALL_ROWS = {};
export const ROWS_WITH_PROBLEMS = { filter: (row: DraftRow) => row.had };
/** A row with problems is as tall as what is said about them. */
export const rowHeights = (row: DraftRow) => (row.had ? 'auto' : 32);
