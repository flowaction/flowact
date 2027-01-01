import { mountChevron, type ColorPickerFormat, type ColorPickerMessages, type ColorSwatch, type FieldSize } from '@flowact/ui';
import { COLOR_PICKER_CSS, COLOR_PICKER_MESSAGES, colorFormat, INNER_BUTTON, inputAttrs, mountClear, mountColor, mountPipette, NO_COLOR, swatchList, type ColorHandle } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { ColorPicker as LibPicker, ColorPickerArea, ColorPickerAreaThumb, ColorPickerEyeDropper, ColorPickerInput, ColorPickerSlider, ColorPickerSliderThumb, ColorPickerSwatch, ColorPickerSwatches, ColorPickerSwatchItem } from '@ui-sdk/vue/color-picker';
import { Popover, PopoverContent, PopoverTrigger } from '@ui-sdk/vue/popover';
import { computed, defineComponent, h, ref as signal, watch, type PropType } from 'vue';
import { flag, formProps, given, useMounted } from './given.ts';
import { ref, useStyle } from './item-icon.ts';

const CSS = [COLOR_PICKER_CSS];
const color = { type: String as PropType<string | null>, default: undefined };

export const ColorPicker = /* @__PURE__ */ defineComponent({
  name: 'FsColorPicker',
  inheritAttrs: false,
  props: {
    modelValue: color,
    defaultValue: color,
    format: String as PropType<ColorPickerFormat>,
    alpha: Boolean,
    swatches: Array as PropType<readonly (string | ColorSwatch)[]>,
    inline: Boolean,
    clearable: Boolean,
    eyeDropper: { type: Boolean, default: true },
    placeholder: String,
    size: String as PropType<FieldSize>,
    ...formProps,
    required: flag,
    invalid: Boolean,
    messages: Object as PropType<Partial<ColorPickerMessages>>,
  },
  emits: { 'update:modelValue': (_value: string | null) => true, changeEnd: (_value: string | null) => true },
  setup(asked, { attrs, emit }) {
    const props = useInLanguage('colorPicker', asked);
    useStyle(CSS);
    const kept = signal<string | null>(props.defaultValue ?? null);
    const current = computed(() => (props.modelValue === undefined ? kept.value : props.modelValue));
    const put = (next: string | null) => {
      kept.value = next;
      emit('update:modelValue', next);
    };
    const read = () => ({ value: current.value, required: props.required === true, disabled: props.disabled === true, form: props.form });
    let handle: ColorHandle | undefined;
    useMounted((el) => {
      handle = mountColor(el, read, () => put(props.defaultValue ?? null));
      return () => handle?.stop();
    });
    watch(read, () => handle?.update(), { flush: 'post' });

    return () => {
      const { format, alpha, swatches, inline, clearable, eyeDropper, placeholder, size, name, form, required, disabled, readOnly, invalid, messages } = props;
      const { class: extra, ...rest } = attrs;
      const words = { ...COLOR_PICKER_MESSAGES, ...messages };
      const none = current.value === null ? 'is-none' : '';
      const text = current.value ?? placeholder ?? words.placeholder;
      const parts = () => [
        h(ColorPickerArea as never, { class: 'fs-color-area' }, () => h(ColorPickerAreaThumb as never, { class: 'fs-color-thumb', 'aria-label': words.area })),
        ...(alpha ? (['hue', 'alpha'] as const) : (['hue'] as const)).map((channel) => h(ColorPickerSlider as never, { key: channel, channel, class: 'fs-color-track' }, () => h(ColorPickerSliderThumb as never, { class: 'fs-color-thumb', 'aria-label': words[channel] }))),
        h('div', { class: 'fs-color-row' }, [
          h(ColorPickerInput as never, { class: 'fs-field fs-input', 'data-size': 'sm', 'aria-label': words.text }),
          eyeDropper ? h(ColorPickerEyeDropper as never, { class: 'fs-btn', 'data-variant': 'outline', 'data-size': 'sm', 'data-icon': '', 'aria-label': words.eyeDropper }, () => h('span', { class: 'fs-select-chev', ref: ref(mountPipette) })) : null,
        ]),
        swatches?.length ? h(ColorPickerSwatches as never, { class: 'fs-color-swatches', 'aria-label': words.swatches }, () => swatchList(swatches).map((one) => h(ColorPickerSwatchItem as never, { key: one.value, value: one.value, 'aria-label': one.label, class: 'fs-color-swatch' }))) : null,
      ];
      const field = (state: { disabled: boolean; readOnly: boolean }) =>
        h(Popover as never, null, () => [
          h('div', { class: 'fs-field fs-color-field', ...inputAttrs({ size, invalid }) }, [
            h(PopoverTrigger as never, { class: 'fs-color-open', disabled: state.disabled, 'aria-label': `${words.color}: ${text}` }, () => [h(ColorPickerSwatch as never, { class: ['fs-color-chip', none], 'aria-hidden': 'true' }), h('span', { class: none && 'fs-color-none' }, text)]),
            clearable && !none && !state.disabled && !state.readOnly ? h('button', { type: 'button', ...INNER_BUTTON, 'data-icon': '', class: 'fs-btn', 'aria-label': words.clear, onClick: () => (put(null), emit('changeEnd', null)) }, h('span', { class: 'fs-select-chev', ref: ref(mountClear) })) : null,
            h('span', { class: 'fs-select-chev', ref: ref(mountChevron) }),
          ]),
          h(PopoverContent as never, { class: ['fs-pop fs-color-panel', none], align: 'start', sideOffset: 6, 'aria-label': words.color }, parts),
        ]);
      return h(
        LibPicker as never,
        {
          ...rest,
          ...given({ name, form, disabled, readOnly, required }),
          modelValue: current.value ?? NO_COLOR,
          space: 'hsv',
          format: colorFormat(format),
          class: ['fs-color', extra],
          onValueChange: (value: string, { reason }: { reason: string }) => reason !== 'reset' && put(value),
          onValueCommit: (value: string) => emit('changeEnd', value),
        },
        { default: ({ state }: { state: { disabled: boolean; readOnly: boolean } }) => (inline ? h('div', { class: ['fs-color-panel', none] }, parts()) : field(state)) } as never,
      );
    };
  },
});
