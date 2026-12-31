/** Light or dark, the colour, and how tight it stands, tried on a small page at once. */
import { Column, Columns, RadioGroup, Stack, Text, ToggleGroup } from '@flowact/ui-react';
import { useState } from 'react';

const MODES = [{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }];
const COLORS = [{ value: '#1d4ed8', label: 'Blue' }, { value: '#15803d', label: 'Green' }, { value: '#b4235a', label: 'Red' }];
const SIZES = [{ value: 'sm', label: 'Tight' }, { value: 'md', label: 'Usual' }];

export default function AppearanceSettings() {
  const [mode, setMode] = useState('light');
  const [color, setColor] = useState('#1d4ed8');
  const [size, setSize] = useState<'sm' | 'md'>('md');
  const dark = mode === 'dark';
  return (
    <Columns columns={{ base: 1, md: 2 }} gap={5}>
      <Column><Stack gap={4}>
        <RadioGroup label="Colours" items={MODES} value={mode} onChange={setMode} orientation="horizontal" />
        <Stack gap={2}><Text weight="medium">Main colour</Text><Stack direction="row" gap={3} role="radiogroup" aria-label="Main colour">{COLORS.map(({ value, label }) => <label key={value} style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}><input type="radio" name="main-colour" value={value} checked={color === value} onChange={() => setColor(value)} style={{ accentColor: value, inlineSize: 18, blockSize: 18 }} />{label}</label>)}</Stack></Stack>
        <Stack gap={2} align="start"><Text weight="medium">How tight</Text><ToggleGroup label="How tight" items={SIZES} value={[size]} onChange={([next]) => next && setSize(next as 'sm')} variant="segmented" emptiable={false} /></Stack>
      </Stack></Column>
      <Column><section aria-label="How it looks" data-theme={mode} style={{ colorScheme: mode, padding: size === 'sm' ? 12 : 20, border: '1px solid var(--fs-border)', borderRadius: 10, background: dark ? '#14181d' : '#ffffff', color: dark ? '#e8edf2' : '#1c2329' }}><div style={{ display: 'grid', gap: size === 'sm' ? 8 : 14 }}>
        <strong>Greenhouse retrofit</strong>
        {['Install the glass', 'Connect the heating'].map((name, i) => <div key={name} style={{ display: 'grid', gap: 5 }}><span>{name}</span><span style={{ blockSize: 6, borderRadius: 3, background: dark ? '#2c343d' : '#e3e9ee' }}><span style={{ display: 'block', blockSize: 6, borderRadius: 3, inlineSize: i ? '35%' : '70%', background: color }} /></span></div>)}
        <span style={{ justifySelf: 'start', padding: size === 'sm' ? '4px 10px' : '8px 14px', borderRadius: 6, background: color, color: '#fff', fontWeight: 600 }}>New task</span>
      </div></section></Column>
    </Columns>
  );
}
