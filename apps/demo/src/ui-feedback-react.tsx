/** UI kit feedback and dates, React. StrictMode, so a double mount shows. */
import { Button, Calendar, createToaster, DatePicker, type DateRange, Dialog, Direction, Pagination, Progress, Select, toast, Toaster, type ToastPosition, useDirection } from '@flowact/ui-react';
import { type ComponentProps, StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { booked, CANCELLABLE, change, files, GERMAN, mountPage, pageHref, PROMISE, routed, said, STAY, submitted, taken, wait, weekend } from './ui-feedback-setup.ts';

const second = createToaster({ duration: 1000 });
/** Stands in for the link of a router. */
const RouterLink = (props: ComponentProps<'a'>) => <a data-router="" {...props} />;
const Shown = () => <span id="direction">{useDirection()}</span>;

function Page() {
  const [position, setPosition] = useState<ToastPosition>('bottom-end');
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(6);
  const [loaded, setLoaded] = useState(false);
  const [due, setDue] = useState<string | null>('2026-12-24');
  const [trip, setTrip] = useState<DateRange | null>({ start: '2026-12-28', end: '2027-01-05' });
  return (
    <main className="ui-basics">
      <section id="toasts">
        <Button onPress={() => toast('Saved')}>Plain</Button>
        <Button onPress={() => toast.info('A new version is out', { description: 'Reload to get it.' })}>Info</Button>
        <Button onPress={() => toast.success('Task saved')}>Success</Button>
        <Button onPress={() => toast.warning('Storage is almost full')}>Warning</Button>
        <Button onPress={() => toast.danger('The task was not saved')}>Danger</Button>
        <Button onPress={() => toast.loading('Working', { id: 'work' })}>Loading</Button>
        <Button onPress={() => toast.update('work', { tone: 'success', title: 'Done' })}>Update</Button>
        <Button onPress={() => toast('Task deleted', { action: { label: 'Undo', onPress: () => change('toast', 'undo') } })}>Action</Button>
        <Button onPress={() => toast('Report ready', { action: { label: 'Open', href: '#report' } })}>Link</Button>
        <Button onPress={() => toast('Read this', { duration: Infinity, dismissible: false })}>Stay</Button>
        <Button onPress={() => toast.promise(wait(1000), PROMISE)}>Promise</Button>
        <Button onPress={() => toast.promise(() => wait(1000, true), PROMISE)}>Failing promise</Button>
        <Button onPress={() => toast.promise(wait(1200), CANCELLABLE)}>Cancellable</Button>
        <Button onPress={() => toast.dismiss()}>Dismiss all</Button>
        <Button onPress={() => setPosition('top-center')}>Move to top</Button>
        <Button onPress={() => second('From the second queue')}>Second queue</Button>
        <Button onPress={() => setOpen(true)}>Open dialog</Button>
        <Button onPress={() => void wait(1000).then(() => setLoaded(true))}>Load booked days</Button>
      </section>
      <section id="progress">
        <Progress label="Upload" value={40} showValue />
        <Progress label="Files" value={3} max={12} formatValue={files} showValue tone="success" />
        <Progress label="Import" value={null} />
        <Progress label="Counting" value={null} formatValue={files} showValue tone="info" size="sm" />
        <Progress label="Hidden name" hideLabel value={100} tone="danger" size="sm" />
        <Progress label="Budget" value={80} tone="warning" id="budget" data-kind="money" />
      </section>
      <section id="pagination">
        <Pagination total={195} page={page} onPageChange={(next) => (change('page', String(next)), setPage(next))} />
        <Pagination aria-label="Results" pageCount={20} defaultPage={10} siblings={2} boundaries={2} showEnds iconOnly size="sm" getHref={pageHref} />
        <Pagination aria-label="Routed" pageCount={5} getHref={pageHref} linkAs={RouterLink} onNavigate={routed} />
        <Pagination aria-label="Seiten" pageCount={3} disabled messages={{ previous: 'Zurück', previousText: 'Zurück', next: 'Weiter', nextText: 'Weiter', page: (n) => `Seite ${n}` }} />
      </section>
      <section id="direction-part">
        <Direction dir="rtl">
          <Shown />
          <Select items={[{ value: 'a', label: 'Alpha' }]} value={null} onChange={() => {}} aria={{ 'aria-label': 'RTL select' }} />
          <DatePicker aria-label="RTL date" defaultValue="2026-12-24" />
          <Calendar aria-label="RTL calendar" defaultValue="2026-12-24" />
          <Pagination aria-label="RTL pages" pageCount={5} />
        </Direction>
      </section>
      <form id="dates" onSubmit={(event) => submitted(event.nativeEvent)}>
        <label htmlFor="due">Due</label>
        <DatePicker id="due" name="due" value={due} onChange={(next) => (said('due')(next), setDue(next))} required />
        <DatePicker aria-label="Workday" name="workday" defaultValue="2026-12-23" min="2026-12-07" max="2027-01-15" isDateDisabled={loaded ? booked : weekend} onChange={said('workday')} />
        <DatePicker aria-label="Trip" range name="from" endName="to" value={trip} onChange={(next) => (said('trip')(next), setTrip(next))} />
        <DatePicker aria-label="Frozen" value="2026-01-02" onChange={said('frozen')} />
        <DatePicker aria-label="Off" name="off" defaultValue="2026-12-24" disabled />
        <DatePicker aria-label="Read only" defaultValue="2026-12-24" readOnly />
        <DatePicker aria-label="Small" size="sm" clearable={false} defaultValue="2026-12-24" />
        <DatePicker aria-label="Large" size="lg" />
        <DatePicker aria-label="Termin" locale="de-DE" weekStart={1} weekNumbers messages={GERMAN} defaultValue="2026-12-24" />
        <DatePicker aria-label="Booking" range unbroken isDateDisabled={taken} />
        <Button type="submit">Send</Button>
        <Button type="reset">Reset</Button>
      </form>
      <section id="calendars">
        <Calendar aria-label="Day" defaultValue="2026-12-24" min="2026-12-07" isDateDisabled={weekend} onChange={said('day')} />
        <Calendar aria-label="Stay" range months={2} value={trip} onChange={(next) => (said('stay')(next), setTrip(next))} />
        <Calendar aria-label="Room" range unbroken isDateDisabled={taken} defaultValue={STAY} onChange={said('room')} />
        <Calendar aria-label="Closed" weekStart={0} disabled defaultValue="2026-12-24" weekNumbers />
      </section>
      <Dialog open={open} onOpenChange={setOpen} title="Pick a day">
        <Button onPress={() => toast('Over the dialog', { action: { label: 'Undo', onPress: () => change('toast', 'over') } })}>Toast from dialog</Button>
        <DatePicker aria-label="In dialog" />
        <Calendar aria-label="Dialog calendar" />
      </Dialog>
      <Toaster position={position} />
      <Toaster toaster={second} position="top-start" limit={2} expanded shortcut="alt+t" messages={{ region: 'Second' }} />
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
