<!-- Shell components of the basic UI kit, Svelte: the entries of ui-shell-setup.ts drawn with @flowact/ui-svelte. -->
<script lang="ts">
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
  } from '@flowact/ui-svelte';
  import { ALIGN, AREAS, ask, asked, change, COMMANDS, DETAILS, DRAWERS, endless, grown, HELD, icon, LONG, menus, NAVIGATION, navigated, OWNED, SIDEBAR, SIDEBARS, STATES, TOOLBARS } from './ui-shell-setup.ts';

  let page = $state('recent');
  let place = $state('#overview');
  let held = $state(HELD);
  let count = $state(20);
  let palette = $state(false);
  let drawer = $state(false);
  let ruler = $state(true);
  let zoom = $state('fit');
  let sizes = $state<readonly number[]>([30, 70]);
  const run = (value: string) => change('command', value);
  const rounded = (next: readonly number[]) => next.map(Math.round).join('/');
  const bar = $derived({ menus: menus({ ruler, setRuler: (on) => (ruler = on), zoom, setZoom: (value) => (zoom = value) }), onSelect: (value: string) => change('menubar', value) });
  const nav = $derived({ items: NAVIGATION, value: place, onNavigate: navigated('nav', (value) => (place = value)) });
</script>

{#snippet lines()}{#each LONG as text (text)}<div>{text}</div>{/each}{/snippet}
{#snippet panel()}
  <div class="promo">
    <b>What is new</b>
    <p>A panel holds whatever the app draws.</p>
    <NavigationMenuLink href="#news" label="Read it" description="Closes the panel" />
  </div>
{/snippet}

<div class="ui-basics ui-shell">
  <section id="bars">
    <Menubar {...bar} label="Application" />
    <Menubar {...bar} label="Upright menus" orientation="vertical" loop={false} />
  </section>

  <section id="navigation">
    <NavigationMenu {...nav} label="Site" indicator {panel} />
    <NavigationMenu {...nav} label="Section" orientation="vertical" openOnHover={false} collapseBelow={0} {panel} />
    <NavigationMenu {...nav} label="Folded" collapseBelow={10000} {panel} />
  </section>

  <section id="sidebars">
    <div class="frame">
      <Sidebar
        id="shell"
        items={SIDEBAR}
        label="Main"
        value={page}
        onNavigate={navigated('page', (value) => (page = value))}
        resizable
        onOpenChange={(open) => change('open', String(open))}
        onWidthChange={(width) => change('width', String(width))}
        onExpandedChange={(expanded) => change('expanded', JSON.stringify(expanded))}
      >
        {#snippet header({ open })}<div class="brand">{open ? 'Acme' : 'A'}</div>{/snippet}
        {#snippet footer({ open })}{open ? 'Signed in as Kim' : 'K'}{/snippet}
        {#snippet extra({ open })}{#if open}<small>Version 1.0</small>{/if}{/snippet}
        <Sidebar id="details" {...DETAILS}>
          {#snippet extra()}<div class="pad">The app draws this.</div>{/snippet}
          <main>
            <div class="ui-row"><SidebarTrigger side="start" /><b>{page}</b><SidebarTrigger /></div>
            {@render lines()}
          </main>
        </Sidebar>
      </Sidebar>
    </div>
    <div class="cell">
      <Sidebar id="owned" {...OWNED} onNavigate={navigated('page')} bind:open={() => held.open, (open) => ask({ open })} bind:width={() => held.width, (width) => ask({ width })} bind:expanded={() => held.expanded, (expanded) => ask({ expanded })}>
        <div class="page"><SidebarTrigger /><Button onPress={() => (held = { ...held, ...asked() })}>Apply</Button></div>
      </Sidebar>
    </div>
    {#each SIDEBARS as props (props.label)}
      <div class="cell">
        <Sidebar {...props} onNavigate={navigated('page')}><div class="page"><SidebarTrigger />{props.label}</div></Sidebar>
      </div>
    {/each}
  </section>

  <section id="commands">
    <div class="cell auto">
      <Command id="palette" items={COMMANDS} label="Commands" onSelect={run} onPagesChange={(pages) => change('pages', pages.join('/'))}>
        {#snippet footer()}Enter runs it{/snippet}
      </Command>
    </div>
    {#each STATES as props (props.label)}
      <div class="cell auto"><Command {...props} onSelect={run} /></div>
    {/each}
    <div class="cell auto"><Command items={endless(count)} label="Endless commands" onLoadMore={() => (count = grown(count))} onSelect={run} /></div>
    <CommandDialog items={COMMANDS} label="Command palette" onSelect={run}>
      {#snippet trigger(props)}<Button {...props}>Open the palette</Button>{/snippet}
    </CommandDialog>
    <Button onPress={() => (palette = true)}>Controlled palette</Button>
    <CommandDialog items={COMMANDS} label="Controlled palette" shortcut={false} closeOnSelect={false} open={palette} onOpenChange={(next) => (palette = next)} onSelect={run} />
  </section>

  <section id="drawers">
    {#each DRAWERS as { name, long, ...props } (name)}
      <Drawer {...props} onSnapPointChange={(point) => change('snap', String(point))} onOpenChange={(next) => change('drawer', String(next))}>
        {#snippet trigger(given)}<Button {...given}>{name}</Button>{/snippet}
        {#if long}{@render lines()}{:else}<input class="fs-field" aria-label={`Text in ${name}`} />{/if}
        {#if name === 'Drawer'}
          <Drawer title="Nested">
            {#snippet trigger(given)}<Button {...given}>Open another</Button>{/snippet}
            It stands over the first one.
          </Drawer>
        {/if}
        {#snippet footer(close)}<Button onPress={close}>Done</Button>{/snippet}
      </Drawer>
    {/each}
    <Button onPress={() => (drawer = true)}>Controlled drawer</Button>
    <Drawer open={drawer} onOpenChange={(next) => (drawer = next)} title="Controlled" />
  </section>

  <section id="cards">
    <HoverCard arrow side="bottom" align="start" class="card" onOpenChange={(next) => change('card', String(next))}>
      {#snippet trigger(props)}<a {...props} href="#kim">@kim</a>{/snippet}
      <b>Kim</b>
      <div>Draws calendars. Joined in March.</div>
    </HoverCard>
    <HoverCard delay={0} closeDelay={0}>
      {#snippet trigger(props)}<a {...props} href="#lee">@lee</a>{/snippet}
      At once
    </HoverCard>
    <HoverCard disabled>
      {#snippet trigger(props)}<a {...props} href="#off">@off</a>{/snippet}
      Never
    </HoverCard>
  </section>

  <section id="panels">
    <div class="cell">
      <Resizable
        {sizes}
        onSizesChange={(next) => {
          sizes = next;
          change('sizes', rounded(next));
        }}
        onSizesChangeEnd={(next) => change('commit', rounded(next))}
      >
        <ResizablePanel class="pad" minSize={20} maxSize="70%" collapsible>List</ResizablePanel>
        <ResizableHandle label="Resize the list" grip />
        <ResizablePanel class="pad">{sizes.map(Math.round).join(' / ')}</ResizablePanel>
      </Resizable>
    </div>
    <div class="cell">
      <Resizable orientation="vertical" step={5} largeStep={20}>
        <ResizablePanel class="pad" defaultSize="80px">Editor</ResizablePanel>
        <ResizableHandle label="Resize the editor" grip />
        <ResizablePanel>
          <Resizable>
            <ResizablePanel class="pad">Terminal</ResizablePanel>
            <ResizableHandle label="Fixed" disabled />
            <ResizablePanel class="pad">Output</ResizablePanel>
          </Resizable>
        </ResizablePanel>
      </Resizable>
    </div>
    <div class="cell">
      <Resizable autoSaveId="ui-shell">
        <ResizablePanel id="kept-start" class="pad">Kept</ResizablePanel>
        <ResizableHandle label="Resize the kept panel" />
        <ResizablePanel id="kept-end" class="pad">Rest</ResizablePanel>
      </Resizable>
    </div>
  </section>

  <section id="areas">
    {#each AREAS as props (props.label)}
      <ScrollArea class="cell" {...props} onScroll={(event) => change(props.label, String(Math.round(event.currentTarget.scrollTop)))}>
        <div class={props.axis === undefined || props.axis === 'vertical' ? 'pad' : 'pad wide'}>{#if props.axis === 'horizontal'}{LONG[0]}{:else}{@render lines()}{/if}</div>
      </ScrollArea>
    {/each}
  </section>

  <section id="toolbars">
    {#each TOOLBARS as props (props.label)}
      <Toolbar {...props}>
        <ToolbarButton label="Undo" onPress={() => change('tool', 'undo')}><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={icon('pencil')} /></svg></ToolbarButton>
        <Tooltip text="Nothing to delete">
          {#snippet trigger(given)}<ToolbarButton {...given} disabled>Delete</ToolbarButton>{/snippet}
        </Tooltip>
        <ToolbarSeparator />
        <ToggleGroup label="Align" items={ALIGN} defaultValue={['left']} />
        <ToolbarGroup label="Insert">
          <DropdownMenu items={[{ label: 'Image' }, { label: 'Table' }]} onSelect={(value) => change('tool', value)}>
            {#snippet trigger(given)}<ToolbarButton {...given}>Insert</ToolbarButton>{/snippet}
          </DropdownMenu>
          <ToolbarLink href="#docs">Docs</ToolbarLink>
        </ToolbarGroup>
        <ToolbarInput label={`Find in ${props.label}`} placeholder="Find" />
      </Toolbar>
    {/each}
  </section>
</div>
