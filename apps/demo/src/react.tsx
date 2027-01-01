import { VirtualList } from '@flowact/react';
import { createContext, useContext, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { ROW_HEIGHT, begin, done, item, log, rows, start } from './scenario.ts';

const Parent = createContext('missing');

// Rows commit through portals after the list's layout effect, so the measured span ends at the first row commit.
let marked = false;
function Row({ text, index }: { text: string; index: number }) {
  useEffect(() => {
    log.mounted++;
    if (!marked) {
      marked = true;
      queueMicrotask(done);
    }
    return () => void log.unmounted++;
  }, []);
  return (
    <span data-index={index} data-parent={useContext(Parent)}>
      {text}
    </span>
  );
}

let setCount: (n: number) => void = () => {};
function App() {
  const [count, set] = useState(rows);
  setCount = (n) => flushSync(() => set(n));
  return (
    <Parent.Provider value="parent">
      <VirtualList count={count} rowHeight={ROW_HEIGHT} item={item} renderRow={(text, index) => <Row text={text} index={index} />} />
    </Parent.Provider>
  );
}

begin();
const root = createRoot(document.getElementById('root') as HTMLElement);
flushSync(() => root.render(<App />));
start({ setCount: (n) => setCount(n), unmount: () => root.unmount() });
