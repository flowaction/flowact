/** What the four chat pages share: the texts, the data, and a conversation that runs without a server. */
import type { CodeToken, Question, QuestionnaireAnswers, TraceStepProps } from '@flowact/ui';
import { change } from './ui-basics-setup.ts';

export interface Line {
  readonly id: number;
  readonly mine: boolean;
  readonly text: string;
  readonly time: string;
  readonly files?: readonly string[];
  readonly status?: string;
  readonly busy?: boolean;
}
export interface Talk {
  readonly lines: readonly Line[];
  readonly busy: boolean;
}

const WORDS = 'The report is ready. It covers the last four weeks and lists every order that arrived late. Most of them came from one supplier, who changed their packing times at the start of the month. I would talk to them first, and then look at the two smaller ones.'.split(' ');
const line = (id: number): Line => ({ id, mine: id % 3 === 0, text: id % 4 === 0 ? `Message ${id}, which is a good deal longer than the others so that the rows differ in height when it wraps.` : `Message ${id}`, time: '10:24' });

export const START: Talk = { lines: Array.from({ length: 14 }, (_, i) => line(i + 1)), busy: false };

/** `draw` gets the whole conversation after each change. */
export function createTalk(draw: (talk: Talk) => void) {
  let talk = START;
  let first = 1;
  let next = 100;
  let timer: ReturnType<typeof setInterval> | undefined;
  const put = (change: Partial<Talk>) => draw((talk = { ...talk, ...change }));
  const settle = () => {
    clearInterval(timer);
    put({ busy: false, lines: talk.lines.map((one) => (one.busy ? { ...one, busy: false } : one)) });
  };
  return {
    older() {
      change('older', String(first));
      first -= 5;
      put({ lines: [...Array.from({ length: 5 }, (_, i) => line(first + i)), ...talk.lines] });
    },
    receive: () => put({ lines: [...talk.lines, { id: ++next, mine: false, text: `News ${next}`, time: '10:31' }] }),
    send({ text, files }: { readonly text: string; readonly files: readonly File[] }) {
      change('send', `${text}|${files.map((file) => file.name).join('+')}`);
      const id = ++next;
      put({ busy: true, lines: [...talk.lines, { id, mine: true, text, time: '10:30', status: 'Sent', files: files.map((file) => file.name) }, { id: ++next, mine: false, text: '', time: '10:30', busy: true }] });
      const answer = next;
      let count = 0;
      timer = setInterval(() => {
        count++;
        put({ lines: talk.lines.map((one) => (one.id === answer ? { ...one, text: WORDS.slice(0, count).join(' ') } : one)) });
        if (count >= WORDS.length) settle();
      }, 60);
    },
    stop() {
      change('stop', '');
      settle();
    },
  };
}

/** One sender's messages in a group, in a box they do not fill at first. */
export const SHORT: readonly Pick<Line, 'id' | 'text' | 'busy'>[] = [{ id: 1, text: 'Word 1' }];
export function createShort(draw: (lines: typeof SHORT) => void) {
  let lines = SHORT;
  const put = (next: typeof SHORT) => draw((lines = next));
  const last = (change: Partial<Line>) => put(lines.map((one, at) => (at === lines.length - 1 ? { ...one, ...change } : one)));
  return {
    more: () => put([...lines, { id: lines.length + 1, text: `Word ${lines.length + 1}` }]),
    again() {
      last({ busy: true });
      setTimeout(() => last({ busy: false, text: 'A better word' }), 100);
    },
  };
}

/** A server that answers when the page says so. */
let answer: { done(): void; fail(error: Error): void } | undefined;
export const slow = ({ text, files }: { readonly text: string; readonly files: readonly File[] }): Promise<void> => {
  change('slow', `${text}|${files.map((file) => file.name).join('+')}`);
  return new Promise((done, fail) => (answer = { done, fail }));
};
export const went = () => answer?.done();
export const failed = () => answer?.fail(new Error('No network'));

