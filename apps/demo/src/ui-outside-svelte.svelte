<!-- Controls of other libraries in a Field and in a Grid cell, Svelte. -->
<script lang="ts">
  import { Grid } from '@flowact/svelte';
  import { Button, Field, Form } from '@flowact/ui-svelte';
  import { connectBox } from './outside/plain-box.ts';
  import { ownsKey } from './outside/rich-text.ts';
  import RichText from './outside/RichText.svelte';
  import { columns, sent, store, STORED } from './ui-outside-setup.ts';

  let off = $state(false);
  let shown = $state(true);
  const editors = { richText: { component: RichText, ownsKey } };
</script>

{#snippet box()}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="fs-field fs-input fs-textarea" role="textbox" aria-multiline="true" tabindex="0" contenteditable="true" {@attach connectBox}></div>
{/snippet}

<main class="ui-outside">
  <section id="plain">
    <h2>A plain editing box</h2>
    <Form onSubmit={sent} aria-label="Plain">
      <Field label="Reason" name="reason" description="Seen by the team." required disabled={off}>{@render box()}</Field>
      {#if shown}<Field label="Remark" name="remark" error="Too short.">{@render box()}</Field>{/if}
      <Button type="submit" variant="primary">Send</Button>
      <Button type="reset">Reset</Button>
      <Button onPress={() => (off = !off)}>Turn off</Button>
      <Button onPress={() => (shown = !shown)}>Hide the remark</Button>
    </Form>
  </section>
  <section id="editor">
    <h2>A rich text editor</h2>
    <Form onSubmit={sent} aria-label="Editor">
      <Field label="Description" name="description" description="What has to be done, and why." required disabled={off}><RichText /></Field>
      <Field label="Stored notes" name="stored"><RichText value={STORED} /></Field>
      <Button type="submit" variant="primary">Save</Button>
      <Button type="reset">Start over</Button>
    </Form>
  </section>
  <section id="cells">
    <h2>In a Grid</h2>
    <div class="grid"><Grid source={store} {columns} label="Tasks" {editors} rowHeight={36} /></div>
  </section>
</main>
