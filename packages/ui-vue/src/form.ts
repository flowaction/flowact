import type { FormErrors, FormLink, FormProps, FormValues, StandardSchema } from '@flowact/ui';
import { FORM_CLASS, FORM_START, mountForm, type Mounted } from '@flowact/ui/internal';
import { defineComponent, h, onBeforeUnmount, onMounted, type PropType, ref, type SlotsType, shallowRef, watch } from 'vue';

/** `@submit` may return a promise: the form is busy until it settles, and errors it returns go to their fields. */
export const Form = /* @__PURE__ */ defineComponent(
  <Output = FormValues>(props: FormProps<Output>, { slots }: { slots: { default?: (state: { busy: boolean }) => unknown } }) => {
    const root = ref<HTMLFormElement>();
    const state = shallowRef(FORM_START);
    let mounted: Mounted | undefined;
    onMounted(() => (mounted = mountForm<Output>(root.value as HTMLFormElement, () => props, (next) => (state.value = next))));
    watch(() => props.errors, () => mounted?.update(), { flush: 'post' });
    onBeforeUnmount(() => mounted?.stop());
    return () => {
      const { busy, rest } = state.value;
      return h('form', { ref: root, class: FORM_CLASS.form }, [
        rest.length ? h('div', { key: 'errors', class: FORM_CLASS.errors, role: 'alert', tabindex: -1 }, rest.length > 1 ? h('ul', rest.map((one) => h('li', { key: one }, one))) : rest[0]) : null,
        slots.default?.({ busy }) as never,
      ]);
    };
  },
  {
    name: 'FsForm',
    props: {
      schema: { type: [Object, Function] as PropType<StandardSchema<unknown, never>> },
      errors: { type: Object as PropType<FormErrors> },
      validateOn: { type: String as PropType<'submit' | 'blur' | 'change'> },
      onSubmit: { type: Function as PropType<never> },
      form: { type: Object as PropType<FormLink> },
      onBusyChange: { type: Function as PropType<(busy: boolean) => void> },
    } as never,
    slots: Object as SlotsType<{ default?: (state: { busy: boolean }) => unknown }>,
  },
);
