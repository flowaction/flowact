/** Basic UI kit, React: the sections of ui-basics-setup.ts drawn with @flowact/ui-react. StrictMode, so a double mount shows. */
import { Button, Dialog, Select } from '@flowact/ui-react';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { change, freshItems, ITEMS, LONG_ITEMS, mountPage, OTHER_ITEMS, OTHER_MESSAGES, PRESET_NAMES, setPreset } from './ui-basics-setup.ts';

function Page() {
  const [page, setPage] = useState<string | null>(null);
  const [live, setLive] = useState<string | null>(null);
  const [liveItems, setLiveItems] = useState(ITEMS);
  const [liveOff, setLiveOff] = useState(false);
  const [liveThere, setLiveThere] = useState(true);
  const [fresh, setFresh] = useState<string | null>(null);
  const [narrow, setNarrow] = useState<string | null>(null);
  const [clipped, setClipped] = useState<string | null>(null);
  const [dialogValue, setDialogValue] = useState<string | null>(null);
  const [innerValue, setInnerValue] = useState<string | null>(null);
  const [outer, setOuter] = useState(false);
  const [inner, setInner] = useState(false);
  const [opener, setOpener] = useState(true);
  const [busy, setBusy] = useState(false);

  return (
    <main className="ui-basics">
      <section id="controls">
        {PRESET_NAMES.map((name) => (
          <Button key={name} variant="ghost" onPress={() => setPreset(name)}>
            {name}
          </Button>
        ))}
        <Button variant="primary" onPress={() => setOuter(true)}>
          Open dialog
        </Button>
        <Button loading={busy} onPress={() => setBusy(true)}>
          Save all
        </Button>
        <Select items={ITEMS} value={page} placeholder="Choose status" aria={{ 'aria-label': 'Page status' }} onChange={(value) => (change('page', value), setPage(value))} />
      </section>

      <section id="live">
        <Button onPress={() => setLiveItems(OTHER_ITEMS)}>Change options</Button>
        <Button onPress={() => setLiveOff(true)}>Disable</Button>
        <Button onPress={() => setLiveThere(false)}>Unmount</Button>
        {liveThere && <Select items={liveItems} value={live} disabled={liveOff} aria={{ 'aria-label': 'Live status' }} onChange={(value) => (change('live', value), setLive(value))} />}
      </section>

      <section id="fresh">
        <Select items={freshItems()} value={fresh} aria={{ 'aria-label': 'Fresh status' }} onChange={(value) => (change('fresh', value), setFresh(value))} />
      </section>

      <section id="frozen">
        <Select items={ITEMS} value="todo" messages={OTHER_MESSAGES} aria={{ 'aria-label': 'Frozen status' }} onChange={(value) => change('frozen', value)} />
      </section>

      <section id="narrow">
        <Select items={LONG_ITEMS} value={narrow} messages={OTHER_MESSAGES} aria={{ 'aria-label': 'Narrow status' }} onChange={(value) => (change('narrow', value), setNarrow(value))} />
      </section>

      <section id="clipped">
        <Select items={ITEMS} value={clipped} aria={{ 'aria-label': 'Clipped status' }} onChange={(value) => (change('clipped', value), setClipped(value))} />
      </section>

      <section id="gone">
        {opener && (
          <Button
            onPress={() => {
              setOpener(false);
              setOuter(true);
            }}
          >
            Open and vanish
          </Button>
        )}
      </section>

      <Dialog open={outer} onOpenChange={setOuter} title="New task">
        <div className="ui-stack">
          <Select items={ITEMS} value={dialogValue} placeholder="Choose status" aria={{ 'aria-label': 'Dialog status' }} onChange={(value) => (change('dialog', value), setDialogValue(value))} />
          <Button onPress={() => setInner(true)}>Open inner</Button>
          <Button variant="primary" onPress={() => setOuter(false)}>
            Done
          </Button>
        </div>
      </Dialog>

      <Dialog open={inner} onOpenChange={setInner} title="Inner task">
        <div className="ui-stack">
          <Select items={ITEMS} value={innerValue} placeholder="Choose status" aria={{ 'aria-label': 'Inner status' }} onChange={(value) => (change('inner', value), setInnerValue(value))} />
          <Button onPress={() => setInner(false)}>Close inner</Button>
        </div>
      </Dialog>
    </main>
  );
}

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
mountPage({ unmount: () => root.unmount() });
