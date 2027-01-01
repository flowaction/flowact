import type { ProgressCircleProps, Tone } from '@flowact/ui';
import { PROGRESS_CIRCLE_CSS, progressCircleView } from '@flowact/ui/internal';
import { defineComponent, h, type PropType } from 'vue';
import { useStyle } from './item-icon.ts';

const CSS = [PROGRESS_CIRCLE_CSS];

/** The default slot stands in the middle instead of the value text. */
export const ProgressCircle = /* @__PURE__ */ defineComponent({
  name: 'FsProgressCircle',
  props: {
    label: { type: String, required: true },
    /** Null while the end is unknown. */
    value: { type: Number as PropType<number | null>, default: null },
    max: Number,
    tone: String as PropType<Tone>,
    size: [String, Number] as PropType<NonNullable<ProgressCircleProps['size']>>,
    thickness: Number,
    showValue: Boolean,
    formatValue: Function as PropType<(value: number | null, max: number) => string>,
  },
  setup(props, { slots }) {
    useStyle(CSS);
    return () => {
      const view = progressCircleView(props as ProgressCircleProps);
      const middle = slots['default']?.() ?? (props.showValue ? view.text : null);
      return h('div', { class: 'fs-ring', ...view.root }, [h('svg', { ...view.svg }, [h('circle', { class: 'fs-ring-track', ...view.track }), h('circle', { class: 'fs-ring-bar', ...view.bar })]), middle === null ? null : h('span', { class: 'fs-ring-in' }, middle)]);
    };
  },
});
