<!-- What is in the order, a code that lowers it, and what is left to pay. -->
<script lang="ts">
  import {
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    Field,
    Form,
    Input,
    NumberInput,
    RadioGroup,
    Separator,
    Stack,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  const FIRST = [
    { id: 'lamp', name: 'Desk lamp', price: 48, count: 2 },
    { id: 'stool', name: 'Step stool', price: 65, count: 1 },
  ];
  const SHIP = [
    { value: '0', label: 'In five days', description: 'Free' },
    { value: '12', label: 'Tomorrow', description: '12 euros' },
  ];
  const money = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });

  let lines = $state.raw(FIRST);
  let ship = $state('0');
  let code = $state('');
  let status = $state<'none' | 'good' | 'bad'>('none');
  const sum = $derived(lines.reduce((all, one) => all + one.price * one.count, 0));
  const off = $derived(status === 'good' ? sum * 0.1 : 0);
  const count = (id: string, next: number | null) => {
    lines = lines.map((one) => (one.id === id ? { ...one, count: next ?? 1 } : one));
  };
</script>

<Card style="max-inline-size: 480px; margin-inline: auto">
  <CardHeader><CardTitle as="h3">Your order</CardTitle></CardHeader>
  <CardContent>
    <Stack gap={4}>
      {#if lines.length}{#each lines as { id, name, price, count: n } (id)}
          <Stack gap={2}>
            <Stack direction="row" gap={3} justify="between">
              <Text weight="medium">{name}</Text>
              <Text>{money.format(price * n)}</Text>
            </Stack>
            <Stack direction="row" gap={2} align="center" justify="between">
              <div style="inline-size: 100px">
                <NumberInput
                  size="sm"
                  aria-label={`How many: ${name}`}
                  min={1}
                  max={20}
                  value={n}
                  onChange={(next) => count(id, next)}
                />
              </div>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Take out ${name}`}
                onPress={() => {
                  lines = lines.filter((one) => one.id !== id);
                }}
              >
                Take out
              </Button>
            </Stack>
          </Stack>
        {/each}
      {:else}
        <Stack direction="row" gap={3} align="center">
          <Text tone="muted" style="flex: 1">The order is empty.</Text>
          <Button
            size="sm"
            onPress={() => {
              lines = FIRST;
            }}
          >
            Start again
          </Button>
        </Stack>
      {/if}
      <Separator />
      <RadioGroup
        label="When"
        items={SHIP}
        value={ship}
        onChange={(next: string) => {
          ship = next;
        }}
      />
      <Form
        onSubmit={() => {
          status = code.trim().toUpperCase() === 'SPRING' ? 'good' : 'bad';
        }}
      >
        <Stack direction="row" gap={2} align="end">
          <div style="flex: 1">
            <Field label="Code">
              <Input
                value={code}
                onChange={(next) => {
                  code = next;
                  status = 'none';
                }}
              />
            </Field>
          </div>
          <Button type="submit" disabled={!code}>Use it</Button>
        </Stack>
        <Text size="sm" role="status" tone={status === 'bad' ? 'danger' : 'muted'}>
          {status === 'bad' ? 'This code is not known.' : 'Here, SPRING takes 10% off.'}
        </Text>
      </Form>
      <DataList size="sm">
        {#each [['Things', money.format(sum)], ...(off ? [['Code', `-${money.format(off)}`]] : []), ['Shipping', Number(ship) ? money.format(Number(ship)) : 'Free']] as [label, value] (label)}
          <DataListItem>
            <DataListLabel>{label}</DataListLabel>
            <DataListValue style="text-align: end">{value}</DataListValue>
          </DataListItem>
        {/each}
        <DataListItem>
          <DataListLabel>To pay</DataListLabel>
          <DataListValue style="text-align: end">
            <strong>{money.format(lines.length ? sum - off + Number(ship) : 0)}</strong>
          </DataListValue>
        </DataListItem>
      </DataList>
      <Button
        variant="primary"
        disabled={!lines.length}
        onPress={() => void toast.success('On to the payment')}
      >
        Go to the payment
      </Button>
    </Stack>
  </CardContent>
</Card>
