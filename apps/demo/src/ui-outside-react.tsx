/** Controls of other libraries in a Field and in a Grid cell, React. */
import { Grid, type GridEditorProps } from '@flowact/react';
import { Button, Field, Form } from '@flowact/ui-react';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { connectBox } from './outside/plain-box.ts';
import { ownsKey } from './outside/rich-text.ts';
import { RichText } from './outside/RichText.tsx';
import { mountPage } from './ui-basics-setup.ts';
import { columns, sent, store, STORED, type Task } from './ui-outside-setup.ts';

function Box() {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => connectBox(el.current!), []);
  return <div ref={el} className="fs-field fs-input fs-textarea" role="textbox" aria-multiline="true" tabIndex={0} contentEditable suppressContentEditableWarning />;
}

const CellEditor = ({ value, onChange, aria }: GridEditorProps<Task>) => <RichText value={String(value ?? '')} onChange={onChange} aria={aria} />;
const editors = { richText: { component: CellEditor, ownsKey } };

function Page() {
  const [off, setOff] = useState(false);
  const [shown, setShown] = useState(true);
  return (
    <main className="ui-outside">
      <section id="plain">
        <h2>A plain editing box</h2>
        <Form onSubmit={sent} aria-label="Plain">
          <Field label="Reason" name="reason" description="Seen by the team." required disabled={off}><Box /></Field>
          {shown && <Field label="Remark" name="remark" error="Too short."><Box /></Field>}
          <Button type="submit" variant="primary">Send</Button>
          <Button type="reset">Reset</Button>
          <Button onPress={() => setOff(!off)}>Turn off</Button>
          <Button onPress={() => setShown(!shown)}>Hide the remark</Button>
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
        <div className="grid"><Grid source={store} columns={columns} label="Tasks" editors={editors} rowHeight={36} /></div>
      </section>
    </main>
  );
}

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(<Page />);
mountPage({ unmount: () => root.unmount() });
