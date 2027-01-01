<!-- Everything you changed in this plan, newest first. Go back to any of them. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { Gantt } from '@flowact/svelte';
  import {
    Badge,
    Button,
    Item,
    ItemActions,
    ItemContent,
    ItemList,
    ItemTitle,
    Popover,
    Stack,
    Text,
  } from '@flowact/ui-svelte';
  import { calendar, columns, DAY, fields, makePlan, at as minute } from './plan.ts';

  const TODAY = minute(1, 19, 8);

  const { store, scheduler } = makePlan();
  let past = $state.raw<{ readonly steps: readonly string[]; readonly at: number }>({
    steps: [],
    at: 0,
  });
  const { steps, at } = $derived(past);
  let moving = false;
  // The store tells what changed; the list keeps a name for each step.
  onMount(() =>
    store.subscribe((change) => {
      if (moving) return;
      const name = change.changes[0]?.after?.name ?? 'The plan';
      past = {
        steps: [...past.steps.slice(0, past.at), `${name} changed`],
        at: past.at + 1,
      };
    })
  );
  const go = async (to: number) => {
    moving = true;
    for (let i = at; i > to; i--) await store.undo();
    for (let i = at; i < to; i++) await store.redo();
    moving = false;
    past = { steps, at: to };
  };
  const longer = (id: string) =>
    store.transact((draft) =>
      draft.update(id, { duration: store.get(id)!.duration! + DAY })
    );
</script>

<Stack gap={3} style="max-inline-size: 780px; margin-inline: auto">
  <Stack direction="row" gap={2} wrap>
    <Button onPress={() => longer('glass')}>Glass, a day longer</Button>
    <Button onPress={() => longer('heating')}>Heating, a day longer</Button>
    <Popover title="What you changed" align="end">
      {#snippet trigger(props)}
        <Button disabled={!steps.length} {...props}>
          History, {at} of {steps.length}
        </Button>
      {/snippet}
      <ItemList
        divided
        style="inline-size: min(300px, 76vw); max-block-size: 280px; overflow: auto"
      >
        {#each [...steps.keys()].reverse() as i (i)}
          <li>
            <Item size="xs">
              <ItemContent><ItemTitle>{steps[i]}</ItemTitle></ItemContent>
              <ItemActions>
                {#if i + 1 === at}
                  <Badge size="sm">Now</Badge>
                {:else}
                  <Button
                    size="sm"
                    variant="ghost"
                    onPress={() => void go(i + 1)}
                    aria-label={`Go to step ${i + 1}, ${steps[i]}`}
                  >
                    Go here
                  </Button>
                {/if}
              </ItemActions>
            </Item>
          </li>
        {/each}
        <li>
          <Item size="xs">
            <ItemContent><ItemTitle>As you opened it</ItemTitle></ItemContent>
            <ItemActions>
              {#if at === 0}
                <Badge size="sm">Now</Badge>
              {:else}
                <Button size="sm" variant="ghost" onPress={() => void go(0)}>
                  Go here
                </Button>
              {/if}
            </ItemActions>
          </Item>
        </li>
      </ItemList>
    </Popover>
  </Stack>
  <div style="height: 330px">
    <Gantt
      {store}
      {fields}
      {scheduler}
      {calendar}
      {columns}
      treeColumn="name"
      gridWidth={180}
      zoom="week"
      now={() => TODAY}
      zone="UTC"
      locale="en-US"
      label="Greenhouse retrofit"
    />
  </div>
  <Text tone="muted" size="sm">
    Drag a bar, or press a button, then open the history.
  </Text>
</Stack>
