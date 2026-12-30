'use client';
import { useState } from 'react';
import { PART_GROUPS } from '../screens.ts';
import { Frame } from './frame.tsx';

export function PartsStage() {
  const [group, setGroup] = useState<string>('forms');
  return (
    <div className="screens-run parts-run">
      <div className="stage-bar">
        <div className="looks is-start" role="group" aria-label="Group of components">
          {PART_GROUPS.map(([name, text]) => <button key={name} type="button" aria-pressed={name === group} onClick={() => setGroup(name)}>{text}</button>)}
        </div>
      </div>
      <div className="screens-frame"><Frame key={group} page={`/live/parts/${group}`} title={PART_GROUPS.find(([name]) => name === group)![1]} /></div>
    </div>
  );
}
