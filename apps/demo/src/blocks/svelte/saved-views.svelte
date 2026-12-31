<!-- Keeps a filter under a name, and says when a view was changed since. -->
<script lang="ts">
  import {
    Badge,
    Button,
    Dialog,
    DropdownMenu,
    Field,
    Form,
    Input,
    Item,
    ItemActions,
    ItemContent,
    ItemList,
    ItemTitle,
    Select,
    Stack,
    Tabs,
    Text,
    toast,
  } from '@flowact/ui-svelte';
  import { euros, ORDERS, TONE } from './orders.ts';

  const STATES = ['Open', 'Packed', 'Sent', 'Late'].map((value) => ({
    value,
    label: value,
  }));
  const REGIONS = ['North', 'South', 'East'].map((value) => ({ value, label: value }));
  interface View {
    readonly value: string;
    readonly label: string;
    readonly state: string | null;
    readonly region: string | null;
  }
  const FIRST: readonly View[] = [
    { value: 'all', label: 'All orders', state: null, region: null },
    { value: 'late', label: 'Late', state: 'Late', region: null },
    { value: 'north', label: 'Open in the north', state: 'Open', region: 'North' },
  ];

  let views = $state.raw(FIRST);
  let at = $state('late');
  let now = $state.raw({
    state: 'Late' as string | null,
    region: null as string | null,
  });
  let naming = $state(false);
  const view = $derived(views.find(({ value }) => value === at)!);
  const changed = $derived(view.state !== now.state || view.region !== now.region);
  const passes = ({ state, region }: Pick<View, 'state' | 'region'>) =>
    ORDERS.filter(
      (one) => (!state || one.state === state) && (!region || one.region === region)
    );
  const go = (value: string, list = views) => {
    const next = list.find((one) => one.value === value)!;
    at = value;
    now = { state: next.state, region: next.region };
  };
  const keep = (name: string) => {
    const list = [...views, { value: crypto.randomUUID(), label: name, ...now }];
    views = list;
    go(list.at(-1)!.value, list);
    naming = false;
    toast.success(`${name} is kept`);
  };
</script>

<Stack gap={3}>
  <Tabs
    label="Views"
    items={views.map((one) => ({
      value: one.value,
      label: one.label,
      count: passes(one).length,
    }))}
    value={at}
    onChange={(value) => go(value)}
    variant="underline"
  />
  <Stack direction="row" gap={2} align="center" wrap>
    <Select
      aria-label="State"
      items={STATES}
      placeholder="Every state"
      clearable
      value={now.state}
      onChange={(state) => {
        now = { ...now, state };
      }}
    />
    <Select
      aria-label="Region"
      items={REGIONS}
      placeholder="Every region"
      clearable
      value={now.region}
      onChange={(region) => {
        now = { ...now, region };
      }}
    />
    {#if changed}
      <Badge tone="warning">Changed</Badge>
    {/if}
    {#if changed}
      <Button variant="ghost" onPress={() => go(at)}>Undo the change</Button>
    {/if}
    <DropdownMenu
      items={[
        { value: 'keep', label: 'Keep as a new view' },
        {
          value: 'save',
          label: `Save to ${view.label}`,
          disabled: !changed || at === 'all',
        },
        { type: 'separator' },
        {
          value: 'delete',
          label: `Delete ${view.label}`,
          tone: 'danger',
          disabled: at === 'all',
        },
      ]}
      onSelect={(what) => {
        if (what === 'keep') naming = true;
        if (what === 'save')
          views = views.map((one) => (one.value === at ? { ...one, ...now } : one));
        if (what === 'delete') {
          views = views.filter((one) => one.value !== at);
          go('all');
        }
      }}
    >
      {#snippet trigger(props)}
        <Button {...props}>View</Button>
      {/snippet}
    </DropdownMenu>
  </Stack>
  <Dialog
    title="Keep this view"
    size="sm"
    open={naming}
    onOpenChange={(next: boolean) => {
      naming = next;
    }}
  >
    <Form onSubmit={({ name }) => keep(String(name))}>
      <Stack gap={4}>
        <Field label="Name" name="name" required><Input autocomplete="off" /></Field>
        <Button type="submit" variant="primary">Keep</Button>
      </Stack>
    </Form>
  </Dialog>
  {#if passes(now).length}
    <ItemList divided>
      {#each passes(now).slice(0, 5) as one (one.id)}
        <li>
          <Item size="sm">
            <ItemContent><ItemTitle>{one.customer}</ItemTitle></ItemContent>
            <ItemActions>
              <Badge size="sm" tone={TONE[one.state]}>{one.state}</Badge>
              <Text tone="muted" size="sm">{one.region}</Text>
              <Text>{euros(one.sum)}</Text>
            </ItemActions>
          </Item>
        </li>
      {/each}
    </ItemList>
  {:else}
    <Text tone="muted">No order is in this view.</Text>
  {/if}
</Stack>
