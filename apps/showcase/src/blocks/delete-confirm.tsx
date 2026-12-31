/** Two ways to be careful: an undo for what is small, and the name typed again for what is not. */
import { Button, Dialog, Field, Input, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemTitle, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

const NAME = 'Greenhouse retrofit';

export default function DeleteConfirm() {
  const [draft, setDraft] = useState(true);
  const [plan, setPlan] = useState(true);
  const [typed, setTyped] = useState('');
  const removeDraft = () => (setDraft(false), toast('The draft is deleted', { action: { label: 'Undo', onPress: () => setDraft(true) } }));
  return (
    <Stack gap={3}>
      <ItemList divided>
        {draft && <li><Item><ItemContent><ItemTitle>Draft of the second phase</ItemTitle><ItemDescription>Goes at once, and can come back.</ItemDescription></ItemContent><ItemActions><Button onPress={removeDraft}>Delete</Button></ItemActions></Item></li>}
        {plan && (
          <li><Item>
            <ItemContent><ItemTitle>{NAME}</ItemTitle><ItemDescription>42 tasks and 5 files. Cannot come back.</ItemDescription></ItemContent>
            <ItemActions>
              <Dialog title={`Delete ${NAME}?`} description="Its 42 tasks and 5 files go with it, for everyone." size="sm" onOpenChange={() => setTyped('')} trigger={<Button tone="danger">Delete</Button>}>
                {(close) => (
                  <Stack gap={4}>
                    <Field label={`Type ${NAME} to go on`}><Input autoComplete="off" value={typed} onChange={setTyped} /></Field>
                    <Stack direction="row" gap={2} justify="end"><Button variant="ghost" onPress={() => close()}>Keep it</Button><Button variant="primary" tone="danger" disabled={typed.trim() !== NAME} onPress={() => (close(), setPlan(false), toast(`${NAME} is deleted`))}>Delete for good</Button></Stack>
                  </Stack>
                )}
              </Dialog>
            </ItemActions>
          </Item></li>
        )}
      </ItemList>
      {!(draft && plan) && <Stack direction="row" gap={2} align="center"><Text tone="muted" size="sm">Deleted here only.</Text><Button size="sm" onPress={() => (setDraft(true), setPlan(true))}>Bring both back</Button></Stack>}
    </Stack>
  );
}
