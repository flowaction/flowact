/** A trading desk: a watch list, the price of the picked share, what is held, and a ticket that buys. All prices are made up and move by themselves. */
import { bar, candlestick, line, plotAnimation, plotTooltip, plotZoom, sparkline, treemap } from '@flowact/chart';
import { createStore } from '@flowact/data';
import { Grid, Plot, type GridColumn } from '@flowact/react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Field, Heading, NumberInput, Stack, Stat, StatChange, StatLabel, StatValue, Text, toast, ToggleGroup } from '@flowact/ui-react';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';

interface Share { readonly id: string; readonly name: string; readonly field: string; readonly held: number; readonly paid: number; readonly price: number; readonly before: number; readonly past: readonly number[] }
interface Day { readonly day: string; readonly open: number; readonly high: number; readonly low: number; readonly close: number; readonly traded: number; readonly mean: number | null }

const round = (n: number) => Math.round(n * 100) / 100;
const wave = (seed: number, i: number) => Math.sin(i / 6 + seed) * 5 + Math.sin(i / 2.3 + seed * 2) * 2 + Math.cos(i * 1.9 + seed) * 1.4;
const LIST: readonly (readonly [string, string, string, number, number, number])[] = [
  ['NRTH', 'Northwind Power', 'Energy', 120, 61, 72], ['LUMA', 'Luma Optics', 'Technology', 80, 134, 151], ['TIDE', 'Tidewater Rail', 'Transport', 200, 44, 39],
  ['OAKS', 'Oak and Sons', 'Goods', 150, 28, 31], ['HELI', 'Helio Clinics', 'Health', 60, 97, 118], ['PIXL', 'Pixel Foundry', 'Technology', 40, 210, 188], ['BREW', 'Brewers Union', 'Goods', 310, 17, 19],
];
const daysOf = (share: Pick<Share, 'id' | 'paid' | 'price'>, count: number): Day[] => {
  const seed = LIST.findIndex(([id]) => id === share.id);
  const at = (i: number) => round(share.paid + ((share.price - share.paid) * i) / count + (wave(seed, i) * share.price) / 110);
  const days = Array.from({ length: count }, (_, i) => {
    const [open, close] = [at(i), i === count - 1 ? share.price : at(i + 1)];
    return { day: new Date(Date.UTC(2027, 1, 12) - (count - 1 - i) * 86_400_000).toISOString().slice(5, 10), open, close, high: round(Math.max(open, close) * (1.006 + (i % 4) / 300)), low: round(Math.min(open, close) * (0.994 - (i % 3) / 300)), traded: 400 + ((i * 733 + seed * 91) % 1700) };
  });
  return days.map((day, i) => ({ ...day, mean: i < 6 ? null : round(days.slice(i - 6, i + 1).reduce((sum, one) => sum + one.close, 0) / 7) }));
};

const desk = createStore<Share>({ getId: (one) => one.id, records: LIST.map(([id, name, field, held, paid, price]) => {
  const days = daysOf({ id, paid, price }, 60).map((day) => day.close);
  return { id, name, field, held, paid, price, before: days.at(-2)!, past: days.slice(-24) };
}) });

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const percent = (now: number, then: number) => `${now >= then ? '+' : ''}${(((now - then) / then) * 100).toFixed(1)}%`;
const SPANS = [{ value: '20', label: '1M' }, { value: '60', label: '3M' }, { value: '120', label: '6M' }];
const PLAY = { animation: plotAnimation(), tooltip: plotTooltip({ trigger: 'axis' }), zoom: plotZoom() };
const SERIES = [
  bar<Day>({ value: 'traded', label: 'Traded', y: 'traded' }),
  candlestick<Day>({ start: 'open', max: 'high', min: 'low', end: 'close', label: 'Price', messages: { start: 'Open', max: 'High', min: 'Low', end: 'Close' } }),
  line<Day>({ value: 'mean', label: 'Seven-day mean', curve: 'monotoneX', marks: false, color: 'var(--fs-chart-2)' }),
];
const X = [{ field: 'day' as const, zoom: { slider: false } }];
interface Box { readonly id: string; readonly in?: string; readonly worth?: number }
const MAP = [treemap<Box>({ node: 'id', parent: 'in', value: 'worth', label: 'Worth', padding: [3, 1] })];
const MAP_PLAY = { animation: plotAnimation(), tooltip: plotTooltip() };
const COLUMNS: GridColumn<Share>[] = [
  { id: 'id', header: 'Share', width: 90, value: (one) => one.id },
  { id: 'name', header: 'Company', width: 160, value: (one) => one.name },
  { id: 'held', header: 'Held', type: 'number', width: 80, align: 'end', value: (one) => one.held },
  { id: 'price', header: 'Price', type: 'number', width: 100, align: 'end', value: (one) => one.price, format: (price) => money.format(Number(price)) },
  { id: 'worth', header: 'Worth', type: 'number', width: 120, align: 'end', value: (one) => one.held * one.price, format: (worth) => money.format(Number(worth)) },
  { id: 'gain', header: 'Gain', type: 'number', width: 100, align: 'end', value: (one) => one.held * (one.price - one.paid), cell: (gain, one) => <Badge size="sm" tone={Number(gain) < 0 ? 'danger' : 'success'}>{percent(one.price, one.paid)}</Badge> },
];

