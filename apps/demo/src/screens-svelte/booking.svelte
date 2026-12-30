<!-- Book a room: a day, the times still free on it, a form, and the week's calendar the booking lands in. -->
<script lang="ts">
  import { Scheduler } from '@flowact/svelte';
  import { Button, DatePicker, Empty, EmptyTitle, Field, FieldGroup, Form, type FormValues, Heading, Input, toast, ToggleGroup } from '@flowact/ui-svelte';
  import { createSubscriber } from 'svelte/reactivity';
  import { at, book, FIRST, freeTimes, HOURS, store, title, weekend, writer } from '../screens/booking-data.ts';
  import { eventFields } from '../screens/events.ts';

  let date = $state<string | null>(FIRST);
  let hour = $state<string | null>(null);
  const followStore = createSubscriber((changed) => store.subscribe(changed));
  const times = $derived.by(() => {
    followStore();
    return freeTimes(date);
  });
  const submit = ({ title }: FormValues) => {
    if (!date || !hour) return;
    book(String(title), date, Number(hour));
    hour = null;
    toast.success('Room booked');
  };
</script>

<Heading as="h1" size={1}>Book the meeting room</Heading>
<div class="screen-split">
  <Form onSubmit={submit}>
    <FieldGroup>
      <Field label="Day"><DatePicker bind:value={date} onChange={() => (hour = null)} min={FIRST} isDateDisabled={weekend} /></Field>
      {#if times.length}
        <ToggleGroup label="Free times" class="screen-times" items={times} bind:value={() => (hour ? [hour] : []), ([next]) => (hour = next ?? null)} spacing={2} variant="outline" />
      {:else}
        <Empty><EmptyTitle>No time is free on this day</EmptyTitle></Empty>
      {/if}
      <Field label="What for" name="title" required><Input /></Field>
      <Button type="submit" variant="primary" disabled={!hour}>Book</Button>
    </FieldGroup>
  </Form>
  <div class="screen-fill">
    <Scheduler {store} fields={eventFields} {writer} {title} hours={HOURS} views={['day', 'week']} view="week" hiddenWeekdays={['SA', 'SU']} date={at(date ?? FIRST, 0)} locale="en-US" label="Meeting room" />
  </div>
</div>
