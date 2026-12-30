/**
 * The basic UI kit beside the schedule views: Button, Select and Dialog of @flowact/ui-react in one column, the
 * Gantt page's Gantt (gantt-setup.ts) and the grid-to-chart page's grid (grid-chart-setup.ts) in the other, under one
 * preset switch. One look means a control here and a control in the Gantt toolbar hold the same height, radius,
 * border and colour under every preset, in light and in dark, which is what this page is for.
 * `?tasks=`, `?rtl` and the rest of the Gantt page's query reach the Gantt; `?theme=` and the display keys apply a
 * preset before the page draws (theme-query.ts).
 */
import { createGantt } from '@flowact/gantt';
import { createGrid } from '@flowact/grid';
import { Button, Dialog, Select } from '@flowact/ui-react';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { options } from './gantt-setup.ts';
import { gridOptions } from './grid-chart-setup.ts';
import { ITEMS, PRESET_NAMES, change, mountPage, setPreset } from './ui-basics-setup.ts';

type Mode = 'light' | 'dark';

function Page() {
  const gantt = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const [preset, setName] = useState('default');
  const [mode, setMode] = useState<Mode>('light');
  const [status, setStatus] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const views = [createGantt(gantt.current as HTMLElement, options), createGrid(grid.current as HTMLElement, gridOptions)];
    return () => views.forEach((view) => view.destroy());
  }, []);

  const apply = (name: string, next: Mode) => {
    setName(name);
    setMode(next);
    setPreset(name, { mode: next });
  };

  return (
    <main className="ui-views">
      <section id="switch">
        {PRESET_NAMES.map((name) => (
          <Button key={name} variant={name === preset ? 'primary' : 'ghost'} onPress={() => apply(name, mode)}>
            {name}
          </Button>
        ))}
        <Button variant={mode === 'dark' ? 'primary' : 'ghost'} onPress={() => apply(preset, mode === 'dark' ? 'light' : 'dark')}>
          dark
        </Button>
      </section>

      <div className="ui-views-row">
        <section id="basics" className="ui-stack">
          <h2>Basic UI</h2>
          <Select items={ITEMS} value={status} placeholder="Choose status" aria={{ 'aria-label': 'Page status' }} onChange={(value) => (change('page', value), setStatus(value))} />
          <Button variant="primary" onPress={() => setOpen(true)}>
            Open dialog
          </Button>
          <Button onPress={() => setBusy(!busy)} loading={busy}>
            Save all
          </Button>
          <Button variant="ghost" disabled>
            Disabled
          </Button>
        </section>

        <section id="views">
          <h2>Schedule views</h2>
          <div id="gantt" ref={gantt} />
          <div id="grid" ref={grid} />
        </section>
      </div>

      <Dialog open={open} onOpenChange={setOpen} title="New task">
        <div className="ui-stack">
          <Select items={ITEMS} value={status} placeholder="Choose status" aria={{ 'aria-label': 'Dialog status' }} onChange={(value) => (change('dialog', value), setStatus(value))} />
          <Button variant="primary" onPress={() => setOpen(false)}>
            Done
          </Button>
        </div>
      </Dialog>
    </main>
  );
}

// No fs:render-start: the Gantt and the grid are made in an effect, so a mark here would measure nothing.
const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(<Page />);
mountPage({ unmount: () => root.unmount() });
