// Mounts an Angular wrapper component on `host` for the JS fixture pages, which have no decorator compile to declare a
// template. Each input is bound to a signal, as a template binding would be. `set` changes inputs and runs change
// detection; `instance` is the wrapper component.
import '@angular/compiler';
import { createComponent, inputBinding, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';

export async function mountAngular(component, host, inputs) {
  const appRef = await createApplication();
  const values = Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, signal(v)]));
  const ref = createComponent(component, { environmentInjector: appRef.injector, hostElement: host, bindings: Object.entries(values).map(([k, s]) => inputBinding(k, s)) });
  appRef.attachView(ref.hostView);
  appRef.tick();
  return {
    instance: ref.instance,
    set(changes) {
      for (const [k, v] of Object.entries(changes)) values[k].set(v);
      appRef.tick();
    },
  };
}
