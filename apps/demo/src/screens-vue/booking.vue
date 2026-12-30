<!-- Book a room: a day, the times still free on it, a form, and the week's calendar the booking lands in. -->
<script setup lang="ts">
import { Button, DatePicker, Empty, EmptyTitle, Field, FieldGroup, Form, type FormValues, Heading, Input, toast, ToggleGroup } from '@flowact/ui-vue';
import { Scheduler } from '@flowact/vue';
import { computed, onUnmounted, ref, shallowRef, watch } from 'vue';
import { at, book, FIRST, freeTimes, HOURS, store, title, weekend, writer } from '../screens/booking-data.ts';
import { eventFields } from '../screens/events.ts';

// Not in the template: a new array there makes the Scheduler again.
const VIEWS = ['day', 'week'] as const;
const WEEKEND = ['SA', 'SU'] as const;
const date = ref<string | null>(FIRST);
const picked = ref<string[]>([]);
watch(date, () => (picked.value = []));

const version = shallowRef(store.version);
onUnmounted(store.subscribe(() => (version.value = store.version)));
const times = computed(() => {
  void version.value; // The store is not reactive.
  return freeTimes(date.value);
});

const submit = ({ title }: FormValues) => {
  const [hour] = picked.value;
  if (!date.value || !hour) return;
  book(String(title), date.value, Number(hour));
  picked.value = [];
  toast.success('Room booked');
};
</script>

<template>
  <Heading as="h1" :size="1">Book the meeting room</Heading>
  <div class="screen-split">
    <Form @submit="submit">
      <FieldGroup>
        <Field label="Day"><DatePicker v-model="date" :min="FIRST" :is-date-disabled="weekend" /></Field>
        <ToggleGroup v-if="times.length" v-model="picked" label="Free times" class="screen-times" :items="times" :spacing="2" variant="outline" />
        <Empty v-else><EmptyTitle>No time is free on this day</EmptyTitle></Empty>
        <Field label="What for" name="title" required><Input /></Field>
        <Button type="submit" variant="primary" :disabled="!picked.length">Book</Button>
      </FieldGroup>
    </Form>
    <div class="screen-fill">
      <Scheduler :store="store" :fields="eventFields" :writer="writer" :title="title" :hours="HOURS" :views="VIEWS" view="week" :hidden-weekdays="WEEKEND" :date="at(date ?? FIRST, 0)" locale="en-US" label="Meeting room" />
    </div>
  </div>
</template>
