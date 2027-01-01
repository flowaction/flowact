/** Shell components of the basic UI kit, React: the entries of ui-shell-setup.ts drawn with @flowact/ui-react. */
import {
  Button,
  Command,
  CommandDialog,
  Drawer,
  DropdownMenu,
  HoverCard,
  Menubar,
  NavigationMenu,
  NavigationMenuLink,
  Resizable,
  ResizableHandle,
  ResizablePanel,
  ScrollArea,
  Sidebar,
  SidebarTrigger,
  ToggleGroup,
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
  ToolbarInput,
  ToolbarLink,
  ToolbarSeparator,
  Tooltip,
} from '@flowact/ui-react';
import { type ComponentProps, StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ALIGN, AREAS, ask, asked, change, COMMANDS, DETAILS, DRAWERS, endless, grown, HELD, icon, LONG, menus, mountPage, NAVIGATION, navigated, OWNED, SIDEBAR, SIDEBARS, STATES, TOOLBARS } from './ui-shell-setup.ts';

const Glyph = ({ name }: { name: 'pencil' }) => (
  <svg className="fs-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={icon(name)} />
  </svg>
);
/** Stands in for the link of a router. */
const RouterLink = (props: ComponentProps<'a'>) => <a data-router="" {...props} />;
const lines = LONG.map((text) => <div key={text}>{text}</div>);

function Shell() {
  const [page, setPage] = useState('recent');
  return (
    <Sidebar
      id="shell"
      items={SIDEBAR}
      label="Main"
      value={page}
      onNavigate={navigated('page', setPage)}
      resizable
      onOpenChange={(open) => change('open', String(open))}
      onWidthChange={(width) => change('width', String(width))}
      onExpandedChange={(expanded) => change('expanded', JSON.stringify(expanded))}
      header={({ open }) => <div className="brand">{open ? 'Acme' : 'A'}</div>}
      footer={({ open }) => (open ? 'Signed in as Kim' : 'K')}
      extra={({ open }) => open && <small>Version 1.0</small>}
    >
      <Sidebar id="details" {...DETAILS} extra={<div className="pad">The app draws this.</div>}>
        <main>
          <div className="ui-row">
            <SidebarTrigger side="start" />
            <b>{page}</b>
            <SidebarTrigger />
          </div>
          {lines}
        </main>
      </Sidebar>
    </Sidebar>
  );
}

function Owned() {
  const [held, setHeld] = useState(HELD);
  return (
    <div className="cell">
      <Sidebar id="owned" {...OWNED} {...held} linkAs={RouterLink} onNavigate={navigated('page')} onOpenChange={(open) => ask({ open })} onWidthChange={(width) => ask({ width })} onExpandedChange={(expanded) => ask({ expanded })}>
        <div className="page">
          <SidebarTrigger />
          <Button onPress={() => setHeld({ ...held, ...asked() })}>Apply</Button>
        </div>
      </Sidebar>
    </div>
  );
}

function Commands() {
  const [count, setCount] = useState(20);
  const [open, setOpen] = useState(false);
  const run = (value: string) => change('command', value);
  return (
    <section id="commands">
      <div className="cell auto">
        <Command id="palette" items={COMMANDS} label="Commands" onSelect={run} onPagesChange={(pages) => change('pages', pages.join('/'))} footer="Enter runs it" />
      </div>
      {STATES.map((props) => (
        <div key={props.label} className="cell auto">
          <Command {...props} linkAs={RouterLink} onSelect={run} />
        </div>
      ))}
      <div className="cell auto">
        <Command items={endless(count)} label="Endless commands" onLoadMore={() => setCount(grown(count))} onSelect={run} />
      </div>
      <CommandDialog items={COMMANDS} label="Command palette" onSelect={run} trigger={<Button>Open the palette</Button>} />
      <Button onPress={() => setOpen(true)}>Controlled palette</Button>
      <CommandDialog items={COMMANDS} label="Controlled palette" shortcut={false} closeOnSelect={false} open={open} onOpenChange={setOpen} onSelect={run} />
    </section>
  );
}

function Navigation() {
  const [page, setPage] = useState('#overview');
  const props = { items: NAVIGATION, value: page, onNavigate: navigated('nav', setPage) };
  const panel = () => (
    <div className="promo">
      <b>What is new</b>
      <p>A panel holds whatever the app draws.</p>
      <NavigationMenuLink href="#news" label="Read it" description="Closes the panel" />
    </div>
  );
  return (
    <section id="navigation">
      <NavigationMenu {...props} label="Site" indicator linkAs={RouterLink} renderPanel={panel} />
      <NavigationMenu {...props} label="Section" orientation="vertical" openOnHover={false} collapseBelow={0} renderPanel={panel} />
      <NavigationMenu {...props} label="Folded" collapseBelow={10000} renderPanel={panel} />
    </section>
  );
}

