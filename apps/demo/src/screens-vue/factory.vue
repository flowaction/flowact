<!--
  A week on ten machines: a timeline with a lane and a load for each machine, the orders with their steps as a tree, and
  the machines as a diagram of what feeds what. A step moved to another machine changes the load, the warnings, the
  order's end and the hours in the diagram in one undo step.
-->
<script setup lang="ts">
import type { Id } from '@flowact/data';
import {
  Alert, AlertActions, AlertDescription, AlertTitle, Badge, Button, Field, FieldGroup, Heading, NumberInput, Progress, Resizable, ResizableHandle, ResizablePanel, Select, Stack, Stat, StatLabel, StatUnit, StatValue, Switch, Text, toast, ToggleGroup,
} from '@flowact/ui-vue';
import { Graph, Grid, TimelineView } from '@flowact/vue';
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import {
  calendar, color, columnsOf, DAY, dayName, FIELDS, give, hours, isStep, KINDS, label, LANES, layout, LOAD, machineOf, MACHINES, machineText, now, PLANT, plant, PRESETS, queryOf, setMinutes, SIZE, store, summary, takes, TEXT, time, title, today, wall, WEEK_WORK,
  type Machine, type Step,
} from '../screens/factory-data.ts';
import RecordPanel from './record-panel.vue';

const day = ref(today);
const preset = ref(['day']);
const lateOnly = ref(false);
const open = ref<Id | null>(null);
const graph = ref<InstanceType<typeof Graph>>();
// The panel around it has its size a frame later.
onMounted(() => requestAnimationFrame(() => graph.value?.engine?.fit()));

// The store is not reactive, so what the screen shows of it is read again on every change.
const read = () => ({ ...summary(), canUndo: store.canUndo, canRedo: store.canRedo });
const plan = shallowRef(read());
onUnmounted(store.subscribe(() => (plan.value = read())));

// A row of an order shows its steps, so a new query each version draws them again.
const query = computed(() => queryOf(plan.value.late, lateOnly.value));
const columns = computed(() => columnsOf(plan.value));
const first = computed(() => plan.value.clash[0]);
const step = computed(() => {
  void plan.value;
  const record = open.value === null ? undefined : store.get(open.value);
  return record && isStep(record) ? record : undefined;
});
const choices = computed(() => MACHINES.filter((m) => m.kind === step.value?.kind).map((m) => ({ value: m.id, label: m.name })));

/** A double click or Ctrl/Cmd+Enter opens a step here. On an order the table does what it does by itself. */
const openRecord = ({ id, event }: { readonly id: Id; readonly event: Event }) => {
  const job = store.get(id);
  if (!job || !isStep(job)) return;
  event.preventDefault();
  open.value = id;
};
const jump = (by: number) => (day.value += by * (preset.value[0] === 'day' ? DAY : 7 * DAY));
const show = (one: Step) => {
  day.value = Math.floor(one.start! / DAY) * DAY;
  preset.value = ['day'];
  open.value = one.id;
};
const move = (one: Step, machine: Machine) => {
  give(one, machine.id);
  toast.success(`Moved to ${machine.name}`, { action: { label: 'Undo', onPress: () => void store.undo() } });
};
</script>

