/** Changing one of many: this one, this and the next ones, or all. The list shows what each choice does. */
import { Badge, Button, Dialog, Item, ItemActions, ItemContent, ItemList, ItemTitle, RadioGroup, Stack } from '@flowact/ui-react';
import { useState } from 'react';

const DATES = ['January 6', 'January 13', 'January 20', 'January 27', 'February 3'];
const HERE = 2;
const SCOPES = [{ value: 'one', label: 'Only January 20' }, { value: 'next', label: 'January 20 and the ones after it' }, { value: 'all', label: 'All five' }];
const moved = (scope: string | undefined, i: number) => scope === 'all' || (scope === 'one' && i === HERE) || (scope === 'next' && i >= HERE);

export default function RecurrenceScope() {
  const [scope, setScope] = useState('one');
  const [done, setDone] = useState<string>();
  const [open, setOpen] = useState(false);
  return (
    <Stack gap={3}>
      <ItemList divided>
        {DATES.map((day, i) => <li key={day}><Item size="sm"><ItemContent><ItemTitle>Site meeting, {day}, {moved(done, i) ? '14:00' : '09:00'}</ItemTitle></ItemContent><ItemActions>{moved(done, i) && <Badge size="sm">Moved</Badge>}{i === HERE && !done && <Button size="sm" onPress={() => setOpen(true)}>Move to 14:00</Button>}</ItemActions></Item></li>)}
      </ItemList>
      {done && <Stack direction="row"><Button size="sm" onPress={() => setDone(undefined)}>Undo</Button></Stack>}
      <Dialog title="Which meetings move?" size="sm" open={open} onOpenChange={setOpen}>
        <Stack gap={4}><RadioGroup label="Meetings" items={SCOPES} value={scope} onChange={setScope} /><Stack direction="row" gap={2} justify="end"><Button variant="ghost" onPress={() => setOpen(false)}>Cancel</Button><Button variant="primary" onPress={() => (setDone(scope), setOpen(false))}>Move {DATES.filter((_, i) => moved(scope, i)).length}</Button></Stack></Stack>
      </Dialog>
    </Stack>
  );
}
