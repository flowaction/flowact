import { AlertDialog, Avatar, Button, CommandDialog, Dialog, Drawer, Field, FieldGroup, FloatingPanel, HoverCard, Input, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemTitle, Link, Popover, Sheet, Stack, Switch, Text, Textarea, toast, Tooltip, Tour } from '@flowact/ui-react';
import { type ReactNode, useState } from 'react';
import { Cell } from './cell.tsx';

const Row = ({ title, text, children }: { title: string; text: string; children: ReactNode }) => (
  <li><Item><ItemContent><ItemTitle>{title}</ItemTitle><ItemDescription>{text}</ItemDescription></ItemContent><ItemActions>{children}</ItemActions></Item></li>
);
const COMMANDS = [{ value: 'plan', label: 'Open the plan' }, { value: 'task', label: 'New task' }, { value: 'export', label: 'Export the plan' }];
const filters = <Stack gap={3}><Switch label="Late tasks" defaultChecked /><Switch label="Tasks without a person" /><Switch label="Done tasks" /></Stack>;

const STEPS = [
  { target: '#tour-start', title: 'Look around', description: 'Every window on this page opens from its own row.' },
  { target: '#tour-panel', title: 'Keep it open', description: 'This one stays while you use the page.' },
  { title: 'That is all' },
];
function Guide() {
  const [open, setOpen] = useState(false);
  return <><Button id="tour-start" onPress={() => setOpen(true)}>Show me around</Button><Tour steps={STEPS} open={open} onOpenChange={setOpen} /></>;
}

export default function Overlays() {
  return (
    <>
      <Cell title="It waits for an answer" span={6}>
        <ItemList divided>
          <Row title="Dialog" text="A form over the page">
            <Dialog title="New task" description="It goes at the end of the plan." trigger={<Button>New task</Button>} footer={(close) => <><Button onPress={close}>Cancel</Button><Button variant="primary" onPress={close}>Add task</Button></>}>
              <FieldGroup><Field label="Name" required><Input defaultValue="Install the glass" /></Field><Field label="Days"><Input defaultValue="4" /></Field></FieldGroup>
            </Dialog>
          </Row>
          <Row title="AlertDialog" text="A question before something is lost"><AlertDialog title="Delete the plan?" description="It is deleted for everyone." tone="danger" onConfirm={() => void toast('This plan stays, it is an example')} trigger={<Button tone="danger">Delete</Button>} /></Row>
          <Row title="Sheet" text="A panel from the side"><Sheet title="Filters" side="end" trigger={<Button>Filters</Button>}>{filters}</Sheet></Row>
          <Row title="Drawer" text="A panel that a finger drags away"><Drawer title="Filters" trigger={<Button>Open</Button>} footer={(close) => <Button variant="primary" onPress={close}>Show tasks</Button>}>{filters}</Drawer></Row>
        </ItemList>
      </Cell>
      <Cell title="It stays beside its button" span={6}>
        <ItemList divided>
          <Row title="Popover" text="A small form that points at its button">
            <Popover title="Share the plan" description="Anyone with the link can read it." arrow closeButton align="end" trigger={<Button>Share</Button>}>{(close) => <Button variant="primary" onPress={close}>Copy the link</Button>}</Popover>
          </Row>
          <Row title="Tooltip" text="A word about a button"><Tooltip text="Saves every change" shortcut="mod+s" trigger={<Button>Save</Button>} /></Row>
          <Row title="HoverCard" text="A look behind a link">
            <HoverCard align="end" trigger={<Link href="#overlays">Hana Seo</Link>}><Stack direction="row" gap={3} align="center"><Avatar name="Hana Seo" decorative /><Stack gap={1}><Text weight="bold">Hana Seo</Text><Text size="sm" tone="muted">Leads the greenhouse, in Lisbon</Text></Stack></Stack></HoverCard>
          </Row>
          <Row title="CommandDialog" text="Every command by its name"><CommandDialog label="Commands" items={COMMANDS} shortcut={false} onSelect={(value) => void toast(`You picked ${value}`)} trigger={<Button>Search</Button>} /></Row>
        </ItemList>
      </Cell>
      <Cell title="It stays while you work" span={6}>
        <ItemList divided>
          <Row title="FloatingPanel" text="Notes to move and size, over a page in use"><FloatingPanel title="Notes" trigger={<Button id="tour-panel">Notes</Button>}><Textarea aria-label="Notes" rows={4} defaultValue="Ask the glazier for a second price." /></FloatingPanel></Row>
        </ItemList>
      </Cell>
      <Cell title="It leads through the screen" span={6}>
        <ItemList divided><Row title="Tour" text="One part at a time, with the rest dimmed"><Guide /></Row></ItemList>
      </Cell>
    </>
  );
}
