/** UI kit fields, Vue. */
import { Button, Checkbox, CheckboxGroup, Combobox, DatePicker, Dialog, Empty, EmptyTitle, Field, FieldGroup, FieldSet, Form, Input, InputClear, InputGroup, InputGroupAddon, Kbd, Label, MonthPicker, NativeSelect, PasswordInput, RadioGroup, Select, Switch, Textarea, type FormErrors, type FormValues } from '@flowact/ui-vue';
import { createApp, defineComponent, h, ref } from 'vue';
import { change, mountPage } from './ui-basics-setup.ts';
import { ICON_SEARCH, LATE, note, PLACES, save, SCHEMA, sendLate, SIZES, STATUS, TWO_ERRORS, TYPES, type SignUp } from './ui-fields-setup.ts';

const Page = defineComponent({
  setup() {
    const title = ref('Quarterly plan');
    const place = ref('oslo');
    const shown = ref(false);
    const status = ref<string | null>(null);
    const taken = ref<FormErrors>({});
    const busy = ref(false);
    const finding = ref(false);
    const select = () => h(Select, { items: STATUS, modelValue: status.value, aria: {}, 'onUpdate:modelValue': (value: string | null) => (change('status', value ?? ''), (status.value = value)) });
    return () =>
      h('main', { class: 'ui-fields' }, [
        h('section', { id: 'sizes' }, [
          ...SIZES.map((size) =>
            h('div', { class: 'ui-row', key: size }, [h(Input, { size, 'aria-label': `Input ${size}`, placeholder: size }), h(NativeSelect, { size, items: STATUS, 'aria-label': `Native ${size}` }), h(Button, { size }, () => 'Go')]),
          ),
          h(Input, { 'aria-label': 'Read only', readOnly: true, defaultValue: 'Read only' }),
          h(Input, { 'aria-label': 'Disabled', disabled: true, defaultValue: 'Disabled' }),
          h(Input, { 'aria-label': 'Invalid', invalid: true, defaultValue: 'Invalid' }),
          h('div', [
            h(Label, { for: 'alone', required: true }, () => 'Label alone'),
            h(Input, { id: 'alone', required: true, modelValue: title.value, 'onUpdate:modelValue': (value: string) => (change('title', value), (title.value = value)) }),
          ]),
        ]),
        h('section', { id: 'types' }, TYPES.map((type) => h(Field, { key: type, label: `Type ${type}`, name: type, orientation: 'horizontal' }, () => h(Input, { type })))),
        h('section', { id: 'groups' }, [
          h(InputGroup, () => [h(InputGroupAddon, () => '$'), h(Input, { 'aria-label': 'Price in dollars', defaultValue: '12' }), h(InputGroupAddon, () => '.00')]),
          h(InputGroup, { size: 'lg' }, () => [h(InputGroupAddon, { variant: 'solid' }, () => 'https://'), h(Input, { 'aria-label': 'Site', placeholder: shown.value ? 'example or sample' : 'example' }), h(InputGroupAddon, { variant: 'solid' }, () => '.com')]),
          h(InputGroup, { size: 'sm' }, () => [
            h(InputGroupAddon, () => h('svg', { class: 'fs-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d: ICON_SEARCH }))),
            h(Input, { type: 'search', 'aria-label': 'Search people', defaultValue: 'Hollis', 'onUpdate:modelValue': (value: string) => change('search', value) }),
            h(InputClear),
            h(Kbd, () => 'K'),
          ]),
          h(InputGroup, () => [h(Input, { 'aria-label': 'Invite', placeholder: 'name@example.com' }), h(Button, { variant: 'secondary' }, () => 'Send')]),
          h(InputGroup, () => [
            h(InputGroupAddon, { block: true }, () => 'Comment'),
            h(Textarea, { 'aria-label': 'Comment', autoResize: true, minRows: 2, maxRows: 5, placeholder: shown.value ? 'Say more' : 'Say something' }),
            h(InputGroupAddon, { block: true }, () => [h(Button, { variant: 'ghost' }, () => 'Attach'), h(Button, { variant: 'primary' }, () => 'Post')]),
          ]),
        ]),
        h('section', { id: 'fields' }, [
          h(Field, { label: 'Bio', description: 'Shown on your page.', name: 'bio', count: true }, () => h(Textarea, { autoResize: true, minRows: 2, maxRows: 4, maxlength: 80, defaultValue: 'I write about type.' })),
          h(Field, { label: 'Notes', name: 'notes' }, () => h(Textarea, { rows: 2, resize: 'none' })),
          h(Field, { label: 'New password', error: TWO_ERRORS, name: 'next' }, () =>
            h(PasswordInput, { autoComplete: 'new-password', visible: shown.value, 'onUpdate:visible': (next: boolean) => (change('visible', String(next)), (shown.value = next)) }),
          ),
          h(Field, { label: 'Place', required: true, name: 'place' }, () => h(NativeSelect, { items: PLACES, modelValue: place.value, 'onUpdate:modelValue': (value: string) => (change('place', value), (place.value = value)) })),
          h(Field, { label: 'Office', description: 'Where you sit.', name: 'office', orientation: 'responsive' }, () => h(NativeSelect, { items: PLACES, placeholder: 'Choose a place' })),
          h(Field, { label: 'Status', error: 'Choose a status.', required: true, name: 'status' }, select),
          h(Field, { label: 'Off field', description: 'Its control is off too.', disabled: true }, () => h(Input, { defaultValue: 'Off' })),
          h(Field, { label: 'Terms', description: 'Ask us first.' }, () => h(Checkbox, { label: 'I accept', description: 'All of them' })),
          h(Field, { label: 'Alerts', description: 'By email.' }, () => h(Switch)),
          h(Field, { label: 'Sync', description: 'Runs at night.' }, () => h(Switch, { label: 'Every day', description: 'At two' })),
          h(Field, { label: 'Progress' }, () => h(RadioGroup, { items: STATUS })),
          h(Field, { label: 'Include', description: 'At least one.' }, () => h(CheckboxGroup, { items: STATUS })),
          h(FieldSet, { legend: 'Billing address', description: 'Same as shipping.', disabled: true }, () => h(FieldGroup, () => h(Field, { label: 'Street', orientation: 'responsive' }, () => h(Input)))),
        ]),
        h('section', { id: 'sign-up' }, [
          h(Form<SignUp>, { schema: SCHEMA, errors: taken.value, validateOn: 'blur', onSubmit: save, onBusyChange: (next: boolean) => (busy.value = next), 'aria-label': 'Sign up' }, () => [
            h(Field, { label: 'Email', name: 'email', required: true }, () => h(Input, { type: 'email', autocomplete: 'email' })),
            h(Field, { label: 'Password', name: 'password' }, () => h(PasswordInput)),
            h(Field, { label: 'City', name: 'address.city', messages: { valueMissing: 'Which city?' } }, () => h(Input)),
            h(Button, { type: 'submit', variant: 'primary', loading: busy.value }, () => 'Sign up'),
            h(Button, { type: 'reset' }, () => 'Reset'),
          ]),
          h(Button, { onPress: () => (taken.value = { email: 'Blocked by the server.' }) }, () => 'Send errors'),
        ]),
        h('section', { id: 'plain' }, [
          h(Form<FormValues>, { onSubmit: note, validateOn: 'change', 'aria-label': 'Plain' }, () => [
            h(Field, { label: 'Nickname', name: 'nick', required: true }, () => h(Input, { minlength: 3 })),
            h(Field, { label: 'Where', name: 'where', required: true }, () => h(NativeSelect, { items: PLACES, placeholder: 'Choose' })),
            h(Field, { label: 'State', name: 'state' }, () => h(Select, { items: STATUS, modelValue: status.value, aria: {}, 'onUpdate:modelValue': (value: string | null) => (status.value = value) })),
            h(Input, { name: 'code', 'aria-label': 'Code', required: true }),
            h(Button, { type: 'submit', variant: 'primary' }, () => 'Save'),
            h(Button, { type: 'reset' }, () => 'Start over'),
          ]),
        ]),
        h('section', { id: 'late' }, [
          h(Form<{ name: string }>, { schema: LATE, validateOn: 'blur', onSubmit: sendLate, 'aria-label': 'Late' }, () => [
            h('div', { hidden: true }, [h(Field, { label: 'Team secret', name: 'secret' }, () => h(Input))]),
            h(Field, { label: 'Team name', name: 'name' }, () => h(Input)),
            h(Button, { type: 'submit', variant: 'primary' }, () => 'Send late'),
            h(Button, { type: 'submit', 'aria-disabled': 'true' }, () => 'Not allowed'),
          ]),
        ]),
        h('section', { id: 'narrow' }, [
          h(Field, { label: 'Country' }, () => h(Combobox, { items: PLACES, aria: {} })),
          h(Field, { label: 'Month' }, () => h(MonthPicker)),
          h(Field, { label: 'Stay' }, () => h(DatePicker, { range: true, defaultValue: { start: '2027-01-12', end: '2027-01-15' } })),
          h(Empty, () => h(EmptyTitle, () => 'Nothing here yet')),
        ]),
        h('section', { id: 'window' }, [
          h(Button, { onPress: () => (finding.value = true) }, () => 'Open window'),
          h(Dialog, { open: finding.value, title: 'Find', 'onUpdate:open': (next: boolean) => (finding.value = next) }, () => h(InputGroup, () => [h(Input, { 'aria-label': 'Find people' }), h(InputClear)])),
        ]),
      ]);
  },
});

const app = createApp(Page);
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
