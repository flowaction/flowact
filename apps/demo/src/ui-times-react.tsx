/** UI kit times and more, React. StrictMode, so a double mount shows. */
import { Button, Calendar, ColorModeSwitch, Combobox, DatePicker, type DateRange, DateTimePicker, Dialog, Direction, Field, Form, MonthPicker, SearchInput, Select, SkipLink, SplitButton, TimePicker, VirtualScroller } from '@flowact/ui-react';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { change, chosen, controller, DAYS, early, lineKey, lunch, makeLines, makeOlder, MENU, MODE_BOX, MODE_GERMAN, MONTH_GERMAN, mountPage, NOW, RANGES, said, submitted, summer, TIME_GERMAN, weekend, WHO } from './ui-times-setup.ts';

function Page() {
  const [start, setStart] = useState<string | null>('09:30');
  const [due, setDue] = useState<string | null>('2026-12-24T14:00');
  const [month, setMonth] = useState<string | null>('2026-12');
  const [trip, setTrip] = useState<DateRange | null>({ start: '2026-12-14', end: '2026-12-18' });
  const [lines, setLines] = useState(() => makeLines(10_000));
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  return (
    <main className="ui-basics" id="content">
      <SkipLink target="content" />
      <SkipLink target="search">Skip to search</SkipLink>
      <form id="times" className="ui-fields" onSubmit={(event) => submitted(event.nativeEvent)}>
        <section>
          <label htmlFor="start">Start</label>
          <TimePicker id="start" name="start" value={start} onChange={(next) => (said('start')(next), setStart(next))} required />
          <TimePicker aria-label="Frozen time" value="08:00" onChange={said('frozen')} />
          <TimePicker aria-label="Office hours" name="office" min="09:00" max="18:00" step={15} isTimeDisabled={lunch} onChange={said('office')} />
          <TimePicker aria-label="Night shift" min="22:00" max="06:00" />
          <TimePicker aria-label="Twelve hours" hourCycle={12} defaultValue="15:45" locale="en-US" />
          <TimePicker aria-label="Lap" name="lap" seconds hourCycle={24} defaultValue="00:01:30" onChange={said('lap')} />
          <TimePicker aria-label="Alarm" picker="clock" defaultValue="07:00" />
          <TimePicker aria-label="Typed only" picker={false} clearable={false} defaultValue="10:10" />
          <TimePicker aria-label="Preset time" presets={NOW} max="22:00" />
          <TimePicker locale="de-DE" messages={TIME_GERMAN} defaultValue="16:20" />
          <TimePicker aria-label="Small time" size="sm" defaultValue="09:00" />
          <TimePicker aria-label="Large time" size="lg" defaultValue="09:00" />
          <TimePicker aria-label="Disabled time" name="off" disabled defaultValue="09:00" />
          <TimePicker aria-label="Read-only time" name="fixed" readOnly defaultValue="09:00" />
        </section>
        <section>
          <label htmlFor="due">Due</label>
          <DateTimePicker id="due" name="due" value={due} onChange={(next) => (said('due')(next), setDue(next))} required />
          <DateTimePicker aria-label="Meeting" name="meeting" min="2026-12-21T09:00" max="2027-01-08T17:00" step={30} isDateDisabled={weekend} isTimeDisabled={early} onChange={said('meeting')} weekStart={1} weekNumbers />
          <DateTimePicker aria-label="Whole days" min="2026-12-21" max="2026-12-22" onChange={said('whole')} />
          <DateTimePicker aria-label="In UTC" defaultValue="2026-12-24T09:00:00Z" />
          <TimePicker aria-label="With words" defaultValue="09:30 PM" />
          <DateTimePicker aria-label="Logged at" name="logged" seconds hourCycle={24} defaultValue="2026-12-24T08:00:00" />
          <DateTimePicker aria-label="Clock and date" picker="clock" defaultValue="2026-12-24T08:00" />
          <DateTimePicker aria-label="Read-only date and time" readOnly defaultValue="2026-12-24T08:00" />
          <DateTimePicker aria-label="Disabled date and time" disabled defaultValue="2026-12-24T08:00" size="sm" />
          <Field label="Reminder" description="In a Field" required>
            <DateTimePicker name="reminder" />
          </Field>
          <Field label="Opens" required>
            <TimePicker name="opens" />
          </Field>
        </section>
        <section>
          <label htmlFor="month">Billing month</label>
          <MonthPicker id="month" name="month" value={month} onChange={(next) => (said('month')(next), setMonth(next))} required />
          <MonthPicker aria-label="Frozen month" value="2026-06" onChange={said('frozen-month')} />
          <MonthPicker aria-label="Report month" name="report" min="2026-03" max="2027-02" isMonthDisabled={summer} placeholder="Any month" onChange={said('report')} />
          <MonthPicker locale="de-DE" messages={MONTH_GERMAN} size="sm" />
          <MonthPicker aria-label="Thai month" locale="th-TH" defaultValue="2026-12" />
          <MonthPicker aria-label="Large month" size="lg" clearable={false} defaultValue="2026-12" />
          <MonthPicker aria-label="Disabled month" disabled defaultValue="2026-12" />
          <MonthPicker aria-label="Read-only month" readOnly defaultValue="2026-12" />
          <Field label="Expiry" required>
            <MonthPicker name="expiry" />
          </Field>
          <DatePicker aria-label="Trip" range name="trip" presets={RANGES} max="2026-12-31" value={trip} onChange={(next) => (said('trip')(next), setTrip(next))} />
          <DatePicker aria-label="Day with presets" presets={DAYS} onChange={said('day')} />
          <Button type="submit" variant="primary">
            Send
          </Button>
          <Button type="reset">Reset</Button>
        </section>
      </form>
      <form id="periods" className="ui-fields" onSubmit={(event) => submitted(event.nativeEvent)}>
        <DatePicker aria-label="US week" unit="week" locale="en-US" name="us" defaultValue="2026-12-30" onChange={said('us')} />
        <DatePicker aria-label="ISO week" unit="week" locale="en-GB" name="iso" min="2026-12-02" max="2027-01-13" defaultValue="2026-12-30" onChange={said('iso')} />
        <Calendar aria-label="Open week" unit="week" locale="en-GB" name="open" defaultValue="2026-12-30" onChange={said('open')} />
        <MonthPicker aria-label="Quarter" unit="quarter" name="quarter" max="2027-05" defaultValue="2026-11" onChange={said('quarter')} />
      </form>
      <Form id="fields" className="ui-fields" onSubmit={said('fields')}>
        <Field label="Ship by" name="ship" required><DatePicker /></Field>
        <Field label="Stay" name="stay" required><DatePicker range /></Field>
        <Field label="Doors" name="doors" required><TimePicker seconds /></Field>
        <Field label="Call" name="call" required><DateTimePicker /></Field>
        <Field label="Paid in" name="paid" required><MonthPicker /></Field>
        <Field label="Day off" name="off" required><Calendar /></Field>
        <Field label="Who" name="who" required><Combobox multiple items={WHO} /></Field>
        <Field label="Team" name="team"><Select multiple items={WHO} /></Field>
        <Button type="submit">Send the fields</Button>
      </Form>
      <section id="search" className="ui-fields">
        <SearchInput aria-label="Find a line" value={query} onChange={(next) => (change('query', next), setQuery(next))} onSearch={said('search')} placeholder="Find a line" />
        <SearchInput delay={300} size="sm" onSearch={said('delayed')} />
        <SearchInput aria-label="Busy search" loading defaultValue="gantt" size="lg" />
        <SearchInput aria-label="Plain search" clearable={false} defaultValue="grid" messages={{ clear: 'Leeren' }} />
      </section>
      <section id="split">
        <SplitButton variant="primary" items={MENU} onPress={() => change('press', 'save')} onSelect={chosen}>
          Save
        </SplitButton>
        <SplitButton items={MENU} size="sm" messages={{ more: 'Other ways to send' }}>
          Send
        </SplitButton>
        <SplitButton variant="secondary" items={MENU} size="lg" menuDisabled>
          Menu off
        </SplitButton>
        <SplitButton variant="primary" tone="danger" items={MENU} side="top" align="start">
          Delete
        </SplitButton>
        <SplitButton variant="primary" items={MENU} loading>
          Saving
        </SplitButton>
        <SplitButton items={MENU} disabled>
          Off
        </SplitButton>
      </section>
      <section id="mode">
        <ColorModeSwitch onChange={said('mode')} />
        <ColorModeSwitch modes={['light', 'dark']} iconOnly={false} size="sm" messages={MODE_GERMAN} target={MODE_BOX} />
      </section>
      <section id="list">
        <Button onPress={() => controller.scrollToIndex(5000, { align: 'start' })}>Go to 5001</Button>
        <Button onPress={() => controller.scrollToIndex(9999)}>Go to the end</Button>
        <Button onPress={() => setLines((now) => now.slice(0, 5))}>Keep five</Button>
        <Button onPress={() => setLines((now) => [...makeOlder(10), ...now])}>Ten above</Button>
        <VirtualScroller label="Lines" items={lines} itemKey={lineKey} estimate={40} gap={4} height={320} controller={controller} onEndReached={() => change('end', String(lines.length))}>
          {(line, index) => (
            <div className="ui-line">
              <b>{index + 1}</b> {line.text} <button type="button">Open {line.id}</button>
            </div>
          )}
        </VirtualScroller>
      </section>
      <section id="rtl">
        <Direction dir="rtl">
          <TimePicker aria-label="RTL time" defaultValue="09:00" />
          <MonthPicker aria-label="RTL month" defaultValue="2026-12" />
          <SplitButton variant="primary" items={MENU}>
            RTL split
          </SplitButton>
        </Direction>
        <Button onPress={() => setOpen(true)}>Open dialog</Button>
      </section>
      <Dialog open={open} onOpenChange={setOpen} title="Plan">
        <TimePicker aria-label="Dialog time" />
        <MonthPicker aria-label="Dialog month" />
        <SearchInput aria-label="Dialog search" defaultValue="plan" />
      </Dialog>
    </main>
  );
}

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
mountPage({ unmount: () => root.unmount() });
