/** TileLayout, Vue: the sections of ui-tiles-react.tsx. */
import type { TilePlace } from '@flowact/ui';
import { TileLayout } from '@flowact/ui-vue';
import { createApp, defineComponent, h, shallowRef } from 'vue';
import { mountPage } from './ui-basics-setup.ts';
import { type Card, CARDS, FEW, FEW_PLACES, fresh, note, onRefresh, ROWS, save, saved, TILE_WORDS } from './ui-tiles-setup.ts';

const content = {
  default: ({ item }: { item: Card }) => [h('p', item.text), h('input', { 'aria-label': `Note on ${item.label}` }), item.id === 'tasks' ? ROWS.map((row) => h('p', { key: row }, `Task ${row}`)) : null],
};

const Page = defineComponent({
  setup() {
    const layout = shallowRef(saved());
    const cards = shallowRef(CARDS);
    onRefresh(() => (cards.value = fresh()));
    return () =>
      h('main', { class: 'ui-tiles' }, [
        h('section', { id: 'main' }, [
          h('h2', 'Saved by the page'),
          h(TileLayout, { id: 'dashboard', label: 'Dashboard', items: cards.value, layout: layout.value, 'onUpdate:layout': (next: TilePlace[]) => (save(next), (layout.value = next)) }, content),
        ]),
        h('section', { id: 'own' }, [
          h('h2', 'Six columns, low rows, a fixed card, other words'),
          h(TileLayout, { label: 'Own', items: FEW, defaultLayout: FEW_PLACES, columns: 6, rowHeight: 40, messages: TILE_WORDS, 'onUpdate:layout': (next: TilePlace[]) => note('own', next) }, content),
        ]),
        h('section', { id: 'refused' }, [
          h('h2', 'An app that keeps its layout'),
          h(TileLayout, { label: 'Refused', items: FEW, layout: FEW_PLACES, columns: 6, 'onUpdate:layout': (next: TilePlace[]) => note('refused', next) }, content),
        ]),
        h('section', { id: 'read' }, [h('h2', 'Read-only'), h(TileLayout, { label: 'Read-only', items: FEW, defaultLayout: FEW_PLACES, columns: 6, readOnly: true }, content)]),
      ]);
  },
});

const app = createApp(Page);
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
