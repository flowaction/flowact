'use client';
/** A few of the charts, under the questions they have on their own page. */
import { QUESTIONS, type ChartName } from '../chart-names.ts';
import { ChartTile } from './chart-tile.tsx';

const ALL = new Map(QUESTIONS.flatMap(({ charts }) => Object.entries(charts)));

export const ChartPick = ({ names }: { names: readonly ChartName[] }) => (
  <div className="tiles">
    {names.map((name) => {
      const [ask, kind] = ALL.get(name)!;
      return <ChartTile key={name} name={name} ask={ask} kind={kind} columns={3} turn={0} />;
    })}
  </div>
);
