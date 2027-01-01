import type { ContentsItem } from '@flowact/ui';
import { CONTENTS_CLASS as CLASS, CONTENTS_LABEL, CONTENTS_START, contentsAttrs, type ContentsState, mountContents, pressContents } from '@flowact/ui/internal';
import { useMessages } from '@flowact/vue/language';
import { defineComponent, h, onBeforeUnmount, onMounted, type PropType, ref as box, shallowRef, watch } from 'vue';

/** Links to the headings of a long page, with the one the reader is at marked. */
export const TableOfContents = defineComponent({
  name: 'FsTableOfContents',
  props: { target: [String, Object] as PropType<string | HTMLElement>, headings: String, items: Array as PropType<readonly ContentsItem[]>, offset: Number, label: String },
  emits: { navigate: (_id: string, _event: MouseEvent) => true },
  setup(props, { emit }) {
    const nav = box<HTMLElement>();
    const state = shallowRef<ContentsState>(CONTENTS_START);
    let handle: ReturnType<typeof mountContents> | undefined;
    onMounted(() => (handle = mountContents(nav.value as HTMLElement, () => props, (next) => (state.value = next))));
    onBeforeUnmount(() => handle?.stop());
    watch(() => [props.target, props.headings, props.items, props.offset], () => handle?.update(), { flush: 'post' });
    return () => {
      const rows = props.items ?? state.value.items;
      return h('nav', { ref: nav, class: CLASS.root, 'aria-label': props.label ?? useMessages('labels', undefined)?.contents ?? CONTENTS_LABEL, hidden: !rows.length }, [
        h('ul', { class: CLASS.list }, rows.map((item) => h('li', { key: item.id }, [h('a', { ...contentsAttrs(item, state.value.current), class: CLASS.link, onClick: (event: MouseEvent) => pressContents(item.id, event, (id) => emit('navigate', id, event), (id) => handle?.press(id)) } as never, item.label)]))),
      ]);
    };
  },
});
