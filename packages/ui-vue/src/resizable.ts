import type { PanelSize } from '@flowact/ui';
import { handleAttrs, mountGrip, RESIZABLE_CLASS as CLASS, RESIZABLE_STYLE } from '@flowact/ui/internal';
import { Resizable as Root, ResizableHandle as Handle, ResizablePanel as Panel } from '@ui-sdk/vue/resizable';
import { defineComponent, h, type PropType } from 'vue';
import { asRef } from './dialog.ts';
import { useStyle } from './item-icon.ts';

const size = [Number, String] as PropType<PanelSize>;

/** Panels a person resizes: `ResizablePanel`, `ResizableHandle`, `ResizablePanel`. It fills its box. */
export const Resizable = /* @__PURE__ */ defineComponent({
  name: 'FsResizable',
  props: {
    orientation: String as PropType<'horizontal' | 'vertical'>,
    /** `v-model:sizes`. */
    sizes: Array as PropType<readonly number[]>,
    defaultSizes: Array as PropType<readonly number[]>,
    disabled: Boolean,
    step: Number,
    largeStep: Number,
    autoSaveId: String,
  },
  emits: { 'update:sizes': (_sizes: number[]) => true, sizesChangeEnd: (_sizes: number[]) => true },
  setup(props, { slots, emit }) {
    useStyle(RESIZABLE_STYLE);
    return () =>
      h(
        Root as never,
        {
          class: CLASS.root,
          orientation: props.orientation,
          layout: props.sizes,
          defaultLayout: props.defaultSizes,
          disabled: props.disabled,
          step: props.step,
          largeStep: props.largeStep,
          autoSaveId: props.autoSaveId,
          'onUpdate:layout': (next: number[]) => emit('update:sizes', next),
          onLayoutCommit: (next: number[]) => emit('sizesChangeEnd', next),
        },
        () => slots['default']?.(),
      );
  },
});

export const ResizablePanel = /* @__PURE__ */ defineComponent({
  name: 'FsResizablePanel',
  props: { id: String, defaultSize: size, minSize: size, maxSize: size, collapsible: Boolean, collapsedSize: size },
  setup: (props, { slots }) => () => h(Panel as never, { ...props, class: CLASS.panel }, () => slots['default']?.()),
});

export const ResizableHandle = /* @__PURE__ */ defineComponent({
  name: 'FsResizableHandle',
  props: { label: { type: String, required: true }, grip: Boolean, disabled: Boolean },
  setup: (props) => () => h(Handle as never, { ...handleAttrs(props), disabled: props.disabled, class: CLASS.handle }, () => (props.grip ? h('span', { class: CLASS.grip, ref: asRef(mountGrip) }) : null)),
});
