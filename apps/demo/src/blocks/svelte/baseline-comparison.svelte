<!-- The plan as it was agreed under the plan as it is now, and how many days each task has moved. -->
<script lang="ts">
  import { createStore } from '@flowact/data';
  import type { GanttFields } from '@flowact/gantt';
  import { Gantt } from '@flowact/svelte';
  import {
    Badge,
    Column,
    Columns,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Stack,
    Switch,
  } from '@flowact/ui-svelte';
  import {
    at,
    calendar,
    columns,
    dayText,
    fields,
    isTask,
    makePlan,
    type Task,
  } from './plan.ts';

  interface Row extends Task {
    readonly wasStart?: number;
    readonly wasEnd?: number;
  }
  const DAY = 1440;
  const TODAY = at(1, 19, 8);
  /** How many days later each task is than the plan everyone agreed to. */
  const LATE: Readonly<Record<string, number>> = {
    glass: 2,
    heating: 1,
    lights: 4,
    check: 5,
  };
  const rows = () => {
    const { store } = makePlan();
    return createStore<Row>({
      getId: (one) => one.id,
      records: store.ids().map((id): Row => {
        const task = store.get(id)!,
          days = (LATE[task.id] ?? 0) * DAY;
        return isTask(task)
          ? { ...task, wasStart: task.start! - days, wasEnd: task.end! - days }
          : task;
      }),
    });
  };
  const plain: GanttFields<Row> = fields;
  const both: GanttFields<Row> = {
    ...fields,
    baselineStart: 'wasStart',
    baselineEnd: 'wasEnd',
  };

  const store = rows();
  let on = $state(true);
  const late = store
    .ids()
    .map((id) => store.get(id)!)
    .filter((task) => LATE[task.id])
    .sort((a, b) => LATE[b.id]! - LATE[a.id]!);
</script>

<Stack gap={4}>
  <Switch
    label="Show the agreed plan"
    checked={on}
    onChange={(next: boolean) => {
      on = next;
    }}
  />
  <Columns columns={{ base: 1, md: 3 }} gap={4}>
    <Column span={{ base: 1, md: 2 }}>
      <div style="height: 340px">
        {#key String(on)}
          <Gantt
            {store}
            fields={on ? both : plain}
            {calendar}
            {columns}
            treeColumn="name"
            gridWidth={180}
            zoom="week"
            now={() => TODAY}
            readOnly
            zone="UTC"
            locale="en-US"
            label="Plan and agreed plan"
          />
        {/key}
      </div>
    </Column>
    <Column>
      <ItemList divided>
        {#each late as task (task.id)}
          <li>
            <Item size="sm">
              <ItemContent>
                <ItemTitle>{task.name}</ItemTitle>
                <ItemDescription>
                  {dayText(task.wasEnd)}, now {dayText(task.end)}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Badge size="sm" tone={LATE[task.id]! > 3 ? 'danger' : 'warning'}>
                  {LATE[task.id]}
                  {LATE[task.id] === 1 ? 'day' : 'days'} late
                </Badge>
              </ItemActions>
            </Item>
          </li>
        {/each}
      </ItemList>
    </Column>
  </Columns>
</Stack>
