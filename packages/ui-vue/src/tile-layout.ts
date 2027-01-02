import type { TileItem, TileLayoutMessages, TilePlace } from '@flowact/ui';
import { mountGrip, mountMore, mountTiles, TILE_LAYOUT_CLASS as CLASS, TILE_LAYOUT_MESSAGES, tileHandleAttrs, tileListStyle, tileMenu, tilesOf, tileStyle, type TileLayoutHandle } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { computed, defineComponent, h, onBeforeUnmount, onMounted, onUpdated, type PropType, shallowRef } from 'vue';
import { IconButton } from './button.ts';
import { elementOf } from './input.ts';
import { ref } from './item-icon.ts';
import { DropdownMenu } from './menu.ts';
import type { MaybeSlots } from './slots.ts';

/** `v-model:layout` holds the places. The default slot draws the content of a card from `{ item }`. */
export const TileLayout = /* @__PURE__ */ defineComponent({
  name: 'FsTileLayout',
  props: {
    items: { type: Array as PropType<readonly TileItem[]>, required: true },
    label: { type: String, required: true },
    layout: Array as PropType<readonly TilePlace[]>,
    defaultLayout: Array as PropType<readonly TilePlace[]>,
    columns: Number,
    rowHeight: Number,
    readOnly: Boolean,
    messages: Object as PropType<Partial<TileLayoutMessages>>,
  },
  emits: { 'update:layout': (_layout: TilePlace[]) => true },
  slots: Object as MaybeSlots<{ default: { item: any } }>,
  setup(asked, { slots, emit }) {
    const props = useInLanguage('tileLayout', asked);
    const el = elementOf();
    const own = shallowRef(props.defaultLayout);
    const drawn = computed(() => tilesOf(props.items, props.layout ?? own.value, props.columns));
    let handle: TileLayoutHandle | undefined;
    const state = () => ({
      items: props.items,
      layout: drawn.value.layout,
      columns: props.columns,
      readOnly: props.readOnly,
      messages: props.messages,
      onChange: (next: TilePlace[]) => {
        own.value = next;
        emit('update:layout', next);
      },
    });
    onMounted(() => (handle = mountTiles(el(), state())));
    // After every drawing, which puts the places of the layout back on the cards, also while one is in hand.
    onUpdated(() => handle?.update(state()));
    onBeforeUnmount(() => {
      handle?.destroy();
      handle = undefined;
    });
    return () =>
      h('div', { class: CLASS.root }, [
        h(
          'ul',
          { class: CLASS.list, role: 'list', 'aria-label': props.label, style: tileListStyle(props.columns, props.rowHeight) },
          drawn.value.cards.map(({ item, place }) => {
            const loose = !props.readOnly && !item.fixed;
            return h('li', { key: item.id, class: CLASS.tile, 'data-tile': item.id, style: tileStyle(place) }, [
              h('div', { class: CLASS.head }, [
                loose ? h('button', { type: 'button', class: CLASS.handle, ...tileHandleAttrs(item, props.messages) }, h('span', { class: 'fs-icon-slot', ref: ref(mountGrip) })) : null,
                h('div', { class: CLASS.title }, item.label),
                loose
                  ? h(
                      DropdownMenu as never,
                      { align: 'end', items: tileMenu(props.messages, (step) => handle?.step(item.id, step)) },
                      {
                        trigger: (given: object) =>
                          h(IconButton as never, { ...given, variant: 'ghost', size: 'sm', class: CLASS.menu, label: (props.messages?.arrange ?? TILE_LAYOUT_MESSAGES.arrange)(item.label) }, () => h('span', { class: 'fs-icon fs-icon-slot', ref: ref(mountMore) })),
                      },
                    )
                  : null,
              ]),
              h('div', { class: CLASS.body }, slots.default?.({ item })),
              loose ? h('span', { class: CLASS.corner, 'aria-hidden': 'true' }) : null,
            ]);
          }),
        ),
      ]);
  },
});
