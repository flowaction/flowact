<!-- The plan above and the load of each person below, over one store. Move a task and the load follows. -->
<script setup lang="ts">
import { Gantt, TimelineView } from '@flowact/vue';
import { Resizable, ResizableHandle, ResizablePanel } from '@flowact/ui-vue';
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

<template>
  <div style="height: 620px">
    <Resizable orientation="vertical" :default-sizes="[52, 48]">
      <ResizablePanel :min-size="25">
        <Gantt
          :store="store"
          :fields="fields"
          :scheduler="scheduler"
          :calendar="calendar"
          :columns="columns"
          tree-column="name"
          :grid-width="180"
          hide-non-working
          zone="UTC"
          locale="en-US"
          label="Greenhouse retrofit"
        />
      </ResizablePanel>
      <ResizableHandle label="Height of the load" grip />
      <ResizablePanel :min-size="25">
        <TimelineView
          :store="store"
          :fields="times"
          :title="titleOf"
          :filter="isTask"
          :lanes="lanes"
          :load="LOAD"
          :calendar="calendar"
          hide-non-working
          :undated="false"
          :toolbar="false"
          preset="month"
          :date="wall(START)"
          zone="UTC"
          locale="en-US"
          :messages="TEXT"
          label="Load of each person"
        />
      </ResizablePanel>
    </Resizable>
  </div>
</template>