function Panels() {
  const [sizes, setSizes] = useState<readonly number[]>([30, 70]);
  return (
    <section id="panels">
      <div className="cell">
        <Resizable
          sizes={sizes}
          onSizesChange={(next) => {
            setSizes(next);
            change('sizes', next.map(Math.round).join('/'));
          }}
          onSizesChangeEnd={(next) => change('commit', next.map(Math.round).join('/'))}
        >
          <ResizablePanel className="pad" minSize={20} maxSize="70%" collapsible>
            List
          </ResizablePanel>
          <ResizableHandle label="Resize the list" grip />
          <ResizablePanel className="pad">{sizes.map(Math.round).join(' / ')}</ResizablePanel>
        </Resizable>
      </div>
      <div className="cell">
        <Resizable orientation="vertical" step={5} largeStep={20}>
          <ResizablePanel className="pad" defaultSize="80px">
            Editor
          </ResizablePanel>
          <ResizableHandle label="Resize the editor" grip />
          <ResizablePanel>
            <Resizable>
              <ResizablePanel className="pad">Terminal</ResizablePanel>
              <ResizableHandle label="Fixed" disabled />
              <ResizablePanel className="pad">Output</ResizablePanel>
            </Resizable>
          </ResizablePanel>
        </Resizable>
      </div>
      <div className="cell">
        <Resizable autoSaveId="ui-shell">
          <ResizablePanel id="kept-start" className="pad">
            Kept
          </ResizablePanel>
          <ResizableHandle label="Resize the kept panel" />
          <ResizablePanel id="kept-end" className="pad">
            Rest
          </ResizablePanel>
        </Resizable>
      </div>
    </section>
  );
}

function Page() {
  const [ruler, setRuler] = useState(true);
  const [zoom, setZoom] = useState('fit');
  const [open, setOpen] = useState(false);
  const bar = { menus: menus({ ruler, setRuler, zoom, setZoom }), onSelect: (value: string) => change('menubar', value) };
  return (
    <div className="ui-basics ui-shell">
      <section id="bars">
        <Menubar {...bar} label="Application" linkAs={RouterLink} />
        <Menubar {...bar} label="Upright menus" orientation="vertical" loop={false} />
      </section>
      <Navigation />
      <section id="sidebars">
        <div className="frame">
          <Shell />
        </div>
        <Owned />
        {SIDEBARS.map((props) => (
          <div key={props.label} className="cell">
            <Sidebar {...props} onNavigate={navigated('page')}>
              <div className="page">
                <SidebarTrigger />
                {props.label}
              </div>
            </Sidebar>
          </div>
        ))}
      </section>
      <Commands />
      <section id="drawers">
        {DRAWERS.map(({ name, long, ...props }) => (
          <Drawer key={name} {...props} trigger={<Button>{name}</Button>} onSnapPointChange={(point) => change('snap', String(point))} onOpenChange={(next) => change('drawer', String(next))} footer={(close) => <Button onPress={close}>Done</Button>}>
            {long ? lines : <input className="fs-field" aria-label={`Text in ${name}`} />}
            {name === 'Drawer' && (
              <Drawer title="Nested" trigger={<Button>Open another</Button>}>
                It stands over the first one.
              </Drawer>
            )}
          </Drawer>
        ))}
        <Button onPress={() => setOpen(true)}>Controlled drawer</Button>
        <Drawer open={open} onOpenChange={setOpen} title="Controlled" />
      </section>
      <section id="cards">
        <HoverCard trigger={<a href="#kim">@kim</a>} arrow side="bottom" align="start" className="card" onOpenChange={(next) => change('card', String(next))}>
          <b>Kim</b>
          <div>Draws calendars. Joined in March.</div>
        </HoverCard>
        <HoverCard trigger={<a href="#lee">@lee</a>} delay={0} closeDelay={0}>
          At once
        </HoverCard>
        <HoverCard trigger={<a href="#off">@off</a>} disabled>
          Never
        </HoverCard>
      </section>
      <Panels />
      <section id="areas">
        {AREAS.map((props) => (
          <ScrollArea key={props.label} className="cell" {...props} onScroll={(event) => change(props.label, String(Math.round(event.currentTarget.scrollTop)))}>
            <div className={props.axis === undefined || props.axis === 'vertical' ? 'pad' : 'pad wide'}>{props.axis === 'horizontal' ? LONG[0] : lines}</div>
          </ScrollArea>
        ))}
      </section>
      <section id="toolbars">
        {TOOLBARS.map((props) => (
          <Toolbar key={props.label} {...props}>
            <ToolbarButton label="Undo" onPress={() => change('tool', 'undo')}>
              <Glyph name="pencil" />
            </ToolbarButton>
            <Tooltip text="Nothing to delete" trigger={<ToolbarButton disabled>Delete</ToolbarButton>} />
            <ToolbarSeparator />
            <ToggleGroup label="Align" items={ALIGN} defaultValue={["left"]} />
            <ToolbarGroup label="Insert">
              <DropdownMenu items={[{ label: 'Image' }, { label: 'Table' }]} onSelect={(value) => change('tool', value)} trigger={<ToolbarButton>Insert</ToolbarButton>} />
              <ToolbarLink href="#docs">Docs</ToolbarLink>
            </ToolbarGroup>
            <ToolbarInput label={`Find in ${props.label}`} placeholder="Find" />
          </Toolbar>
        ))}
      </section>
    </div>
  );
}

const root = createRoot(document.getElementById('root')!);
root.render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
mountPage({ unmount: () => root.unmount() });
