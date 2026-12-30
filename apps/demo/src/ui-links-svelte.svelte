<!-- Links from data, Svelte. -->
<script lang="ts">
  import { Attachment, Button, Command, DropdownMenu, NavigationMenu, Sidebar, TabNav, toast, Toaster, Trace, TraceStep, TreeView } from '@flowact/ui-svelte';
  import { BAD, FILES, ROWS, SITE } from './ui-links-setup.ts';
</script>

<main class="ui-basics">
  <section id="tabs"><TabNav label="Tabs" items={ROWS} value="good" /></section>
  <section id="tree"><TreeView label="Tree" items={FILES} /></section>
  <section id="command"><Command label="Commands" items={ROWS} /></section>
  <section id="site"><NavigationMenu label="Site" items={SITE} /></section>
  <section id="attachment"><Attachment name="report.pdf" href={BAD} /></section>
  <section id="trace"><Trace><TraceStep label="Source" href={BAD} /></Trace></section>
  <section id="sidebar"><Sidebar label="Side" items={ROWS} /></section>
  <section id="buttons">
    <DropdownMenu items={ROWS}>
      {#snippet trigger(props)}<Button {...props}>Menu</Button>{/snippet}
    </DropdownMenu>
    <Button onPress={() => toast('Ready', { action: { label: 'Open', href: BAD } })}>Toast</Button>
  </section>
  <Toaster />
</main>
