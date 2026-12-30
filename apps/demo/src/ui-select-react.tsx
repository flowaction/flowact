/** Select and Combobox, React: the rows of ui-select-setup.ts, then a form, a server search and a list that grows. */
import { Button, Combobox, type ComboboxProps, Dialog, type SelectItem, type ListStatus, Select, type SelectProps } from '@flowact/ui-react';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { mountPage } from './ui-basics-setup.ts';
import { type Case, citySearch, COMBOBOXES, COUNTRIES, LONG, note, PEOPLE, PLAIN, saveTag, SELECTS, submitted } from './ui-select-setup.ts';

function Row({ one, of: Of }: { one: Case<object>; of: typeof Select | typeof Combobox }) {
  const [held, setHeld] = useState<unknown>(one.held);
  const props = {
    ...one.props,
    'aria-label': one.name,
    ...(one.held !== undefined && { value: held }),
    onChange: (value: unknown) => {
      note(one.name, value);
      if (!one.frozen) setHeld(value);
    },
  };
  const Any = Of as React.ComponentType<SelectProps | ComboboxProps>;
  return (
    <div className="ui-cell">
      <small>{one.name}</small>
      <Any {...(props as unknown as SelectProps)} />
    </div>
  );
}

function City() {
  const [found, setFound] = useState<{ items: readonly SelectItem[]; status: ListStatus }>({ items: [], status: 'idle' });
  const [search] = useState(() => citySearch((items, status) => setFound({ items, status })));
  const [value, setValue] = useState<string | null>(null);
  return <Combobox aria-label="City" items={found.items} status={found.status} filter={false} value={value} clearable onSearch={(text) => (note('search', text), search(text))} onChange={(next) => (note('City', next), setValue(next))} />;
}

function Tags() {
  const [items, setItems] = useState(PLAIN);
  const [value, setValue] = useState<string[]>([]);
  const create = async (text: string) => {
    const item = await saveTag(text);
    setItems((now) => [...now, item]);
    setValue((now) => [...now, item.value]);
  };
  return <Combobox aria-label="Tags" multiple items={items} value={value} onChange={(next) => (note('Tags', next), setValue(next))} onCreate={create} />;
}

const Page = () => (
  <main className="ui-basics">
    <section id="selects">{SELECTS.map((one) => <Row key={one.name} one={one} of={Select} />)}</section>
    <section id="comboboxes">{COMBOBOXES.map((one) => <Row key={one.name} one={one} of={Combobox} />)}</section>
    <section id="server">
      <City />
      <Tags />
      <Dialog title="Assign" trigger={<Button>Open dialog</Button>}>
        <Combobox aria-label="Dialog search" items={LONG} onChange={(next) => note('Dialog search', next)} />
      </Dialog>
    </section>
    <form id="form" className="ui-basics" onSubmit={(event) => submitted(event)}>
      <label htmlFor="form-status">Form status</label>
      <Select id="form-status" className="form-status" data-kind="status" name="status" items={PLAIN} required clearable autoComplete="off" />
      <label htmlFor="form-country">Form country</label>
      <Combobox id="form-country" name="country" items={COUNTRIES} defaultValue="kr" required clearable />
      <Select aria-label="Form labels" name="labels" multiple items={PLAIN} defaultValue={['todo', 'done']} />
      <Combobox aria-label="Form people" name="people" multiple items={PEOPLE} defaultValue={['ines']} />
      <Button type="submit">Send</Button>
      <Button type="reset">Reset</Button>
    </form>
    <Select aria-label="Outside" name="outside" form="form" items={PLAIN} defaultValue="done" />
  </main>
);

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
mountPage({ unmount: () => root.unmount() });
