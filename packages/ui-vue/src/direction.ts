import type { Dir } from '@flowact/ui';
import { adoptWith, DIRECTION_CSS, pageDir, watchPageDir } from '@flowact/ui/internal';
import { computed, defineComponent, h, inject, onBeforeUnmount, onMounted, provide, ref, type ComputedRef, type InjectionKey, type PropType } from 'vue';

const KEY: InjectionKey<ComputedRef<Dir | undefined>> = Symbol('fs-direction');
const adopt = adoptWith(DIRECTION_CSS);

/** The direction of the nearest `Direction` that names one, else the page's. For a `setup` function. */
export function useDirection(): ComputedRef<Dir> {
  const around = inject(KEY, undefined);
  // The server knows no page, so the first draw says `ltr` on both sides.
  const page = ref<Dir>('ltr');
  let stop = () => {};
  onMounted(() => {
    const look = () => (page.value = pageDir());
    look();
    stop = watchPageDir(look);
  });
  onBeforeUnmount(() => stop());
  return computed(() => around?.value ?? page.value);
}

/** Sets the writing direction of a part of the page, popups included. */
export const Direction = /* @__PURE__ */ defineComponent({
  name: 'FsDirection',
  props: { dir: String as PropType<Dir> },
  setup(props, { slots }) {
    const around = inject(KEY, undefined);
    provide(KEY, computed(() => props.dir ?? around?.value));
    return () => h('div', { dir: props.dir, class: 'fs-direction', ref: (el: unknown) => adopt(el as Element | null) }, slots['default']?.());
  },
});
