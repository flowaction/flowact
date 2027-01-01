'use client';
/** Opens a file of the visitor in the view that fits it, lets them change it, and gives it back in the same kind. */
import { icsFields, icsText, icsWriter, type IcsRecord } from '@flowact/icalendar';
import { mspdiCalendars, mspdiFields, mspdiText, type MspdiTask } from '@flowact/mspdi';
import { Gantt, Grid, Scheduler, type GridColumn } from '@flowact/react';
import type { WallTime } from '@flowact/time';
import { Alert, AlertDescription, AlertTitle, Button, FileUpload } from '@flowact/ui-react';
import { useMemo, useState } from 'react';
import { EXAMPLES, openFile, type Line, type Opened, type Save } from '../open-file.ts';
import { calendar as weekdays } from '../views/plan-data.ts';

const KINDS = ['.xml', '.ics', '.xlsx', '.csv', '.tsv'];
const cellText = (value: unknown): string => (value && typeof value === 'object' && 'y' in value ? Object.values(value).map((part) => String(part).padStart(2, '0')).join('-') : String(value ?? ''));

async function save({ name, make }: Save) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([await make()])), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function Opener() {
  const [opened, setOpened] = useState<Opened>();
  const [wrong, setWrong] = useState<{ name: string; why: string }>();
  const open = async (file: File | undefined) => {
    if (!file) return;
    try {
      setOpened(await openFile(file));
      setWrong(undefined);
    } catch (error) {
      setWrong({ name: file.name, why: error instanceof Error ? error.message : String(error) }); // the file opened before stays
    }
  };
  return (
    <div className="opener">
      <FileUpload aria-label="Your file" accept={KINDS} value={[]} list={false} description="Project XML, iCalendar, Excel or CSV. It is read here in your browser and goes nowhere." onChange={([file]) => void open(file)} />
      <p className="opener-try">No file at hand? {EXAMPLES.map(({ label, make }) => <Button key={label} size="sm" onPress={() => void make().then(open)}>{label}</Button>)}</p>
      {wrong && <Alert tone="danger"><AlertTitle>{wrong.name} did not open</AlertTitle><AlertDescription>The reader says: {wrong.why}.</AlertDescription></Alert>}
      {opened && (
        <section className="screens-run" aria-label={`${opened.name}, opened`}>
          <div className="stage-bar">
            <strong>{opened.name}</strong>
            <p role="status">{opened.said}</p>
            {opened.saves.map((one) => <Button key={one.label} size="sm" onPress={() => void save(one)}>Save as {one.label}</Button>)}
          </div>
          <div className="opener-view"><View key={opened.name} opened={opened} /></div>
        </section>
      )}
    </div>
  );
}

/** As wide as the longest text of the first rows, within reason. */
const widthOf = ({ heads, store }: Opened & { as: 'table' }, i: number) =>
  Math.min(320, Math.max(heads[i]!.length * 8 + 44, ...store.ids().slice(0, 100).map((id) => cellText(store.get(id)!.cells[i]).length * 7.5 + 24)));
const taskName = (task: MspdiTask) => mspdiText(task, 'Name') || 'The whole plan'; // its first row may have no name
const eventName = (event: IcsRecord) => icsText(event, 'SUMMARY') ?? 'Without a name';
const EVENT_VIEWS = ['month', 'week', 'agenda'] as const;

function View({ opened }: { opened: Opened }) {
  const made = useMemo(() => {
    if (opened.as === 'plan') {
      const fields = mspdiFields(opened.file, { zone: 'UTC' });
      return { fields, ...mspdiCalendars(opened.file), columns: [{ id: 'name', header: 'Task', width: 220, value: taskName }, { id: 'start', header: 'Start', width: 110, time: fields.start }] as GridColumn<MspdiTask>[] };
    }
    if (opened.as === 'table') return { columns: opened.heads.map((head, i): GridColumn<Line> => ({ id: String(i), header: head, width: widthOf(opened, i), value: (line) => (typeof line.cells[i] === 'object' ? cellText(line.cells[i]) : line.cells[i]!), ...(opened.numbers[i] && { type: 'number', align: 'end' }) })) };
    return {};
  }, [opened]);
  if (opened.as === 'plan') {
    const { fields, calendar = weekdays, columns } = made as { fields: ReturnType<typeof mspdiFields>; columns: GridColumn<MspdiTask>[] } & Partial<ReturnType<typeof mspdiCalendars>>;
    return <Gantt<MspdiTask> store={opened.store} fields={fields} calendar={calendar} columns={columns} gridWidth={330} rowHeight={30} zoom="week" summaryDates="stored" zone="UTC" locale="en-US" label={opened.name} />;
  }
  if (opened.as === 'calendar') return <Scheduler<IcsRecord> store={opened.store} fields={icsFields} writer={icsWriter} title={eventName} views={EVENT_VIEWS} view="month" date={opened.first as WallTime} zone="UTC" locale="en-US" label={opened.name} />;
  return <Grid<Line> source={opened.store} columns={(made as { columns: GridColumn<Line>[] }).columns} rowHeight={32} locale="en-US" label={opened.name} />;
}
