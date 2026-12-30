import { createVirtualList } from '@flowact/dom';
import { ROW_HEIGHT, begin, done, item, log, rows, start } from './scenario.ts';

begin();
const list = createVirtualList(document.getElementById('root') as HTMLElement, {
  count: rows,
  rowHeight: ROW_HEIGHT,
  item,
  row: (el) => {
    log.mounted++;
    const span = document.createElement('span');
    el.append(span);
    return {
      update(text, index) {
        span.textContent = text;
        span.dataset.index = String(index);
      },
      destroy: () => void log.unmounted++,
    };
  },
});
done();
start({ setCount: (n) => list.setCount(n), unmount: () => list.destroy() });
Object.assign(window, { list });
