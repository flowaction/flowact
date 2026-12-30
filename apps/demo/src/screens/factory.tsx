/**
 * A week on ten machines: a timeline with a lane and a load for each machine, the orders with their steps as a tree, and
 * the machines as a diagram of what feeds what. A step moved to another machine changes the load, the warnings, the
 * order's end and the hours in the diagram in one undo step.
 */
import type { Id } from '@flowact/data';
import type { Graph as GraphEngine } from '@flowact/graph';
import { Graph, Grid, TimelineView, type GridColumn } from '@flowact/react';
import {
  Alert, AlertActions, AlertDescription, AlertTitle, Badge, Button, Field, FieldGroup, Heading, NumberInput, Progress, Resizable, ResizableHandle, ResizablePanel, Select, Stack, Stat, StatLabel, StatUnit, StatValue, Switch, Text, toast, ToggleGroup,
} from '@flowact/ui-react';
import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  calendar, color, columnsOf, DAY, dayName, FIELDS, give, hours, isStep, KINDS, label, LANES, layout, LOAD, machineOf, MACHINES, machineText, now, PLANT, plant, PRESETS, queryOf, setMinutes, SIZE, store, summary, takes, TEXT, time, title, today, wall, WEEK_WORK,
  type Job, type Machine, type Step,
} from './factory-data.ts';
import { RecordPanel } from './record-panel.tsx';

// The panel around it has its size a frame later.
const fit = (graph: GraphEngine<Machine> | null) => void (graph && requestAnimationFrame(() => graph.fit()));

