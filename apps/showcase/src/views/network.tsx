import { createStore, type Relation } from '@flowact/data';
import { layered, listEdges, orthogonal, type Graph as Engine, type LayoutGraph } from '@flowact/graph';
import { Graph } from '@flowact/react';
import { useMemo, useSyncExternalStore } from 'react';
import { color, dayText, store, tasks, type Task } from './plan-data.ts';

type Step = Task & { readonly from: readonly Relation[] };
const size = { width: 148, height: 46 };
const layout = (graph: LayoutGraph) => orthogonal(graph, layered(graph, { direction: 'right', nodeGap: 12, layerGap: 44 }), { sides: 'left-right', margin: 8 });
const fit = (graph: Engine<Step> | null) => void (graph && requestAnimationFrame(() => graph.fit()));

/** What waits for what. The steps are read from the plan again after an edit. */
export default function PlanNetwork() {
  const version = useSyncExternalStore((changed) => store.subscribe(changed), () => store.version);
  const { steps, fields } = useMemo(() => {
    const steps = createStore<Step>({ getId: (step) => step.id, records: tasks().filter((task) => task.kind !== 'summary').map((task) => ({ ...task, from: (task.preds ?? []).map(({ source }) => ({ source })) })) });
    return { steps, fields: { id: (step: Step) => step.id, edges: { ...listEdges(steps, (step) => step.id, 'from'), writable: false } } };
  }, [version]);
  return (
    <Graph<Step>
      ref={fit} store={steps} fields={fields} nodeSize={size} layout={layout} nodeText={(id) => ({ name: steps.get(String(id))?.name ?? '' })} locale="en-US" label="What waits for what"
      renderNode={(step) => <div className="plan-card" style={{ borderInlineStartColor: color(step) }}><strong>{step.name}</strong><span>{dayText(step.end)}</span></div>}
    />
  );
}
