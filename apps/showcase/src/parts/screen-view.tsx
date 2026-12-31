'use client';
import { Button, ButtonLink, Select, ToggleGroup } from '@flowact/ui-react';
import { useEffect, useState } from 'react';
import { HOUSE_CODE, LOOK_NAMES, type Look } from '../house.ts';
import { codeOf, SCREENS, type ScreenName } from '../screens.ts';
import { Code } from './code.tsx';
import { Frame } from './frame.tsx';

const WIDTHS = [{ value: 'full', label: 'Desktop' }, { value: '820', label: 'Tablet' }, { value: '390', label: 'Mobile' }];
const SHOW = [{ value: 'screen', label: 'Screen' }, { value: 'code', label: 'Code' }];
const AS_MADE: Look['display'] = {};

/** One example screen that runs, first in the look it was made with. The address keeps the look and whether its code is open. */
export function ScreenView({ name }: { name: ScreenName }) {
  const { title, text, views, look, tries } = SCREENS[name];
  const first = look === 'house' ? HOUSE_CODE : look;
  const [preset, setPreset] = useState<string>(first);
  const [width, setWidth] = useState('full');
  const [show, setShow] = useState('screen');
  const files = codeOf(name);
  const [file, setFile] = useState('react');
  useEffect(() => {
    const asked = new URLSearchParams(location.search);
    const wanted = asked.get('look');
    if (LOOK_NAMES.some((one) => one.value === wanted)) setPreset(wanted!);
    const code = asked.get('code');
    if (code === null) return;
    setShow('code');
    if (codeOf(name).some((one) => one.value === code)) setFile(code);
  }, [name]);
  const keep = (key: string, value: string | null) => {
    const address = new URL(location.href);
    if (value === null) address.searchParams.delete(key);
    else address.searchParams.set(key, value);
    history.replaceState(null, '', address);
  };
  const wear = (next: string) => (setPreset(next), keep('look', next === first ? null : next));
  const other = () => {
    const rest = LOOK_NAMES.filter((one) => one.value !== preset);
    wear(rest[Math.floor(Math.random() * rest.length)]!.value);
  };
  return (
    <>
      <div className="screens-run">
        <div className="stage-bar">
          <ToggleGroup label="Show" items={SHOW} value={[show]} onChange={([next]) => next && (setShow(next), keep('code', next === 'code' ? file : null))} variant="segmented" emptiable={false} size="sm" />
          {show === 'code'
            ? files.length > 1 && <ToggleGroup label="File" items={files} value={[file]} onChange={([next]) => next && (setFile(next), keep('code', next))} variant="segmented" emptiable={false} size="sm" />
            : <><Select aria-label="Look" size="sm" items={LOOK_NAMES} value={preset} onChange={(next) => next && wear(next)} /><Button size="sm" onPress={other}>Another look</Button></>}
          <span className="stage-room" />
          {show === 'screen' && <ToggleGroup className="only-wide" label="Width" items={WIDTHS} value={[width]} onChange={([next]) => next && setWidth(next)} variant="segmented" emptiable={false} size="sm" />}
          <ButtonLink href={`/live/${name}?preset=${preset}`} target="_blank" size="sm">Open alone</ButtonLink>
        </div>
        {/* The screen stays while the code is read, with what the visitor did in it. */}
        <div className="screens-frame" data-screen={name} hidden={show === 'code'}><Frame page={`/live/${name}`} title={`${title}: ${text}`} width={width === 'full' ? undefined : Number(width)} own={{ preset, display: AS_MADE }} /></div>
        {show === 'code' && <Code key={file} from={`/source/${name}/${file}`} label={`Code of ${title}`} tall />}
      </div>
      <div className="screen-notes">
        <section><h2>Try this</h2><ul>{tries.map((one) => <li key={one}>{one}</li>)}</ul></section>
        <section><h2>Made with</h2><p>{views.length ? `${new Intl.ListFormat('en').format(views)}, and the basic components around them.` : 'The basic components alone.'} {files.length > 1 ? 'Written in React, Vue, Svelte, and Angular over the same local data.' : 'The code is one file, and it runs on local data.'}</p></section>
      </div>
    </>
  );
}
