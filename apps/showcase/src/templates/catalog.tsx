/** A catalog: filters on the side, goods in even rows, and a basket that counts. */
import { Button, Card, CardContent, CheckboxGroup, Empty, EmptyActions, EmptyDescription, EmptyTitle, Field, Heading, Indicator, Rating, SearchInput, Select, Slider, Stack, Switch, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';
import { Drawing, euro, GOODS, KINDS } from './goods.tsx';

const ORDER = [{ value: 'name', label: 'By name' }, { value: 'low', label: 'Low price first' }, { value: 'high', label: 'High price first' }];
const ALL: readonly string[] = KINDS;

export function Catalog() {
  const [kinds, setKinds] = useState(ALL);
  const [most, setMost] = useState(800);
  const [good, setGood] = useState(false);
  const [word, setWord] = useState('');
  const [order, setOrder] = useState<string | null>('name');
  const [basket, setBasket] = useState(0);
  const shown = GOODS.filter((one) => kinds.includes(one.kind) && one.price <= most && (!good || one.stars === 5) && one.name.toLowerCase().includes(word.trim().toLowerCase()))
    .sort((a, b) => (order === 'low' ? a.price - b.price : order === 'high' ? b.price - a.price : a.name.localeCompare(b.name)));
  const clear = () => (setKinds(ALL), setMost(800), setGood(false), setWord(''));
  return (
    <div className="room catalog">
      <header>
        <Heading as="h1" size={1}>Furniture</Heading>
        <SearchInput aria-label="Search the goods" placeholder="Search" value={word} onChange={setWord} />
        <Indicator count={basket} label={`${basket} in the basket`}><Button onPress={() => void toast(basket ? `${basket} in the basket` : 'The basket is empty')}>Basket</Button></Indicator>
      </header>
      <aside aria-label="Filters">
        <CheckboxGroup label="Kind" items={KINDS.map((kind) => ({ value: kind, label: kind }))} value={kinds} onChange={setKinds} />
        <Field label="Highest price"><Slider min={50} max={800} step={10} value={most} onChange={setMost} valueLabel="text" format={euro} /></Field>
        <Switch label="Five stars only" checked={good} onChange={setGood} />
        <Button size="sm" onPress={clear}>Clear filters</Button>
      </aside>
      <section aria-label="Goods">
        <Stack direction="row" justify="between" align="center" gap={3}><Text tone="muted" role="status">{shown.length} of {GOODS.length} things</Text><Select aria-label="Order" size="sm" items={ORDER} value={order} onChange={setOrder} /></Stack>
        {shown.length ? (
          <ul className="goods">
            {shown.map((one) => (
              <li key={one.id}>
                <Card><CardContent>
                  <Drawing good={one} />
                  <Stack direction="row" justify="between" gap={2}><Text weight="bold">{one.name}</Text><Text>{euro(one.price)}</Text></Stack>
                  <Rating aria-label={`Stars of ${one.name}`} value={one.stars} readOnly size="sm" />
                  <Button onPress={() => (setBasket(basket + 1), toast.success(`${one.name} is in the basket`))}>Add to basket</Button>
                </CardContent></Card>
              </li>
            ))}
          </ul>
        ) : <Empty><EmptyTitle>Nothing fits these filters</EmptyTitle><EmptyDescription>Allow a higher price, or another kind.</EmptyDescription><EmptyActions><Button variant="primary" onPress={clear}>Clear filters</Button></EmptyActions></Empty>}
      </section>
    </div>
  );
}
