<!-- UI kit guide, Svelte: the sections of ui-guide-react.tsx. -->
<script lang="ts">
  import { Button, Checkbox, Collapsible, Field, FloatingPanel, Form, Input, NumberInput, Select, TableOfContents, Tour, useClipboard, useElementSize, useForm, useOpen, useShortcut } from '@flowact/ui-svelte';
  import { change } from './ui-basics-setup.ts';
  import { CHAPTERS, LINES, ORDER, PLACE, placed, saved, SIZES, STEPS } from './ui-guide-setup.ts';

  let touring = $state(false);
  const form = useForm({ rows: { lines: LINES } });
  const more = useOpen();
  const clipboard = useClipboard({ messages: { copied: 'Order number copied' } });
  const box = useElementSize();
  const wide = useOpen();
  useShortcut('n', more.toggle);
  useShortcut(() => more.open && 'mod+j', more.hide);
</script>

<main class="ui-inputs">
  <section id="form">
    <h2>Form state</h2>
    <Form {form} schema={ORDER} aria-label="Order" onSubmit={(values) => (saved(values), form.keep())}>
      <Field label="Customer" name="customer"><Input defaultValue="Ana" /></Field>
      <Checkbox name="rush" label="Rush" />
      {#each form.rows.lines as row, at (row.key)}
        <fieldset aria-label={`Line ${at + 1}`}>
          <Field label="Title" name={`lines.${at}.title`}><Input defaultValue={row.value.title} /></Field>
          <Field label="Size" name={`lines.${at}.size`}><Select items={SIZES} defaultValue={row.value.size} /></Field>
          <Field label="Count" name={`lines.${at}.count`}><NumberInput defaultValue={row.value.count} /></Field>
          <Button onPress={() => form.move('lines', at, at - 1)} disabled={at === 0}>Up</Button>
          <Button onPress={() => form.remove('lines', at)}>Remove</Button>
        </fieldset>
      {/each}
      <Button onPress={() => form.add('lines', { title: '', size: 's', count: null })}>Add a line</Button>
      <output data-of="dirty">{form.dirty ? 'Not saved' : 'Saved'}</output>
      <output data-of="changed">{form.changed.join(' ')}</output>
      <output data-of="visited">{form.visited.join(' ')}</output>
      <Button type="submit" variant="primary">Save</Button>
      <Button type="reset">Reset</Button>
    </Form>
  </section>
  <section id="tour">
    <h2>Tour</h2>
    <Button id="new-order" onPress={() => (touring = true)}>Show me around</Button>
    <Tour steps={STEPS} bind:open={touring} onStepChange={(step) => change('step', String(step))} onFinish={() => change('tour', 'finished')} />
  </section>
  <section id="panel">
    <h2>Floating panel</h2>
    <FloatingPanel title="Notes" defaultPlace={PLACE} onPlaceChangeEnd={placed}>
      {#snippet trigger(props)}<Button {...props}>Notes</Button>{/snippet}
      <Input aria-label="Note" />
    </FloatingPanel>
  </section>
  <section id="helpers">
    <h2>Helpers</h2>
    <Collapsible label="More" bind:open={more.open}>Everything else</Collapsible>
    <Input aria-label="Remark" />
    <Button onPress={() => clipboard.copy('A-1042')}>Copy the number</Button>
    <output data-of="copied">{clipboard.state}</output>
    <Button onPress={wide.toggle}>Wider</Button>
    <div {@attach box.ref} style:width={wide.open ? '320px' : '200px'} style:height="20px"></div>
    <output data-of="size">{box.size ? `${box.size.width} by ${box.size.height}` : 'no size'}</output>
  </section>
  <section id="contents">
    <h2>Table of contents</h2>
    <TableOfContents target="#article" onNavigate={(id) => change('went', id)} />
    <div id="article">
      {#each CHAPTERS as one (one.title)}
        <div style:min-height="700px">
          <h2 id={one.id}>{one.title}</h2>
          {#each one.parts ?? [] as part (part)}<h3>{part}</h3>{/each}
        </div>
      {/each}
    </div>
    <p id="far">The end</p>
  </section>
</main>
