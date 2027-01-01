/** UI kit guide, React. StrictMode, so a double mount shows. */
import { Button, Checkbox, Collapsible, Field, FloatingPanel, Form, Input, NumberInput, Select, TableOfContents, Tour, useClipboard, useElementSize, useForm, useOpen, useShortcut } from '@flowact/ui-react';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { change, mountPage } from './ui-basics-setup.ts';
import { CHAPTERS, LINES, ORDER, PLACE, placed, saved, SIZES, STEPS } from './ui-guide-setup.ts';

function Order() {
  const form = useForm({ rows: { lines: LINES } });
  return (
    <Form form={form} schema={ORDER} aria-label="Order" onSubmit={(values) => (saved(values), form.keep())}>
      <Field label="Customer" name="customer"><Input defaultValue="Ana" /></Field>
      <Checkbox name="rush" label="Rush" />
      {form.rows.lines.map((row, at) => (
        <fieldset key={row.key} aria-label={`Line ${at + 1}`}>
          <Field label="Title" name={`lines.${at}.title`}><Input defaultValue={row.value.title} /></Field>
          <Field label="Size" name={`lines.${at}.size`}><Select items={SIZES} defaultValue={row.value.size} /></Field>
          <Field label="Count" name={`lines.${at}.count`}><NumberInput defaultValue={row.value.count} /></Field>
          <Button onPress={() => form.move('lines', at, at - 1)} disabled={at === 0}>Up</Button>
          <Button onPress={() => form.remove('lines', at)}>Remove</Button>
        </fieldset>
      ))}
      <Button onPress={() => form.add('lines', { title: '', size: 's', count: null })}>Add a line</Button>
      <output data-of="dirty">{form.dirty ? 'Not saved' : 'Saved'}</output>
      <output data-of="changed">{form.changed.join(' ')}</output>
      <output data-of="visited">{form.visited.join(' ')}</output>
      <Button type="submit" variant="primary">Save</Button>
      <Button type="reset">Reset</Button>
    </Form>
  );
}

function Guide() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button id="new-order" onPress={() => setOpen(true)}>Show me around</Button>
      <Tour steps={STEPS} open={open} onOpenChange={setOpen} onStepChange={(step) => change('step', String(step))} onFinish={() => change('tour', 'finished')} />
    </>
  );
}

function Helpers() {
  const more = useOpen();
  const clipboard = useClipboard({ messages: { copied: 'Order number copied' } });
  const box = useElementSize();
  const wide = useOpen();
  useShortcut('n', more.toggle);
  useShortcut(more.open && 'mod+j', more.hide);
  return (
    <>
      <Collapsible label="More" open={more.open} onOpenChange={more.setOpen}>Everything else</Collapsible>
      <Input aria-label="Remark" />
      <Button onPress={() => clipboard.copy('A-1042')}>Copy the number</Button>
      <output data-of="copied">{clipboard.state}</output>
      <Button onPress={wide.toggle}>Wider</Button>
      <div ref={box.ref} style={{ width: wide.open ? 320 : 200, height: 20 }} />
      <output data-of="size">{box.size ? `${box.size.width} by ${box.size.height}` : 'no size'}</output>
    </>
  );
}

const Page = () => (
  <main className="ui-inputs">
    <section id="form">
      <h2>Form state</h2>
      <Order />
    </section>
    <section id="tour">
      <h2>Tour</h2>
      <Guide />
    </section>
    <section id="panel">
      <h2>Floating panel</h2>
      <FloatingPanel trigger={<Button>Notes</Button>} title="Notes" defaultPlace={PLACE} onPlaceChangeEnd={placed}><Input aria-label="Note" /></FloatingPanel>
    </section>
    <section id="helpers">
      <h2>Helpers</h2>
      <Helpers />
    </section>
    <section id="contents">
      <h2>Table of contents</h2>
      <TableOfContents target="#article" onNavigate={(id) => change('went', id)} />
      <div id="article">
        {CHAPTERS.map((one) => (
          <div key={one.title} style={{ minHeight: 700 }}>
            <h2 id={one.id}>{one.title}</h2>
            {one.parts?.map((part) => <h3 key={part}>{part}</h3>)}
          </div>
        ))}
      </div>
      <p id="far">The end</p>
    </section>
  </main>
);

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(<StrictMode><Page /></StrictMode>);
mountPage({ unmount: () => root.unmount() });
