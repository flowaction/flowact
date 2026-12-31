/** Filters that say how many records stand behind each choice, and what is on right now. */
import { Badge, Button, CheckboxGroup, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemTitle, Popover, Stack, Tag, Text } from '@flowact/ui-react';
import { useState } from 'react';
import { dayText, euros, ORDERS, TONE, type Order } from './orders.ts';

const FACETS = [{ key: 'state', label: 'State', values: ['Open', 'Packed', 'Sent', 'Late'] }, { key: 'region', label: 'Region', values: ['North', 'South', 'East'] }] as const;
type Key = (typeof FACETS)[number]['key'];

export default function FacetedFilters() {
  const [on, setOn] = useState<Readonly<Record<Key, readonly string[]>>>({ state: ['Open', 'Late'], region: [] });
  const passes = (one: Order, but?: Key) => FACETS.every(({ key }) => key === but || !on[key].length || on[key].includes(one[key]));
  const found = ORDERS.filter((one) => passes(one));
  const chosen = FACETS.flatMap(({ key }) => on[key].map((value) => ({ key, value })));
  return (
    <Stack gap={3}>
      <Stack direction="row" gap={2} align="center" wrap>
        {FACETS.map(({ key, label, values }) => (
          <Popover key={key} title={label} trigger={<Button>{label}{on[key].length > 0 && <Badge size="sm">{on[key].length}</Badge>}</Button>}>
            <CheckboxGroup label={label} items={values.map((value) => ({ value, label: value, description: `${ORDERS.filter((one) => one[key] === value && passes(one, key)).length} orders` }))} value={on[key]} onChange={(next) => setOn({ ...on, [key]: next })} />
          </Popover>
        ))}
        {chosen.map(({ key, value }) => <Tag key={value} label={value} removable onRemove={() => setOn({ ...on, [key]: on[key].filter((one) => one !== value) })} />)}
        {chosen.length > 0 && <Button variant="ghost" onPress={() => setOn({ state: [], region: [] })}>Clear all</Button>}
      </Stack>
      <Text tone="muted" size="sm" role="status">{found.length} of {ORDERS.length} orders</Text>
      <ItemList divided>
        {found.slice(0, 5).map((one) => <li key={one.id}><Item size="sm"><ItemContent><ItemTitle>{one.customer}</ItemTitle><ItemDescription>{one.id}, {one.region}, {dayText(one.day)}</ItemDescription></ItemContent><ItemActions><Badge size="sm" tone={TONE[one.state]}>{one.state}</Badge><Text>{euros(one.sum)}</Text></ItemActions></Item></li>)}
      </ItemList>
    </Stack>
  );
}