export function Market() {
  const version = useSyncExternalStore((changed) => desk.subscribe(changed), () => desk.version);
  const shares = useMemo(() => desk.ids().map((id) => desk.get(id)!), [version]);
  const [picked, setPicked] = useState('LUMA');
  const [span, setSpan] = useState('60');
  const [count, setCount] = useState<number | null>(10);
  // A quiet market: one step every two seconds, and none while the page is out of sight.
  useEffect(() => {
    let step = 0;
    const tick = setInterval(() => {
      if (document.hidden) return;
      step++;
      desk.transact((draft) => desk.ids().forEach((id, seed) => draft.update(id, (one) => {
        const price = round(one.price * (1 + wave(seed, step) / 1800));
        return { ...one, price, past: [...one.past.slice(1), price] };
      })), { origin: 'load' });
    }, 2000);
    return () => clearInterval(tick);
  }, []);
  const share = shares.find((one) => one.id === picked)!;
  const days = useMemo(() => daysOf(share, Number(span)), [share, span]);
  const low = Math.min(...days.map((day) => day.low));
  const high = Math.max(...days.map((day) => day.high));
  const y = useMemo(() => [{ min: Math.floor(low - (high - low) * 0.3), max: Math.ceil(high) }, { id: 'traded', position: 'none' as const, max: 9000 }], [Math.floor(low), Math.ceil(high)]);
  const boxes = useMemo<Box[]>(() => [...new Set(LIST.map(([, , field]) => field))].map((id): Box => ({ id })).concat(shares.map((one) => ({ id: one.id, in: one.field, worth: Math.round(one.held * one.price) }))), [shares]);
  const worth = shares.reduce((sum, one) => sum + one.held * one.price, 0);
  const paid = shares.reduce((sum, one) => sum + one.held * one.paid, 0);
  const today = shares.reduce((sum, one) => sum + one.held * (one.price - one.before), 0);
  const buy = () => {
    desk.transact((draft) => draft.update(picked, (one) => ({ ...one, held: one.held + count!, paid: round((one.held * one.paid + count! * one.price) / (one.held + count!)) })));
    toast.success(`Bought ${count} ${picked} at ${money.format(share.price)}`);
  };
  return (
    <>
      <Stack direction="row" justify="between" align="center" gap={4} wrap>
        <Heading as="h1" size={1}>Market</Heading>
        <Stack direction="row" gap={6} wrap className="work-stats">
          <Stat><StatLabel>All you hold</StatLabel><StatValue>{money.format(worth)}</StatValue></Stat>
          <Stat><StatLabel>Since you bought</StatLabel><StatValue>{percent(worth, paid)}</StatValue></Stat>
          <Stat><StatLabel>Today</StatLabel><StatValue>{money.format(today)}</StatValue></Stat>
        </Stack>
      </Stack>
      <div className="screen-fill market">
        <ul className="market-list" aria-label="Watch list">
          {shares.map((one) => (
            <li key={one.id}>
              <button type="button" aria-pressed={one.id === picked} onClick={() => setPicked(one.id)}>
                <span><strong>{one.id}</strong><Text as="span" size="xs" tone="muted">{one.name}</Text></span>
                <Line past={one.past} />
                <span className="market-price"><strong>{one.price.toFixed(2)}</strong><Text as="span" size="xs" className={one.price < one.before ? 'is-down' : 'is-up'}>{percent(one.price, one.before)}</Text></span>
              </button>
            </li>
          ))}
        </ul>
        <div className="market-main">
          <Stack direction="row" justify="between" align="center" gap={3} wrap>
            <Stat><StatLabel>{share.name}</StatLabel><StatValue>{money.format(share.price)}</StatValue><StatChange direction={share.price < share.before ? 'down' : 'up'} tone={share.price < share.before ? 'danger' : 'success'}>{percent(share.price, share.before).slice(1)}</StatChange></Stat>
            <ToggleGroup label="Time" items={SPANS} value={[span]} onChange={([next]) => next && setSpan(next)} variant="segmented" emptiable={false} size="sm" />
          </Stack>
          <Plot<Day> className="market-chart" dataset={days} label={`Price of ${share.name}`} x={X} y={y} series={SERIES} {...PLAY} />
          <Grid<Share> source={desk} columns={COLUMNS} rowHeight={32} locale="en-US" label="What you hold" />
        </div>
        <div className="market-side">
          <Card size="sm">
            <CardHeader><CardTitle as="h2">Buy {share.id}</CardTitle></CardHeader>
            <CardContent>
              <Stack gap={3}>
                <Field label="How many"><NumberInput value={count} min={1} onChange={setCount} /></Field>
                <Stack direction="row" justify="between"><Text tone="muted">You pay</Text><strong>{money.format((count ?? 0) * share.price)}</strong></Stack>
                <Button variant="primary" disabled={!count} onPress={buy}>Buy</Button>
              </Stack>
            </CardContent>
          </Card>
          <Heading as="h2" size={4}>Where your money is</Heading>
          <Plot<Box> className="market-map" dataset={boxes} label="Worth by field" series={MAP} legend={false} {...MAP_PLAY} />
        </div>
      </div>
    </>
  );
}

function Line({ past }: { past: readonly number[] }) {
  return <span ref={(cell) => void (cell && (cell.replaceChildren(), sparkline(cell, past, { width: 72, height: 26 })))} />;
}
