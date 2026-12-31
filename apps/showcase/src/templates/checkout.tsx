/** Paying for a basket: a form in three parts, and the sum that follows every choice. */
import { Alert, AlertDescription, AlertTitle, Button, Field, FieldGroup, FieldSet, Form, Heading, Input, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemMedia, ItemTitle, NativeSelect, NumberInput, RadioGroup, Separator, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';
import { Drawing, euro, GOODS } from './goods.tsx';

const WAYS = [{ value: 'post', label: 'Post', description: 'Three to five days, 6 euros' }, { value: 'fast', label: 'Courier', description: 'Tomorrow before noon, 18 euros' }, { value: 'shop', label: 'Pick it up', description: 'From the shop, free' }];
const COST: Readonly<Record<string, number>> = { post: 6, fast: 18, shop: 0 };
const LANDS = [{ value: 'fr', label: 'France' }, { value: 'pt', label: 'Portugal' }, { value: 'no', label: 'Norway' }];
const PAY = [{ value: 'card', label: 'Card' }, { value: 'bill', label: 'Bill in 30 days' }];

export function Checkout() {
  const [counts, setCounts] = useState<Readonly<Record<string, number>>>({ lamp: 1, stool: 2 });
  const [way, setWay] = useState('post');
  const [pay, setPay] = useState('card');
  const [sent, setSent] = useState(false);
  const goods = GOODS.filter((one) => one.id in counts);
  const sum = goods.reduce((all, one) => all + one.price * counts[one.id]!, 0);
  const send = async () => {
    await new Promise((done) => setTimeout(done, 600));
    setSent(true);
    toast.success('The order is on its way');
  };
  return (
    <div className="room checkout">
      <Form onSubmit={send}>
        <Heading as="h1" size={1}>Checkout</Heading>
        {sent && <Alert tone="success"><AlertTitle>Thank you, the order is in</AlertTitle><AlertDescription>Nothing is paid. This is an example.</AlertDescription></Alert>}
        <FieldSet legend="Where it goes">
          <div className="pair"><Field label="First name" name="first" required><Input autoComplete="off" defaultValue="Ines" /></Field><Field label="Last name" name="last" required><Input autoComplete="off" defaultValue="Moreau" /></Field></div>
          <Field label="Street" name="street" required><Input autoComplete="off" defaultValue="12 Harbor Street" /></Field>
          <div className="pair"><Field label="City" name="city" required><Input autoComplete="off" defaultValue="Lyon" /></Field><Field label="Country" name="country"><NativeSelect items={LANDS} defaultValue="fr" /></Field></div>
        </FieldSet>
        <RadioGroup label="How it comes" variant="card" items={WAYS} value={way} onChange={setWay} name="way" />
        <RadioGroup label="How you pay" items={PAY} value={pay} onChange={setPay} orientation="horizontal" name="pay" />
        {pay === 'bill' && <FieldGroup><Field label="Company number" name="company" required description="It is on your last bill."><Input autoComplete="off" /></Field></FieldGroup>}
        <Button type="submit" variant="primary" size="lg" disabled={!sum}>{`Order for ${euro(sum + COST[way]!)}`}</Button>
      </Form>
      <aside aria-label="Basket">
        <Heading as="h2" size={3}>Basket</Heading>
        <ItemList>
          {goods.map((one) => (
            <li key={one.id}><Item>
              <ItemMedia><Drawing good={one} /></ItemMedia><ItemContent><ItemTitle>{one.name}</ItemTitle><ItemDescription>{euro(one.price)} each</ItemDescription></ItemContent>
              <ItemActions><NumberInput aria-label={`How many, ${one.name}`} size="sm" stepper="sides" min={0} max={one.left} value={counts[one.id]!} onChange={(next) => setCounts({ ...counts, [one.id]: next ?? 0 })} /></ItemActions>
            </Item></li>
          ))}
        </ItemList>
        <Separator />
        <Stack gap={2}>
          {[['Goods', sum], ['Delivery', COST[way]!]].map(([label, value]) => <Stack key={label} direction="row" justify="between"><Text tone="muted">{label}</Text><Text>{euro(value as number)}</Text></Stack>)}
          <Stack direction="row" justify="between"><Text weight="bold" size="lg">To pay</Text><Text weight="bold" size="lg">{euro(sum + COST[way]!)}</Text></Stack>
        </Stack>
      </aside>
    </div>
  );
}
