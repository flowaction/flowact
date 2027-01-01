/** UI kit display components, Vue: the sections of ui-display-react.tsx. */
import { Avatar, Button, Carousel, DataList, DataListItem, DataListLabel, DataListValue, EventTimeline, EventTimelineAside, EventTimelineContent, EventTimelineDescription, EventTimelineItem, EventTimelineMarker, EventTimelineTime, EventTimelineTitle, Icon, Image, Indicator, Item, ItemActions, ItemContent, ItemDescription, ItemFooter, ItemHeader, ItemLink, ItemList, ItemMedia, ItemTitle, ProgressCircle, Stat, StatChange, StatDescription, StatLabel, StatUnit, StatValue, StepPanel, Stepper, Tag, TreeView, type TreeViewItem } from '@flowact/ui-vue';
import { createApp, defineComponent, h, ref } from 'vue';
import { change, mountPage } from './ui-basics-setup.ts';
import { BROKEN, EVENTS, FILES, FRENCH_SLIDES, fetchChildren, PAGES, PER_VIEW, PICTURE, REMOTE, SLIDES, STAR, STATES, STEPS, slideName, TAGS, withChildren } from './ui-display-setup.ts';

const slide = { default: ({ item }: { item: string }) => h('div', { class: 'ui-slide' }, item) };
const square = () => h('span', { class: 'ui-square' });
const text = (words: string) => () => words;
const panels = (content: (label: string) => unknown) => () => STEPS.map((one) => h(StepPanel, { key: one.value, value: one.value }, () => content(one.label) as never));

