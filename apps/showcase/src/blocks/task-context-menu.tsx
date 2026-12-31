/** A right click on a task, or the same menu from a button: change its state, its person, or its place. */
import { Badge, ContextMenu, DropdownMenu, IconButton, Item, ItemActions, ItemContent, ItemDescription, ItemTitle, type MenuEntry, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

const FIRST = [{ id: 1, name: 'Install the glass', who: 'Kenji Arai', state: 'At work' }, { id: 2, name: 'Connect the heating', who: 'Ruth Okafor', state: 'Planned' }, { id: 3, name: 'Hang the lights', who: 'Ines Moreau', state: 'Planned' }];
const STATES = ['Planned', 'At work', 'Done'], PEOPLE = ['Kenji Arai', 'Ruth Okafor', 'Ines Moreau', 'Ola Berg'];
const TONE = { Planned: 'info', 'At work': 'warning', Done: 'success' } as Readonly<Record<string, 'info' | 'warning' | 'success'>>;

export default function TaskContextMenu() {
  const [tasks, setTasks] = useState(FIRST);
  const put = (id: number, next: Partial<(typeof FIRST)[number]>) => setTasks(tasks.map((one) => (one.id === id ? { ...one, ...next } : one)));
  const menu = ({ id, who, state }: (typeof FIRST)[number]): readonly MenuEntry[] => [
    { type: 'group', label: 'State', items: [{ type: 'radio', value: state, onChange: (next) => put(id, { state: next }), options: STATES.map((value) => ({ value, label: value })) }] }, { type: 'separator' },
    { type: 'submenu', label: 'Give it to', items: PEOPLE.filter((one) => one !== who).map((label) => ({ label, onSelect: () => put(id, { who: label }) })) },
    { label: 'Make a copy', onSelect: () => setTasks([...tasks, { ...tasks.find((one) => one.id === id)!, id: Math.max(...tasks.map((one) => one.id)) + 1, state: 'Planned' }]) }, { type: 'separator' },
    { label: 'Delete', tone: 'danger', onSelect: () => { setTasks(tasks.filter((one) => one.id !== id)); toast('Deleted', { action: { label: 'Undo', onPress: () => setTasks(tasks) } }); } },
  ];
  return (
    <Stack gap={3} style={{ maxInlineSize: 600, marginInline: 'auto' }}>
      <Text size="sm" tone="muted">Right click a task, or press its button.</Text>
      <Stack gap={2}>{tasks.map((task) => (
        <ContextMenu key={task.id} items={menu(task)} trigger={<Item variant="outline" size="sm"><ItemContent><ItemTitle>{task.name}</ItemTitle><ItemDescription>{task.who}</ItemDescription></ItemContent><ItemActions><Badge size="sm" tone={TONE[task.state]!}>{task.state}</Badge><DropdownMenu align="end" items={menu(task)} trigger={<IconButton size="sm" variant="ghost" label={`More for ${task.name}`}><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg></IconButton>} /></ItemActions></Item>} />
      ))}</Stack>
    </Stack>
  );
}
