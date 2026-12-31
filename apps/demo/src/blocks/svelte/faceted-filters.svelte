<!-- Filters that say how many records stand behind each choice, and what is on right now. -->
<script lang="ts">
  import {
    Badge,
    Button,
    CheckboxGroup,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Popover,
    Stack,
    Tag,
    Text,
  } from '@flowact/ui-svelte';
  import { dayText, euros, type Order, ORDERS, TONE } from './orders.ts';

  const FACETS = [
    { key: 'state', label: 'State', values: ['Open', 'Packed', 'Sent', 'Late'] },
    { key: 'region', label: 'Region', values: ['North', 'South', 'East'] },
  ] as const;
  type Key = (typeof FACETS)[number]['key'];

  let on = $state.raw<Readonly<Record<Key, readonly string[]>>>({
    state: ['Open', 'Late'],
    region: [],
  });
  const passes = (one: Order, but?: Key) =>
    FACETS.every(
      ({ key }) => key === but || !on[key].length || on[key].includes(one[key])
    );
  const found = $derived(ORDERS.filter((one) => passes(one)));
  const chosen = $derived(
    FACETS.flatMap(({ key }) => on[key].map((value) => ({ key, value })))
  );
</script>

<Stack gap={3}>
  <Stack direction="row" gap={2} align="center" wrap>
    {#each FACETS as { key, label, values } (key)}
      <Popover title={label}>
        {#snippet trigger(props)}
          <Button {...props}>
            {label}{#if on[key].length > 0}
              <Badge size="sm">{on[key].length}</Badge>
            {/if}
          </Button>
        {/snippet}
        <CheckboxGroup
          {label}
          items={values.map((value) => ({
            value,
            label: value,
            description: `${ORDERS.filter((one) => one[key] === value && passes(one, key)).length} orders`,
          }))}
          value={on[key]}
          onChange={(next) => {
            on = { ...on, [key]: next };
          }}
        />
      </Popover>
    {/each}
    {#each chosen as { key, value } (value)}
      <Tag
        label={value}
        removable
        onRemove={() => {
          on = { ...on, [key]: on[key].filter((one) => one !== value) };
        }}
      />
    {/each}
    {#if chosen.length > 0}
      <Button
        variant="ghost"
        onPress={() => {
          on = { state: [], region: [] };
        }}
      >
        Clear all
      </Button>
    {/if}
  </Stack>
  <Text tone="muted" size="sm" role="status">
    {found.length} of {ORDERS.length} orders
  </Text>
  <ItemList divided>
    {#each found.slice(0, 5) as one (one.id)}
      <li>
        <Item size="sm">
          <ItemContent>
            <ItemTitle>{one.customer}</ItemTitle>
            <ItemDescription>
              {one.id}, {one.region}, {dayText(one.day)}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Badge size="sm" tone={TONE[one.state]}>{one.state}</Badge>
            <Text>{euros(one.sum)}</Text>
          </ItemActions>
        </Item>
      </li>
    {/each}
  </ItemList>
</Stack>
