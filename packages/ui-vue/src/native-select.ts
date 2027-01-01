import { mountChevron, type FieldSize, type Item, type NativeSelectProps } from '@flowact/ui';
import { adoptWith, firstValue, inputAttrs, isGroup, mountNativeSelect, NATIVE_SELECT_CLASS, NATIVE_SELECT_CSS } from '@flowact/ui/internal';
import { FieldControl } from '@ui-sdk/vue/field';
import { defineComponent, h, onBeforeUnmount, onMounted, type PropType, ref, watch } from 'vue';

const adopt = adoptWith(NATIVE_SELECT_CSS);

/** Native attributes go to the select, the class to the box around it. */
export const NativeSelect = /* @__PURE__ */ defineComponent({
  name: 'FsNativeSelect',
  inheritAttrs: false,
  props: {
    items: { type: Array as PropType<NativeSelectProps['items']>, required: true },
    modelValue: String,
    defaultValue: String,
    placeholder: String,
    size: String as PropType<FieldSize>,
    disabled: Boolean,
    required: Boolean,
    invalid: Boolean,
  },
  emits: { 'update:modelValue': (_value: string) => true },
  setup(props, { attrs, emit }) {
    const box = ref<HTMLElement>();
    const select = () => box.value?.querySelector('select') as HTMLSelectElement;
    const read = () => ({
      ...(props.modelValue !== undefined && { value: props.modelValue }),
      ...(props.defaultValue !== undefined && { defaultValue: props.defaultValue }),
      ...(props.placeholder !== undefined && { placeholder: props.placeholder }),
    });
    // The option marked `selected` is what the page opens with and what a form reset comes back to.
    const first = firstValue(read());
    const options = (items: readonly Item[]) => items.map((item) => h('option', { key: item.value, value: item.value, disabled: item.disabled ?? false, '^selected': item.value === first ? '' : undefined }, item.label));
    let unmount = () => {};
    onMounted(() => {
      adopt(box.value);
      unmount = mountNativeSelect(select(), read, (value) => emit('update:modelValue', value));
    });
    onBeforeUnmount(() => unmount());
    watch(
      () => [props.modelValue, props.items] as const,
      ([value]) => {
        if (value !== undefined) select().value = value;
      },
      { flush: 'post' },
    );
    return () => {
      const { class: extra, ...rest } = attrs;
      return h('span', { ref: box, class: [NATIVE_SELECT_CLASS, extra], ...inputAttrs({ size: props.size }) }, [
        h(FieldControl as never, { ...rest, ...inputAttrs({ invalid: props.invalid }), ...(props.disabled && { disabled: true }), ...(props.required && { required: true }) }, {
          render: ({ props: select }: { props: Record<string, unknown> }) => h('select', select, [
          props.placeholder === undefined ? null : h('option', { value: '', disabled: true, hidden: true, '^selected': first === '' ? '' : undefined }, props.placeholder),
          ...props.items.map((item) => (isGroup(item) ? h('optgroup', { key: item.label, label: item.label, disabled: item.disabled ?? false }, options(item.items)) : options([item])[0])),
          ]),
        }),
        h('span', { ref: mountChevron as never }),
      ]);
    };
  },
});
