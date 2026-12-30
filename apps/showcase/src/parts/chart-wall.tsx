'use client';
import { Button } from '@flowact/ui-react';
import { useState } from 'react';
import { QUESTIONS, type ChartName } from '../chart-names.ts';
import { ChartTile } from './chart-tile.tsx';

export const idOf = (ask: string) => ask.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, '');

export function ChartWall() {
  const [turn, setTurn] = useState(0);
  return (
    <>
      <div className="ask">
        <nav aria-label="Questions">{QUESTIONS.map(({ ask }) => <a key={ask} href={`#${idOf(ask)}`}>{ask}</a>)}</nav>
        <Button variant="primary" onPress={() => setTurn(turn + 1)}>New numbers</Button>
      </div>
      {QUESTIONS.map(({ ask, charts }) => (
        <section key={ask} id={idOf(ask)} className="asked">
          <h2>{ask}</h2>
          <div className="tiles">
            {Object.entries(charts).map(([name, [question, kind, columns]]) => <ChartTile key={name} name={name as ChartName} ask={question} kind={kind} columns={columns} turn={turn} />)}
          </div>
        </section>
      ))}
    </>
  );
}
