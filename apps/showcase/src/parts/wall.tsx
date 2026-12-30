'use client';
/** The front page's wall: charts and small cards side by side, all of them running and in one look. */
import { Button } from '@flowact/ui-react';
import { type ComponentType, useState } from 'react';
import type { ChartName } from '../chart-names.ts';
import { Bill, Chat, Review, Room, Stay } from './cards.tsx';
import { ChartTile } from './chart-tile.tsx';

type Piece = { chart: ChartName; ask: string; kind: string; columns: number } | { Card: ComponentType; ask: string; kind: string; columns: number };
const PIECES: readonly Piece[] = [
  { chart: 'stacked-area', ask: 'Where did the power come from today?', kind: 'Stacked areas', columns: 5 },
  { Card: Stay, ask: 'A few nights by the sea', kind: 'Calendar, Button, Toaster', columns: 4 },
  { chart: 'rings', ask: 'How was my day?', kind: 'Radial bars', columns: 3 },
  { Card: Bill, ask: 'Split the bill', kind: 'NumberInput, Slider, Stat', columns: 3 },
  { chart: 'sankey', ask: 'How does money move through a home?', kind: 'Sankey', columns: 6 },
  { chart: 'radar', ask: 'Who has the better team?', kind: 'Radar', columns: 3 },
  { Card: Chat, ask: 'Dinner on Friday', kind: 'Message, Bubble, PromptInput', columns: 4 },
  { chart: 'candles', ask: 'Did the share go up this month?', kind: 'Candlesticks with volume', columns: 5 },
  { Card: Room, ask: 'The living room', kind: 'ToggleGroup, Slider, Switch', columns: 3 },
  { chart: 'donut', ask: 'Where does the pay go?', kind: 'Donut', columns: 4 },
  { chart: 'year', ask: 'Did I run enough?', kind: 'Calendar heatmap', columns: 5 },
  { Card: Review, ask: 'How was your stay?', kind: 'Rating, TagsInput, Textarea', columns: 3 },
];

export function Wall() {
  const [turn, setTurn] = useState(0);
  return (
    <>
      <div className="tiles is-wall">
        {PIECES.map((piece) => 'chart' in piece
          ? <ChartTile key={piece.ask} name={piece.chart} ask={piece.ask} kind={piece.kind} columns={piece.columns} turn={turn} />
          : (
            <article key={piece.ask} className="tile" style={{ gridColumn: `span ${piece.columns}` }}>
              <header><div><h3>{piece.ask}</h3><p>{piece.kind}</p></div></header>
              <div className="tile-card"><piece.Card /></div>
            </article>
          ))}
      </div>
      <p className="wall-more"><Button onPress={() => setTurn(turn + 1)}>Give the charts new numbers</Button></p>
    </>
  );
}
