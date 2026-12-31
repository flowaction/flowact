/** Choose the labels of a task, or write a new one and it is made. */
import { Button, Combobox, Item, ItemActions, ItemContent, ItemDescription, ItemTitle, Stack, Tag, Text } from '@flowact/ui-react';
import { useState } from 'react';

const TONES = ['success', 'warning', 'info', 'danger'] as const;
const TASKS = ['Install the glass', 'Connect the heating', 'Hang the lights'];

export default function TagPicker() {
  const [tags, setTags] = useState<readonly string[]>(['Outside', 'Needs a crane', 'Paid', 'Waits for parts']);
  const [on, setOn] = useState<Readonly<Record<string, readonly string[]>>>({ [TASKS[0]!]: ['Outside', 'Needs a crane'], [TASKS[1]!]: ['Waits for parts'], [TASKS[2]!]: [] });
  const [task, setTask] = useState(TASKS[0]!);
  const toneOf = (tag: string) => TONES[tags.indexOf(tag) % TONES.length]!;
  const put = (next: readonly string[]) => setOn({ ...on, [task]: next });
  const mine = on[task]!;
  return (
    <Stack gap={3} style={{ maxInlineSize: 620, marginInline: 'auto' }}>
      {TASKS.map((name) => (
        <Item key={name} variant="outline" size="sm" style={{ flexWrap: 'wrap' }}>
          <ItemContent style={{ flex: '1 1 170px' }}><ItemTitle>{name}</ItemTitle><ItemDescription as="div"><Stack direction="row" gap={1} wrap>{on[name]!.length ? on[name]!.map((tag) => (name === task ? <Tag key={tag} label={tag} size="sm" tone={toneOf(tag)} removable onRemove={() => put(mine.filter((one) => one !== tag))} /> : <Tag key={tag} label={tag} size="sm" tone={toneOf(tag)} />)) : 'No label yet'}</Stack></ItemDescription></ItemContent>
          <ItemActions>{name === task ? <div style={{ inlineSize: 200 }}><Combobox aria-label={`Labels of ${name}`} size="sm" placeholder="Find or make a label" items={tags.filter((tag) => !mine.includes(tag)).map((tag) => ({ value: tag, label: tag }))} value={null} onChange={(tag) => tag && put([...mine, tag])} onCreate={(tag) => (setTags([...tags, tag]), put([...mine, tag]))} /></div> : <Button size="sm" variant="ghost" onPress={() => setTask(name)} aria-label={`Change the labels of ${name}`}>Change</Button>}</ItemActions>
        </Item>
      ))}
      <Text tone="muted" size="sm">{tags.length} labels in this project.</Text>
    </Stack>
  );
}
