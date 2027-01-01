/**
 * The plans of five projects on one store: a Gantt, a board by team, a table and a calendar in tabs, and the load of the
 * teams under them. One filter reaches every tab, one record is open beside them, and one undo takes back an edit
 * wherever it was made.
 */
import type { Id } from '@flowact/data';
import type { Gantt as GanttEngine } from '@flowact/gantt';
import { Gantt, Grid, Kanban, Scheduler, TimelineView, type GridColumn } from '@flowact/react';
import type { Minute } from '@flowact/scheduling';
import {
  Badge, Button, CommandDialog, Field, FieldGroup, Heading, Input, NumberInput, Resizable, ResizableHandle, ResizablePanel, SearchInput, Select, Stack, Stat, StatLabel, StatValue, Text, toast, ToggleGroup,
} from '@flowact/ui-react';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  BY_START, calendar, CALENDAR_GROUPS, CALENDAR_VIEWS, columnFilters, COLUMNS_BY_TEAM, day, DAY, edit, EVENTS, eventsOf, fields, GANTT_COLUMNS, giveTeam, GROUP, isLate, LANES, LOAD, LOAD_FIELDS, LOAD_TEXT, nameOf, PROJECT_ITEMS, projectColor, PROJECTS,
  scheduler, showing, span, SPAN_TEXT, store, summary, TABLE_COLUMNS, TEAM_COLUMN, TEAM_ITEMS, teamOf, title, TODAY, today, VIEWS, ZOOM, ZOOMS, type Named, type Plan,
} from './plans-data.ts';
import { RecordPanel } from './record-panel.tsx';

const write = (id: Id, change: Partial<Plan>) => void (edit(id, change) || toast.danger('That change does not fit the plan'));

/** A phone shows the task names; the other columns scroll. */
const GRID_WIDTH = innerWidth < 720 ? 170 : 404;

