import type { ImageProps } from '@flowact/ui';
import { adoptWith, IMAGE_CSS, imageAttrs, mountImage, splitImage } from '@flowact/ui/internal';
import { defineComponent, h, onBeforeUnmount, onMounted, type PropType, ref } from 'vue';

/** The `placeholder` slot shows while the picture loads and the `fallback` slot when it fails, instead of a plain box and of the `alt` text. */
export const Image = /* @__PURE__ */ defineComponent({
  name: 'FsImage',
  inheritAttrs: false,
  props: {
    src: { type: String, required: true },
    alt: { type: String, required: true },
    fallbackSrc: String,
    ratio: String as PropType<NonNullable<ImageProps['ratio']>>,
    fit: String as PropType<NonNullable<ImageProps['fit']>>,
    shape: String as PropType<NonNullable<ImageProps['shape']>>,
  },
  setup(props, { attrs, slots }) {
    const box = ref<HTMLElement>();
    let stop = () => {};
    onMounted(() => {
      adoptWith(IMAGE_CSS)(box.value);
      stop = mountImage(box.value as HTMLElement);
    });
    onBeforeUnmount(() => stop());
    return () => {
      const { img, root } = splitImage(attrs);
      const { class: extra, ...rest } = root;
      return h('span', { ...rest, ...imageAttrs(props as ImageProps), class: ['fs-image', extra], ref: box }, [
        h('img', { ...img, src: props.src, alt: props.alt }),
        h('span', { class: 'fs-image-over is-loading', 'aria-hidden': 'true' }, slots['placeholder']?.()),
        h('span', { class: 'fs-image-over is-failed', 'aria-hidden': 'true' }, slots['fallback']?.() ?? props.alt),
      ]);
    };
  },
});
