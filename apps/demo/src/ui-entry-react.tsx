/** UI kit entry, React. StrictMode, so a double mount shows. */
import { Banner, BannerActions, Button, Dialog, Field, Form, Input, Link, MaskedInput, Mention, SortableList, TreeSelect, type SelectItem } from '@flowact/ui-react';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { change, mountPage } from './ui-basics-setup.ts';
import { FAR, findPeople, FIXED, loadFar, MENTION_WORDS, order, PEOPLE, PLACES, ROOMS, TEAM } from './ui-entry-setup.ts';
import { sent } from './ui-inputs-setup.ts';

function Page() {
  const [phone, setPhone] = useState('0212345678');
  const [note, setNote] = useState('');
  const [found, setFound] = useState<readonly SelectItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [rooms, setRooms] = useState(ROOMS);
  const [place, setPlace] = useState<readonly string[]>(['lyon']);
  const [far, setFar] = useState(FAR);
  const [places, setPlaces] = useState<readonly string[]>([]);
  return (
    <main className="ui-inputs">
      <section id="banner">
        <h2>Banner</h2>
        <Banner>The office is closed on Friday. <Link href="#hours">Opening hours</Link></Banner>
        <Banner tone="primary" live="polite">Version 2 is out.<BannerActions><Button size="xs" variant="outline">Update</Button><Button size="xs" variant="ghost">Later</Button></BannerActions></Banner>
        {(['success', 'warning', 'danger', 'info'] as const).map((tone) => <Banner key={tone} tone={tone}>A {tone} banner</Banner>)}
      </section>
      <section id="mask">
        <h2>MaskedInput</h2>
        <MaskedInput aria-label="Phone" mask="00-0000-0000" value={phone} onChange={(next) => (change('phone', next), setPhone(next))} />
        <MaskedInput aria-label="Plate" mask="aa-000" placeholder="AB-123" size="sm" onChange={(next) => change('plate', next)} />
        <MaskedInput aria-label="Fixed mask" mask="(000) 000" defaultValue="555123" readOnly />
      </section>
      <section id="mention">
        <h2>Mention</h2>
        <Mention aria-label="Note" items={PEOPLE} value={note} onChange={(next) => (change('note', next), setNote(next))} onMention={(item) => change('mention', item.value)} autoResize />
        <Mention aria-label="Team" items={TEAM} value={note} onChange={(next) => (change('note', next), setNote(next))} onMention={(item) => change('mention', item.value)} />
        <Mention aria-label="Searched" items={found} loading={busy} onSearch={(query) => (change('search', query), setBusy(true), findPeople(query, (next) => (setFound(next), setBusy(false))))} />
        <Mention aria-label="Hash" items={PEOPLE} trigger="#" messages={MENTION_WORDS} />
        <Mention aria-label="Mention off" items={PEOPLE} disabled defaultValue="@" />
        <Dialog title="Write" trigger={<Button>Open the dialog</Button>}><Mention aria-label="In a dialog" items={PEOPLE} /></Dialog>
      </section>
      <section id="sort">
        <h2>SortableList</h2>
        <SortableList label="Rooms" items={rooms} onChange={(next) => (change('rooms', order(next)), setRooms(next))}>{(room) => <>{room.label} <small>{room.size} m²</small></>}</SortableList>
        <SortableList label="Fixed first" items={FIXED} onChange={(next) => change('fixed', order(next))} />
        <SortableList label="Order off" items={FIXED} onChange={() => {}} disabled />
      </section>
      <section id="tree">
        <h2>TreeSelect</h2>
        <TreeSelect aria-label="Place" items={PLACES} value={place} onChange={(next) => (change('place', next.join('+')), setPlace(next))} clearable />
        <TreeSelect aria-label="Places" items={PLACES} multiple value={places} onChange={(next) => (change('places', next.join('+')), setPlaces(next))} placeholder="Anywhere" />
        <TreeSelect aria-label="Find a place" items={PLACES} searchable onChange={(next) => change('found', next.join('+'))} />
        <TreeSelect aria-label="Find places" items={PLACES} searchable multiple checkStrategy="trunk" defaultValue={['moon']} onChange={(next) => change('founds', next.join('+'))} />
        <TreeSelect aria-label="Find far" items={far} loadChildren={loadFar(setFar)} searchable multiple onChange={(next) => change('far', next.join('+'))} />
        <TreeSelect aria-label="Leaf only" items={PLACES} leavesOnly onChange={(next) => change('leaf', next.join('+'))} size="sm" />
        <TreeSelect aria-label="Unknown" items={PLACES} defaultValue={['mars']} labelFor={(value) => (value === 'mars' ? 'Mars' : undefined)} readOnly />
        <TreeSelect aria-label="Tree off" items={PLACES} defaultValue={['moon']} disabled />
      </section>
      <section id="form">
        <Form onSubmit={sent} aria-label="Everything">
          <Field label="Date" name="date" required><MaskedInput mask="0000-00-00" /></Field>
          <Field label="Message" name="message"><Mention items={PEOPLE} defaultValue="hello" /></Field>
          <Field label="Where" name="where" required><TreeSelect items={PLACES} multiple /></Field>
          <Field label="Home" name="home"><TreeSelect items={PLACES} defaultValue={['moon']} /></Field>
          <Field label="Off in a field" name="off" disabled><TreeSelect items={PLACES} defaultValue={['moon']} /></Field>
          <Field label="Last" name="last"><Input /></Field>
          <Button type="submit" variant="primary">Send</Button>
          <Button type="reset">Reset</Button>
        </Form>
      </section>
    </main>
  );
}

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(<StrictMode><Page /></StrictMode>);
mountPage({ unmount: () => root.unmount() });
