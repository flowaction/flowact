/** A Markdown answer that comes in bit by bit, React. */
import { Bubble, Button, Message, MessageContent, MessageScroller } from '@flowact/ui-react';
import { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Answer } from './outside/Answer.tsx';
import { createTalk, type Line } from './ui-answer-setup.ts';
import { mountPage } from './ui-basics-setup.ts';

function Page() {
  const [lines, setLines] = useState<readonly Line[]>([]);
  const ask = useMemo(() => createTalk(setLines), []);
  return (
    <main className="ui-answer">
      <div className="talk">
        <MessageScroller>
          {lines.map((line) => (
            <Message key={line.id} side={line.mine ? 'end' : 'start'} turn={line.mine} busy={!line.done}>
              <MessageContent>{line.mine ? <Bubble>{line.text}</Bubble> : <Answer text={line.text} done={line.done} />}</MessageContent>
            </Message>
          ))}
        </MessageScroller>
      </div>
      <Button variant="primary" onPress={() => void ask()}>Ask</Button>
    </main>
  );
}

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(<Page />);
mountPage({ unmount: () => root.unmount() });
