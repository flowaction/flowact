/** A table that changes by words, React. */
import type { Grid as GridEngine } from '@flowact/grid';
import { Grid } from '@flowact/react';
import { Bubble, Button, Message, MessageActions, MessageContent, MessageFooter, MessageScroller, MessageStatus, PromptInput } from '@flowact/ui-react';
import { useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createViewTalk, type Line } from './outside/view-talk.ts';
import { mountPage } from './ui-basics-setup.ts';
import { askModel, handOver, options, store, type Order } from './ui-words-setup.ts';

function Page() {
  const grid = useRef<GridEngine<Order>>(null);
  const [{ lines, busy }, setTalk] = useState<{ lines: readonly Line[]; busy: boolean }>({ lines: [], busy: false });
  const talk = useMemo(() => createViewTalk(handOver(() => grid.current!), options, askModel, (lines, busy) => setTalk({ lines, busy })), []);
  return (
    <main className="ui-words">
      <div className="grid"><Grid ref={grid} {...options} source={store} label="Orders" headerFilters onColumnStateChange={talk.changed} /></div>
      <div className="talk">
        <MessageScroller>
          {lines.map((line) => (
            <Message key={line.id} side={line.mine ? 'end' : 'start'} turn={line.mine} busy={!line.done}>
              <MessageContent>
                <Bubble>{line.said.length > 1 ? <ul>{line.said.map((one) => <li key={one}>{one}</li>)}</ul> : line.said[0]}</Bubble>
                {line.refused.length > 0 && <Bubble variant="outline">Left out: {line.refused.join('. ')}.</Bubble>}
                {line.undone !== undefined && (
                  <MessageFooter>
                    <MessageStatus live="polite">{line.undone ? 'Undone' : ''}</MessageStatus>
                    <MessageActions><Button size="xs" onPress={talk.turn}>{line.undone ? 'Apply again' : 'Undo'}</Button></MessageActions>
                  </MessageFooter>
                )}
              </MessageContent>
            </Message>
          ))}
        </MessageScroller>
        <PromptInput label="What to show" placeholder="Late orders of last month by region" busy={busy} onStop={talk.stop} onSubmit={({ text }) => void talk.ask(text)} />
      </div>
    </main>
  );
}

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(<Page />);
mountPage({ unmount: () => root.unmount() });
