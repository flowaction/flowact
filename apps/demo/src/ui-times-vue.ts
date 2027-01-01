/** UI kit times and more, Vue. */
import { Button, Calendar, ColorModeSwitch, Combobox, DatePicker, type DateRange, DateTimePicker, Dialog, Direction, Field, Form, MonthPicker, SearchInput, Select, SkipLink, SplitButton, TimePicker, VirtualScroller } from '@flowact/ui-vue';
import { createApp, defineComponent, h, ref, shallowRef } from 'vue';
import { change, chosen, controller, DAYS, early, type Line, lineKey, lunch, makeLines, makeOlder, MENU, MODE_BOX, MODE_GERMAN, MONTH_GERMAN, mountPage, NOW, RANGES, said, submitted, summer, TIME_GERMAN, weekend, WHO } from './ui-times-setup.ts';

const Page = defineComponent({
  setup() {
    const start = ref<string | null>('09:30');
    const due = ref<string | null>('2026-12-24T14:00');
    const month = ref<string | null>('2026-12');
    const trip = shallowRef<DateRange | null>({ start: '2026-12-14', end: '2026-12-18' });
    const lines = shallowRef(makeLines(10_000));
    const query = ref('');
    const open = ref(false);
    return () =>
      h('main', { class: 'ui-basics', id: 'content' }, [
        h(SkipLink, { target: 'content' }),
        h(SkipLink, { target: 'search' }, () => 'Skip to search'),
        h('form', { id: 'times', class: 'ui-fields', onSubmit: submitted }, [
          h('section', [
            h('label', { for: 'start' }, 'Start'),
            h(TimePicker, { id: 'start', name: 'start', modelValue: start.value, 'onUpdate:modelValue': (next: string | null) => (said('start')(next), (start.value = next)), required: true }),
            h(TimePicker, { 'aria-label': 'Frozen time', modelValue: '08:00', 'onUpdate:modelValue': said('frozen') }),
            h(TimePicker, { 'aria-label': 'Office hours', name: 'office', min: '09:00', max: '18:00', step: 15, isTimeDisabled: lunch, 'onUpdate:modelValue': said('office') }),
            h(TimePicker, { 'aria-label': 'Night shift', min: '22:00', max: '06:00' }),
            h(TimePicker, { 'aria-label': 'Twelve hours', hourCycle: 12, defaultValue: '15:45', locale: 'en-US' }),
            h(TimePicker, { 'aria-label': 'Lap', name: 'lap', seconds: true, hourCycle: 24, defaultValue: '00:01:30', 'onUpdate:modelValue': said('lap') }),
            h(TimePicker, { 'aria-label': 'Alarm', picker: 'clock', defaultValue: '07:00' }),
            h(TimePicker, { 'aria-label': 'Typed only', picker: false, clearable: false, defaultValue: '10:10' }),
            h(TimePicker, { 'aria-label': 'Preset time', presets: NOW, max: '22:00' }),
            h(TimePicker, { locale: 'de-DE', messages: TIME_GERMAN, defaultValue: '16:20' }),
            h(TimePicker, { 'aria-label': 'Small time', size: 'sm', defaultValue: '09:00' }),
            h(TimePicker, { 'aria-label': 'Large time', size: 'lg', defaultValue: '09:00' }),
            h(TimePicker, { 'aria-label': 'Disabled time', name: 'off', disabled: true, defaultValue: '09:00' }),
            h(TimePicker, { 'aria-label': 'Read-only time', name: 'fixed', readOnly: true, defaultValue: '09:00' }),
          ]),
          h('section', [
            h('label', { for: 'due' }, 'Due'),
            h(DateTimePicker, { id: 'due', name: 'due', modelValue: due.value, 'onUpdate:modelValue': (next: string | null) => (said('due')(next), (due.value = next)), required: true }),
            h(DateTimePicker, { 'aria-label': 'Meeting', name: 'meeting', min: '2026-12-21T09:00', max: '2027-01-08T17:00', step: 30, isDateDisabled: weekend, isTimeDisabled: early, 'onUpdate:modelValue': said('meeting'), weekStart: 1, weekNumbers: true }),
            h(DateTimePicker, { 'aria-label': 'Whole days', min: '2026-12-21', max: '2026-12-22', 'onUpdate:modelValue': said('whole') }),
            h(DateTimePicker, { 'aria-label': 'In UTC', defaultValue: '2026-12-24T09:00:00Z' }),
            h(TimePicker, { 'aria-label': 'With words', defaultValue: '09:30 PM' }),
            h(DateTimePicker, { 'aria-label': 'Logged at', name: 'logged', seconds: true, hourCycle: 24, defaultValue: '2026-12-24T08:00:00' }),
            h(DateTimePicker, { 'aria-label': 'Clock and date', picker: 'clock', defaultValue: '2026-12-24T08:00' }),
            h(DateTimePicker, { 'aria-label': 'Read-only date and time', readOnly: true, defaultValue: '2026-12-24T08:00' }),
            h(DateTimePicker, { 'aria-label': 'Disabled date and time', disabled: true, defaultValue: '2026-12-24T08:00', size: 'sm' }),
            h(Field, { label: 'Reminder', description: 'In a Field', required: true }, () => h(DateTimePicker, { name: 'reminder' })),
            h(Field, { label: 'Opens', required: true }, () => h(TimePicker, { name: 'opens' })),
          ]),
          h('section', [
            h('label', { for: 'month' }, 'Billing month'),
            h(MonthPicker, { id: 'month', name: 'month', modelValue: month.value, 'onUpdate:modelValue': (next: string | null) => (said('month')(next), (month.value = next)), required: true }),
            h(MonthPicker, { 'aria-label': 'Frozen month', modelValue: '2026-06', 'onUpdate:modelValue': said('frozen-month') }),
            h(MonthPicker, { 'aria-label': 'Report month', name: 'report', min: '2026-03', max: '2027-02', isMonthDisabled: summer, placeholder: 'Any month', 'onUpdate:modelValue': said('report') }),
            h(MonthPicker, { locale: 'de-DE', messages: MONTH_GERMAN, size: 'sm' }),
            h(MonthPicker, { 'aria-label': 'Thai month', locale: 'th-TH', defaultValue: '2026-12' }),
            h(MonthPicker, { 'aria-label': 'Large month', size: 'lg', clearable: false, defaultValue: '2026-12' }),
            h(MonthPicker, { 'aria-label': 'Disabled month', disabled: true, defaultValue: '2026-12' }),
            h(MonthPicker, { 'aria-label': 'Read-only month', readOnly: true, defaultValue: '2026-12' }),
            h(Field, { label: 'Expiry', required: true }, () => h(MonthPicker, { name: 'expiry' })),
            h(DatePicker, { 'aria-label': 'Trip', range: true, name: 'trip', presets: RANGES, max: '2026-12-31', modelValue: trip.value, 'onUpdate:modelValue': (next) => (said('trip')(next), (trip.value = next as DateRange | null)) }),
            h(DatePicker, { 'aria-label': 'Day with presets', presets: DAYS, 'onUpdate:modelValue': said('day') }),
            h(Button, { type: 'submit', variant: 'primary' }, () => 'Send'),
            h(Button, { type: 'reset' }, () => 'Reset'),
          ]),
        ]),
        h('form', { id: 'periods', class: 'ui-fields', onSubmit: submitted }, [
          h(DatePicker, { 'aria-label': 'US week', unit: 'week', locale: 'en-US', name: 'us', defaultValue: '2026-12-30', 'onUpdate:modelValue': said('us') }),
          h(DatePicker, { 'aria-label': 'ISO week', unit: 'week', locale: 'en-GB', name: 'iso', min: '2026-12-02', max: '2027-01-13', defaultValue: '2026-12-30', 'onUpdate:modelValue': said('iso') }),
          h(Calendar, { 'aria-label': 'Open week', unit: 'week', locale: 'en-GB', name: 'open', defaultValue: '2026-12-30', 'onUpdate:modelValue': said('open') }),
          h(MonthPicker, { 'aria-label': 'Quarter', unit: 'quarter', name: 'quarter', max: '2027-05', defaultValue: '2026-11', 'onUpdate:modelValue': said('quarter') }),
        ]),
        h(Form, { id: 'fields', class: 'ui-fields', onSubmit: said('fields') }, () => [
          h(Field, { label: 'Ship by', name: 'ship', required: true }, () => h(DatePicker)),
          h(Field, { label: 'Stay', name: 'stay', required: true }, () => h(DatePicker, { range: true })),
          h(Field, { label: 'Doors', name: 'doors', required: true }, () => h(TimePicker, { seconds: true })),
          h(Field, { label: 'Call', name: 'call', required: true }, () => h(DateTimePicker)),
          h(Field, { label: 'Paid in', name: 'paid', required: true }, () => h(MonthPicker)),
          h(Field, { label: 'Day off', name: 'off', required: true }, () => h(Calendar)),
          h(Field, { label: 'Who', name: 'who', required: true }, () => h(Combobox, { multiple: true, items: WHO })),
          h(Field, { label: 'Team', name: 'team' }, () => h(Select, { multiple: true, items: WHO })),
          h(Button, { type: 'submit' }, () => 'Send the fields'),
        ]),
        h('section', { id: 'search', class: 'ui-fields' }, [
          h(SearchInput, { 'aria-label': 'Find a line', modelValue: query.value, 'onUpdate:modelValue': (next: string) => (change('query', next), (query.value = next)), onSearch: said('search'), placeholder: 'Find a line' }),
          h(SearchInput, { delay: 300, size: 'sm', onSearch: said('delayed') }),
          h(SearchInput, { 'aria-label': 'Busy search', loading: true, defaultValue: 'gantt', size: 'lg' }),
          h(SearchInput, { 'aria-label': 'Plain search', clearable: false, defaultValue: 'grid', messages: { clear: 'Leeren' } }),
        ]),
        h('section', { id: 'split' }, [
          h(SplitButton, { variant: 'primary', items: MENU, onPress: () => change('press', 'save'), onSelect: chosen }, () => 'Save'),
          h(SplitButton, { items: MENU, size: 'sm', messages: { more: 'Other ways to send' } }, () => 'Send'),
          h(SplitButton, { variant: 'secondary', items: MENU, size: 'lg', menuDisabled: true }, () => 'Menu off'),
          h(SplitButton, { variant: 'primary', tone: 'danger', items: MENU, side: 'top', align: 'start' }, () => 'Delete'),
          h(SplitButton, { variant: 'primary', items: MENU, loading: true }, () => 'Saving'),
          h(SplitButton, { items: MENU, disabled: true }, () => 'Off'),
        ]),
        h('section', { id: 'mode' }, [
          h(ColorModeSwitch, { 'onUpdate:modelValue': said('mode') }),
          h(ColorModeSwitch, { modes: ['light', 'dark'], iconOnly: false, size: 'sm', messages: MODE_GERMAN, target: MODE_BOX }),
        ]),
        h('section', { id: 'list' }, [
          h(Button, { onPress: () => controller.scrollToIndex(5000, { align: 'start' }) }, () => 'Go to 5001'),
          h(Button, { onPress: () => controller.scrollToIndex(9999) }, () => 'Go to the end'),
          h(Button, { onPress: () => (lines.value = lines.value.slice(0, 5)) }, () => 'Keep five'),
          h(Button, { onPress: () => (lines.value = [...makeOlder(10), ...lines.value]) }, () => 'Ten above'),
          h(
            VirtualScroller,
            { label: 'Lines', items: lines.value, itemKey: lineKey, estimate: 40, gap: 4, height: 320, controller, onEndReached: () => change('end', String(lines.value.length)) },
            { default: ({ item, index }: { item: Line; index: number }) => h('div', { class: 'ui-line' }, [h('b', index + 1), ` ${item.text} `, h('button', { type: 'button' }, `Open ${item.id}`)]) },
          ),
        ]),
        h('section', { id: 'rtl' }, [
          h(Direction, { dir: 'rtl' }, () => [
            h(TimePicker, { 'aria-label': 'RTL time', defaultValue: '09:00' }),
            h(MonthPicker, { 'aria-label': 'RTL month', defaultValue: '2026-12' }),
            h(SplitButton, { variant: 'primary', items: MENU }, () => 'RTL split'),
          ]),
          h(Button, { onPress: () => (open.value = true) }, () => 'Open dialog'),
        ]),
        h(Dialog, { open: open.value, 'onUpdate:open': (next: boolean) => (open.value = next), title: 'Plan' }, () => [
          h(TimePicker, { 'aria-label': 'Dialog time' }),
          h(MonthPicker, { 'aria-label': 'Dialog month' }),
          h(SearchInput, { 'aria-label': 'Dialog search', defaultValue: 'plan' }),
        ]),
      ]);
  },
});

const app = createApp(Page);
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
