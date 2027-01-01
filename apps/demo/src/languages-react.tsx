/** Two languages side by side, React. */
import { Gantt, Grid, Language, Scheduler } from '@flowact/react';
import { DatePicker, Dialog, Pagination, Select } from '@flowact/ui-react';
import { createRoot } from 'react-dom/client';
import { english, ko, korean, mountPage, type Side, type Task } from './languages-setup.ts';

function Views({ side: { words, items, grid, gantt, scheduler } }: { side: Side }) {
  return (
    <>
      <Select items={items} aria={{ 'aria-label': words.status }} clearable />
      <DatePicker defaultValue="2027-01-13" aria-label={words.due} />
      <Dialog title={words.dialog} trigger={<button type="button" className="demo-btn">{words.show}</button>}>
        <Pagination total={90} pageSize={10} />
      </Dialog>
      <div style={{ height: 260, width: '100%' }}>
        <Grid {...grid} />
      </div>
      <div style={{ height: 260, width: '100%' }}>
        <Gantt<Task> {...gantt} />
      </div>
      <div style={{ height: 420, width: '100%' }}>
        <Scheduler {...scheduler} />
      </div>
    </>
  );
}

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(
  <main className="ui-basics">
    <Language pack={ko} id="ko">
      <Views side={korean} />
    </Language>
    <section id="en">
      <Views side={english} />
    </section>
    <Language pack={ko}>
      <Select id="own" items={korean.items} messages={{ placeholder: '상태 선택' }} aria={{ 'aria-label': korean.words.status }} />
    </Language>
  </main>,
);
mountPage({ unmount: () => root.unmount() });