<template>
  <Stack direction="row" justify="between" align="center" :gap="4" wrap>
    <Heading as="h1" :size="1">Factory</Heading>
    <Stack direction="row" :gap="6" align="center" wrap class="work-stats">
      <Stat><StatLabel>Booked twice</StatLabel><StatValue id="factory-clash">{{ plan.clash.length }}</StatValue></Stat>
      <Stat><StatLabel>Out of order</StatLabel><StatValue id="factory-early">{{ plan.early.length }}</StatValue></Stat>
      <Stat><StatLabel>Late orders</StatLabel><StatValue id="factory-late">{{ plan.late.size }}</StatValue></Stat>
      <Stat><StatLabel>Machine time used</StatLabel><StatValue id="factory-used">{{ plan.used }}<StatUnit>%</StatUnit></StatValue></Stat>
    </Stack>
  </Stack>
  <Alert v-if="first" id="factory-alert" tone="warning">
    <AlertTitle>{{ first.machine.name }} has two steps at once</AlertTitle>
    <AlertDescription>{{ label(first.step) }} starts {{ time(first.step.start!) }}, while {{ label(first.other) }} runs until {{ time(first.other.end!) }}.</AlertDescription>
    <AlertActions>
      <Button size="sm" @press="show(first.step)">Show</Button>
      <Button v-if="first.free" size="sm" variant="primary" @press="move(first.step, first.free)">Move to {{ first.free.name }}</Button>
    </AlertActions>
  </Alert>
  <Stack direction="row" :gap="2" align="center" wrap>
    <Button aria-label="Earlier" @press="jump(-1)">‹</Button>
    <Button @press="day = today">Today</Button>
    <Button aria-label="Later" @press="jump(1)">›</Button>
    <Text id="factory-day">{{ dayName(day) }}</Text>
    <ToggleGroup v-model="preset" label="Range" :items="PRESETS" variant="segmented" :emptiable="false" />
    <Switch v-model="lateOnly">Late orders only</Switch>
    <span class="work-space" />
    <Button :disabled="!plan.canUndo" @press="store.undo()">Undo</Button>
    <Button :disabled="!plan.canRedo" @press="store.redo()">Redo</Button>
  </Stack>
  <div class="screen-fill work-body factory-body">
    <div class="work-views">
      <Resizable orientation="vertical">
        <ResizablePanel :default-size="58" :min-size="25">
          <TimelineView @open="openRecord" :store="store" :fields="FIELDS" :title="title" :lanes="LANES" :load="LOAD" :calendar="calendar" hide-non-working :default-duration="takes" :item-color="color" :filter="isStep" :toolbar="false" :preset="preset[0]" :date="wall(day)" :now="now" zone="UTC" locale="en-US" hour-cycle="h23" label="Steps by machine" :messages="TEXT" />
        </ResizablePanel>
        <ResizableHandle label="Height of the orders" grip />
        <ResizablePanel :default-size="42" :min-size="15">
          <div class="factory-under">
            <Grid @open="openRecord" :source="store" :columns="columns" :query="query" tree-column="name" :row-height="30" zone="UTC" locale="en-US" label="Orders and their steps">
              <template #cell-name="{ value, record }">
                <button v-if="isStep(record)" type="button" class="work-open" @click="open = record.id">{{ value }}</button>
                <template v-else>{{ value }}</template>
              </template>
              <template #cell-state="{ value }"><Badge v-if="value" size="sm" :tone="value === 'Late' ? 'danger' : value === 'On time' ? 'success' : undefined">{{ value }}</Badge></template>
            </Grid>
            <Graph ref="graph" :store="plant" :fields="PLANT" :node-size="SIZE" :layout="layout" :node-text="machineText" locale="en-US" label="What feeds what">
              <template #node="{ record }">
                <div class="factory-node" :data-machine="record.id">
                  <span>{{ record.name }}</span>
                  <Progress :label="`${record.name}, time used`" :value="Math.round((plan.load.get(record.id)! / WEEK_WORK) * 100)" size="sm" hide-label :tone="plan.clash.some((c) => c.machine === record) ? 'danger' : undefined" />
                </div>
              </template>
            </Graph>
          </div>
        </ResizablePanel>
      </Resizable>
    </div>
    <RecordPanel :title="step && KINDS[step.kind]" :note="step ? label(step) : ''" @close="open = null">
      <FieldGroup v-if="step">
        <Badge>{{ step.start === undefined ? 'Not planned yet' : `${time(step.start)} to ${time(step.end!)}` }}</Badge>
        <Field v-if="step.start !== undefined" label="Machine">
          <Select :items="choices" :model-value="machineOf(step)?.id ?? null" @update:model-value="(id) => id && give(step!, id)" />
        </Field>
        <Field label="Minutes">
          <NumberInput :min="15" :max="960" :step="15" :model-value="step.minutes" @update:model-value="(m) => m && setMinutes(step!, m)" />
        </Field>
        <Stack :gap="2">
          <Text size="sm" tone="muted">Steps of this order</Text>
          <Stack v-for="s in plan.orders.get(step.order)!.steps" :key="s.id" direction="row" justify="between" :gap="2">
            <button type="button" class="work-open" :aria-current="s.id === step.id ? 'step' : undefined" @click="open = s.id">{{ KINDS[s.kind] }}</button>
            <Text size="sm" tone="muted">{{ s.start === undefined ? hours(s.minutes) : time(s.start) }}</Text>
          </Stack>
        </Stack>
      </FieldGroup>
    </RecordPanel>
  </div>
</template>