const Page = defineComponent({
  setup() {
    const page = ref(1);
    const tags = ref<readonly string[]>(TAGS);
    const liked = ref(false);
    const picked = ref<readonly string[]>(['app']);
    const checked = ref<readonly string[]>(['button']);
    const remote = ref<readonly TreeViewItem[]>(REMOTE);
    const current = ref('theme');
    const step = ref<string | null>('address');
    const load = async (value: string) => {
      const children = await fetchChildren(value);
      remote.value = withChildren(remote.value as never, value, children) as never;
    };

    return () =>
      h('main', { class: 'ui-display' }, [
        h('section', { id: 'carousel' }, [
          h('h2', 'Carousel'),
          h(Carousel, { label: 'Places', items: SLIDES, itemLabel: slideName, page: page.value, 'onUpdate:page': (next: number) => (change('page', String(next)), (page.value = next)) }, slide),
          h(Carousel, { label: 'Several', items: SLIDES, perView: PER_VIEW, step: 'auto', gap: 2, arrows: 'outside', loop: true, id: 'several' } as never, slide),
          h(Carousel, { label: 'Slide show', items: SLIDES, autoplay: true, loop: true, interval: 2000, dots: false }, slide),
          h(Carousel, { label: 'Centered', items: SLIDES, perView: 2, align: 'center', defaultPage: 2, arrows: 'none', drag: false, messages: FRENCH_SLIDES }, slide),
          h(Carousel, { label: 'Upright', items: SLIDES, orientation: 'vertical', class: 'ui-short' }, slide),
        ]),

        h('section', { id: 'item' }, [
          h('h2', 'Item'),
          h(Item, { variant: 'outline' }, () => [
            h(ItemHeader, text('Header')),
            h(ItemMedia, { variant: 'icon' }, () => h(Icon, () => h('svg', { viewBox: '0 0 24 24' }, h('path', { d: STAR })))),
            h(ItemContent, () => [h(ItemTitle, text('Two-factor sign in')), h(ItemDescription, text('Ask for a code on every new device.'))]),
            h(ItemActions, () => h(Button, { size: 'sm', onPress: () => change('item', 'enable') }, text('Enable'))),
            h(ItemFooter, text('Footer')),
          ]),
          h(Item, { variant: 'muted', size: 'sm' }, () => h(ItemContent, () => h(ItemTitle, text('Muted and small')))),
          h(ItemList, { divided: true, 'aria-label': 'People' }, () =>
            ['Ada Lovelace', 'Alan Turing'].map((name) =>
              h('li', { key: name }, h(Item, { size: 'xs' }, () => [h(ItemMedia, () => h(Avatar, { name, decorative: true })), h(ItemContent, () => h(ItemTitle, () => h(ItemLink, { href: '#people' }, text(name)))), h(ItemActions, () => h(Button, { size: 'xs', variant: 'ghost', onPress: () => change('invite', name) }, text('Invite')))])),
            ),
          ),
          h(ItemList, { 'aria-label': 'Pictures' }, () => h('li', h(Item, { variant: 'outline' }, () => [h(ItemMedia, { variant: 'image' }, () => h('img', { src: PICTURE, alt: '' })), h(ItemContent, () => [h(ItemTitle, text('With a picture')), h(ItemDescription, text('In a plain list.'))])]))),
        ]),

        h('section', { id: 'tag' }, [
          h('h2', 'Tag'),
          h('div', { class: 'ui-row' }, [h(Tag, { label: 'Plain' }), h(Tag, { label: 'Primary', tone: 'primary' }), h(Tag, { label: 'Success', tone: 'success', size: 'lg', icon: STAR }), h(Tag, { label: 'Warning', tone: 'warning', variant: 'outline', size: 'sm' }), h(Tag, { label: 'Danger', tone: 'danger', variant: 'solid' })]),
          h('div', { class: 'ui-row' }, [
            ...tags.value.map((tag) => h(Tag, { key: tag, label: tag, tone: 'info', removable: true, onRemove: () => (change('remove', tag), (tags.value = tags.value.filter((one) => one !== tag))) })),
            h(Tag, { label: 'Kept', removable: true, disabled: true, messages: { remove: (label: string) => `Enlever ${label}` } }),
          ]),
          h('div', { class: 'ui-row' }, [
            h(Tag, { label: 'Liked', selectable: true, selected: liked.value, 'onUpdate:selected': (next: boolean) => (change('liked', String(next)), (liked.value = next)) }),
            h(Tag, { label: 'Starred', selectable: true, defaultSelected: true, icon: STAR }),
            h(Tag, { label: 'Locked', selectable: true, disabled: true }),
          ]),
        ]),

        h('section', { id: 'image' }, [
          h('h2', 'Image'),
          h('div', { class: 'ui-pictures' }, [
            h(Image, { src: PICTURE, alt: 'Hills', ratio: '16/9' }),
            h(Image, { src: PICTURE, alt: 'Hills in a circle', ratio: '1/1', shape: 'circle', loading: 'lazy' } as never),
            h(Image, { src: PICTURE, alt: 'Whole hills', ratio: '1/1', fit: 'contain', shape: 'square' }),
            h(Image, { src: BROKEN, alt: 'Lost picture', ratio: '16/9' }),
            h(Image, { src: BROKEN, alt: 'Second try', fallbackSrc: PICTURE, ratio: '16/9' }),
            h(Image, { src: BROKEN, alt: 'Own words', ratio: '16/9' }, { placeholder: () => h('b', 'Wait'), fallback: () => h('b', 'No picture') }),
          ]),
        ]),

        h('section', { id: 'indicator' }, [
          h('h2', 'Indicator'),
          h('div', { class: 'ui-row' }, [
            h(Indicator, { label: '3 unread messages', count: 3 }, square),
            h(Indicator, { label: '120 updates', count: 120, tone: 'primary', position: 'top-start' }, square),
            h(Indicator, { label: 'Ten or more', count: 12, max: 9, size: 'sm', tone: 'info', position: 'bottom-start' }, square),
            h(Indicator, { label: 'Online', tone: 'success', shape: 'circle', position: 'bottom-end' }, () => h(Avatar, { name: 'Ada Lovelace', size: 'lg' })),
            h(Indicator, { label: 'Nothing new', count: 0, showZero: true, tone: 'warning' }, square),
            h(Indicator, { label: 'Never read', count: 0 }, square),
            h(Indicator, { label: 'Never read either', visible: false }, square),
            h(Indicator, { label: 'New feature', count: 'New' }, square),
          ]),
        ]),

        h('section', { id: 'progress-circle' }, [
          h('h2', 'ProgressCircle'),
          h('div', { class: 'ui-row' }, [
            h(ProgressCircle, { label: 'Upload', value: 35, showValue: true }),
            h(ProgressCircle, { label: 'Disk', value: 3, max: 4, size: 'lg', tone: 'warning', showValue: true, formatValue: (value: number | null, max: number) => `${value}/${max}` }),
            h(ProgressCircle, { label: 'Score', value: 92, size: 'xl', tone: 'success', thickness: 6 }, () => h('span', 'A+')),
            h(ProgressCircle, { label: 'Waiting', value: null }),
            h(ProgressCircle, { label: 'Tiny', value: 60, size: 'sm', tone: 'danger' }),
            h(ProgressCircle, { label: 'Own size', value: 0, size: 52, tone: 'info' }),
          ]),
        ]),

        h('section', { id: 'data-list' }, [
          h('h2', 'DataList'),
          ...(['horizontal', 'vertical'] as const).map((orientation) =>
            h(DataList, { orientation, divided: orientation === 'horizontal', size: orientation === 'vertical' ? 'sm' : 'md' }, () => [
              h(DataListItem, () => [h(DataListLabel, text('Order')), h(DataListValue, text('2041'))]),
              h(DataListItem, () => [h(DataListLabel, text('Delivery address')), h(DataListValue, text('12 Harbor Street'))]),
            ]),
          ),
        ]),

        h('section', { id: 'stat' }, [
          h('h2', 'Stat'),
          h('div', { class: 'ui-row' }, [
            h(Stat, () => [h(StatLabel, text('Orders')), h(StatValue, text('1,204')), h(StatChange, { direction: 'up', tone: 'success' }, text('+12%')), h(StatDescription, text('Since last month'))]),
            h(Stat, { size: 'lg' }, () => [h(StatLabel, text('Response time')), h(StatValue, () => ['84', h(StatUnit, text('ms'))]), h(StatChange, { direction: 'down', tone: 'danger' }, text('-4%'))]),
            h(Stat, { size: 'sm' }, () => [h(StatLabel, text('Open')), h(StatValue, text('7'))]),
          ]),
        ]),

        h('section', { id: 'event-timeline' }, [
          h('h2', 'EventTimeline'),
          h(EventTimeline, { 'aria-label': 'Activity' }, () =>
            EVENTS.map((event, index) =>
              h(EventTimelineItem, { key: event.title, tone: event.tone }, () => [
                index === 1 ? h(EventTimelineMarker, text('!')) : h(EventTimelineMarker),
                h(EventTimelineContent, () => [h(EventTimelineTitle, text(event.title)), h(EventTimelineTime, { datetime: event.at }, text(event.time)), h(EventTimelineDescription, text(event.text))]),
              ]),
            ),
          ),
          ...(['start', 'end', 'alternate'] as const).map((align) =>
            h(EventTimeline, { align, orientation: align === 'start' ? 'horizontal' : 'vertical', 'aria-label': `Activity ${align}` }, () =>
              EVENTS.map((event) => h(EventTimelineItem, { key: event.title }, () => [h(EventTimelineAside, () => h(EventTimelineTime, { datetime: event.at }, text(event.time))), h(EventTimelineMarker), h(EventTimelineContent, () => h(EventTimelineTitle, text(event.title)))])),
            ),
          ),
        ]),

        h('section', { id: 'tree' }, [
          h('h2', 'TreeView'),
          h(TreeView, { label: 'Files', items: FILES, modelValue: picked.value, defaultExpanded: ['src'], 'onUpdate:modelValue': (next: string[]) => (change('picked', next.join('+')), (picked.value = next)), lines: true }),
          h(TreeView, { label: 'Several files', items: FILES, selection: 'multiple', expandOnPress: false, defaultValue: ['docs'], size: 'sm', 'onUpdate:modelValue': (next: string[]) => change('several', next.join('+')) }),
          h(TreeView, { label: 'Checked files', items: FILES, selection: 'none', checkable: true, checked: checked.value, 'onUpdate:checked': (next: string[]) => (change('checked', next.join('+')), (checked.value = next)), defaultExpanded: ['src', 'parts'] }),
          h(TreeView, { label: 'Remote', items: remote.value as never, loadChildren: load }),
          h(TreeView, { label: 'Pages', items: PAGES, selection: 'none', current: current.value, onAction: (value: string, event: Event | undefined) => (event?.preventDefault(), change('go', value), (current.value = value)) }),
          h(TreeView, { label: 'Off', items: FILES, disabled: true }),
        ]),

        h('form', { id: 'tree-form', onSubmit: (event: Event) => (event.preventDefault(), change('form', new URLSearchParams(new FormData(event.currentTarget as HTMLFormElement) as never).toString())) }, [
          h('h2', 'TreeView in a form'),
          h(TreeView, { label: 'Form files', name: 'files', items: FILES, selection: 'none', checkable: true, checkStrategy: 'trunk', defaultChecked: ['docs'] }),
          h(TreeView, { label: 'Form file', name: 'file', items: FILES }),
          h('div', { class: 'ui-row' }, [h(Button, { type: 'submit' }, text('Send')), h(Button, { type: 'reset' }, text('Reset'))]),
        ]),

        h('section', { id: 'stepper', class: 'ui-full' }, [
          h('h2', 'Stepper'),
          h(Stepper, { label: 'Checkout', items: STEPS, modelValue: step.value, 'onUpdate:modelValue': (next: string) => (change('step', next), (step.value = next)), controls: true }, panels((label) => `${label} content`)),
          h(Stepper, { label: 'Release', items: STATES, defaultValue: 'pack', linear: false, labelPlacement: 'bottom' }),
          h(Stepper, { label: 'Progress only', items: STEPS, defaultValue: 'gift', clickable: false, size: 'sm' }),
          h(Stepper, { label: 'Setup', items: STEPS, orientation: 'vertical', size: 'lg', loop: false, keepMounted: true, controls: true, messages: { previous: 'Retour', next: 'Suite', optional: 'Au choix', completed: 'Fini' } }, panels((label) => h('input', { 'aria-label': `${label} note` }))),
        ]),
      ]);
  },
});

const app = createApp(Page);
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
