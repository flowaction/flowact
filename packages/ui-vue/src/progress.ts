import type { ProgressProps, Tone } from '@flowact/ui';
import { adoptWith, PROGRESS_CSS, progressView, splitControl } from '@flowact/ui/internal';
import { defineComponent, h, type PropType } from 'vue';

const adopt = adoptWith(PROGRESS_CSS);

export const Progress = /* @__PURE__ */ defineComponent({
  name: 'FsProgress',
  inheritAttrs: false,
  props: {
    label: { type: String, required: true },
    /** Null while the end is unknown. */
    value: { type: Number as PropType<number | null>, default: null },
    max: Number,
    tone: String as PropType<Tone>,
    size: String as PropType<'sm' | 'md'>,
    hideLabel: Boolean,
    showValue: Boolean,
    formatValue: Function as PropType<(value: number | null, max: number) => string>,
  },
  setup: (props, { attrs }) => () => {
    const { bar, text, head } = progressView(props as ProgressProps);
    const { control, root } = splitControl(attrs);
    const { class: extra, ...rest } = root;
    return h('div', { ...rest, class: ['fs-progress', extra], ref: (el: unknown) => adopt(el as Element | null) }, [
      head ? h('div', { class: 'fs-progress-head', 'aria-hidden': 'true' }, [props.hideLabel ? null : h('span', props.label), props.showValue ? h('span', { class: 'fs-progress-value' }, text) : null]) : null,
      h('progress', { ...bar, ...control, class: 'fs-progress-bar' }),
    ]);
  },
});
