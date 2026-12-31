<!-- Build a filter line by line: a field, a rule, and a value, where all of them or one of them must be true. -->
<script lang="ts">
  import {
    Button,
    IconButton,
    Input,
    NumberInput,
    Select,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    ToggleGroup,
  } from '@flowact/ui-svelte';
  import { euros, type Order, ORDERS } from './orders.ts';

  type Field = 'customer' | 'state' | 'sum';
  interface Rule {
    readonly id: number;
    readonly field: Field;
    readonly is: string;
    readonly value: string;
  }
  const asItems = (list: readonly string[]) =>
    list.map((value) => ({ value, label: value }));
  const FIELDS = [
    { value: 'customer', label: 'Customer' },
    { value: 'state', label: 'State' },
    { value: 'sum', label: 'Sum' },
  ];
  const RULES: Readonly<Record<Field, readonly string[]>> = {
    customer: ['contains', 'starts with'],
    state: ['is', 'is not'],
    sum: ['is over', 'is under'],
  };
  const EMPTY: Readonly<Record<Field, string>> = {
    customer: '',
    state: 'Open',
    sum: '500',
  };
  const STATES = asItems(['Open', 'Packed', 'Sent', 'Late']);
  const ALL = [
    { value: 'all', label: 'All of these' },
    { value: 'one', label: 'One of these' },
  ];
  const passes = (order: Order, { field, is, value }: Rule) => {
    if (!value) return true;
    if (field === 'sum')
      return is === 'is over' ? order.sum > Number(value) : order.sum < Number(value);
    if (field === 'state') return (order.state === value) === (is === 'is');
    const name = order.customer.toLowerCase(),
      word = value.toLowerCase();
    return is === 'contains' ? name.includes(word) : name.startsWith(word);
  };

  let rules = $state.raw<readonly Rule[]>([
    { id: 1, field: 'state', is: 'is not', value: 'Sent' },
    { id: 2, field: 'sum', is: 'is over', value: '300' },
  ]);
  let join = $state('all');
  const change = (id: number, next: Partial<Rule>) => {
    rules = rules.map((one) => (one.id === id ? { ...one, ...next } : one));
  };
  const found = $derived(
    ORDERS.filter(
      (order) =>
        !rules.length ||
        (join === 'all'
          ? rules.every((rule) => passes(order, rule))
          : rules.some((rule) => passes(order, rule)))
    )
  );
</script>

<Stack gap={4}>
  <Stack direction="row" gap={2} align="center" wrap>
    <Text>Show orders that match</Text>
    <ToggleGroup
      label="Match"
      items={ALL}
      value={[join]}
      onChange={([next]) => {
        if (next) join = next;
      }}
      variant="segmented"
      emptiable={false}
      size="sm"
    />
  </Stack>
  <Stack gap={2}>
    {#each rules as { id, field, is, value }, i (id)}
      <Stack
        role="group"
        aria-label={`Rule ${i + 1}`}
        direction="row"
        gap={2}
        align="center"
        wrap
      >
        <Select
          aria-label="Field"
          size="sm"
          items={FIELDS}
          value={field}
          onChange={(next) =>
            next &&
            change(id, {
              field: next as Field,
              is: RULES[next as Field][0]!,
              value: EMPTY[next as Field],
            })}
        />
        <Select
          aria-label="Rule"
          size="sm"
          items={asItems(RULES[field])}
          value={is}
          onChange={(next) => next && change(id, { is: next })}
        />
        {#if field === 'state'}
          <Select
            aria-label="Value"
            size="sm"
            items={STATES}
            {value}
            onChange={(next) => next && change(id, { value: next })}
          />
        {:else if field === 'sum'}
          <div style="inline-size: 150px">
            <NumberInput
              aria-label="Value"
              size="sm"
              min={0}
              step={50}
              suffix="EUR"
              value={value ? Number(value) : null}
              onChange={(next) =>
                change(id, { value: next === null ? '' : String(next) })}
            />
          </div>
        {:else}
          <Input
            aria-label="Value"
            size="sm"
            {value}
            onChange={(next) => change(id, { value: next })}
            style="inline-size: 150px"
          />
        {/if}
        <IconButton
          size="sm"
          variant="ghost"
          label={`Remove rule ${i + 1}`}
          onPress={() => {
            rules = rules.filter((one) => one.id !== id);
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </IconButton>
      </Stack>
    {/each}
    <Stack direction="row" gap={2} align="center">
      <Button
        size="sm"
        onPress={() => {
          rules = [
            ...rules,
            {
              id: Math.max(0, ...rules.map((one) => one.id)) + 1,
              field: 'customer',
              is: 'contains',
              value: '',
            },
          ];
        }}
      >
        Add a rule
      </Button>
      <Text tone="muted" size="sm" role="status">
        {found.length} of {ORDERS.length} orders
      </Text>
    </Stack>
  </Stack>
  <TableScroll label="Orders">
    <Table size="sm" style="white-space: nowrap">
      <TableHeader>
        <TableRow>
          <TableHead>Order</TableHead>
          <TableHead>Customer</TableHead>
          <TableHead>State</TableHead>
          <TableHead align="end">Sum</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {#if found.length}{#each found.slice(0, 5) as one (one.id)}
            <TableRow>
              <TableCell>{one.id}</TableCell>
              <TableCell>{one.customer}</TableCell>
              <TableCell>{one.state}</TableCell>
              <TableCell align="end">{euros(one.sum)}</TableCell>
            </TableRow>
          {/each}
        {:else}
          <TableRow>
            <TableCell colspan={4}>No order matches these rules.</TableCell>
          </TableRow>
        {/if}
      </TableBody>
    </Table>
  </TableScroll>
</Stack>
