/** Put together a page of numbers: add a card, change its width, move it, or take it out. */
import { Button, Card, CardContent, Column, Columns, DropdownMenu, Stack, Stat, StatLabel, StatValue, Text } from '@flowact/ui-react';
import { useState } from 'react';

const CARDS = { sales: ['Sales', '€11,352'], orders: ['Orders', '24'], late: ['Late', '5'], hours: ['Hours', '182'], people: ['People', '18'] } as const;
type Id = keyof typeof CARDS;
interface Place { readonly id: Id; readonly wide: boolean }
const FIRST: readonly Place[] = [{ id: 'sales', wide: true }, { id: 'orders', wide: false }, { id: 'late', wide: false }, { id: 'hours', wide: true }];

export default function DashboardEditor() {
  const [places, setPlaces] = useState(FIRST);
  const [edit, setEdit] = useState(true);
  const rest = (Object.keys(CARDS) as Id[]).filter((id) => !places.some((one) => one.id === id));
  const move = (i: number, by: number) => { const next = [...places]; [next[i], next[i + by]] = [next[i + by]!, next[i]!]; setPlaces(next); };
  return (
    <Stack gap={4}>
      <Stack direction="row" gap={2} align="center" justify="end" wrap><Text role="status" size="sm" tone="muted" style={{ marginInlineEnd: 'auto' }}>{places.length} cards</Text>{edit && <DropdownMenu align="end" items={rest.map((id) => ({ value: id, label: CARDS[id][0] }))} onSelect={(id) => setPlaces([...places, { id: id as Id, wide: false }])} trigger={<Button size="sm" disabled={!rest.length}>Add a card</Button>} />}<Button size="sm" variant={edit ? 'primary' : 'outline'} onPress={() => setEdit(!edit)}>{edit ? 'Done' : 'Change the page'}</Button></Stack>
      <Columns columns={{ base: 1, sm: 2, lg: 4 }} gap={3}>{places.map(({ id, wide }, i) => {
        const [name, value] = CARDS[id];
        return (
          <Column key={id} span={{ base: 1, sm: wide ? 2 : 1 }}><Card style={{ blockSize: '100%', ...(edit && { borderStyle: 'dashed' }) }}><CardContent><Stack gap={3}>
            <Stat><StatLabel>{name}</StatLabel><StatValue>{value}</StatValue></Stat>
            {edit && <Stack direction="row" gap={1} wrap><Button size="xs" disabled={!i} aria-label={`Back: ${name}`} onPress={() => move(i, -1)}>Back</Button><Button size="xs" disabled={i === places.length - 1} aria-label={`On: ${name}`} onPress={() => move(i, 1)}>On</Button><Button size="xs" aria-label={`${wide ? 'Narrow' : 'Wide'}: ${name}`} onPress={() => setPlaces(places.map((one) => (one.id === id ? { id, wide: !wide } : one)))}>{wide ? 'Narrow' : 'Wide'}</Button><Button size="xs" variant="ghost" aria-label={`Take out ${name}`} onPress={() => setPlaces(places.filter((one) => one.id !== id))}>Take out</Button></Stack>}
          </Stack></CardContent></Card></Column>
        );
      })}</Columns>
    </Stack>
  );
}
