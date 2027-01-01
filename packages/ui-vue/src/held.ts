import { defineComponent, h, onBeforeUnmount, onMounted, ref as box } from 'vue';

/** An empty element for the kit to fill inside a window: `mount` gets it once it stands in the page, and gives the way to stop. */
export const Held = defineComponent({
  props: { mount: { type: Function, required: true }, tag: { type: String, default: 'div' } },
  setup(props) {
    const el = box<HTMLElement>();
    let stop: (() => void) | undefined;
    onMounted(() => (stop = props.mount(el.value)));
    onBeforeUnmount(() => stop?.());
    return () => h(props.tag, { ref: el });
  },
});
