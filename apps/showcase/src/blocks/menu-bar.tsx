/** The menus of an editor: every command by name, with its keys, its state, and what is not possible. */
import { Menubar, Stack, Text, Textarea } from '@flowact/ui-react';
import { useState } from 'react';

const START = 'Order the glass.\nSet it in.';

export default function MenuBar() {
  const [text, setText] = useState(START);
  const [past, setPast] = useState<readonly string[]>([]);
  const [wide, setWide] = useState(false);
  const [size, setSize] = useState('14');
  const change = (next: string) => (setPast([...past, text]), setText(next));
  const act = (what: string) => {
    if (what === 'new') change('');
    if (what === 'undo') { setText(past.at(-1)!); setPast(past.slice(0, -1)); }
    if (what === 'date') change(`${text}\nJanuary 19, 2027`);
    if (what === 'list') change(text.split('\n').map((line, i) => `${i + 1}. ${line}`).join('\n'));
  };
  const menus = [
    { label: 'File', items: [{ value: 'new', label: 'New' }, { value: 'print', label: 'Print', onSelect: () => print() }] },
    { label: 'Edit', items: [{ value: 'undo', label: 'Undo', disabled: !past.length }] },
    { label: 'Insert', items: [{ value: 'date', label: 'Today' }, { value: 'list', label: 'Numbers before the lines', disabled: !text }] },
    { label: 'View', items: [{ type: 'checkbox' as const, label: 'Wide lines', checked: wide, onCheckedChange: setWide }, { type: 'separator' as const }, { type: 'radio' as const, value: size, onChange: setSize, options: [{ value: '14', label: 'Small letters' }, { value: '18', label: 'Large letters' }] }] },
  ];
  return (
    <Stack gap={3}>
      <Menubar label="Note" menus={menus} onSelect={act} />
      <Textarea aria-label="Note" rows={6} value={text} onChange={change} style={{ inlineSize: '100%', maxInlineSize: wide ? 'none' : 520, marginInline: 'auto', fontSize: Number(size) }} />
      <Text role="status" size="sm" tone="muted">{text ? text.split('\n').length : 0} lines</Text>
    </Stack>
  );
}