export function Factory() {
  const version = useSyncExternalStore((changed) => store.subscribe(changed), () => store.version);
  const [day, setDay] = useState(today);
  const [preset, setPreset] = useState<'day' | 'week'>('day');
  const [lateOnly, setLateOnly] = useState(false);
  const [open, setOpen] = useState<Id | null>(null);

  // Read from the records of this version of the store.
  const { orders, late, clash, early, load, used } = useMemo(summary, [version]);

  // A row of an order shows its steps, so a new query each version draws them again.
  const query = useMemo(() => queryOf(late, lateOnly), [late, lateOnly]);
  const columns = useMemo(() => {
    const cells: Readonly<Record<string, NonNullable<GridColumn<Job>['cell']>>> = {
      name: (name, job) => (isStep(job) ? <button type="button" className="work-open" onClick={() => setOpen(job.id)}>{String(name)}</button> : String(name)),
      state: (state) => (state ? <Badge size="sm" {...(state === 'Late' ? { tone: 'danger' as const } : state === 'On time' ? { tone: 'success' as const } : {})}>{String(state)}</Badge> : null),
    };
    return columnsOf({ orders, late }).map((column): GridColumn<Job> => ({ ...column, ...(cells[column.id] && { cell: cells[column.id]! }) }));
  }, [orders, late]);

  const record = open === null ? undefined : store.get(open);
  const step = record && isStep(record) ? record : undefined;
  /** A double click or Ctrl/Cmd+Enter opens a step here. On an order the table does what it does by itself. */
  const openRecord = ({ id, event }: { readonly id: Id; readonly event: Event }) => {
    const job = store.get(id);
    if (!job || !isStep(job)) return;
    event.preventDefault();
    setOpen(id);
  };
  const first = clash[0];
  const jump = preset === 'day' ? DAY : 7 * DAY;

  return (
    <>
      <Stack direction="row" justify="between" align="center" gap={4} wrap>
        <Heading as="h1" size={1}>Factory</Heading>
        <Stack direction="row" gap={6} align="center" wrap className="work-stats">
          <Stat><StatLabel>Booked twice</StatLabel><StatValue id="factory-clash">{clash.length}</StatValue></Stat>
          <Stat><StatLabel>Out of order</StatLabel><StatValue id="factory-early">{early.length}</StatValue></Stat>
          <Stat><StatLabel>Late orders</StatLabel><StatValue id="factory-late">{late.size}</StatValue></Stat>
          <Stat><StatLabel>Machine time used</StatLabel><StatValue id="factory-used">{used}<StatUnit>%</StatUnit></StatValue></Stat>
        </Stack>
      </Stack>
      {first && (
        <Alert tone="warning" id="factory-alert">
          <AlertTitle>{`${first.machine.name} has two steps at once`}</AlertTitle>
          <AlertDescription>{`${label(first.step)} starts ${time(first.step.start!)}, while ${label(first.other)} runs until ${time(first.other.end!)}.`}</AlertDescription>
          <AlertActions>
            <Button size="sm" onClick={() => { setDay(Math.floor(first.step.start! / DAY) * DAY); setPreset('day'); setOpen(first.step.id); }}>Show</Button>
            {first.free && <Button size="sm" variant="primary" onClick={() => { give(first.step, first.free!.id); toast.success(`Moved to ${first.free!.name}`, { action: { label: 'Undo', onPress: () => void store.undo() } }); }}>{`Move to ${first.free.name}`}</Button>}
          </AlertActions>
        </Alert>
      )}
      <Stack direction="row" gap={2} align="center" wrap>
        <Button aria-label="Earlier" onClick={() => setDay(day - jump)}>‹</Button>
        <Button onClick={() => setDay(today)}>Today</Button>
        <Button aria-label="Later" onClick={() => setDay(day + jump)}>›</Button>
        <Text id="factory-day">{dayName(day)}</Text>
        <ToggleGroup label="Range" items={PRESETS} value={[preset]} onChange={([next]) => next && setPreset(next as 'day' | 'week')} variant="segmented" emptiable={false} />
        <Switch checked={lateOnly} onChange={setLateOnly}>Late orders only</Switch>
        <span className="work-space" />
        <Button disabled={!store.canUndo} onClick={() => void store.undo()}>Undo</Button>
        <Button disabled={!store.canRedo} onClick={() => void store.redo()}>Redo</Button>
      </Stack>
      <div className="screen-fill work-body factory-body">
        <div className="work-views">
          <Resizable orientation="vertical">
            <ResizablePanel defaultSize={58} minSize={25}>
              <TimelineView<Job, Machine> onOpen={openRecord} store={store} fields={FIELDS} title={title} lanes={LANES} load={LOAD} calendar={calendar} hideNonWorking defaultDuration={takes} itemColor={color} filter={isStep} toolbar={false} preset={preset} date={wall(day)} now={now} zone="UTC" locale="en-US" hourCycle="h23" label="Steps by machine" messages={TEXT} />
            </ResizablePanel>
            <ResizableHandle label="Height of the orders" grip />
            <ResizablePanel defaultSize={42} minSize={15}>
              <div className="factory-under">
                <Grid<Job> onOpen={openRecord} source={store} columns={columns} query={query} treeColumn="name" rowHeight={30} zone="UTC" locale="en-US" label="Orders and their steps" />
                <Graph<Machine>
                  ref={fit} store={plant} fields={PLANT} nodeSize={SIZE} layout={layout} nodeText={machineText} locale="en-US" label="What feeds what"
                  renderNode={(m) => {
                    const share = load.get(m.id)! / WEEK_WORK;
                    const twice = clash.some((c) => c.machine === m);
                    return (
                      <div className="factory-node" data-machine={m.id}>
                        <span>{m.name}</span>
                        <Progress label={`${m.name}, time used`} value={Math.round(share * 100)} size="sm" hideLabel {...(twice && { tone: 'danger' as const })} />
                      </div>
                    );
                  }}
                />
              </div>
            </ResizablePanel>
          </Resizable>
        </div>
        <RecordPanel title={step && KINDS[step.kind]} note={step ? label(step) : ''} onClose={() => setOpen(null)}>
          {step && <Details step={step} steps={orders.get(step.order)!.steps} onOpen={setOpen} />}
        </RecordPanel>
      </div>
    </>
  );
}

function Details({ step, steps, onOpen }: { step: Step; steps: readonly Step[]; onOpen: (id: Id) => void }) {
  return (
    <FieldGroup>
      <Badge>{step.start === undefined ? 'Not planned yet' : `${time(step.start)} to ${time(step.end!)}`}</Badge>
      {step.start !== undefined && (
        <Field label="Machine">
          <Select items={MACHINES.filter((m) => m.kind === step.kind).map((m) => ({ value: m.id, label: m.name }))} value={machineOf(step)?.id ?? null} onChange={(id) => id && give(step, id)} />
        </Field>
      )}
      <Field label="Minutes">
        <NumberInput min={15} max={960} step={15} value={step.minutes} onChange={(m) => m && setMinutes(step, m)} />
      </Field>
      <Stack gap={2}>
        <Text size="sm" tone="muted">Steps of this order</Text>
        {steps.map((s) => (
          <Stack key={s.id} direction="row" justify="between" gap={2}>
            <button type="button" className="work-open" aria-current={s.id === step.id ? 'step' : undefined} onClick={() => onOpen(s.id)}>{KINDS[s.kind]}</button>
            <Text size="sm" tone="muted">{s.start === undefined ? hours(s.minutes) : time(s.start)}</Text>
          </Stack>
        ))}
      </Stack>
    </FieldGroup>
  );
}
