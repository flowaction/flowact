'use client';
/** Makes a preset: every axis on the left, a real screen on the right, and the code to take home. */
import { checkPreset, presetCss, presetTokens } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';
import { Button, CodeBlock, type CodeToken, ColorPicker, CopyButton, Field, FieldGroup, Select, Switch, Tabs, TabPanel, toast, Toaster } from '@flowact/ui-react';
import { useEffect, useState } from 'react';
import { CHOICES, codeOf, make, readCode, sourceOf, type Making, variableOf } from '../../../demo/src/theme-make.ts';
import { HOUSE_CODE } from '../house.ts';
import { restoreLook, setLook } from '../look.ts';
import { DOCS, PRODUCT } from '../name.ts';
import { saveFile } from '../save.ts';
import { SCREENS, type ScreenName } from '../screens.ts';
import { Frame } from './frame.tsx';

const START: Making = { base: 'default', picked: { gray: 'steel' }, seed: '#1740c8' };
const GROUPS = [['preset', 'Shape and color'], ['chart', 'Charts'], ['time', 'Plans'], ['display', 'Reader']] as const;
const words = (value: string) => (value[0]!.toUpperCase() + value.slice(1)).replace(/-/g, ' ');
const BASES = PRESETS.map((one) => ({ value: one.name, label: words(one.name) }));
const SHOWN = Object.entries(SCREENS).map(([value, { title }]) => ({ value, label: title }));
const any = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

