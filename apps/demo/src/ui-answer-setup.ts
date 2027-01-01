/** What the four answer pages share: an answer that comes in a few letters at a time, as a server would send it. */
export interface Line {
  readonly id: number;
  readonly mine: boolean;
  readonly text: string;
  readonly done: boolean;
}

/** With a script, a picture that runs one and a link that is one: an answer repeats what it read elsewhere. */
export const ANSWER = `Two orders are **late**.

| Order | Due | Late by |
| --- | --- | ---: |
| Oak frames | 12 January | 4 days |
| Glass | 14 January | 2 days |

This finds them:

\`\`\`ts
const late = orders.filter((order) => order.due < today);
// A long line, which scrolls in its own box and does not make the page wider than the screen it is on, not even on a phone.
\`\`\`

<script>window.hacked = true</script>
<img src="x" onerror="window.hacked = true">

3. Call the sawmill, see [the order](https://example.com/orders/7).
4. Do not press [this](javascript:window.hacked=true).
`;

/** Stands in for the reader of a response. The page can hold it to look at a half-arrived answer. */
async function* parts(text: string): AsyncGenerator<string> {
  for (let at = 0; at < text.length; at += 5) {
    await new Promise((next) => setTimeout(next, 8));
    while (held !== undefined && at >= held) await new Promise((next) => setTimeout(next, 20));
    yield text.slice(at, at + 5);
  }
}
let held: number | undefined;
Object.assign(window, { hold: (at?: number) => void (held = at), ANSWER });

let next = 0;
/** `draw` gets the whole talk after each change. */
export function createTalk(draw: (lines: readonly Line[]) => void): () => Promise<void> {
  let lines: readonly Line[] = [];
  const put = (line: Line) => draw((lines = [...lines.filter((one) => one.id !== line.id), line]));
  return async () => {
    put({ id: ++next, mine: true, text: 'Which orders are late?', done: true });
    const id = ++next;
    let text = '';
    put({ id, mine: false, text, done: false });
    for await (const part of parts(ANSWER)) put({ id, mine: false, text: (text += part), done: false });
    put({ id, mine: false, text, done: true });
  };
}
