'use client';
/** Every built-in look on the same small app, light above the diagonal and dark below it. All of them are the real components. */
import { applyPreset, type Display } from '@flowact/theme';
import { Badge, Button, Progress, Switch } from '@flowact/ui-react';
import { useEffect, useRef } from 'react';
import { HOUSE_CODE, LOOK_NAMES, modeOf, presetOf } from '../house.ts';
import { setLook, useLook } from '../look.ts';

const BARS = [[4, 34, 1], [22, 30, 2], [40, 44, 3], [62, 26, 1]] as const;

function Sample({ code, mode }: { code: string; mode: Display['mode'] }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => applyPreset(root.current!, presetOf(code), { mode }), [code, mode]);
  return (
    <div ref={root} className={`sample is-${mode}`}>
      <div className="sample-row"><strong>Launch</strong><Badge tone="success" size="sm">On time</Badge></div>
      <div className="sample-plan">{BARS.map(([from, width, color], i) => <i key={i} style={{ marginInlineStart: `${from}%`, width: `${width}%`, background: `var(--fs-chart-${color})` }} />)}</div>
      <Progress label="Done" value={62} />
      <div className="sample-row"><Button size="sm" variant="primary">Save</Button><Button size="sm">Cancel</Button><Switch label="Alerts" defaultChecked /></div>
    </div>
  );
}

export function ThemeCards({ names = LOOK_NAMES.map((one) => one.value) }: { names?: readonly string[] }) {
  const { preset } = useLook();
  return (
    <ul className="themes">
      {names.map((code) => (
        <li key={code}>
          {/* A picture of the look. The button under it is the one control. */}
          <div className="theme-both" aria-hidden inert><Sample code={code} mode="light" /><Sample code={code} mode="dark" /></div>
          <button type="button" aria-pressed={preset === code} onClick={() => setLook({ preset: code, display: { mode: code === HOUSE_CODE ? 'light' : modeOf(code) } })}>{LOOK_NAMES.find((one) => one.value === code)!.label}</button>
        </li>
      ))}
    </ul>
  );
}
