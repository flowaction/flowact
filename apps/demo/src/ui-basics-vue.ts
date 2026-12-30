/** Basic UI kit, Vue: the sections of ui-basics-setup.ts drawn with @flowact/ui-vue. */
import { Button, Dialog, Select, type Attrs, type SelectItem as Item, type SelectMessages } from '@flowact/ui-vue';
import { createApp, defineComponent, h, ref, type Ref } from 'vue';
import { change, freshItems, ITEMS, LONG_ITEMS, mountPage, OTHER_ITEMS, OTHER_MESSAGES, PRESET_NAMES, setPreset } from './ui-basics-setup.ts';
/** What every select on the page takes beyond its bound value. */
interface Rest {
  items: readonly Item[];
  aria: Attrs;
  placeholder?: string;
  disabled?: boolean;
  messages?: Partial<SelectMessages>;
}

const Page = defineComponent({
  setup() {
    const page = ref<string | null>(null);
    const live = ref<string | null>(null);
    const liveItems = ref(ITEMS);
    const liveOff = ref(false);
    const liveThere = ref(true);
    const fresh = ref<string | null>(null);
    const narrow = ref<string | null>(null);
    const clipped = ref<string | null>(null);
    const dialogValue = ref<string | null>(null);
    const innerValue = ref<string | null>(null);
    const outer = ref(false);
    const inner = ref(false);
    const opener = ref(true);
    const busy = ref(false);

    const select = (label: string, value: Ref<string | null>, rest: Rest) =>
      h(Select, {
        ...rest,
        modelValue: value.value,
        'onUpdate:modelValue': (next: string | null) => {
          change(label, next);
          value.value = next;
        },
      });

    return () =>
      h('main', { class: 'ui-basics' }, [
        h('section', { id: 'controls' }, [
          ...PRESET_NAMES.map((name) => h(Button, { key: name, variant: 'ghost', onPress: () => setPreset(name) }, () => name)),
          h(Button, { variant: 'primary', onPress: () => (outer.value = true) }, () => 'Open dialog'),
          h(Button, { loading: busy.value, onPress: () => (busy.value = true) }, () => 'Save all'),
          select('page', page, { items: ITEMS, placeholder: 'Choose status', aria: { 'aria-label': 'Page status' } }),
        ]),
        h('section', { id: 'live' }, [
          h(Button, { onPress: () => (liveItems.value = OTHER_ITEMS) }, () => 'Change options'),
          h(Button, { onPress: () => (liveOff.value = true) }, () => 'Disable'),
          h(Button, { onPress: () => (liveThere.value = false) }, () => 'Unmount'),
          liveThere.value ? select('live', live, { items: liveItems.value, disabled: liveOff.value, aria: { 'aria-label': 'Live status' } }) : null,
        ]),
        h('section', { id: 'fresh' }, [select('fresh', fresh, { items: freshItems(), aria: { 'aria-label': 'Fresh status' } })]),
        h('section', { id: 'frozen' }, [
          h(Select, { items: ITEMS, modelValue: 'todo', messages: OTHER_MESSAGES, aria: { 'aria-label': 'Frozen status' }, 'onUpdate:modelValue': (next: string | null) => change('frozen', next) }),
        ]),
        h('section', { id: 'narrow' }, [select('narrow', narrow, { items: LONG_ITEMS, messages: OTHER_MESSAGES, aria: { 'aria-label': 'Narrow status' } })]),
        h('section', { id: 'clipped' }, [select('clipped', clipped, { items: ITEMS, aria: { 'aria-label': 'Clipped status' } })]),
        h('section', { id: 'gone' }, [
          opener.value
            ? h(
                Button,
                {
                  onPress: () => {
                    opener.value = false;
                    outer.value = true;
                  },
                },
                () => 'Open and vanish',
              )
            : null,
        ]),
        h(Dialog, { open: outer.value, title: 'New task', 'onUpdate:open': (next: boolean) => (outer.value = next) }, () => [
          h('div', { class: 'ui-stack' }, [
            select('dialog', dialogValue, { items: ITEMS, placeholder: 'Choose status', aria: { 'aria-label': 'Dialog status' } }),
            h(Button, { onPress: () => (inner.value = true) }, () => 'Open inner'),
            h(Button, { variant: 'primary', onPress: () => (outer.value = false) }, () => 'Done'),
          ]),
        ]),
        h(Dialog, { open: inner.value, title: 'Inner task', 'onUpdate:open': (next: boolean) => (inner.value = next) }, () => [
          h('div', { class: 'ui-stack' }, [
            select('inner', innerValue, { items: ITEMS, placeholder: 'Choose status', aria: { 'aria-label': 'Inner status' } }),
            h(Button, { onPress: () => (inner.value = false) }, () => 'Close inner'),
          ]),
        ]),
      ]);
  },
});

const app = createApp(Page);
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
