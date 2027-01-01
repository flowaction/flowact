<!-- The tasks that decide the end of the plan, and how long the others can wait. Move a bar and the list follows. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { Gantt, type GanttExports } from '@flowact/svelte';
  import {
    Badge,
    Column,
    Columns,
    Item,
    ItemActions,
    ItemContent,
    ItemList,
    ItemTitle,
    Stack,
    Switch,
  } from '@flowact/ui-svelte';
  import { at, calendar, columns, DAY, fields, isTask, makePlan } from './plan.ts';

  const TODAY = at(1, 19, 8);

  const { store, scheduler } = makePlan();
  let on = $state(true);
  let gantt = $state<GanttExports>();
  let spare = $state.raw<readonly { name: string; days: number }[]>([]);
  onMount(() => {
    const read = () => {
      const plan = gantt?.engine()?.getSchedule();
      const tasks = plan?.ok ? plan.tasks : undefined;
      spare = store
        .ids()
        .map((id) => store.get(id)!)
        .filter((one) => isTask(one) && (one.progress ?? 0) < 1)
        .map(({ id, name }) => ({
          name,
          days: Math.round((tasks?.get(id)?.totalSlack ?? 0) / DAY),
        }))
        .sort((a, b) => a.days - b.days);
    };
    read();
    return store.subscribe(read);
  });
</script>

<Stack gap={4}>
  <Switch
    label="Show the critical path"
    checked={on}
    onChange={(next: boolean) => {
      on = next;
    }}
  />
  <Columns columns={{ base: 1, md: 3 }} gap={4}>
    <Column span={{ base: 1, md: 2 }}>
      <div style="height: 340px">
        <Gantt
          bind:this={gantt}
          {store}
          {fields}
          {scheduler}
          {calendar}
          {columns}
          treeColumn="name"
          gridWidth={180}
          zoom="week"
          now={() => TODAY}
          critical={on}
          zone="UTC"
          locale="en-US"
          label="Greenhouse retrofit"
        />
      </div>
    </Column>
    <Column>
      <ItemList divided>
        {#each spare as { name, days } (name)}
          <li>
            <Item size="sm">
              <ItemContent><ItemTitle>{name}</ItemTitle></ItemContent>
              <ItemActions>
                {#if days > 0}
                  <Badge size="sm" tone="success">
                    Can wait {days}
                    {days === 1 ? 'day' : 'days'}
                  </Badge>
                {:else}
                  <Badge size="sm" tone="danger">Cannot wait</Badge>
                {/if}
              </ItemActions>
            </Item>
          </li>
        {/each}
      </ItemList>
    </Column>
  </Columns>
</Stack>
