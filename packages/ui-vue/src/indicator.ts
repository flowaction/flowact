import type { IndicatorProps, Tone } from '@flowact/ui';
import { INDICATOR_STYLE, indicatorView } from '@flowact/ui/internal';
import { defineComponent, h, type PropType } from 'vue';
import { useStyle } from './item-icon.ts';

/** The default slot is what the mark sits on. */
export const Indicator = /* @__PURE__ */ defineComponent({
  name: 'FsIndicator',
  props: {
    label: { type: String, required: true },
    count: [Number, String],
    max: Number,
    showZero: Boolean,
    tone: String as PropType<Tone>,
    size: String as PropType<'sm' | 'md'>,
    placement: String as PropType<NonNullable<IndicatorProps['placement']>>,
    shape: String as PropType<'square' | 'circle'>,
    visible: { type: Boolean, default: true },
  },
  setup(props, { slots }) {
    useStyle(INDICATOR_STYLE);
    return () => {
      const { max, ...given } = props;
      const view = indicatorView({ ...given, ...(max !== undefined && { max }) } as IndicatorProps);
      return h('span', { class: 'fs-indicator' }, [slots['default']?.(), view.shown ? [h('span', { class: 'fs-indicator-mark', ...view.attrs, 'aria-hidden': 'true' }, view.text || undefined), h('span', { class: 'fs-sr' }, props.label)] : null]);
    };
  },
});
