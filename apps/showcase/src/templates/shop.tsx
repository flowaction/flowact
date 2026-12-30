/** The front desk of an online shop: the week in numbers, where sales come from, what sells, and the orders behind them. */
import { funnel, line, pie, plotAnimation, plotHighlight, plotLegend, plotTooltip } from '@flowact/chart';
import { createStore } from '@flowact/data';
import { Grid, Plot, type GridColumn } from '@flowact/react';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, DatePicker, Heading, Progress, SearchInput, Sidebar, Stack, Stat, StatChange, StatDescription, StatLabel, StatValue, toast, type DateRange } from '@flowact/ui-react';
import { useMemo, useState } from 'react';

interface Order { readonly id: string; readonly who: string; readonly thing: string; readonly from: string; readonly state: 'Paid' | 'Packed' | 'Sent' | 'Returned'; readonly sum: number; readonly day: number }
const START = Date.UTC(2027, 1, 1);
const DAY = 86_400_000;
const THINGS = [['Linen shirt', 59], ['Rain jacket', 129], ['Wool socks', 14], ['Canvas bag', 39], ['Straw hat', 32], ['Work boots', 164]] as const;
const FROM = ['Search', 'Letters', 'Friends', 'Direct'];
const NAMES = ['Ines Moreau', 'Tomas Berg', 'Priya Nair', 'Leo Fischer', 'Amara Diallo', 'Jonas Weber', 'Mei Tanaka', 'Oscar Lind'];
const STATES = ['Paid', 'Packed', 'Sent', 'Sent', 'Sent', 'Returned'] as const;
const ORDERS: readonly Order[] = Array.from({ length: 640 }, (_, i) => {
  const [thing, price] = THINGS[(i * 7 + (i % 5)) % THINGS.length]!;
  return { id: `A-${2041 + i}`, who: NAMES[(i * 5) % NAMES.length]!, thing, from: FROM[[0, 0, 0, 1, 1, 2, 3, 0, 2, 1][(i * 7 + (i % 3)) % 10]!]!, state: i > 560 ? STATES[i % 3]! : STATES[(i * 11) % 6]!, sum: price * (1 + (i % 3)), day: Math.min(27, Math.floor((i / 640) * 24 + ((i * 13) % 5))) };
});
const book = createStore<Order>({ getId: (one) => one.id, records: ORDERS });
const TONE = { Paid: 'info', Packed: 'warning', Sent: 'success', Returned: 'danger' } as const;
const euros = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const dayText = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const iso = (day: number) => new Date(START + day * DAY).toISOString().slice(0, 10);

