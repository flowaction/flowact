/** Book a room: a day, the times still free on it, a form, and the week's calendar the booking lands in. */
import { Scheduler } from '@flowact/react';
import { Button, DatePicker, Empty, EmptyTitle, Field, FieldGroup, Form, type FormValues, Heading, Input, toast, ToggleGroup } from '@flowact/ui-react';
import { useState, useSyncExternalStore } from 'react';
import { at, book, FIRST, freeTimes, HOURS, store, title, weekend, writer } from './booking-data.ts';
import { eventFields, type Booked } from './events.ts';

// Outside the component: a list made anew in every render makes the Scheduler again.
const VIEWS = ['day', 'week'] as const;
const WEEKEND = ['SA', 'SU'] as const;

export function Booking() {
  const [date, setDate] = useState<string | null>(FIRST);
  const [hour, setHour] = useState<string | null>(null);
  useSyncExternalStore((changed) => store.subscribe(changed), () => store.version);
  const times = freeTimes(date);
  const submit = ({ title }: FormValues) => {
    if (!date || !hour) return;
    book(String(title), date, Number(hour));
    setHour(null);
    toast.success('Room booked');
  };
  return (
    <>
      <Heading as="h1" size={1}>Book the meeting room</Heading>
      <div className="screen-split">
        <Form onSubmit={submit}>
          <FieldGroup>
            <Field label="Day"><DatePicker value={date} onChange={(next) => { setDate(next); setHour(null); }} min={FIRST} isDateDisabled={weekend} /></Field>
            {times.length ? (
              <ToggleGroup label="Free times" className="screen-times" items={times} value={hour ? [hour] : []} onChange={([next]) => setHour(next ?? null)} spacing={2} variant="outline" />
            ) : (
              <Empty><EmptyTitle>No time is free on this day</EmptyTitle></Empty>
            )}
            <Field label="What for" name="title" required><Input /></Field>
            <Button type="submit" variant="primary" disabled={!hour}>Book</Button>
          </FieldGroup>
        </Form>
        <div className="screen-fill">
          <Scheduler<Booked> store={store} fields={eventFields} writer={writer} title={title} hours={HOURS} views={VIEWS} view="week" hiddenWeekdays={WEEKEND} date={at(date ?? FIRST, 0)} locale="en-US" label="Meeting room" />
        </div>
      </div>
    </>
  );
}
