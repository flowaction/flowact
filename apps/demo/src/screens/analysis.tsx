/**
 * Four weeks of deliveries: a chart by day, the causes, the hours of the week, a pivot, and the records under them. A
 * press on a bar, a slice or a cell narrows the table and the pivot, and an edited cell changes every chart.
 */
import { gridPivot } from '@flowact/grid';
import { Grid, Plot } from '@flowact/react';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Empty, EmptyTitle, Heading, SearchInput, Select, Skeleton, Stack, Stat, StatLabel, StatUnit, StatValue, Tag, ToggleGroup } from '@flowact/ui-react';
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  all, BY_CAUSE, BY_DAY, BY_HOUR, CARRIER_ITEMS, COLUMNS, COUNT_Y, DAY_X, DEPOT_ITEMS, HIGHLIGHT, HOUR_X, HOUR_Y, lastDays, PERIODS, pickHour, pickText, PIVOT, PIVOT_TEXT, queryOf, store, summary, TOOLTIP, viewOf,
  type CauseRow, type DayRow, type Delivery, type HourRow, type Pick,
} from './analysis-data.ts';

/** A chart in a card. */
function Panel({ id, title, note, loading, children }: { id: string; title: string; note: string; loading: boolean; children: ReactNode }) {
  return (
    <Card size="sm" id={id}>
      <CardHeader><CardTitle as="h2">{title}</CardTitle><CardDescription>{note}</CardDescription></CardHeader>
      <CardContent className="analysis-chart">
        {loading ? <Skeleton style={{ height: '100%' }} /> : children}
      </CardContent>
    </Card>
  );
}

export function Analysis() {
  const version = useSyncExternalStore((changed) => store.subscribe(changed), () => store.version);
  const [loading, setLoading] = useState(true);
  const [weeks, setWeeks] = useState('4');
  const [depot, setDepot] = useState<string | null>(null);
  const [carrier, setCarrier] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [pick, setPick] = useState<Pick | null>(null);
  // Stands in for a request, to show the page while it waits.
  useEffect(() => {
    const wait = setTimeout(() => setLoading(false), 600);
    return () => clearTimeout(wait);
  }, []);

  const days = useMemo(() => lastDays(Number(weeks)), [weeks]);
  const inView = useMemo(() => viewOf(days, depot, carrier), [days, depot, carrier]);
  const query = useMemo(() => queryOf(inView, pick, search), [inView, pick, search]);
  // Read from the records of this version of the store.
  const { count, inTime, delay, cost, byDay, byCause, byHour } = useMemo(() => summary(inView, days), [version, inView, days]);
  const rows = all().filter(query.filter).length;
  /** The same press again takes it back. */
  const toggle = (next: Pick) => setPick((old) => (old && pickText(old) === pickText(next) ? null : next));
  const clear = () => { setPick(null); setSearch(''); setDepot(null); setCarrier(null); };

  return (
    <>
      <Stack direction="row" justify="between" align="center" gap={4} wrap>
        <Heading as="h1" size={1}>Deliveries</Heading>
        <Stack direction="row" gap={6} align="center" wrap className="work-stats">
          <Stat><StatLabel>Deliveries</StatLabel><StatValue id="analysis-count">{count}</StatValue></Stat>
          <Stat><StatLabel>In time</StatLabel><StatValue id="analysis-time">{inTime}<StatUnit>%</StatUnit></StatValue></Stat>
          <Stat><StatLabel>Average delay</StatLabel><StatValue id="analysis-delay">{delay}<StatUnit>min</StatUnit></StatValue></Stat>
          <Stat><StatLabel>Cost each</StatLabel><StatValue id="analysis-cost">{cost}</StatValue></Stat>
        </Stack>
      </Stack>
      <Stack direction="row" gap={2} align="center" wrap>
        <ToggleGroup label="Period" items={PERIODS} value={[weeks]} onChange={([next]) => { if (next) { setWeeks(next); setPick(null); } }} variant="segmented" emptiable={false} />
        <Select aria-label="Depot" items={DEPOT_ITEMS} placeholder="Every depot" clearable value={depot} onChange={setDepot} />
        <Select aria-label="Carrier" items={CARRIER_ITEMS} placeholder="Every carrier" clearable value={carrier} onChange={setCarrier} />
        {pick && <Tag id="analysis-pick" label={pickText(pick)} removable onRemove={() => setPick(null)} />}
        <span className="work-space" />
        <Button disabled={!store.canUndo} onClick={() => void store.undo()}>Undo</Button>
        <Button disabled={!store.canRedo} onClick={() => void store.redo()}>Redo</Button>
      </Stack>
      <div className="analysis-charts" aria-busy={loading}>
        <Panel id="by-day" title="By day" note="Press a bar to see that day" loading={loading}>
          <Plot<DayRow> dataset={byDay} series={BY_DAY} x={DAY_X} y={COUNT_Y} highlight={HIGHLIGHT} onPress={({ index }) => toggle({ by: 'day', day: days[index]! })} tooltip={TOOLTIP} label="Deliveries by day" locale="en-US" />
        </Panel>
        <Panel id="by-cause" title="Why late" note="Press a part to see its deliveries" loading={loading}>
          {byCause.length ? <Plot<CauseRow> dataset={byCause} series={BY_CAUSE} highlight={HIGHLIGHT} onPress={({ index }) => byCause[index] && toggle({ by: 'cause', cause: byCause[index].cause })} tooltip={TOOLTIP} label="Late deliveries by cause" locale="en-US" /> : <Empty><EmptyTitle>Nothing was late</EmptyTitle></Empty>}
        </Panel>
        <Panel id="by-hour" title="When late" note="Share of late deliveries, by promised hour" loading={loading}>
          <Plot<HourRow> dataset={byHour} series={BY_HOUR} x={HOUR_X} y={HOUR_Y} highlight={HIGHLIGHT} onPress={({ index }) => toggle(pickHour(index))} tooltip={TOOLTIP} label="Share of late deliveries by weekday and hour" locale="en-US" />
        </Panel>
      </div>
      <div className="screen-fill analysis-under">
        <div className="analysis-table">
          <Stack direction="row" gap={3} align="center" wrap>
            <SearchInput className="work-search" aria-label="Search deliveries" placeholder="Search deliveries" value={search} onChange={setSearch} />
            <span id="analysis-rows">{`${rows} deliveries`}</span>
          </Stack>
          {rows
            ? <Grid<Delivery> source={store} columns={COLUMNS} query={query} rowHeight={30} zone="UTC" locale="en-US" label="Deliveries" />
            : <Empty><EmptyTitle>No delivery matches</EmptyTitle><Button onClick={clear}>Clear the filters</Button></Empty>}
        </div>
        {rows > 0 && (
          <div className="analysis-table">
            <Heading as="h2" size={4}>Average minutes late</Heading>
            <Grid<Delivery> source={store} columns={COLUMNS} query={query} pivot={PIVOT} pivotEngine={gridPivot} rowHeight={30} messages={PIVOT_TEXT} zone="UTC" locale="en-US" label="Average minutes late by carrier and depot" />
          </div>
        )}
      </div>
    </>
  );
}