export function Plans() {
  useSyncExternalStore((changed) => store.subscribe(changed), () => store.version);
  const [view, setView] = useState('gantt');
  const [zoom, setZoom] = useState('week');
  const [search, setSearch] = useState('');
  const [project, setProject] = useState<string | null>(null);
  const [team, setTeam] = useState<string | null>(null);
  const [open, setOpen] = useState<Id | null>(null);
  const [month, setMonth] = useState(today);
  const gantt = useRef<GanttEngine>(null);

  const { clashes, end, late, unassigned, entries } = summary();

  const shown = useMemo(() => showing({ search, project, team }), [search, project, team]);
  const query = useMemo(() => ({ filter: shown, groupBy: GROUP }), [shown]);
  // The Gantt filters by its columns.
  useEffect(() => {
    gantt.current?.setColumnState({ ...gantt.current.getColumnState(), filters: columnFilters({ search, project, team }) });
  }, [search, project, team]);
  // Two weeks back, so the late tasks are on screen beside today.
  useEffect(() => gantt.current?.scrollToTime((TODAY - 16 * 1440) as Minute), []);
  const events = useMemo(() => eventsOf(shown), [shown]);

  const columns = useMemo(() => {
    const cells: Readonly<Record<string, NonNullable<GridColumn<Plan>['cell']>>> = {
      name: (_, plan) => <button type="button" className="work-open" onClick={() => setOpen(plan.id)}>{plan.name}</button>,
      late: (value) => (value ? <Badge tone="warning" size="sm">{`${value} days later`}</Badge> : null),
    };
    const drawn = (column: GridColumn<Plan>): GridColumn<Plan> => ({ ...column, ...(cells[column.id] && { cell: cells[column.id]! }) });
    return { gantt: GANTT_COLUMNS.map(drawn), table: TABLE_COLUMNS.map(drawn) };
  }, []);

  const current = open === null ? undefined : store.get(open);
  /** A double click or Ctrl/Cmd+Enter in any view opens the record here, in place of what the view itself does with it. */
  const openRecord = ({ id, event }: { readonly id: Id; readonly event: Event }) => {
    event.preventDefault();
    setOpen(id);
  };

  return (
    <>
      <Stack direction="row" justify="between" align="center" gap={4} wrap>
        <Stack direction="row" gap={3} align="center">
          <Heading as="h1" size={1}>Plans</Heading>
          <CommandDialog label="Go to a task" shortcut="mod+k" trigger={<Button>Go to</Button>} onSelect={(id) => setOpen(id)} items={entries} />
        </Stack>
        <Stack direction="row" gap={6} align="center" wrap className="work-stats">
          <Stat><StatLabel>Last finish</StatLabel><StatValue id="plans-end">{end}</StatValue></Stat>
          <Stat><StatLabel>Later than planned</StatLabel><StatValue id="plans-late">{late}</StatValue></Stat>
          <Stat><StatLabel>Double booked</StatLabel><StatValue id="plans-clash">{clashes.size}</StatValue></Stat>
          <Stat><StatLabel>No team yet</StatLabel><StatValue id="plans-open">{unassigned}</StatValue></Stat>
        </Stack>
      </Stack>
      <Stack direction="row" gap={2} align="center" wrap>
        <ToggleGroup label="View" items={VIEWS} value={[view]} onChange={([next]) => next && setView(next)} variant="segmented" emptiable={false} />
        <SearchInput className="work-search" aria-label="Search tasks" placeholder="Search tasks" value={search} onChange={setSearch} />
        <Select aria-label="Project" items={PROJECT_ITEMS} placeholder="Every project" clearable value={project} onChange={setProject} />
        <Select aria-label="Team" items={TEAM_ITEMS} placeholder="Every team" clearable value={team} onChange={setTeam} />
        <span className="work-space" />
        {view === 'gantt' && <ToggleGroup label="Zoom" items={ZOOMS} value={[zoom]} onChange={([next]) => next && setZoom(next)} variant="segmented" emptiable={false} />}
        <Button disabled={!store.canUndo} onClick={() => void store.undo()}>Undo</Button>
        <Button disabled={!store.canRedo} onClick={() => void store.redo()}>Redo</Button>
      </Stack>
      <div className="screen-fill work-body">
        <div className="work-views">
          <Resizable orientation="vertical">
            <ResizablePanel defaultSize={64} minSize={25}>
              <div className="plans-view" hidden={view !== 'gantt'}>
                <Gantt<Plan> onOpen={openRecord} ref={gantt} store={store} fields={fields} calendar={calendar} scheduler={scheduler} columns={columns.gantt} groupBy={GROUP} gridWidth={GRID_WIDTH} rowHeight={28} zoom={zoom} zoomLevels={ZOOM} onZoomChange={setZoom} hideNonWorking barColor={projectColor} now={() => TODAY} zone="UTC" locale="en-US" label="Schedule" messages={SPAN_TEXT} />
              </div>
              <div className="plans-view" hidden={view !== 'board'}>
                <Kanban<Plan> onOpen={openRecord}
                  store={store} column={TEAM_COLUMN} columns={COLUMNS_BY_TEAM} rank="rank" sort={BY_START} filter={shown} cardHeight={92} columnWidth={232} label="Tasks by team"
                  renderCard={(plan) => (
                    <div className="plans-card" style={{ borderInlineStartColor: projectColor(plan) }}>
                      <strong>{plan.name}</strong>
                      <Text size="sm" tone="muted">{nameOf(PROJECTS, plan.project)}</Text>
                      <Stack direction="row" gap={2} align="center">
                        <Text size="sm">{span(plan)}</Text>
                        {clashes.has(plan.id) ? <Badge tone="danger" size="sm">Double booked</Badge> : isLate(plan) && <Badge tone="warning" size="sm">Late</Badge>}
                      </Stack>
                    </div>
                  )}
                />
              </div>
              <div className="plans-view" hidden={view !== 'table'}>
                <Grid<Plan> onOpen={openRecord} source={store} columns={columns.table} query={query} rowHeight={32} zone="UTC" locale="en-US" label="Tasks" />
              </div>
              <div className="plans-view" hidden={view !== 'calendar'}>
                <Scheduler<Plan> onOpen={openRecord} store={store} fields={events} writer={EVENTS} groups={CALENDAR_GROUPS} title={title} views={CALENDAR_VIEWS} view="month" date={month} onDateChange={setMonth} now={today} calendar={calendar} zone="UTC" locale="en-US" label="Calendar" />
              </div>
            </ResizablePanel>
            <ResizableHandle label="Height of the team load" grip />
            <ResizablePanel defaultSize={36} minSize={15}>
              <TimelineView<Plan, Named> onOpen={openRecord} store={store} fields={LOAD_FIELDS} title={title} lanes={LANES} load={LOAD} calendar={calendar} toolbar={false} preset="month" date={today()} now={today} zone="UTC" locale="en-US" undated={false} itemColor={projectColor} label="Team load" messages={LOAD_TEXT} />
            </ResizablePanel>
          </Resizable>
        </div>
        <RecordPanel title={current?.name} note={nameOf(PROJECTS, current?.project ?? null)} onClose={() => setOpen(null)}>
          {current && <Details key={current.id} plan={current} clash={clashes.has(current.id)} />}
        </RecordPanel>
      </div>
    </>
  );
}

/** The open record. Every field writes at once, so the views behind it follow while it is open. */
function Details({ plan, clash }: { plan: Plan; clash: boolean }) {
  const before = (plan.preds ?? []).map(({ source }) => store.get(source)?.name).filter(Boolean);
  return (
    <FieldGroup>
      <Stack direction="row" gap={2} wrap>
        <Badge>{span(plan)}</Badge>
        {isLate(plan) && <Badge tone="warning">{`Planned for ${day(plan.plannedEnd)}`}</Badge>}
        {clash && <Badge tone="danger">Double booked</Badge>}
      </Stack>
      <Field label="Name"><Input defaultValue={plan.name} onBlur={(event) => event.currentTarget.value.trim() && event.currentTarget.value !== plan.name && write(plan.id, { name: event.currentTarget.value.trim() })} /></Field>
      {plan.kind === 'task' && (
        <>
          <Field label="Team"><Select items={TEAM_ITEMS} placeholder="No team yet" clearable value={teamOf(plan)} onChange={(team) => giveTeam(plan.id, team)} /></Field>
          <Field label="Working days"><NumberInput min={1} max={60} value={plan.duration / DAY} onChange={(days) => days && write(plan.id, { duration: days * DAY })} /></Field>
          <Field label="Done, %"><NumberInput min={0} max={100} step={5} value={Math.round(plan.progress * 100)} onChange={(done) => done !== null && write(plan.id, { progress: done / 100 })} /></Field>
        </>
      )}
      {before.length > 0 && <Text size="sm" tone="muted">{`Starts after: ${before.join(', ')}`}</Text>}
    </FieldGroup>
  );
}
