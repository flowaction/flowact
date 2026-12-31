<!-- The plan above and the load of each person below, over one store. Move a task and the load follows. -->
<script lang="ts">
  import { Gantt, TimelineView } from '@flowact/svelte';
  import { Resizable, ResizableHandle, ResizablePanel } from '@flowact/ui-svelte';
  import {
    assigned,
    calendar,
    columns,
    fields,
    isTask,
    lanes,
    makePlan,
    type Person,
    START,
    times,
    titleOf,
    wall,
  } from './plan.ts';

  const LOAD = { assignments: assigned };
  const TEXT = { lane: 'Person', none: 'Nobody yet' };

  const { store, scheduler } = makePlan();
</script>

<div style="height: 620px">
  <Resizable orientation="vertical" defaultSizes={[52, 48]}>
    <ResizablePanel minSize={25}>
      <Gantt
        {store}
        {fields}
        {scheduler}
        {calendar}
        {columns}
        treeColumn="name"
        gridWidth={180}
        hideNonWorking
        zone="UTC"
        locale="en-US"
        label="Greenhouse retrofit"
      />
    </ResizablePanel>
    <ResizableHandle label="Height of the load" grip />
    <ResizablePanel minSize={25}>
      <TimelineView
        {store}
        fields={times}
        title={titleOf}
        filter={isTask}
        {lanes}
        load={LOAD}
        {calendar}
        hideNonWorking
        undated={false}
        toolbar={false}
        preset="month"
        date={wall(START)}
        zone="UTC"
        locale="en-US"
        messages={TEXT}
        label="Load of each person"
      />
    </ResizablePanel>
  </Resizable>
</div>
