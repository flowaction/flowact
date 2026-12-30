/** UI kit feedback and dates, Angular. */
import { Button, Calendar, createToaster, DatePicker, type DateRange, Dialog, Direction, Pagination, Progress, Select, toast, Toaster, type ToastPosition, useDirection } from '@flowact/ui-angular';
import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { booked, CANCELLABLE, change, files, GERMAN, mountPage, pageHref, PROMISE, routed, said, STAY, submitted, taken, wait, weekend } from './ui-feedback-setup.ts';

const second = createToaster({ duration: 1000 });

@Component({ selector: 'fs-shown-direction', template: '<span id="direction">{{ direction() }}</span>' })
export class ShownDirection {
  protected readonly direction = useDirection();
}

@Component({
  selector: 'fs-ui-feedback',
  imports: [Button, Calendar, DatePicker, Dialog, Direction, Pagination, Progress, Select, ShownDirection, Toaster],
  template: `<main class="ui-basics">
      <section id="toasts">
        <button fsButton (press)="plain()">Plain</button>
        <button fsButton (press)="info()">Info</button>
        <button fsButton (press)="success()">Success</button>
        <button fsButton (press)="warning()">Warning</button>
        <button fsButton (press)="danger()">Danger</button>
        <button fsButton (press)="loading()">Loading</button>
        <button fsButton (press)="update()">Update</button>
        <button fsButton (press)="action()">Action</button>
        <button fsButton (press)="link()">Link</button>
        <button fsButton (press)="stay()">Stay</button>
        <button fsButton (press)="promise()">Promise</button>
        <button fsButton (press)="failingPromise()">Failing promise</button>
        <button fsButton (press)="cancellable()">Cancellable</button>
        <button fsButton (press)="dismissAll()">Dismiss all</button>
        <button fsButton (press)="moveToTop()">Move to top</button>
        <button fsButton (press)="secondQueue()">Second queue</button>
        <button fsButton (press)="openDialog()">Open dialog</button>
        <button fsButton (press)="load()">Load booked days</button>
      </section>
      <section id="progress">
        <fs-progress label="Upload" [value]="40" showValue />
        <fs-progress label="Files" [value]="3" [max]="12" [formatValue]="files" showValue tone="success" />
        <fs-progress label="Import" [value]="null" />
        <fs-progress label="Counting" [value]="null" [formatValue]="files" showValue tone="info" size="sm" />
        <fs-progress label="Hidden name" hideLabel [value]="100" tone="danger" size="sm" />
        <fs-progress label="Budget" [value]="80" tone="warning" id="budget" data-kind="money" />
      </section>
      <section id="pagination">
        <fs-pagination [total]="195" [page]="page()" (pageChange)="change('page', '' + $event); page.set($event)" />
        <fs-pagination label="Results" [pageCount]="20" [defaultPage]="10" [siblings]="2" [boundaries]="2" showEnds iconOnly size="sm" [getHref]="pageHref" />
        <fs-pagination label="Routed" [pageCount]="5" [getHref]="pageHref" (navigate)="routed($event.value, $event.event)" />
        <fs-pagination label="Seiten" [pageCount]="3" disabled [messages]="seiten" />
      </section>
      <section id="direction-part">
        <div fsDirection dir="rtl">
          <fs-shown-direction />
          <fs-select [items]="items" [value]="null" [aria]="{ 'aria-label': 'RTL select' }" />
          <fs-date-picker [aria]="{ 'aria-label': 'RTL date' }" defaultValue="2026-12-24" />
          <fs-calendar [aria]="{ 'aria-label': 'RTL calendar' }" defaultValue="2026-12-24" />
          <fs-pagination label="RTL pages" [pageCount]="5" />
        </div>
      </section>
      <form id="dates" (submit)="submitted($event)">
        <label for="due">Due</label>
        <fs-date-picker [aria]="{ id: 'due' }" name="due" [value]="due()" (valueChange)="said('due')($event); due.set($any($event))" required />
        <fs-date-picker [aria]="{ 'aria-label': 'Workday' }" name="workday" defaultValue="2026-12-23" min="2026-12-07" max="2027-01-15" [isDateDisabled]="loaded() ? booked : weekend" (valueChange)="said('workday')($event)" />
        <fs-date-picker [aria]="{ 'aria-label': 'Trip' }" range name="from" endName="to" [value]="trip()" (valueChange)="said('trip')($event); trip.set($any($event))" />
        <fs-date-picker [aria]="{ 'aria-label': 'Frozen' }" value="2026-01-02" (valueChange)="said('frozen')($event)" />
        <fs-date-picker [aria]="{ 'aria-label': 'Off' }" name="off" defaultValue="2026-12-24" disabled />
        <fs-date-picker [aria]="{ 'aria-label': 'Read only' }" defaultValue="2026-12-24" readOnly />
        <fs-date-picker [aria]="{ 'aria-label': 'Small' }" size="sm" [clearable]="false" defaultValue="2026-12-24" />
        <fs-date-picker [aria]="{ 'aria-label': 'Large' }" size="lg" />
        <fs-date-picker [aria]="{ 'aria-label': 'Termin' }" locale="de-DE" [weekStart]="1" weekNumbers [messages]="GERMAN" defaultValue="2026-12-24" />
        <fs-date-picker [aria]="{ 'aria-label': 'Booking' }" range unbroken [isDateDisabled]="taken" />
        <button fsButton type="submit">Send</button>
        <button fsButton type="reset">Reset</button>
      </form>
      <section id="calendars">
        <fs-calendar [aria]="{ 'aria-label': 'Day' }" defaultValue="2026-12-24" min="2026-12-07" [isDateDisabled]="weekend" (valueChange)="said('day')($event)" />
        <fs-calendar [aria]="{ 'aria-label': 'Stay' }" range [months]="2" [value]="trip()" (valueChange)="said('stay')($event); trip.set($any($event))" />
        <fs-calendar [aria]="{ 'aria-label': 'Room' }" range unbroken [isDateDisabled]="taken" [defaultValue]="STAY" (valueChange)="said('room')($event)" />
        <fs-calendar [aria]="{ 'aria-label': 'Closed' }" [weekStart]="0" disabled defaultValue="2026-12-24" weekNumbers />
      </section>
      <fs-dialog [open]="open()" (openChange)="open.set($event)" title="Pick a day">
        <button fsButton (press)="toastFromDialog()">Toast from dialog</button>
        <fs-date-picker [aria]="{ 'aria-label': 'In dialog' }" />
        <fs-calendar [aria]="{ 'aria-label': 'Dialog calendar' }" />
      </fs-dialog>
      <fs-toaster [position]="position()" />
      <fs-toaster [toaster]="second" position="top-start" [limit]="2" expanded shortcut="alt+t" [messages]="secondMessages" />
    </main>`,
})
export class PageComponent {
  protected readonly position = signal<ToastPosition>('bottom-end');
  protected readonly open = signal(false);
  protected readonly page = signal(6);
  protected readonly loaded = signal(false);
  protected readonly due = signal<string | null>('2026-12-24');
  protected readonly trip = signal<DateRange | null>({ start: '2026-12-28', end: '2027-01-05' });
  protected readonly second = second;
  protected readonly files = files;
  protected readonly GERMAN = GERMAN;
  protected readonly pageHref = pageHref;
  protected readonly routed = routed;
  protected readonly weekend = weekend;
  protected readonly booked = booked;
  protected load(): void {
    void wait(1000).then(() => this.loaded.set(true));
  }
  protected readonly taken = taken;
  protected readonly STAY = STAY;
  protected readonly change = change;
  protected readonly said = said;
  protected readonly submitted = submitted;
  protected readonly seiten = { previous: 'Zurück', previousText: 'Zurück', next: 'Weiter', nextText: 'Weiter', page: (n: number) => `Seite ${n}` };
  protected readonly items = [{ value: 'a', label: 'Alpha' }];
  protected readonly secondMessages = { region: 'Second' };

