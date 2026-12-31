/** Earlier versions of a text: read what changed in each, and bring one back. */
import { Avatar, Badge, Button, Card, CardContent, Column, Columns, Item, ItemContent, ItemDescription, ItemList, ItemMedia, ItemTitle, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

interface Version { readonly id: number; readonly who: string; readonly when: string; readonly text: string }
const FIRST: readonly Version[] = [
  { id: 1, who: 'Hana Seo', when: 'January 12', text: 'We replace the glass of the roof. The work takes three weeks.' }, { id: 2, who: 'Kenji Arai', when: 'January 14', text: 'We replace the glass of the roof and the east wall. The work takes three weeks.' }, { id: 3, who: 'Hana Seo', when: 'January 18', text: 'We replace the glass of the roof and the east wall. The work takes four weeks and ends on February 5.' },
];
/** The words of two texts in order, each kept, taken out, or put in. */
function changes(before: string, after: string) {
  const a = before.split(' '), b = after.split(' ');
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) best[i]![j] = a[i] === b[j] ? best[i + 1]![j + 1]! + 1 : Math.max(best[i + 1]![j]!, best[i]![j + 1]!);
  const out: { word: string; as: 'same' | 'out' | 'in' }[] = [];
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    if (i < a.length && j < b.length && a[i] === b[j]) out.push({ word: a[i++]!, as: 'same' }), j++;
    else if (i < a.length && (j === b.length || best[i + 1]![j]! >= best[i]![j + 1]!)) out.push({ word: a[i++]!, as: 'out' });
    else out.push({ word: b[j++]!, as: 'in' });
  }
  return out;
}

export default function VersionHistory() {
  const [all, setAll] = useState(FIRST);
  const [id, setId] = useState(3);
  const at = all.findIndex((one) => one.id === id);
  const shown = all[at]!, now = all.at(-1)!;
  const back = () => {
    const next = { id: now.id + 1, who: 'You', when: 'Now', text: shown.text };
    setAll([...all, next]);
    setId(next.id);
    toast.success(`The text of ${shown.when} is back`);
  };
  return (
    <Columns columns={{ base: 1, md: 5 }} gap={5}>
      <Column span={{ base: 1, md: 2 }}><ItemList>{[...all].reverse().map((one) => <li key={one.id}><Item as="button" type="button" size="sm" aria-current={one.id === id} onClick={() => setId(one.id)} style={{ inlineSize: '100%', background: one.id === id ? 'var(--fs-item-active-bg)' : 'transparent' }}><ItemMedia><Avatar name={one.who} size="sm" decorative /></ItemMedia><ItemContent><ItemTitle>{one.when} {one === now && <Badge size="sm">Now</Badge>}</ItemTitle><ItemDescription>{one.who}</ItemDescription></ItemContent></Item></li>)}</ItemList></Column>
      <Column span={{ base: 1, md: 3 }}>
        <Card><CardContent><Stack gap={4}>
          <Text style={{ lineHeight: 1.7 }}>{(at ? changes(all[at - 1]!.text, shown.text) : shown.text.split(' ').map((word) => ({ word, as: 'same' as const }))).map(({ word, as }, i) => <span key={i}>{as === 'out' ? <del style={{ color: 'var(--fs-muted-fg)' }}>{word}</del> : as === 'in' ? <ins style={{ fontWeight: 600 }}>{word}</ins> : word} </span>)}</Text>
          <Text tone="muted" size="sm">{at ? 'Underlined words are new, struck ones are gone.' : 'The first version.'}</Text>
          <Stack direction="row"><Button disabled={shown === now} onPress={back}>Bring this one back</Button></Stack>
        </Stack></CardContent></Card>
      </Column>
    </Columns>
  );
}