export function Maker() {
  const [making, setMaking] = useState<Making>(START);
  const [screen, setScreen] = useState<ScreenName>('shop');
  const [before, setBefore] = useState<readonly Making[]>([]);
  const made = make(making);
  const code = codeOf(made);
  const check = checkPreset(made.preset, made.display);

  // The address may bring a code from another person.
  useEffect(() => {
    restoreLook();
    const asked = new URLSearchParams(location.search).get('preset');
    if (asked && asked !== HOUSE_CODE) {
      try {
        setMaking(PRESETS.some((one) => one.name === asked) ? { base: asked, picked: {} } : readCode(asked));
      } catch {
        toast.danger('That preset code does not read', { description: 'Check that it was copied whole.' });
      }
    }
  }, []);
  const change = (next: Making) => {
    setMaking(next);
    const made = make(next);
    setLook({ preset: codeOf(made), display: { mode: 'light', ...made.display } });
    history.replaceState(null, '', `?preset=${encodeURIComponent(codeOf(made))}`);
  };
  const pick = (key: string, value: string | null) => {
    const { [key]: _old, ...picked } = making.picked;
    change({ ...making, picked: value ? { ...picked, [key]: value } : picked });
  };
  /** Another shape and color. The reader's own settings stay. */
  const shuffle = () => {
    const picked = Object.fromEntries(Object.entries(making.picked).filter(([key]) => CHOICES.find((one) => one.key === key)?.group === 'display'));
    for (const key of ['gray', 'accent', 'style', 'radius', 'ui', 'categorical', 'font', 'surface', 'selection', 'today']) picked[key] = any(CHOICES.find((one) => one.key === key)!.values);
    setBefore([...before, making]);
    change({ base: making.base, picked, seed: undefined });
  };

  return (
    <div className="maker">
      <form className="maker-axes" onSubmit={(event) => event.preventDefault()} aria-label="Look">
        <div className="maker-top">
          <Button onPress={shuffle}>Shuffle</Button>
          <Button disabled={!before.length} onPress={() => (change(before.at(-1)!), setBefore(before.slice(0, -1)))}>Back</Button>
          <Button variant="ghost" onPress={() => change(START)}>Start over</Button>
        </div>
        <FieldGroup>
          <Field label="Start from"><Select items={BASES} value={making.base} onChange={(base) => base && change({ base, picked: {} })} /></Field>
          <Field label="Accent of your brand"><ColorPicker value={making.seed ?? null} clearable onChange={(seed) => change({ ...making, seed: seed ?? undefined })} /></Field>
        </FieldGroup>
        {GROUPS.map(([group, title]) => (
          <details key={group} open={group === 'preset'}>
            <summary>{title}</summary>
            <FieldGroup>
              {CHOICES.filter((one) => one.group === group).map(({ key, label, values }) => (
                <Field key={key} label={label}>
                  <Select items={values.map((value) => ({ value, label: words(value) }))} value={making.picked[key] ?? null} onChange={(value) => pick(key, value)} placeholder="As the preset" clearable disabled={key === 'accent' && !!making.seed} />
                </Field>
              ))}
            </FieldGroup>
          </details>
        ))}
      </form>
      <div className="maker-see">
        <div className="stage-bar">
          <Select aria-label="Screen" items={SHOWN} value={screen} onChange={(next) => next && setScreen(next as ScreenName)} />
          <p className={check.ok ? 'maker-ok' : 'maker-bad'} role="status">
            {check.ok ? `Readable: ${check.checked} color pairs checked` : `${check.failures.length + check.vision.length} color pairs are hard to tell apart`}
          </p>
          <CopyButton value={() => `${location.origin}/create?preset=${encodeURIComponent(code)}`} showLabel messages={{ copy: 'Copy link' }} />
        </div>
        <div className="screens-frame"><Frame key={screen} page={`/live/${screen}`} title={`${SCREENS[screen].title}, in the look you make`} /></div>
        <Tabs label="Take it home" defaultValue="code" items={[{ value: 'code', label: 'TypeScript' }, { value: 'css', label: 'CSS' }, { value: 'tokens', label: 'Design tokens' }, { value: 'short', label: 'Preset code' }]}>
          <TabPanel value="code"><Take title="theme.ts" text={`import { applyPreset, definePreset } from '${PRODUCT}/theme';\nimport { ${variableOf(made.basePreset.name)} } from '${PRODUCT}/theme/presets/${made.basePreset.name}';\n\napplyPreset(document.documentElement, ${sourceOf(made)});`} /></TabPanel>
          <TabPanel value="css"><Take title="theme.css" text={presetCss(made.preset, made.display)} /></TabPanel>
          <TabPanel value="tokens" className="maker-tokens">
            <p>Every color, size, and shadow of this look as a file for a design tool, in the Design Tokens format. <a href={`${DOCS}/guides/theming/#in-a-design-tool`}>How to open it</a></p>
            {(['light', 'dark'] as const).map((mode) => <Button key={mode} onPress={() => saveFile(`${made.preset.name}.${mode}.tokens.json`, `${JSON.stringify(presetTokens(made.preset, { ...made.display, mode }), null, 2)}\n`)}>Download {mode}</Button>)}
          </TabPanel>
          <TabPanel value="short"><Take title="Preset code" text={code} /></TabPanel>
        </Tabs>
      </div>
      <Toaster />
    </div>
  );
}

// The code here changes with every choice, so it is colored in the page. It is only TypeScript objects and CSS, so four kinds of piece do.
const PIECES = /(?<string>'[^'\n]*'|"[^"\n]*")|(?<keyword>\b(?:import|from|const|export)\b)|(?<function>--[\w-]+|\b[\w]+(?=[:(]))|(?<constant>#[\da-fA-F]{3,8}\b|\b\d[\w.%]*|\b(?:true|false)\b)/g;
const pieces = (line: string): CodeToken[] => {
  const out: CodeToken[] = [];
  let at = 0;
  for (const found of line.matchAll(PIECES)) {
    const kind = Object.entries(found.groups!).find(([, text]) => text !== undefined)![0];
    out.push({ text: line.slice(at, found.index) }, { text: found[0], class: `code-${kind}` });
    at = found.index + found[0].length;
  }
  return [...out, { text: line.slice(at) }].filter(({ text }) => text);
};
const Take = ({ text, title }: { text: string; title: string }) => <div className="take"><CodeBlock title={title} code={text} tokens={text.split('\n').map(pieces)} /></div>;
