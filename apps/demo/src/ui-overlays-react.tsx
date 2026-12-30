/** Overlays of the basic UI kit, React: the sections of ui-overlays-setup.ts drawn with @flowact/ui-react. */
import { AlertDialog, Button, ContextMenu, Dialog, Drawer, DropdownMenu, IconButton, Popover, Sheet, Tooltip } from '@flowact/ui-react';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { change, DIALOGS, entries, LONG, mountPage, PLUS, remove, SHEETS, TRASH, why } from './ui-overlays-setup.ts';

const Glyph = ({ d }: { d: string }) => (
  <svg className="fs-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={d} />
  </svg>
);
const long = (on: boolean | undefined) => on && LONG.map((text) => <div key={text}>{text}</div>);

function Page() {
  const [open, setOpen] = useState(false);
  const [kept, setKept] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [status, setStatus] = useState(true);
  const [position, setPosition] = useState('bottom');
  const [failed, setFailed] = useState(false);
  const items = entries({ status, setStatus, position, setPosition });
  const select = (value: string) => change('select', value);

  return (
    <main className="ui-basics">
      <section id="dialogs">
        <Dialog
          trigger={<Button variant="primary">Share</Button>}
          title="Share this file"
          description="Anyone with the link can read it."
          id="share"
          className="share"
          onOpenChange={(next) => change('share', String(next))}
          footer={(close) => (
            <>
              <Button onPress={close}>Not now</Button>
              <Button variant="primary" onPress={close}>
                Copy link
              </Button>
            </>
          )}
        >
          <input aria-label="Link" className="fs-field" defaultValue="https://example.com/file" />
        </Dialog>
        {DIALOGS.map(({ name, long: lines, ...props }) => (
          <Dialog key={name} {...props} trigger={<Button>{name}</Button>} footer={(close) => <Button onPress={close}>Done</Button>}>
            <button type="button">First</button>
            <button type="button" {...(name === 'Focus' && { id: 'second' })}>
              Second
            </button>
            {long(lines)}
          </Dialog>
        ))}
        <Button onPress={() => setOpen(true)}>Controlled</Button>
        <Dialog open={open} onOpenChange={(next) => !kept && setOpen(next)} title="Controlled dialog">
          <Button onPress={() => setKept(!kept)}>{kept ? 'Let go' : 'Keep open'}</Button>
          <Dialog title="Second dialog" trigger={<Button>Open second</Button>}>
            <DropdownMenu trigger={<Button>Menu inside</Button>} items={items} onSelect={select} />
          </Dialog>
        </Dialog>
        <Button onPress={() => setMounted(true)}>Mount open</Button>
        {mounted && <Dialog defaultOpen title="Open from the start" />}
        <Button id="elsewhere">Elsewhere</Button>
      </section>

      <section id="alerts">
        <AlertDialog trigger={<Button>Leave page</Button>} title="Leave this page?" description="What you typed is lost." size="sm" onConfirm={() => change('leave', 'yes')} />
        <AlertDialog
          trigger={<Button tone="danger">Delete file</Button>}
          title="Delete this file?"
          description="It is deleted for everyone."
          tone="danger"
          media={<Glyph d={TRASH} />}
          messages={{ confirm: 'Delete', cancel: 'Keep it' }}
          onConfirm={() => (setFailed(false), remove().catch((error) => (setFailed(true), Promise.reject(error))))}
        >
          {failed && <div role="alert">No connection. Try again.</div>}
        </AlertDialog>
      </section>

      <section id="sheets">
        {SHEETS.map(({ name, long: lines, ...props }) => (
          <Sheet key={name} {...props} trigger={<Button>{name}</Button>} footer={(close) => <Button onPress={close}>Done</Button>}>
            <button type="button">First</button>
            {long(lines)}
          </Sheet>
        ))}
      </section>

      <section id="popovers">
        <Popover trigger={<Button>Rename view</Button>} title="Rename" description="Everyone sees the new name." arrow closeButton onOpenChange={(next) => change('rename-view', String(next))}>
          {(close) => (
            <>
              <input aria-label="View name" className="fs-field" defaultValue="Board" />
              <Button onPress={close}>Save</Button>
            </>
          )}
        </Popover>
        <Popover trigger={<Button>A trigger that is rather wide</Button>} aria-label="As wide as the trigger" width="trigger" side="top" align="start" modal>
          <button type="button">Inside</button>
        </Popover>
        <Popover trigger={<Button>At the field</Button>} aria-label="At the field below" anchor="#anchor" side="end" sideOffset={12} arrow>
          <button type="button">Inside</button>
        </Popover>
        <span id="anchor">Anchor</span>
      </section>

      <section id="reasons">
        <Dialog trigger={<Button>Why dialog</Button>} title="Reasons" onOpenChange={why}>
          {(close) => <Button onPress={close}>By code</Button>}
        </Dialog>
        <Sheet trigger={<Button>Why sheet</Button>} title="Reasons" onOpenChange={why} />
        <Drawer trigger={<Button>Why drawer</Button>} title="Reasons" onOpenChange={why} />
        <AlertDialog trigger={<Button>Why question</Button>} title="Reasons" description="Nothing happens." onOpenChange={why} />
        <Popover trigger={<Button>Why popover</Button>} title="Reasons" onOpenChange={why}>
          <button type="button">Inside</button>
        </Popover>
      </section>

      <section id="tooltips">
        <Tooltip
          text="Add a row"
          purpose="name"
          trigger={
            <Button data-icon>
              <Glyph d={PLUS} />
            </Button>
          }
        />
        <Tooltip text="Saves every change" shortcut="mod+s" arrow side="bottom" delay={100} closeDelay={100} trigger={<Button>Save</Button>} />
        <Tooltip text="Give it a title first" side="end" align="center" trigger={<Button aria-disabled="true" onPress={() => change('publish', 'pressed')}>Publish</Button>} />
        <Dialog
          title="Opened from a button with a tooltip"
          trigger={<Tooltip text="Opens a dialog" trigger={<Button>Both</Button>} />}
        >
          <Tooltip text="Inside the dialog" trigger={<Button>First in the dialog</Button>} />
        </Dialog>
      </section>

      <section id="menus">
        <DropdownMenu trigger={<Button>Actions</Button>} items={items} onSelect={select} />
        <DropdownMenu trigger={<Tooltip text="More actions" purpose="name" trigger={<IconButton label="More"><Glyph d={PLUS} /></IconButton>} />} items={items} onSelect={select} side="end" align="start" />
        <DropdownMenu trigger={<Button>Own rows</Button>} items={[{ label: 'Ada' }, { label: 'Grace' }]} renderItem={(item) => <strong>{item.label} Example</strong>} onSelect={select} />
        <DropdownMenu trigger={<Button loading onClick={() => change('busy', 'pressed')}>Busy</Button>} items={items} />
        <DropdownMenu trigger={<Button aria-disabled="true" onClick={() => change('closed', 'pressed')}>Closed</Button>} items={items} />
        <DropdownMenu trigger={<Button>Off</Button>} items={items} disabled />
        <ContextMenu
          items={items}
          onSelect={select}
          trigger={
            <div tabIndex={0} className="fs-card" id="area">
              Right click here
            </div>
          }
        />
      </section>
    </main>
  );
}

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
mountPage({ unmount: () => root.unmount() });
