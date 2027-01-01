import type { ColorMode, ColorModeMessages, ToggleSize } from '@flowact/ui';
import { applyColorMode, COLOR_MODE_MESSAGES, colorModeItems } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { computed, defineComponent, h, onMounted, type PropType, shallowRef, watch } from 'vue';
import { ToggleGroup } from './toggle.ts';

/** System, light or dark for the whole page. The app stores what `update:modelValue` says and hands it back. */
export const ColorModeSwitch = /* @__PURE__ */ defineComponent({
  name: 'FsColorModeSwitch',
  props: {
    modelValue: String as PropType<ColorMode>,
    defaultValue: String as PropType<ColorMode>,
    modes: Array as PropType<readonly ColorMode[]>,
    iconOnly: { type: Boolean, default: true },
    size: String as PropType<ToggleSize>,
    disabled: Boolean,
    target: Object as PropType<HTMLElement>,
    messages: Object as PropType<Partial<ColorModeMessages>>,
  },
  emits: { 'update:modelValue': (_mode: ColorMode) => true },
  setup(asked, { emit }) {
    const props = useInLanguage('colorMode', asked);
    const own = shallowRef(props.defaultValue);
    const mode = computed(() => props.modelValue ?? own.value);
    const apply = () => mode.value !== undefined && applyColorMode(mode.value, props.target);
    onMounted(apply);
    watch([mode, () => props.target], apply);
    return () =>
      h(ToggleGroup, {
        items: colorModeItems({ modes: props.modes, messages: props.messages }),
        label: props.messages?.label ?? COLOR_MODE_MESSAGES.label,
        variant: 'segmented',
        iconOnly: props.iconOnly,
        emptiable: false,
        disabled: props.disabled,
        ...(props.size && { size: props.size }),
        modelValue: [mode.value ?? 'system'],
        'onUpdate:modelValue': ([next]: string[]) => {
          own.value = next as ColorMode;
          emit('update:modelValue', next as ColorMode);
        },
      });
  },
});
