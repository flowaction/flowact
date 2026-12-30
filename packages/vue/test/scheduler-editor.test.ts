import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import type { EventEditorFactory, EventFields, EventWriter } from '@flowact/scheduler';
import { createSSRApp, defineComponent, h, type Component } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { Scheduler } from '../src/scheduler.ts';

interface Ev {
  readonly id: string;
}

const factory: EventEditorFactory<Ev> = (el) => {
  el.append('title');
  return { read: () => ({}), destroy: () => {} };
};

/** Vue warnings from rendering a Scheduler with `editor`. SSR runs setup and prop checks without a DOM. */
async function warnings(editor: Component): Promise<string[]> {
  const out: string[] = [];
  const app = createSSRApp({
    render: () =>
      h(Scheduler, {
        store: createStore<Ev>({ getId: (r) => r.id }),
        fields: {} as EventFields<Ev>,
        writer: {} as EventWriter<Ev>,
        title: () => '',
        editor,
      }),
  });
  app.config.warnHandler = (msg) => void out.push(msg);
  await renderToString(app);
  return out;
}

test('a core factory given as the Vue Scheduler editor warns in development mode to pass it as editorFactory', async () => {
  const got = await warnings(factory as unknown as Component);
  assert.equal(got.length, 1);
  assert.match(got[0]!, /editorFactory/);
});

test('a component, or a functional component that declares props, given as editor does not warn', async () => {
  const Editor = defineComponent({ props: ['record'], emits: ['change'], render: () => null });
  const Functional = Object.assign(() => null, { props: ['record'] });
  assert.deepEqual(await warnings(Editor), []);
  assert.deepEqual(await warnings(Functional), []);
});
