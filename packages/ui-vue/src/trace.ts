import { mountChevron, type TraceMessages, type TraceState } from '@flowact/ui';
import { mountTraceMark, traceOpen, traceStepClass, traceWord, safeHref } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/vue/collapsible';
import { defineComponent, h, type PropType, shallowRef } from 'vue';
import { maybe, ref } from './item-icon.ts';

/** A step of a Trace. The default slot is its detail, a Trace of its own for instance, and makes it open and close. */
export const TraceStep = /* @__PURE__ */ defineComponent({
  name: 'FsTraceStep',
  props: {
    label: { type: String, required: true },
    state: String as PropType<TraceState>,
    description: String,
    time: String,
    icon: String,
    href: String,
    open: maybe,
    defaultOpen: maybe,
    autoOpen: Boolean,
    messages: Object as PropType<Partial<TraceMessages>>,
  },
  emits: { 'update:open': (_open: boolean) => true },
  setup(asked, { slots, emit }) {
    const props = useInLanguage('trace', asked);
    const chosen = shallowRef<boolean>();
    return () => {
      const word = traceWord(props);
      const text = ['fs-trace-label', props.state === 'running' && 'fs-shimmer'];
      const detail = slots['default'];
      const row = () => [
        h('span', { class: `fs-trace-mark is-${props.state}`, key: 'mark', ref: ref(mountTraceMark(props.state, props.icon)) }),
        props.href !== undefined && !detail ? h('a', { class: text, href: safeHref(props.href) }, props.label) : h('span', { class: text }, props.label),
        word ? h('span', { class: 'fs-sr' }, `, ${word}`) : null,
        props.description ? h('span', { class: 'fs-trace-desc' }, props.description) : null,
        props.time ? h('span', { class: 'fs-trace-time' }, props.time) : null,
      ];
      return h('li', { class: traceStepClass(props.state) }, [
        detail
          ? h(
              Collapsible as never,
              {
                open: traceOpen(props, chosen.value),
                'onUpdate:open': (next: boolean) => {
                  chosen.value = next;
                  emit('update:open', next);
                },
              },
              () => [
                h(CollapsibleTrigger as never, { class: 'fs-trace-row' }, () => [...row(), h('span', { class: 'fs-acc-icon', ref: ref(mountChevron) })]),
                h(CollapsiblePanel as never, { class: 'fs-acc-panel is-single' }, () => h('div', { class: 'fs-trace-detail' }, detail())),
              ],
            )
          : h('div', { class: 'fs-trace-row' }, row()),
      ]);
    };
  },
});
