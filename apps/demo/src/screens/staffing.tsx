/**
 * A company as a tree, its people as a table, and the work they are booked on as a timeline with a load for each
 * person. A press on a unit narrows the table and the timeline to it. Giving somebody another team moves them in all
 * three, and moving a booking to somebody else moves the load.
 */
import type { Id } from '@flowact/data';
import type { Graph as GraphEngine } from '@flowact/graph';
import { Graph, Grid, TimelineView, type GridColumn } from '@flowact/react';
import { Avatar, Badge, Breadcrumb, BreadcrumbItem, BreadcrumbList, Button, Empty, EmptyTitle, Heading, HoverCard, Resizable, ResizableHandle, ResizablePanel, SearchInput, Stack, Stat, StatLabel, StatValue, Switch, Text } from '@flowact/ui-react';
import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  calendar, columnsOf, everyone, FIELDS, homeOf, inLanesOf, isOver, lanesOf, layout, LOAD, loads, now, pathOf, people, queryOf, ROOT, SIZE, TEXT, title, TREE, undo, units, unitText, within, work, type Booking, type Person, type Unit,
} from './staffing-data.ts';

// The panel around it has its size a frame later.
const fit = (graph: GraphEngine<Unit> | null) => void (graph && requestAnimationFrame(() => graph.fit()));

export function Staffing() {
  const staff = useSyncExternalStore((changed) => people.subscribe(changed), () => people.version);
  const plans = useSyncExternalStore((changed) => work.subscribe(changed), () => work.version);
  const [unit, setUnit] = useState<string>(ROOT);
  const [search, setSearch] = useState('');
  const [overOnly, setOverOnly] = useState(false);

  // Read from the records of these versions of the stores.
  const { all, load } = useMemo(() => ({ all: everyone(), load: loads() }), [staff, plans]);
  const inUnit = all.filter((person) => within(person.unit, unit));

  const query = useMemo(() => queryOf(unit, search, overOnly, load), [unit, search, overOnly, load]);
  const shown = useMemo(() => all.filter(query.filter), [all, query]);
  const lanes = useMemo(() => lanesOf(shown), [shown]);
  const inLanes = useMemo(() => inLanesOf(shown), [shown]);
  const columns = useMemo(() => {
    const cells: Readonly<Record<string, NonNullable<GridColumn<Person>['cell']>>> = {
      name: (name, person) => (
        <HoverCard trigger={<button type="button" className="work-open"><Stack direction="row" gap={2} align="center"><Avatar name={String(name)} size="sm" />{String(name)}</Stack></button>}>
          <Stack direction="row" gap={3} align="center">
            <Avatar name={person.name} size="lg" />
            <Stack gap={1}><Heading as="h3" size={4}>{person.name}</Heading><Text size="sm" tone="muted">{homeOf(person)}</Text><Text size="sm">{`${person.office}, works ${person.share * 100}% of a week`}</Text></Stack>
          </Stack>
        </HoverCard>
      ),
      load: (share) => <Badge size="sm" {...(Number(share) > 1.001 ? { tone: 'danger' as const } : {})}>{`${Math.round(Number(share) * 100)}%`}</Badge>,
    };
    return columnsOf(load).map((column): GridColumn<Person> => ({ ...column, ...(cells[column.id] && { cell: cells[column.id]! }) }));
  }, [load]);

  /** A press, Space or Ctrl/Cmd+Enter on a unit. The unit shown stays picked, so the new id is the other one. */
  const show = (ids: readonly Id[]) => {
    const next = ids.find((id) => id !== unit);
    if (next !== undefined) setUnit(String(next));
  };

  return (
    <>
      <Stack direction="row" justify="between" align="center" gap={4} wrap>
        <Stack gap={1}>
          <Heading as="h1" size={1}>Staffing</Heading>
          <Breadcrumb aria-label="Units above">
            <BreadcrumbList>
              {pathOf(unit).map((one, i, path) => (
                <BreadcrumbItem key={one.id}>{i === path.length - 1 ? <span aria-current="page">{one.name}</span> : <button type="button" className="work-open" onClick={() => setUnit(one.id)}>{one.name}</button>}</BreadcrumbItem>
              ))}
            </BreadcrumbList>
          </Breadcrumb>
        </Stack>
        <Stack direction="row" gap={6} align="center" wrap className="work-stats">
          <Stat><StatLabel>People</StatLabel><StatValue id="staffing-people">{inUnit.length}</StatValue></Stat>
          <Stat><StatLabel>Full weeks</StatLabel><StatValue>{Math.round(inUnit.reduce((sum, person) => sum + person.share, 0) * 10) / 10}</StatValue></Stat>
          <Stat><StatLabel>Booked too much</StatLabel><StatValue id="staffing-over">{inUnit.filter((person) => isOver(person, load)).length}</StatValue></Stat>
        </Stack>
      </Stack>
      <Stack direction="row" gap={3} align="center" wrap>
        <SearchInput className="work-search" aria-label="Search people" placeholder="Search people" value={search} onChange={setSearch} />
        <Switch checked={overOnly} onChange={setOverOnly}>Booked too much only</Switch>
        <span className="work-space" />
        <Button disabled={!people.canUndo && !work.canUndo} onClick={undo}>Undo</Button>
      </Stack>
      <div className="screen-fill staffing-body">
        <Graph<Unit>
          selection={[unit]} onSelectionChange={({ ids }) => show(ids)} onOpen={({ id }) => show([id])}
          ref={fit} store={units} fields={TREE} nodeSize={SIZE} layout={layout} nodeText={unitText} locale="en-US" label="Units of the company"
          renderNode={(one) => {
            const of = all.filter((person) => within(person.unit, one.id));
            const busy = of.filter((person) => isOver(person, load)).length;
            return (
              <div className="staffing-unit">
                <span>{one.name}</span>
                <Text as="span" size="xs" tone="muted">{busy ? `${of.length}, ${busy} over` : `${of.length}`}</Text>
              </div>
            );
          }}
        />
        <Resizable orientation="vertical">
          <ResizablePanel defaultSize={50} minSize={25}>
            <div className="staffing-top">
              {shown.length
                ? <Grid<Person> source={people} columns={columns} query={query} rowHeight={34} zone="UTC" locale="en-US" label="People" />
                : <Empty><EmptyTitle>Nobody matches</EmptyTitle><Button onClick={() => { setSearch(''); setOverOnly(false); }}>Clear the filters</Button></Empty>}
            </div>
          </ResizablePanel>
          <ResizableHandle label="Height of the bookings" grip />
          <ResizablePanel defaultSize={50} minSize={25}>
            <TimelineView<Booking, Person> store={work} fields={FIELDS} title={title} lanes={lanes} load={LOAD} calendar={calendar} filter={inLanes} preset="month" date={now()} now={now} zone="UTC" locale="en-US" label="Bookings by person" messages={TEXT} />
          </ResizablePanel>
        </Resizable>
      </div>
    </>
  );
}
