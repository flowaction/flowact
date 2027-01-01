/** Two languages side by side, Vue. */
import { DatePicker, Dialog, Pagination, Select } from '@flowact/ui-vue';
import { Gantt, Grid, Language, Scheduler } from '@flowact/vue';
import { createApp, defineComponent, h, type PropType } from 'vue';
import { english, ko, korean, mountPage, type Side } from './languages-setup.ts';

const Views = defineComponent({
  props: { side: { type: Object as PropType<Side>, required: true } },
  setup: (props) => () => {
    const { words, items, grid, gantt, scheduler } = props.side;
    return [
      h(Select, { items: items as never, aria: { 'aria-label': words.status }, clearable: true }),
      h(DatePicker, { modelValue: '2027-01-13', 'aria-label': words.due }),
      h(Dialog, { title: words.dialog }, { trigger: (given: object) => h('button', { ...given, type: 'button', class: 'demo-btn' }, words.show), default: () => h(Pagination, { total: 90, pageSize: 10 }) }),
      h('div', { style: 'height:260px;width:100%' }, h(Grid as never, grid)),
      h('div', { style: 'height:260px;width:100%' }, h(Gantt as never, gantt)),
      h('div', { style: 'height:420px;width:100%' }, h(Scheduler as never, scheduler)),
    ];
  },
});

const app = createApp({
  render: () =>
    h('main', { class: 'ui-basics' }, [
      h(Language, { pack: ko, id: 'ko' }, () => h(Views, { side: korean })),
      h('section', { id: 'en' }, h(Views, { side: english })),
      h(Language, { pack: ko }, () => h(Select, { id: 'own', items: korean.items as never, messages: { placeholder: '상태 선택' }, aria: { 'aria-label': korean.words.status } })),
    ]),
});
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
