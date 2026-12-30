/** UI kit feedback and dates, Vue. */
import { Button, Calendar, createToaster, DatePicker, type DateRange, Dialog, Direction, Pagination, Progress, Select, toast, Toaster, type ToastPosition, useDirection } from '@flowact/ui-vue';
import { createApp, defineComponent, h, ref, shallowRef } from 'vue';
import { booked, CANCELLABLE, change, files, GERMAN, mountPage, pageHref, PROMISE, routed, said, STAY, submitted, taken, wait, weekend } from './ui-feedback-setup.ts';

const second = createToaster({ duration: 1000 });
/** Stands in for the link of a router. */
const RouterLink = defineComponent((_, { slots }) => () => h('a', { 'data-router': '' }, slots.default?.()));
const Shown = defineComponent({
  setup() {
    const direction = useDirection();
    return () => h('span', { id: 'direction' }, direction.value);
  },
});

const Page = defineComponent({
  setup() {
    const position = ref<ToastPosition>('bottom-end');
    const open = ref(false);
    const page = ref(6);
    const loaded = ref(false);
    const due = ref<string | null>('2026-12-24');
    const trip = shallowRef<DateRange | null>({ start: '2026-12-28', end: '2027-01-05' });
    return () =>
      h('main', { class: 'ui-basics' }, [
        h('section', { id: 'toasts' }, [
          h(Button, { onPress: () => toast('Saved') }, () => 'Plain'),
          h(Button, { onPress: () => toast.info('A new version is out', { description: 'Reload to get it.' }) }, () => 'Info'),
          h(Button, { onPress: () => toast.success('Task saved') }, () => 'Success'),
          h(Button, { onPress: () => toast.warning('Storage is almost full') }, () => 'Warning'),
          h(Button, { onPress: () => toast.danger('The task was not saved') }, () => 'Danger'),
          h(Button, { onPress: () => toast.loading('Working', { id: 'work' }) }, () => 'Loading'),
          h(Button, { onPress: () => toast.update('work', { tone: 'success', title: 'Done' }) }, () => 'Update'),
          h(Button, { onPress: () => toast('Task deleted', { action: { label: 'Undo', onPress: () => change('toast', 'undo') } }) }, () => 'Action'),
          h(Button, { onPress: () => toast('Report ready', { action: { label: 'Open', href: '#report' } }) }, () => 'Link'),
          h(Button, { onPress: () => toast('Read this', { duration: Infinity, dismissible: false }) }, () => 'Stay'),
          h(Button, { onPress: () => toast.promise(wait(1000), PROMISE) }, () => 'Promise'),
          h(Button, { onPress: () => toast.promise(() => wait(1000, true), PROMISE) }, () => 'Failing promise'),
          h(Button, { onPress: () => toast.promise(wait(1200), CANCELLABLE) }, () => 'Cancellable'),
          h(Button, { onPress: () => toast.dismiss() }, () => 'Dismiss all'),
          h(Button, { onPress: () => (position.value = 'top-center') }, () => 'Move to top'),
          h(Button, { onPress: () => second('From the second queue') }, () => 'Second queue'),
          h(Button, { onPress: () => (open.value = true) }, () => 'Open dialog'),
          h(Button, { onPress: () => void wait(1000).then(() => (loaded.value = true)) }, () => 'Load booked days'),
        ]),
        h('section', { id: 'progress' }, [
          h(Progress, { label: 'Upload', value: 40, showValue: true }),
          h(Progress, { label: 'Files', value: 3, max: 12, formatValue: files, showValue: true, tone: 'success' }),
          h(Progress, { label: 'Import', value: null }),
          h(Progress, { label: 'Counting', value: null, formatValue: files, showValue: true, tone: 'info', size: 'sm' }),
          h(Progress, { label: 'Hidden name', hideLabel: true, value: 100, tone: 'danger', size: 'sm' }),
          h(Progress, { label: 'Budget', value: 80, tone: 'warning', id: 'budget', 'data-kind': 'money' }),
        ]),
        h('section', { id: 'pagination' }, [
          h(Pagination, { total: 195, page: page.value, 'onUpdate:page': (next: number) => (change('page', String(next)), (page.value = next)) }),
          h(Pagination, { 'aria-label': 'Results', pageCount: 20, defaultPage: 10, siblings: 2, boundaries: 2, showEnds: true, iconOnly: true, size: 'sm', getHref: pageHref }),
          h(Pagination, { 'aria-label': 'Routed', pageCount: 5, getHref: pageHref, linkAs: RouterLink, onNavigate: routed }),
          h(Pagination, { 'aria-label': 'Seiten', pageCount: 3, disabled: true, messages: { previous: 'Zurück', previousText: 'Zurück', next: 'Weiter', nextText: 'Weiter', page: (n) => `Seite ${n}` } }),
        ]),
        h('section', { id: 'direction-part' }, [
          h(Direction, { dir: 'rtl' }, () => [
            h(Shown),
            h(Select, { items: [{ value: 'a', label: 'Alpha' }], modelValue: null, 'onUpdate:modelValue': () => {}, aria: { 'aria-label': 'RTL select' } }),
            h(DatePicker, { 'aria-label': 'RTL date', defaultValue: '2026-12-24' }),
            h(Calendar, { 'aria-label': 'RTL calendar', defaultValue: '2026-12-24' }),
            h(Pagination, { 'aria-label': 'RTL pages', pageCount: 5 }),
          ]),
        ]),
        h('form', { id: 'dates', onSubmit: submitted }, [
          h('label', { for: 'due' }, 'Due'),
          h(DatePicker, { id: 'due', name: 'due', modelValue: due.value, 'onUpdate:modelValue': (next: string | DateRange | null) => (said('due')(next), (due.value = next as string | null)), required: true }),
          h(DatePicker, { 'aria-label': 'Workday', name: 'workday', defaultValue: '2026-12-23', min: '2026-12-07', max: '2027-01-15', isDateDisabled: loaded.value ? booked : weekend, 'onUpdate:modelValue': said('workday') }),
          h(DatePicker, { 'aria-label': 'Trip', range: true, name: 'from', endName: 'to', modelValue: trip.value, 'onUpdate:modelValue': (next: string | DateRange | null) => (said('trip')(next), (trip.value = next as DateRange | null)) }),
          h(DatePicker, { 'aria-label': 'Frozen', modelValue: '2026-01-02', 'onUpdate:modelValue': said('frozen') }),
          h(DatePicker, { 'aria-label': 'Off', name: 'off', defaultValue: '2026-12-24', disabled: true }),
          h(DatePicker, { 'aria-label': 'Read only', defaultValue: '2026-12-24', readOnly: true }),
          h(DatePicker, { 'aria-label': 'Small', size: 'sm', clearable: false, defaultValue: '2026-12-24' }),
          h(DatePicker, { 'aria-label': 'Large', size: 'lg' }),
          h(DatePicker, { 'aria-label': 'Termin', locale: 'de-DE', weekStart: 1, weekNumbers: true, messages: GERMAN, defaultValue: '2026-12-24' }),
          h(DatePicker, { 'aria-label': 'Booking', range: true, unbroken: true, isDateDisabled: taken }),
          h(Button, { type: 'submit' }, () => 'Send'),
          h(Button, { type: 'reset' }, () => 'Reset'),
        ]),
        h('section', { id: 'calendars' }, [
          h(Calendar, { 'aria-label': 'Day', defaultValue: '2026-12-24', min: '2026-12-07', isDateDisabled: weekend, 'onUpdate:modelValue': said('day') }),
          h(Calendar, { 'aria-label': 'Stay', range: true, months: 2, modelValue: trip.value, 'onUpdate:modelValue': (next: string | DateRange | null) => (said('stay')(next), (trip.value = next as DateRange | null)) }),
          h(Calendar, { 'aria-label': 'Room', range: true, unbroken: true, isDateDisabled: taken, defaultValue: STAY, 'onUpdate:modelValue': said('room') }),
          h(Calendar, { 'aria-label': 'Closed', weekStart: 0, disabled: true, defaultValue: '2026-12-24', weekNumbers: true }),
        ]),
        h(Dialog, { open: open.value, 'onUpdate:open': (next: boolean) => (open.value = next), title: 'Pick a day' }, () => [
          h(Button, { onPress: () => toast('Over the dialog', { action: { label: 'Undo', onPress: () => change('toast', 'over') } }) }, () => 'Toast from dialog'),
          h(DatePicker, { 'aria-label': 'In dialog' }),
          h(Calendar, { 'aria-label': 'Dialog calendar' }),
        ]),
        h(Toaster, { position: position.value }),
        h(Toaster, { toaster: second, position: 'top-start', limit: 2, expanded: true, shortcut: 'alt+t', messages: { region: 'Second' } }),
      ]);
  },
});

const app = createApp(Page);
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
