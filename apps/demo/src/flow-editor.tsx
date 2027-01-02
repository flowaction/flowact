/**
 * A whole flow editor: what happens to a support request, step by step. Copy this file and flow-editor.css, and put your
 * own records in `STEPS`. Everything a user does is one change of `store`, so undo, the check and your own saving read
 * from one place. Every step has a place of its own, so a drag moves that step alone; Tidy up lays all of them out again.
 */
import { createStore, type Id, type Relation, type Store } from '@flowact/data';
import { graphAnimation, graphClipboard, graphHistory, graphInsert, graphMinimap, graphReconnect, graphRemoval, graphSnap, graphToolbar, layered, listEdges, type Graph as GraphEngine, type GraphOptions } from '@flowact/graph';
import { Graph } from '@flowact/react';
import { Button, Heading, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemTitle, Stack, Text, Toolbar, ToolbarButton, ToolbarGroup, ToolbarSeparator } from '@flowact/ui-react';
import { useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';

type Kind = 'start' | 'do' | 'ask' | 'end' | 'group';
interface Step {
  readonly id: string;
  readonly kind: Kind;
  readonly name: string;
  /** The steps after this one. The kind of a link is the answer that leads there, or `then`. */
  readonly next: readonly Relation[];
  readonly parent?: string;
  /** Its place. One without is put below the others. */
  readonly x?: number;
  readonly y?: number;
}

const KINDS: Readonly<Record<Kind, string>> = { start: 'Start', do: 'Action', ask: 'Question', end: 'End', group: 'Group' };
const ADD: readonly Kind[] = ['do', 'ask', 'end', 'group'];
const to = (source: string, kind = 'then'): Relation => ({ source, kind });
const STEPS: readonly Step[] = [
  { id: 'start', kind: 'start', name: 'Request comes in', next: [to('known')] },
  { id: 'known', kind: 'ask', name: 'Known problem?', next: [to('answer', 'yes'), to('assign', 'no')] },
  { id: 'answer', kind: 'do', name: 'Send the known answer', next: [to('solved')] },
  { id: 'work', kind: 'group', name: 'Support', next: [] },
  { id: 'assign', kind: 'do', name: 'Give it to a person', parent: 'work', next: [to('reply')] },
  { id: 'reply', kind: 'do', name: 'Write a reply', parent: 'work', next: [to('solved')] },
  { id: 'solved', kind: 'ask', name: 'Is it solved?', next: [to('close', 'yes'), to('escalate', 'no')] },
  { id: 'escalate', kind: 'do', name: 'Ask an engineer', next: [] },
  { id: 'close', kind: 'end', name: 'Request is closed', next: [] },
];

const SIZE = { width: 190, height: 56 };
const GAP = 56;

const create = (kind: Kind): Step => ({ id: crypto.randomUUID(), kind, name: `New ${KINDS[kind].toLowerCase()}`, next: [] });

/** The steps with the places a layout of the whole flow gives them. A group stands beside the first of its steps. */
function laidOut(steps: readonly Step[]) {
  const parent = new Map<Id, string | undefined>(steps.map((s) => [s.id, s.parent]));
  const edges = steps.flatMap((s) => s.next.flatMap(({ source: target }) => {
    const group = parent.get(target);
    return [target, ...(group !== undefined && group !== s.parent ? [group] : [])].map((to) => ({ id: `${s.id} ${to}`, source: s.id, target: to }));
  }));
  const { nodes } = layered({ nodes: steps.map(({ id }) => ({ id, ...SIZE })), edges }, { layerGap: GAP });
  return steps.map((s) => ({ ...s, x: nodes.get(s.id)!.x, y: nodes.get(s.id)!.y }));
}

/** Each step that leads to no end, with the reason: it has nothing after it, or it only goes round. */
function stuckSteps(steps: readonly Step[]): ReadonlyMap<Id, string> {
  const flow = steps.filter((s) => s.kind !== 'group');
  const dead = flow.filter((s) => s.kind !== 'end' && !s.next.length);
  const before = new Map<Id, Id[]>();
  for (const s of flow) for (const n of s.next) before.set(n.source, [...(before.get(n.source) ?? []), s.id]);
  // Back from every last step. What is not met on the way leads to none of them.
  const met = new Set<Id>();
  const todo: Id[] = flow.filter((s) => s.kind === 'end' || !s.next.length).map((s) => s.id);
  for (let id = todo.pop(); id !== undefined; id = todo.pop()) {
    if (met.has(id)) continue;
    met.add(id);
    todo.push(...(before.get(id) ?? []));
  }
  return new Map([...dead.map((s) => [s.id, 'Nothing comes after it'] as const), ...flow.filter((s) => !met.has(s.id)).map((s) => [s.id, 'It goes round and never ends'] as const)]);
}

/** The store, and the options of the graph that stay the same. */
function makeEditor() {
  const store = createStore<Step>({ getId: (s) => s.id, records: laidOut(STEPS), historyLimit: 100 });
  let checked = -1;
  let found: ReadonlyMap<Id, string>;
  /** `stuckSteps` of the store as it is, worked out once for each change. */
  const stuck = () => {
    if (checked !== store.version) [checked, found] = [store.version, stuckSteps(store.ids().map((id) => store.get(id)!))];
    return found;
  };
  const tidy = () => store.transact((d) => {
    for (const { id, x, y } of laidOut(store.ids().map((one) => store.get(one)!))) if (store.get(id)!.x !== x || store.get(id)!.y !== y) d.update(id, { x, y });
  });
  /** What a step says under its name: its kind, its group, and that it leads to no end. */
  const note = (id: Id) => {
    const step = store.get(id);
    return step ? [KINDS[step.kind], step.parent !== undefined && store.get(step.parent)?.name, stuck().has(id) && 'no way out'].filter(Boolean).join(', ') : '';
  };
  const options = {
    store,
    fields: { id: (s) => s.id, kind: 'kind', parent: 'parent', position: { x: 'x', y: 'y' }, edges: listEdges(store, (s) => s.id, 'next', { points: 'out' }) },
    label: 'Support request flow',
    marks: { node: (id) => (stuck().has(id) ? ['stuck'] : []) },
    nodeText(id) {
      const step = store.get(id);
      return step && { name: step.name, values: note(id) };
    },
    fit: true,
    nodeSize: SIZE,
    kinds: ['then', 'yes', 'no'],
    edgeLabel: ({ kind }) => (kind === 'then' ? undefined : kind),
    palette: ADD.map((kind) => ({ label: KINDS[kind], create: () => create(kind) })),
    nodeEditor(el, step) {
      const input = Object.assign(document.createElement('input'), { value: step.name });
      input.setAttribute('aria-label', 'Name');
      el.append(input);
      return { save: () => void (input.value.trim() && input.value !== step.name && store.transact((d) => d.update(step.id, { name: input.value.trim() }))) };
    },
    // Nothing leads to the start, out of an end, or to a group.
    canConnect: ({ source, target }) => source.kind !== 'end' && source.kind !== 'group' && target.kind !== 'start' && target.kind !== 'group',
    canRemove: ({ records }) => !records.some((s) => s.kind === 'start'),
    history: graphHistory,
    removal: graphRemoval,
    clipboard: graphClipboard<Step>({ copy: (s) => (s.kind === 'start' ? null : { ...s, id: crypto.randomUUID() }) }),
    insert: graphInsert,
    reconnect: graphReconnect,
    nodeToolbar: graphToolbar<Step>(),
    snap: graphSnap(),
    boxSelection: true,
    minimap: graphMinimap,
    animation: graphAnimation(),
  } satisfies Omit<GraphOptions<Step>, 'node'>;
  return { store, stuck, tidy, note, options };
}

export default function FlowEditor() {
  const [{ store, stuck: check, tidy, note, options }] = useState(makeEditor);
  const graph = useRef<GraphEngine<Step> | null>(null);
  useSyncExternalStore((changed) => store.subscribe(changed), () => store.version);
  const stuck = check();
  const show = (id: string) => {
    for (let up = store.get(id)?.parent; up; up = store.get(up)?.parent) graph.current?.setCollapsed(up, false);
    graph.current?.setSelection([id]);
    graph.current?.focusNode(id);
  };
  /** Adds a step, after the selected one when that may lead somewhere. */
  const add = (kind: Kind) => {
    const step = create(kind);
    const [id, ...more] = graph.current?.getSelection() ?? [];
    const from = id !== undefined && !more.length ? store.get(id) : undefined;
    const leads = from && options.canConnect({ source: from, target: step });
    const place = leads && from.x !== undefined && from.y !== undefined ? { x: from.x, y: from.y + SIZE.height + GAP } : undefined;
    // Beside what stands there already.
    const taken = () => store.ids().some((id) => {
      const { x = NaN, y = NaN } = store.get(id)!;
      return Math.abs(x - place!.x) < SIZE.width && Math.abs(y - place!.y) < SIZE.height;
    });
    while (place && taken()) place.x += SIZE.width + 24;
    store.transact((d) => {
      d.add({ ...step, ...place, ...(from?.parent !== undefined && kind !== 'group' && { parent: from.parent }) });
      if (leads) d.update(from.id, { next: [...from.next, to(step.id)] });
    });
    // The graph draws a change of the store in a microtask, which it asked for before this one.
    queueMicrotask(() => show(step.id));
  };
  return (
    <main className="flow-editor">
      <Stack direction="row" gap={3} align="center" justify="between" wrap>
        <Heading as="h1" size={3}>Support requests</Heading>
        <Toolbar label="Flow" style={{ inlineSize: 'fit-content' }}>
          <ToolbarGroup label="Add a step">{ADD.map((kind) => <ToolbarButton key={kind} aria-label={`Add ${KINDS[kind].toLowerCase()}`} onPress={() => add(kind)}>{KINDS[kind]}</ToolbarButton>)}</ToolbarGroup>
          <ToolbarSeparator />
          <ToolbarGroup label="History">
            <ToolbarButton disabled={!store.canUndo} onPress={() => void store.undo()}>Undo</ToolbarButton>
            <ToolbarButton disabled={!store.canRedo} onPress={() => void store.redo()}>Redo</ToolbarButton>
          </ToolbarGroup>
          <ToolbarSeparator />
          <ToolbarButton onPress={tidy}>Tidy up</ToolbarButton>
          <ToolbarButton onPress={() => graph.current?.fit()}>Show all</ToolbarButton>
        </Toolbar>
      </Stack>
      <div className="flow-editor-work">
        <div className="flow-editor-graph">
          <Graph<Step> {...options} ref={graph} renderNode={(step) => <StepView step={step} note={() => note(step.id)} subscribe={store.subscribe} />} />
        </div>
        <section className="flow-editor-check" aria-label="Check">
          <Stack gap={3}>
            <Heading as="h2" size={4}>Check</Heading>
            <Text role="status">{stuck.size ? `${stuck.size} ${stuck.size === 1 ? 'step has' : 'steps have'} no way out` : 'Every step leads to an end'}</Text>
            {stuck.size > 0 && (
              <ItemList divided>
                {[...stuck].map(([id, why]) => {
                  const { name } = store.get(id)!;
                  return <li key={id}><Item size="sm"><ItemContent><ItemTitle>{name}</ItemTitle><ItemDescription>{why}</ItemDescription></ItemContent><ItemActions><Button size="sm" aria-label={`Show ${name}`} onPress={() => show(String(id))}>Show</Button></ItemActions></Item></li>;
                })}
              </ItemList>
            )}
          </Stack>
        </section>
      </div>
    </main>
  );
}

function StepView({ step, note, subscribe }: { readonly step: Step; readonly note: () => string; readonly subscribe: Store<Step>['subscribe'] }) {
  // Another step's change can close or open this one's way out, or rename its group.
  return <><span>{step.name}</span><small>{useSyncExternalStore(subscribe, note)}</small></>;
}

createRoot(document.getElementById('root')!).render(<FlowEditor />);
