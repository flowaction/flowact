<!-- Overlays of the basic UI kit, Svelte: the sections of ui-overlays-setup.ts drawn with @flowact/ui-svelte. -->
<script lang="ts">
  import { AlertDialog, Button, ContextMenu, Dialog, Drawer, DropdownMenu, IconButton, Popover, Sheet, Tooltip } from '@flowact/ui-svelte';
  import { change, DIALOGS, entries, LONG, PLUS, remove, SHEETS, TRASH, why } from './ui-overlays-setup.ts';

  let open = $state(false);
  let kept = $state(false);
  let mounted = $state(false);
  let status = $state(true);
  let position = $state('bottom');
  let failed = $state(false);
  const items = $derived(entries({ status, setStatus: (on) => (status = on), position, setPosition: (value) => (position = value) }));
  const select = (value: string) => change('select', value);
  const destroy = () => {
    failed = false;
    return remove().catch((error) => {
      failed = true;
      throw error;
    });
  };
</script>

{#snippet glyph(d: string)}<svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path {d} /></svg>{/snippet}

<main class="ui-basics">
  <section id="dialogs">
    <Dialog title="Share this file" description="Anyone with the link can read it." id="share" class="share" onOpenChange={(next) => change('share', String(next))}>
      {#snippet trigger(props)}<Button {...props} variant="primary">Share</Button>{/snippet}
      <input aria-label="Link" class="fs-field" value="https://example.com/file" />
      {#snippet footer(close)}<Button onPress={close}>Not now</Button><Button variant="primary" onPress={close}>Copy link</Button>{/snippet}
    </Dialog>
    {#each DIALOGS as { name, long, ...props } (name)}
      <Dialog {...props}>
        {#snippet trigger(given)}<Button {...given}>{name}</Button>{/snippet}
        <button type="button">First</button>
        <button type="button" id={name === 'Focus' ? 'second' : undefined}>Second</button>
        {#if long}{#each LONG as text (text)}<div>{text}</div>{/each}{/if}
        {#snippet footer(close)}<Button onPress={close}>Done</Button>{/snippet}
      </Dialog>
    {/each}
    <Button onPress={() => (open = true)}>Controlled</Button>
    <Dialog bind:open={() => open, (next) => kept || (open = next)} title="Controlled dialog">
      <Button onPress={() => (kept = !kept)}>{kept ? 'Let go' : 'Keep open'}</Button>
      <Dialog title="Second dialog">
        {#snippet trigger(props)}<Button {...props}>Open second</Button>{/snippet}
        <DropdownMenu {items} onSelect={select}>
          {#snippet trigger(props)}<Button {...props}>Menu inside</Button>{/snippet}
        </DropdownMenu>
      </Dialog>
    </Dialog>
    <Button onPress={() => (mounted = true)}>Mount open</Button>
    {#if mounted}<Dialog defaultOpen title="Open from the start" />{/if}
    <Button id="elsewhere">Elsewhere</Button>
  </section>

  <section id="alerts">
    <AlertDialog title="Leave this page?" description="What you typed is lost." size="sm" onConfirm={() => change('leave', 'yes')}>
      {#snippet trigger(props)}<Button {...props}>Leave page</Button>{/snippet}
    </AlertDialog>
    <AlertDialog title="Delete this file?" description="It is deleted for everyone." tone="danger" messages={{ confirm: 'Delete', cancel: 'Keep it' }} onConfirm={destroy}>
      {#snippet trigger(props)}<Button {...props} tone="danger">Delete file</Button>{/snippet}
      {#snippet media()}{@render glyph(TRASH)}{/snippet}
      {#if failed}<div role="alert">No connection. Try again.</div>{/if}
    </AlertDialog>
  </section>

  <section id="sheets">
    {#each SHEETS as { name, long, ...props } (name)}
      <Sheet {...props}>
        {#snippet trigger(given)}<Button {...given}>{name}</Button>{/snippet}
        <button type="button">First</button>
        {#if long}{#each LONG as text (text)}<div>{text}</div>{/each}{/if}
        {#snippet footer(close)}<Button onPress={close}>Done</Button>{/snippet}
      </Sheet>
    {/each}
  </section>

  <section id="popovers">
    <Popover title="Rename" description="Everyone sees the new name." arrow closeButton onOpenChange={(next) => change('rename-view', String(next))}>
      {#snippet trigger(props)}<Button {...props}>Rename view</Button>{/snippet}
      {#snippet children(close)}
        <input aria-label="View name" class="fs-field" value="Board" />
        <Button onPress={close}>Save</Button>
      {/snippet}
    </Popover>
    <Popover aria-label="As wide as the trigger" width="trigger" side="top" align="start" modal>
      {#snippet trigger(props)}<Button {...props}>A trigger that is rather wide</Button>{/snippet}
      <button type="button">Inside</button>
    </Popover>
    <Popover aria-label="At the field below" anchor="#anchor" side="end" sideOffset={12} arrow>
      {#snippet trigger(props)}<Button {...props}>At the field</Button>{/snippet}
      <button type="button">Inside</button>
    </Popover>
    <span id="anchor">Anchor</span>
  </section>

  <section id="reasons">
    <Dialog title="Reasons" onOpenChange={why}>
      {#snippet trigger(props)}<Button {...props}>Why dialog</Button>{/snippet}
      {#snippet children(close)}<Button onPress={close}>By code</Button>{/snippet}
    </Dialog>
    <Sheet title="Reasons" onOpenChange={why}>
      {#snippet trigger(props)}<Button {...props}>Why sheet</Button>{/snippet}
    </Sheet>
    <Drawer title="Reasons" onOpenChange={why}>
      {#snippet trigger(props)}<Button {...props}>Why drawer</Button>{/snippet}
    </Drawer>
    <AlertDialog title="Reasons" description="Nothing happens." onOpenChange={why}>
      {#snippet trigger(props)}<Button {...props}>Why question</Button>{/snippet}
    </AlertDialog>
    <Popover title="Reasons" onOpenChange={why}>
      {#snippet trigger(props)}<Button {...props}>Why popover</Button>{/snippet}
      <button type="button">Inside</button>
    </Popover>
  </section>

  <section id="tooltips">
    <Tooltip text="Add a row" purpose="name">
      {#snippet trigger(props)}<Button {...props} data-icon>{@render glyph(PLUS)}</Button>{/snippet}
    </Tooltip>
    <Tooltip text="Saves every change" shortcut="mod+s" arrow side="bottom" delay={100} closeDelay={100}>
      {#snippet trigger(props)}<Button {...props}>Save</Button>{/snippet}
    </Tooltip>
    <Tooltip text="Give it a title first" side="end" align="center">
      {#snippet trigger(props)}<Button {...props} aria-disabled="true" onPress={() => change('publish', 'pressed')}>Publish</Button>{/snippet}
    </Tooltip>
    <Dialog title="Opened from a button with a tooltip">
      {#snippet trigger(props)}
        <Tooltip {...props} text="Opens a dialog">
          {#snippet trigger(own)}<Button {...own}>Both</Button>{/snippet}
        </Tooltip>
      {/snippet}
      <Tooltip text="Inside the dialog">
        {#snippet trigger(props)}<Button {...props}>First in the dialog</Button>{/snippet}
      </Tooltip>
    </Dialog>
  </section>

  <section id="menus">
    <DropdownMenu {items} onSelect={select}>
      {#snippet trigger(props)}<Button {...props}>Actions</Button>{/snippet}
    </DropdownMenu>
    <DropdownMenu {items} onSelect={select} side="end" align="start">
      {#snippet trigger(props)}
        <Tooltip {...props} text="More actions" purpose="name">
          {#snippet trigger(own)}<IconButton {...own} label="More">{@render glyph(PLUS)}</IconButton>{/snippet}
        </Tooltip>
      {/snippet}
    </DropdownMenu>
    <DropdownMenu items={[{ label: 'Ada' }, { label: 'Grace' }]} onSelect={select}>
      {#snippet trigger(props)}<Button {...props}>Own rows</Button>{/snippet}
      {#snippet item(row)}<strong>{row.label} Example</strong>{/snippet}
    </DropdownMenu>
    <DropdownMenu {items}>
      {#snippet trigger(props)}<Button {...props} loading onclick={(event) => ((props['onclick'] as (event: Event) => void)?.(event), change('busy', 'pressed'))}>Busy</Button>{/snippet}
    </DropdownMenu>
    <DropdownMenu {items}>
      {#snippet trigger(props)}<Button {...props} aria-disabled="true" onclick={(event) => ((props['onclick'] as (event: Event) => void)?.(event), change('closed', 'pressed'))}>Closed</Button>{/snippet}
    </DropdownMenu>
    <DropdownMenu {items} disabled>
      {#snippet trigger(props)}<Button {...props}>Off</Button>{/snippet}
    </DropdownMenu>
    <ContextMenu {items} onSelect={select}>
      {#snippet trigger(props)}<!-- svelte-ignore a11y_no_noninteractive_tabindex --><div {...props} tabindex="0" role="group" class="fs-card" id="area">Right click here</div>{/snippet}
    </ContextMenu>
  </section>
</main>
