'use client';
/** Makes as many rows as asked and says how long this machine took for each step. */
import { createStore, type RowQuery } from '@flowact/data';
import { Grid, type GridColumn } from '@flowact/react';
import { Button, Stat, StatLabel, StatUnit, StatValue, ToggleGroup } from '@flowact/ui-react';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

interface Order { readonly id: string; readonly buyer: string; readonly city: string; readonly thing: string; readonly count: number; readonly sum: number }

const FIRST = ['Ada', 'Ben', 'Chloe', 'Dario', 'Elif', 'Femi', 'Greta', 'Hugo', 'Ines', 'Jonas', 'Kaya', 'Lior', 'Maren'];
const LAST = ['Moreau', 'Weber', 'Okafor', 'Silva', 'Novak', 'Lindqvist', 'Haddad', 'Rossi', 'Tanaka', 'Byrne', 'Kowalski'];
const CITIES = ['Lisbon', 'Hamburg', 'Lyon', 'Porto', 'Turin', 'Ghent', 'Malmo', 'Cork'];
const THINGS = ['Linen shirt', 'Wool socks', 'Rain jacket', 'Canvas bag', 'Work boots'];
const SIZES = [10_000, 100_000, 1_000_000];
const whole = new Intl.NumberFormat('en-US');
const euros = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'EUR' });

const make = (size: number) => createStore<Order>({
  getId: (order) => order.id,
  records: Array.from({ length: size }, (_, i) => {
    // Spreads the values without a random number, so each visit sees the same rows.
    const half = Math.imul(i + 1, 2_654_435_761);
    const mix = Math.imul(half ^ (half >>> 15), 2_246_822_519) >>> 0;
    const count = 1 + (mix % 9);
    return { id: `A-${i + 1}`, buyer: `${FIRST[mix % 13]} ${LAST[(mix >>> 4) % 11]}`, city: CITIES[(mix >>> 8) % 8]!, thing: THINGS[(mix >>> 12) % 5]!, count, sum: count * (12 + ((mix >>> 16) % 180)) };
  }),
});

const columns: GridColumn<Order>[] = [
  { id: 'id', header: 'Order', width: 170, value: (one) => one.id },
  { id: 'buyer', header: 'Buyer', width: 270, value: (one) => one.buyer },
  { id: 'city', header: 'City', width: 180, value: (one) => one.city },
  { id: 'thing', header: 'What', width: 210, value: (one) => one.thing },
  { id: 'count', header: 'Pieces', type: 'number', align: 'end', width: 150, value: (one) => one.count },
  { id: 'sum', header: 'Sum', type: 'number', align: 'end', width: 190, value: (one) => one.sum, format: (sum) => euros.format(Number(sum)) },
];
const VIEWS = {
  made: { label: 'As made', query: {} },
  sorted: { label: 'Largest first', query: { sort: [{ value: (one) => one.sum, dir: 'desc' }] } },
  grouped: { label: 'By city', query: { groupBy: [{ value: (one) => one.city }] } },
  few: { label: 'Boots only', query: { filter: (one) => one.thing === 'Work boots' } },
} satisfies Record<string, { label: string; query: RowQuery<Order> }>;
type View = keyof typeof VIEWS;
const viewItems = Object.entries(VIEWS).map(([value, { label }]) => ({ value, label }));

/** What a step took, with the layout it caused. Painting comes after and is not in it. */
const time = (stage: HTMLElement | null, step: () => void): number => {
  const from = performance.now();
  flushSync(step);
  stage?.getBoundingClientRect();
  return performance.now() - from;
};

export function Scale() {
  const stage = useRef<HTMLDivElement>(null);
  const [store, setStore] = useState<ReturnType<typeof make>>();
  const [size, setSize] = useState(0);
  const [view, setView] = useState<View>('made');
  const [took, setTook] = useState<{ step: string; ms: number }[]>([]);
  const [busy, setBusy] = useState<string>();
  const stop = useRef(new AbortController());
  useEffect(() => {
    stop.current = new AbortController();
    return () => stop.current.abort();
  }, []);

  /** Lets the page say what it does before a step holds the tab. */
  const run = (text: string, step: () => void) => {
    setBusy(text);
    requestAnimationFrame(() => setTimeout(() => {
      if (stop.current.signal.aborted) return;
      step();
      setBusy(undefined);
    }));
  };
  const fill = (next: number) => run(`Making ${whole.format(next)} rows`, () => {
    flushSync(() => setStore(undefined)); // the old rows go first, so a small machine never holds both
    const from = performance.now();
    const made = make(next);
    const making = performance.now() - from;
    const drawing = time(stage.current, () => (setStore(made), setSize(next), setView('made')));
    setTook([{ step: 'Making the rows', ms: making }, { step: 'First drawing', ms: drawing }]);
  });
  const show = (next: View) => run(VIEWS[next].label, () => {
    const ms = time(stage.current, () => setView(next));
    setTook((all) => [...all.filter((one) => one.step !== VIEWS[next].label), { step: VIEWS[next].label, ms }]);
  });
  const scroll = () => {
    const box = stage.current?.querySelector<HTMLElement>('.fs-grid');
    if (!box) return;
    setBusy('Scrolling from the first row to the last');
    const from = performance.now();
    let last = from;
    let longest = 0;
    const frame = (now: number) => {
      if (stop.current.signal.aborted) return;
      longest = Math.max(longest, now - last);
      last = now;
      const part = Math.min(1, (now - from) / 3000);
      box.scrollTop = part * (box.scrollHeight - box.clientHeight);
      if (part < 1) return void requestAnimationFrame(frame);
      setTook((all) => [...all.filter((one) => one.step !== 'Longest frame of the scroll'), { step: 'Longest frame of the scroll', ms: longest }]);
      setBusy(undefined);
    };
    requestAnimationFrame(frame);
  };

  return (
    <div className="scale">
      <p className="opener-try">{SIZES.map((one) => <Button key={one} variant={size === one ? 'primary' : 'outline'} disabled={!!busy} onPress={() => fill(one)}>{whole.format(one)} rows</Button>)}</p>
      <p className="scale-said" role="status">{busy ? `${busy}…` : store ? `${whole.format(size)} rows are in the grid. Sort it by any heading, too.` : 'Nothing is made until you choose. A million rows want a computer, not a phone.'}</p>
      {store && (
        <section className="screens-run" aria-label="The rows">
          <div className="stage-bar">
            <ToggleGroup label="Order of the rows" variant="segmented" emptiable={false} value={[view]} items={viewItems} disabled={!!busy} onChange={([next]) => next && show(next as View)} />
            <Button size="sm" disabled={!!busy} onPress={scroll}>Scroll to the end</Button>
          </div>
          <div className="opener-view" ref={stage}><Grid<Order> key={size} source={store} columns={columns} query={VIEWS[view].query} rowHeight={32} locale="en-US" label="Orders" /></div>
        </section>
      )}
      {took.length > 0 && <div className="scale-took">{took.map(({ step, ms }) => <Stat key={step}><StatLabel>{step}</StatLabel><StatValue>{ms < 10 ? ms.toFixed(1) : whole.format(Math.round(ms))}<StatUnit>ms</StatUnit></StatValue></Stat>)}</div>}
    </div>
  );
}
