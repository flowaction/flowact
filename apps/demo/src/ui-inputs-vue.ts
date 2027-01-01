/** UI kit inputs, Vue: the sections of ui-inputs-react.tsx. */
import { Button, ColorPicker, Field, FileUpload, Form, NumberInput, OtpInput, Rating, Slider, TagsInput, type FormValues, type RejectedFile } from '@flowact/ui-vue';
import { createApp, defineComponent, h, shallowRef } from 'vue';
import { change, mountPage } from './ui-basics-setup.ts';
import { COLOR_WORDS, EARLY_LATE, EURO, FILES, FILE_WORDS, HEART, HEX, KEPT, PERCENT, QUARTERS, RANGE_WORDS, SCORE_WORDS, SIZES, STEP_WORDS, SWATCHES, TAG_WORDS, degrees, names, noDraft, refuse, sent, fileStatus, tidy } from './ui-inputs-setup.ts';

const Page = defineComponent({
  setup() {
    const guests = shallowRef<number | null>(2);
    const volume = shallowRef<number>(40);
    const budget = shallowRef<readonly number[]>([20, 60]);
    const code = shallowRef<string>('');
    const score = shallowRef<number | null>(null);
    const skills = shallowRef<readonly string[]>(['type', 'color']);
    const files = shallowRef<readonly File[]>(FILES);
    const accent = shallowRef<string | null>('#0091ff');
    return () =>
      h('main', { class: 'ui-inputs' }, [
        h('section', { id: 'number' }, [
          h('h2', 'NumberInput'),
          h(NumberInput, { 'aria-label': 'Guests', modelValue: guests.value, 'onUpdate:modelValue': (next: number | null) => (change('guests', String(next)), (guests.value = next)), onChangeEnd: (next: number | null) => change('guests-end', String(next)), min: 0, max: 12 }),
          h(NumberInput, { 'aria-label': 'Price', format: EURO, locale: 'de-DE', step: 0.5, defaultValue: 1234.5 }),
          h(NumberInput, { 'aria-label': 'Discount', format: PERCENT, step: 0.05, min: 0, max: 1, defaultValue: 0.25, wheel: true }),
          h(NumberInput, { 'aria-label': 'Weight', prefix: 'about', suffix: 'kg', largeStep: 5, placeholder: '0', size: 'sm' }),
          h(NumberInput, { 'aria-label': 'Copies', stepper: 'sides', size: 'lg', defaultValue: 1, messages: STEP_WORDS }),
          h(NumberInput, { 'aria-label': 'Year', stepper: 'none', format: { useGrouping: false }, defaultValue: 2026 }),
          h(NumberInput, { 'aria-label': 'Cost', format: EURO, max: 50, defaultValue: 20, 'onUpdate:modelValue': (next: number | null) => change('cost', String(next)), onChangeEnd: (next: number | null) => change('cost-end', String(next)) }),
          h(NumberInput, { 'aria-label': 'Wrong number', invalid: true, defaultValue: 3 }),
          h(NumberInput, { 'aria-label': 'Fixed number', readOnly: true, defaultValue: 7 }),
          h(NumberInput, { 'aria-label': 'Number off', disabled: true, defaultValue: 7 }),
        ]),
        h('section', { id: 'slider' }, [
          h('h2', 'Slider'),
          h(Slider, { 'aria-label': 'Volume', modelValue: volume.value, 'onUpdate:modelValue': (next: number) => (change('volume', String(next)), (volume.value = next)), onChangeEnd: (next: number | readonly number[]) => change('volume-end', String(next)), valueLabel: 'text' }),
          h(Slider, { 'aria-label': 'Budget', modelValue: budget.value, 'onUpdate:modelValue': (next: readonly number[]) => (change('budget', next.join('+')), (budget.value = next)), onChangeEnd: (next: number | readonly number[]) => change('budget-end', [next].flat().join('+')), valueLabel: 'text', format: EURO, locale: 'en-US', step: 5, minStepsBetween: 2 }),
          h(Slider, { 'aria-label': 'Warmth', min: 10, max: 30, step: 0.5, largeStep: 5, defaultValue: 21, format: degrees, valueLabel: 'always' }),
          h(Slider, { 'aria-label': 'Tank', marks: SIZES, step: 10, defaultValue: 50, valueLabel: 'thumb' }),
          h(Slider, { 'aria-label': 'Hours', max: 24, defaultValue: [8, 18], thumbLabels: EARLY_LATE, size: 'sm' }),
          h(Slider, { 'aria-label': 'Dates', defaultValue: [10, 40, 90], messages: RANGE_WORDS, marks: QUARTERS }),
          h(Slider, { 'aria-label': 'Depth', orientation: 'vertical', marks: SIZES, defaultValue: 30 }),
          h(Slider, { 'aria-label': 'Fixed slider', readOnly: true, defaultValue: 30 }),
          h(Slider, { 'aria-label': 'Slider off', disabled: true, defaultValue: 30 }),
        ]),
        h('section', { id: 'otp' }, [
          h('h2', 'OtpInput'),
          h(OtpInput, { 'aria-label': 'Code', modelValue: code.value, 'onUpdate:modelValue': (next: string) => (change('code', next), (code.value = next)), onComplete: (next: string) => change('code-full', next) }),
          h(OtpInput, { 'aria-label': 'Grouped code', groups: [3, 3], placeholder: '0', defaultValue: '123' }),
          h(OtpInput, { 'aria-label': 'Ticket', groups: [2, 4], separator: '/', pattern: 'alphanumeric', size: 'lg' }),
          h(OtpInput, { 'aria-label': 'Pin', length: 4, masked: true, defaultValue: '12', size: 'sm', autoComplete: 'off' }),
          h(OtpInput, { 'aria-label': 'Letters', length: 4, pattern: 'letters' }),
          h(OtpInput, { 'aria-label': 'Hex', length: 4, pattern: HEX, invalid: true, defaultValue: 'ff' }),
          h(OtpInput, { 'aria-label': 'Fixed code', length: 4, readOnly: true, defaultValue: '1234' }),
          h(OtpInput, { 'aria-label': 'Code off', length: 4, disabled: true }),
        ]),
        h('section', { id: 'rating' }, [
          h('h2', 'Rating'),
          h(Rating, { 'aria-label': 'Score', modelValue: score.value, 'onUpdate:modelValue': (next: number | null) => (change('score', String(next)), (score.value = next)), clearable: true }),
          h(Rating, { 'aria-label': 'Half steps', step: 0.5, defaultValue: 3.5, size: 'lg' }),
          h(Rating, { 'aria-label': 'Average', readOnly: true, step: 0.1, defaultValue: 4.2, size: 'sm' }),
          h(Rating, { 'aria-label': 'Hearts', icon: HEART, max: 3, defaultValue: 2, messages: SCORE_WORDS }),
          h(Rating, { 'aria-label': 'Rating off', disabled: true, defaultValue: 2 }),
        ]),
        h('section', { id: 'tags' }, [
          h('h2', 'TagsInput'),
          h(TagsInput, { 'aria-label': 'Skills', modelValue: skills.value, 'onUpdate:modelValue': (next: readonly string[]) => (change('skills', next.join('+')), (skills.value = next)), clearable: true, placeholder: 'Add a skill' }),
          h(TagsInput, { 'aria-label': 'Three at most', max: 3, separators: [';', ' '], placeholder: 'Up to three' }),
          h(TagsInput, { 'aria-label': 'Letters only', validate: tidy, duplicates: true, addOnBlur: false, size: 'sm' }),
          h(TagsInput, { 'aria-label': 'French tags', defaultValue: ['un', 'deux'], messages: TAG_WORDS, clearable: true, size: 'lg' }),
          h(TagsInput, { 'aria-label': 'Wrong tags', invalid: true }),
          h(TagsInput, { 'aria-label': 'Fixed tags', readOnly: true, defaultValue: ['kept'] }),
          h(TagsInput, { 'aria-label': 'Tags off', disabled: true, defaultValue: ['kept'] }),
        ]),
        h('section', { id: 'files' }, [
          h('h2', 'FileUpload'),
          h(FileUpload, { 'aria-label': 'Attachments', modelValue: files.value, 'onUpdate:modelValue': (next: readonly File[]) => (change('files', names(next)), (files.value = next)), onReject: (next: readonly RejectedFile[]) => change('refused', next.map((one) => one.reasons.join(' ')).join('+')), multiple: true, maxFiles: 6, accept: 'image/*,.pdf,.txt,.csv', maxSize: 100_000, minSize: 1, validate: noDraft, fileStatus, description: 'Pictures and texts, up to 100 kB' }),
          h(FileUpload, { 'aria-label': 'Picture', variant: 'button', accept: ['image/*'], capture: 'user', description: 'One picture' }),
          h(FileUpload, { 'aria-label': 'Folder', variant: 'button', directory: true, list: false }),
          h(FileUpload, { 'aria-label': 'French file', messages: FILE_WORDS, preview: false }),
          h(FileUpload, { 'aria-label': 'Files off', variant: 'button', disabled: true }),
        ]),
        h('section', { id: 'color' }, [
          h('h2', 'ColorPicker'),
          h(ColorPicker, { 'aria-label': 'Accent', modelValue: accent.value, 'onUpdate:modelValue': (next: string | null) => (change('accent', String(next)), (accent.value = next)), onChangeEnd: (next: string | null) => change('accent-end', String(next)), swatches: SWATCHES, clearable: true }),
          h(ColorPicker, { 'aria-label': 'Shadow', alpha: true, format: 'rgb', defaultValue: 'rgb(0 0 0 / 0.4)', size: 'sm' }),
          h(ColorPicker, { 'aria-label': 'No color yet', placeholder: 'Pick one', size: 'lg', format: 'hsl', eyeDropper: false }),
          h(ColorPicker, { 'aria-label': 'French color', messages: COLOR_WORDS, invalid: true }),
          h(ColorPicker, { 'aria-label': 'Fixed color', readOnly: true, defaultValue: '#30a46c' }),
          h(ColorPicker, { 'aria-label': 'Color off', disabled: true, defaultValue: '#30a46c' }),
          h(ColorPicker, { 'aria-label': 'Open color', inline: true, alpha: true, format: 'oklch', defaultValue: '#8e4ec6', swatches: SWATCHES }),
        ]),
        h('section', { id: 'kept' }, [
          h('h2', 'An app that refuses every change'),
          h(NumberInput, { 'aria-label': 'Kept number', modelValue: KEPT.number, 'onUpdate:modelValue': refuse }),
          h(Slider, { 'aria-label': 'Kept slider', modelValue: KEPT.slider, 'onUpdate:modelValue': refuse }),
          h(OtpInput, { 'aria-label': 'Kept code', modelValue: KEPT.code, 'onUpdate:modelValue': refuse }),
          h(Rating, { 'aria-label': 'Kept score', modelValue: KEPT.score, 'onUpdate:modelValue': refuse }),
          h(TagsInput, { 'aria-label': 'Kept tags', modelValue: KEPT.tags, 'onUpdate:modelValue': refuse }),
          h(ColorPicker, { 'aria-label': 'Kept color', modelValue: KEPT.color, 'onUpdate:modelValue': refuse, swatches: SWATCHES }),
        ]),
        h('section', { id: 'form' }, [
          h('h2', 'In a form'),
          h(Form<FormValues>, { onSubmit: sent, 'aria-label': 'Everything' }, () => [
            h(Field, { label: 'Seats', name: 'seats', required: true, description: 'All of these work in a form.' }, () => h(NumberInput, { min: 1 })),
            h(Field, { label: 'Between', name: 'between' }, () => h(Slider, { defaultValue: [20, 80] })),
            h(Field, { label: 'Login code', name: 'login', required: true }, () => h(OtpInput, { length: 4 })),
            h(Field, { label: 'Topics', name: 'topics', required: true }, () => h(TagsInput, { defaultValue: ['news'] })),
            h(Field, { label: 'Resume', name: 'resume', required: true }, () => h(FileUpload, { variant: 'button' })),
            h(Field, { label: 'Paint', name: 'paint', required: true }, () => h(ColorPicker, { clearable: true })),
            h(Field, { label: 'Stars', name: 'stars', required: true }, () => h(Rating)),
            h(Field, { label: 'Off in a field', name: 'off', disabled: true }, () => h(TagsInput, { defaultValue: ['kept'] })),
            h(Field, { label: 'Color off in a field', disabled: true }, () => h(ColorPicker, { defaultValue: '#30a46c', clearable: true })),
            h(Button, { type: 'submit', variant: 'primary' }, () => 'Send'),
            h(Button, { type: 'reset' }, () => 'Reset'),
          ]),
        ]),
      ]);
  },
});

const app = createApp(Page);
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