export const PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 6"><path fill="#9cc3e6" d="M0 0h8v6H0z"/><path fill="#3b6ea8" d="M0 6l3-3 2 2 1-1 2 2z"/><circle cx="6" cy="1.5" r=".7" fill="#fff"/></svg>')}`;
export const CHECK_LIST = 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01';

export const CODE = `export function total(orders: Order[]) {
  // Late orders count too.
  const sum = orders.reduce((all, one) => all + one.price, 0);

  return round(sum);
}
`;
/** As a highlighter gives it: `const` in a colour, `return` through a class. */
export const TOKENS: readonly (readonly CodeToken[])[] = CODE.trimEnd()
  .split('\n')
  .map((text) => text.split(/(\bconst\b|\breturn\b)/).map((piece) => (piece === 'const' ? { text: piece, color: '#a626a4' } : piece === 'return' ? { text: piece, class: 'ui-key' } : { text: piece })));
export const MARKUP = '<pre class="hl"><code><span class="ui-key">select</span> name\n<span class="ui-key">from orders\nwhere</span> late</code></pre>';
export const LONG = 'curl --request POST --header "Content-Type: application/json" --data "{ \\"name\\": \\"a long command that does not fit\\" }" https://example.com/orders';
export const LOG = Array.from({ length: 30 }, (_, i) => `[${String(i).padStart(2, '0')}] packed order ${1000 + i}`).join('\n');

export const STEPS: readonly (TraceStepProps & { detail?: string })[] = [
  { label: 'Read the orders', state: 'done', description: '214 rows', time: '1.2 s', detail: 'Opened three files and dropped two empty rows.' },
  { label: 'Compare delivery dates', state: 'running', time: '8 s', autoOpen: true, detail: 'Looking at week 32.' },
  { label: 'Fetch the holidays', state: 'error', description: 'No answer', time: '30 s' },
  { label: 'Write the summary', state: 'pending' },
];

/** The same steps, with the running one done or not. */
export const stepsWhile = (running: boolean) => STEPS.map((step) => (step.autoOpen && !running ? { ...step, state: 'done' as const } : step));

export const QUESTIONS: readonly Question[] = [
  {
    name: 'speed',
    title: 'How fast should it ship?',
    description: 'It changes the price.',
    required: true,
    choices: [
      { value: 'standard', label: 'Standard', description: 'Five to seven days' },
      { value: 'express', label: 'Express' },
      { value: 'pickup', label: 'Pick up', disabled: true },
    ],
  },
  {
    name: 'days',
    title: 'Which days suit you?',
    multiple: true,
    choices: [
      { value: 'mon', label: 'Monday' },
      { value: 'tue', label: 'Tuesday' },
    ],
    text: { label: 'Another day', placeholder: 'Any day' },
  },
  { name: 'note', title: 'Anything else?', text: { multiline: true, placeholder: 'A note for the driver' } },
];
export const SHORT_QUESTIONS: readonly Question[] = [
  { name: 'size', title: 'Size', required: true, choices: [{ value: 's', label: 'Small' }, { value: 'l', label: 'Large' }], text: true },
  { name: 'email', title: 'Email', required: true, text: true },
];
/** An app that holds the answers itself, and takes a choice but not own words. */
export const choiceOnly = (keep: (answers: QuestionnaireAnswers) => void) => (answers: QuestionnaireAnswers): void => {
  answered('held', answers);
  if (!answers['size']?.text) keep(answers);
};
export const answered = (name: string, answers: QuestionnaireAnswers) => change(name, JSON.stringify(answers));

export const FILES = [new File(['x'.repeat(2400)], 'orders.csv', { type: 'text/csv' }), new File([decodeURIComponent(PICTURE.split(',')[1] as string)], 'map.svg', { type: 'image/svg+xml' })];
export const fileStatus = (file: File) => (file.name === 'orders.csv' ? ({ state: 'uploading', progress: 40 } as const) : undefined);
/** Other words, to show that no English is left behind. */
export const FRENCH = { send: 'Envoyer', stop: 'Arrêter', attach: 'Joindre', files: 'Fichiers' } as const;