interface Sales { readonly day: string; readonly now: number; readonly then: number }
const SERIES = [line<Sales>({ value: 'then', label: 'Four weeks before', area: true, curve: 'monotoneX', marks: false, color: 'var(--fs-muted-fg)' }), line<Sales>({ value: 'now', label: 'These days', curve: 'monotoneX', marks: false, color: 'var(--fs-chart-1)' })];
const FROM_SERIES = [pie<{ from: string; sum: number }>({ category: 'from', value: 'sum', innerRadius: '60%', padAngle: 2, cornerRadius: 3, label: 'Sales' })];
const STEPS = [funnel<{ step: string; people: number }>({ category: 'step', value: 'people', label: 'People', gap: 3, cornerRadius: 3, orientation: 'horizontal' })];
const LEGEND = plotLegend({ position: 'end', direction: 'column' });
const X = [{ field: 'day' as const }];
const Y = [{ format: (sum: unknown) => euros.format(Number(sum)), size: 60 }];
const PLAY = { animation: plotAnimation(), tooltip: plotTooltip({ trigger: 'axis' }) };
const PART = { animation: plotAnimation(), tooltip: plotTooltip(), highlight: plotHighlight({ fade: 'global' }) };
const COLUMNS: GridColumn<Order>[] = [
  { id: 'id', header: 'Order', width: 90, value: (one) => one.id },
  { id: 'day', header: 'Day', width: 72, value: (one) => one.day, format: (day) => dayText.format(START + Number(day) * DAY) },
  { id: 'who', header: 'Customer', width: 128, value: (one) => one.who },
  { id: 'thing', header: 'What', width: 110, value: (one) => one.thing },
  { id: 'state', header: 'State', width: 104, value: (one) => one.state, cell: (state) => <Badge size="sm" tone={TONE[state as Order['state']]}>{String(state)}</Badge> },
  { id: 'sum', header: 'Sum', type: 'number', width: 84, align: 'end', value: (one) => one.sum, format: (sum) => euros.format(Number(sum)) },
];
// 24 px line icons, as path data.
const ICON = { home: 'M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6', orders: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', things: 'M4 8l8-5 8 5v8l-8 5-8-5zM4 8l8 5 8-5M12 13v8' };
const PAGES = [
  { value: 'today', label: 'Overview', href: '#today', icon: ICON.home }, { value: 'orders', label: 'Orders', href: '#orders', icon: ICON.orders, badge: 27 }, { value: 'things', label: 'Products', href: '#things', icon: ICON.things },
];

export function Shop() {
  const [days, setDays] = useState<DateRange | null>({ start: iso(0), end: iso(27) });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState('today');
  const [from, to] = [days?.start ? Math.round((Date.parse(days.start) - START) / DAY) : 0, days?.end ? Math.round((Date.parse(days.end) - START) / DAY) : 27];
  const inDays = useMemo(() => ORDERS.filter((one) => one.day >= from && one.day <= to), [from, to]);
  const sales = useMemo(() => Array.from({ length: Math.max(1, to - from + 1) }, (_, i) => {
    const now = inDays.filter((one) => one.day === from + i).reduce((sum, one) => sum + one.sum, 0);
    return { day: dayText.format(START + (from + i) * DAY), now, then: Math.round(now * (0.66 + (((from + i) * 7) % 5) / 14)) };
  }), [inDays, from, to]);
  const sources = useMemo(() => FROM.map((source) => ({ from: source, sum: inDays.filter((one) => one.from === source).reduce((sum, one) => sum + one.sum, 0) })), [inDays]);
  const steps = useMemo(() => [['Visited', 31], ['Looked', 14], ['Basket', 3.4], ['Paid', 1]].map(([step, share]) => ({ step: String(step), people: Math.round(inDays.length * Number(share)) })), [inDays]);
  const best = THINGS.map(([thing]) => ({ thing, sum: inDays.filter((one) => one.thing === thing).reduce((sum, one) => sum + one.sum, 0) })).sort((a, b) => b.sum - a.sum).slice(0, 5);
  const query = useMemo(() => ({ filter: (one: Order) => one.day >= from && one.day <= to && `${one.id} ${one.who} ${one.thing}`.toLowerCase().includes(search.trim().toLowerCase()) }), [from, to, search]);
  const total = inDays.reduce((sum, one) => sum + one.sum, 0);
  const back = inDays.filter((one) => one.state === 'Returned').length;
  return (
    <Sidebar label="Shop" items={PAGES} value={page} onNavigate={(next, event) => (event.preventDefault(), setPage(next))}>
      <div className="shop">
        <Stack direction="row" justify="between" align="center" gap={4} wrap>
          <Heading as="h1" size={1}>Good morning, Ines</Heading>
          <Stack direction="row" gap={2}>
            <DatePicker range={true} aria-label="Days" value={days} min={iso(0)} max={iso(27)} onChange={(next: DateRange | null) => setDays(next)} />
            <Button onPress={() => void toast.success('The report is on its way to you')}>Send report</Button>
          </Stack>
        </Stack>
        <div className="shop-stats">
          <Stat><StatLabel>Sales</StatLabel><StatValue>{euros.format(total)}</StatValue><StatChange direction="up" tone="success">18%</StatChange><StatDescription>than before</StatDescription></Stat>
          <Stat><StatLabel>Orders</StatLabel><StatValue>{inDays.length}</StatValue><StatChange direction="up" tone="success">11%</StatChange><StatDescription>than before</StatDescription></Stat>
          <Stat><StatLabel>One order</StatLabel><StatValue>{euros.format(total / Math.max(1, inDays.length))}</StatValue><StatChange direction="up" tone="success">6%</StatChange><StatDescription>than before</StatDescription></Stat>
          <Stat><StatLabel>Sent back</StatLabel><StatValue>{`${Math.round((back / Math.max(1, inDays.length)) * 100)}%`}</StatValue><StatChange direction="down" tone="success">2%</StatChange><StatDescription>than before</StatDescription></Stat>
        </div>
        <div className="shop-charts">
          {page === 'today' && <><Card size="sm" className="is-wide">
            <CardHeader><CardTitle as="h2">Sales by day</CardTitle><CardDescription>Against the four weeks before</CardDescription></CardHeader>
            <CardContent><Plot<Sales> dataset={sales} label="Sales by day" x={X} y={Y} series={SERIES} {...PLAY} /></CardContent>
          </Card>
          <Card size="sm">
            <CardHeader><CardTitle as="h2">Where buyers come from</CardTitle></CardHeader>
            <CardContent><Plot dataset={sources} label="Sales by source" series={FROM_SERIES} legend={LEGEND} {...PART} /></CardContent>
          </Card></>}
          {page !== 'things' && <Card size="sm" className={page === 'orders' ? 'is-all' : 'is-wide'}>
            <CardHeader><CardTitle as="h2">Orders</CardTitle></CardHeader>
            <CardContent className="shop-orders">
              <SearchInput aria-label="Search orders" placeholder="Search orders" value={search} onChange={setSearch} />
              <div className="shop-grid"><Grid<Order> source={book} columns={COLUMNS} query={query} rowHeight={34} locale="en-US" label="Orders" /></div>
            </CardContent>
          </Card>}
          {page !== 'orders' && <Stack gap={4} className={page === 'things' ? 'is-all' : ''}>
            <Card size="sm">
              <CardHeader><CardTitle as="h2">Best sellers</CardTitle></CardHeader>
              <CardContent><Stack gap={3}>{best.map(({ thing, sum }) => <Progress key={thing} label={`${thing}, ${euros.format(sum)}`} value={Math.round((sum / Math.max(1, best[0]!.sum)) * 100)} />)}</Stack></CardContent>
            </Card>
            <Card size="sm">
              <CardHeader><CardTitle as="h2">From a visit to an order</CardTitle></CardHeader>
              <CardContent className="shop-steps"><Plot dataset={steps} label="People at each step" series={STEPS} {...PART} /></CardContent>
            </Card>
          </Stack>}
        </div>
      </div>
    </Sidebar>
  );
}
