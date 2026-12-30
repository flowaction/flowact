/**
 * Service visits given to technicians: the visits nobody has beside a timeline with a lane for each technician, the
 * load under every lane, and the same records as a table. A visit dropped on a lane gets its technician and its times
 * in one edit, so one undo puts it back in the list.
 */
import type { Id } from '@flowact/data';
import { Grid, TimelineView, type GridColumn } from '@flowact/react';
import { Avatar, Badge, Button, Empty, EmptyTitle, Field, FieldGroup, Heading, NumberInput, Resizable, ResizableHandle, ResizablePanel, SearchInput, Select, Stack, Stat, StatLabel, StatUnit, StatValue, Switch, Text, ToggleGroup } from '@flowact/ui-react';
import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  AREA_ITEMS, calendar, color, COLUMNS, DAY, dayName, FIELDS, give, isLate, lanesOf, LOAD, now, PRESETS, queryOf, release, setMinutes, store, summary, takes, TECHNICIAN_ITEMS, TEXT, time, title, today, wall, whoOf, type Technician, type Visit,
} from './dispatch-data.ts';
import { RecordPanel } from './record-panel.tsx';

export function Dispatch() {
  useSyncExternalStore((changed) => store.subscribe(changed), () => store.version);
  const [day, setDay] = useState(today);
  const [preset, setPreset] = useState<'day' | 'week'>('day');
  const [region, setRegion] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [lateOnly, setLateOnly] = useState(false);
  const [open, setOpen] = useState<Id | null>(null);

  const { visits, waiting, urgent, free, late } = summary(day);

  const lanes = useMemo(() => lanesOf(region), [region]);
  const inArea = useMemo(() => (region ? (visit: Visit) => visit.area === region : undefined), [region]);
  const query = useMemo(() => queryOf(region, search, lateOnly), [region, search, lateOnly]);
  const columns = useMemo(() => {
    const cells: Readonly<Record<string, NonNullable<GridColumn<Visit>['cell']>>> = {
      name: (_, visit) => <button type="button" className="work-open" onClick={() => setOpen(visit.id)}>{visit.name}</button>,
      who: (name) => (name ? <Stack direction="row" gap={2} align="center"><Avatar name={String(name)} size="sm" />{name}</Stack> : <Badge tone="warning" size="sm">Nobody yet</Badge>),
      marks: (_, visit) => <>{visit.urgent && <Badge tone="danger" size="sm">Urgent</Badge>} {isLate(visit) && <Badge tone="warning" size="sm">Late</Badge>}</>,
    };
    return COLUMNS.map((column): GridColumn<Visit> => ({ ...column, ...(cells[column.id] && { cell: cells[column.id]! }) }));
  }, []);

  const current = open === null ? undefined : store.get(open);
  /** A double click or Ctrl/Cmd+Enter in any view opens the record here, in place of what the view itself does with it. */
  const openRecord = ({ id, event }: { readonly id: Id; readonly event: Event }) => {
    event.preventDefault();
    setOpen(id);
  };
  const step = preset === 'day' ? DAY : 7 * DAY;

  return (
    <>
      <Stack direction="row" justify="between" align="center" gap={4} wrap>
        <Heading as="h1" size={1}>Dispatch</Heading>
        <Stack direction="row" gap={6} align="center" wrap className="work-stats">
          <Stat><StatLabel>Nobody yet</StatLabel><StatValue id="dispatch-waiting">{waiting}</StatValue></Stat>
          <Stat><StatLabel>Urgent among them</StatLabel><StatValue>{urgent}</StatValue></Stat>
          <Stat><StatLabel>Free this day</StatLabel><StatValue id="dispatch-free">{free}<StatUnit>h</StatUnit></StatValue></Stat>
          <Stat><StatLabel>Later than promised</StatLabel><StatValue id="dispatch-late">{late}</StatValue></Stat>
        </Stack>
      </Stack>
      <Stack direction="row" gap={2} align="center" wrap>
        <Button aria-label="Earlier" onClick={() => setDay(day - step)}>‹</Button>
        <Button onClick={() => setDay(today)}>Today</Button>
        <Button aria-label="Later" onClick={() => setDay(day + step)}>›</Button>
        <Text id="dispatch-day">{dayName(day)}</Text>
        <ToggleGroup label="Range" items={PRESETS} value={[preset]} onChange={([next]) => next && setPreset(next as 'day' | 'week')} variant="segmented" emptiable={false} />
        <Select aria-label="Area" items={AREA_ITEMS} placeholder="Every area" clearable value={region} onChange={setRegion} />
        <span className="work-space" />
        <Button disabled={!store.canUndo} onClick={() => void store.undo()}>Undo</Button>
        <Button disabled={!store.canRedo} onClick={() => void store.redo()}>Redo</Button>
      </Stack>
      <div className="screen-fill work-body">
        <div className="work-views">
          <Resizable orientation="vertical">
            <ResizablePanel defaultSize={62} minSize={25}>
              <TimelineView<Visit, Technician> onOpen={openRecord} store={store} fields={FIELDS} title={title} lanes={lanes} load={LOAD} calendar={calendar} hideNonWorking defaultDuration={takes} itemColor={color} {...(inArea && { filter: inArea })} toolbar={false} preset={preset} date={wall(day)} now={now} zone="UTC" locale="en-US" hourCycle="h23" label="Visits by technician" messages={TEXT} />
            </ResizablePanel>
            <ResizableHandle label="Height of the table" grip />
            <ResizablePanel defaultSize={38} minSize={15}>
              <div className="work-table">
                <Stack direction="row" gap={3} align="center" wrap>
                  <SearchInput className="work-search" aria-label="Search visits" placeholder="Search visits" value={search} onChange={setSearch} />
                  <Switch checked={lateOnly} onChange={setLateOnly}>Late only</Switch>
                </Stack>
                {visits.some(query.filter)
                  ? <Grid<Visit> onOpen={openRecord} source={store} columns={columns} query={query} rowHeight={34} zone="UTC" locale="en-US" label="Visits" />
                  : <Empty><EmptyTitle>No visit matches</EmptyTitle><Button onClick={() => { setSearch(''); setLateOnly(false); }}>Clear the filters</Button></Empty>}
              </div>
            </ResizablePanel>
          </Resizable>
        </div>
        <RecordPanel title={current?.name} note={current ? `${current.site}, ${current.area}` : ''} onClose={() => setOpen(null)}>
          {current && <Details visit={current} />}
        </RecordPanel>
      </div>
    </>
  );
}

function Details({ visit }: { visit: Visit }) {
  const who = whoOf(visit);
  return (
    <FieldGroup>
      <Stack direction="row" gap={2} wrap>
        <Badge>{visit.start === undefined ? 'No time yet' : `${time(visit.start)} to ${time(visit.end!)}`}</Badge>
        {visit.urgent && <Badge tone="danger">Urgent</Badge>}
        {isLate(visit) && <Badge tone="warning">{`Promised by ${time(visit.due)}`}</Badge>}
      </Stack>
      {who && <Stack direction="row" gap={2} align="center"><Avatar name={who.name} /><Text>{who.name}</Text></Stack>}
      {who && (
        <Field label="Technician">
          <Select items={TECHNICIAN_ITEMS} value={who.id} onChange={(id) => id && give(visit.id, id)} />
        </Field>
      )}
      <Field label="Minutes">
        <NumberInput min={15} max={480} step={15} value={visit.minutes} onChange={(m) => m && setMinutes(visit.id, m)} />
      </Field>
      {visit.start !== undefined && <Button onClick={() => release(visit.id)}>Take off the schedule</Button>}
    </FieldGroup>
  );
}
