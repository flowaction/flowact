/** Text that turns into a field when you press it. Enter keeps it, Escape does not. */
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Stack, Text } from '@flowact/ui-react';
import { useRef, useState } from 'react';

const FACTS = [{ id: 'name', label: 'Name', text: 'Greenhouse retrofit' }, { id: 'place', label: 'Place', text: 'Rua das Flores 12' }, { id: 'phone', label: 'Phone', text: '' }];

function Edit({ label, text, onKeep }: { label: string; text: string; onKeep: (next: string) => void }) {
  const [draft, setDraft] = useState<string>();
  const box = useRef<HTMLDivElement>(null);
  const end = (keep: boolean) => {
    if (keep && draft !== undefined) onKeep(draft.trim());
    setDraft(undefined);
    requestAnimationFrame(() => box.current?.querySelector('button')?.focus());
  };
  return (
    <div ref={box}>
      {draft === undefined ? (
        <Button variant="ghost" size="sm" aria-label={`${text || 'Add'}, change ${label.toLowerCase()}`} onPress={() => setDraft(text)} style={{ justifyContent: 'start', fontWeight: 400 }}>{text ? text : <Text as="span" tone="muted">Add</Text>}</Button>
      ) : (
        <Stack direction="row" gap={2} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === 'Escape') { event.preventDefault(); end(event.key === 'Enter'); } }}><div style={{ flex: 1 }}><Input autoFocus size="sm" aria-label={label} value={draft} onChange={setDraft} /></div><Button size="sm" variant="primary" onPress={() => end(true)}>Keep</Button><Button size="sm" variant="ghost" onPress={() => end(false)}>Cancel</Button></Stack>
      )}
    </div>
  );
}

export default function InlineEditField() {
  const [facts, setFacts] = useState(FACTS);
  return (
    <Card style={{ maxInlineSize: 480, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">The project</CardTitle><CardDescription>Press a value to change it.</CardDescription></CardHeader>
      <CardContent><Stack gap={2}>{facts.map(({ id, label, text }) => <div key={id} style={{ display: 'grid', gridTemplateColumns: '60px minmax(0, 1fr)', gap: 10, alignItems: 'center' }}><Text size="sm" tone="muted">{label}</Text><Edit label={label} text={text} onKeep={(next) => setFacts(facts.map((one) => (one.id === id ? { ...one, text: next } : one)))} /></div>)}</Stack></CardContent>
    </Card>
  );
}