  protected plain(): void {
    toast('Saved');
  }

  protected info(): void {
    toast.info('A new version is out', { description: 'Reload to get it.' });
  }

  protected success(): void {
    toast.success('Task saved');
  }

  protected warning(): void {
    toast.warning('Storage is almost full');
  }

  protected danger(): void {
    toast.danger('The task was not saved');
  }

  protected loading(): void {
    toast.loading('Working', { id: 'work' });
  }

  protected update(): void {
    toast.update('work', { tone: 'success', title: 'Done' });
  }

  protected action(): void {
    toast('Task deleted', { action: { label: 'Undo', onPress: () => change('toast', 'undo') } });
  }

  protected link(): void {
    toast('Report ready', { action: { label: 'Open', href: '#report' } });
  }

  protected stay(): void {
    toast('Read this', { duration: Infinity, dismissible: false });
  }

  protected promise(): void {
    toast.promise(wait(1000), PROMISE);
  }

  protected failingPromise(): void {
    toast.promise(() => wait(1000, true), PROMISE);
  }

  protected cancellable(): void {
    toast.promise(wait(1200), CANCELLABLE);
  }

  protected dismissAll(): void {
    toast.dismiss();
  }

  protected moveToTop(): void {
    this.position.set('top-center');
  }

  protected secondQueue(): void {
    second('From the second queue');
  }

  protected openDialog(): void {
    this.open.set(true);
  }

  protected toastFromDialog(): void {
    toast('Over the dialog', { action: { label: 'Undo', onPress: () => change('toast', 'over') } });
  }
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
