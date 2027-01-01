/** TileLayout, React. StrictMode, so a double mount shows. */
import { TileLayout } from '@flowact/ui-react';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { mountPage } from './ui-basics-setup.ts';
import { type Card, CARDS, FEW, FEW_PLACES, fresh, note, onRefresh, ROWS, save, saved, TILE_WORDS } from './ui-tiles-setup.ts';

const content = (card: Card) => (
  <>
    <p>{card.text}</p>
    <input aria-label={`Note on ${card.label}`} />
    {card.id === 'tasks' && ROWS.map((row) => <p key={row}>Task {row}</p>)}
  </>
);

function Page() {
  const [layout, setLayout] = useState(saved);
  const [cards, setCards] = useState(CARDS);
  onRefresh(() => setCards(fresh()));
  return (
    <main className="ui-tiles">
      <section id="main">
        <h2>Saved by the page</h2>
        <TileLayout id="dashboard" label="Dashboard" items={cards} layout={layout} onLayoutChange={(next) => (save(next), setLayout(next))}>{content}</TileLayout>
      </section>
      <section id="own">
        <h2>Six columns, low rows, a fixed card, other words</h2>
        <TileLayout label="Own" items={FEW} defaultLayout={FEW_PLACES} columns={6} rowHeight={40} messages={TILE_WORDS} onLayoutChange={(next) => note('own', next)}>{content}</TileLayout>
      </section>
      <section id="refused">
        <h2>An app that keeps its layout</h2>
        <TileLayout label="Refused" items={FEW} layout={FEW_PLACES} columns={6} onLayoutChange={(next) => note('refused', next)}>{content}</TileLayout>
      </section>
      <section id="read">
        <h2>Read-only</h2>
        <TileLayout label="Read-only" items={FEW} defaultLayout={FEW_PLACES} columns={6} readOnly>{content}</TileLayout>
      </section>
    </main>
  );
}

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(<StrictMode><Page /></StrictMode>);
mountPage({ unmount: () => root.unmount() });
