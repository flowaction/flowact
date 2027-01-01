// What the wrappers draw templates and components of the app with. Apart from grid.ts, so a view does not bring the
// Grid along.
import type { Scalar } from '@flowact/data';
import { activeIn } from '@flowact/dom/internal';
import type { CellContext, ColumnDef } from '@flowact/grid';
import {
  ApplicationRef,
  type ComponentRef,
  Directive,
  Injector,
  Input,
  QueryList,
  TemplateRef,
  createComponent,
  inject,
  inputBinding,
  outputBinding,
  reflectComponentType,
  type SimpleChange,
  type Type,
} from '@angular/core';
import { liveKey, same } from './options.ts';

export const FOCUSABLE = 'input, select, textarea, button, [contenteditable], [tabindex]';

/**
 * Whether a change of a `recreate` input recreates the component. Angular reports a change for a new identity, so an
 * array or object written in the caller's template and built again with the content it had is no change (`same`).
 */
export function createChanged(change: SimpleChange | undefined): boolean {
  return change !== undefined && !same(change.previousValue, change.currentValue);
}

/**
 * Whether a change of a `live` input recreates the component: a new function identity does not, since it reaches the
 * component through the stable function the wrapper passed at creation; a changed value, and setting or unsetting the
 * input, do.
 */
export function liveChanged(change: SimpleChange | undefined): boolean {
  return change !== undefined && !same(liveKey(change.previousValue), liveKey(change.currentValue));
}

/** What an `fsGridCell` template gets: the cell's value as the implicit `let-value`, and by name. */
export interface GridCellContext<R> {
  readonly $implicit: Scalar;
  readonly value: Scalar;
  readonly record: R;
  readonly column: ColumnDef<R>;
}

/** `<ng-template fsGridCell="region" let-value>`: renders the cells of the column with that id. */
@Directive({ selector: 'ng-template[fsGridCell]' })
export class GridCell<R = unknown> {
  @Input({ alias: 'fsGridCell', required: true }) column!: string;
  readonly template: TemplateRef<GridCellContext<R>> = inject(TemplateRef);
}

/**
 * Creates `component` as a view attached to the application, under `injector`, with the inputs it declares of
 * `given` and its `change` output, and draws it at once.
 */
export function mountComponent<T>(appRef: ApplicationRef, injector: Injector, component: Type<unknown>, given: object, change: (value: T) => void): ComponentRef<unknown> {
  const declared = reflectComponentType(component)?.inputs.map((i) => i.templateName) ?? [];
  const ref = createComponent(component, {
    environmentInjector: appRef.injector,
    elementInjector: injector,
    bindings: [...declared.filter((n) => n in given).map((n) => inputBinding(n, () => given[n as keyof typeof given])), outputBinding<T>('change', change)],
  });
  appRef.attachView(ref.hostView);
  ref.changeDetectorRef.detectChanges();
  return ref;
}

/** Calls `found` each time a change inside `el` makes another element the first `selector` match. Returns the stop. */
export function watchControl(el: HTMLElement, selector: string, found: (control: HTMLElement) => void): () => void {
  let last = el.querySelector<HTMLElement>(selector);
  const observer = new MutationObserver(() => {
    const c = el.querySelector<HTMLElement>(selector);
    if (c && c !== last) found(c);
    last = c;
  });
  observer.observe(el, { childList: true, subtree: true });
  return () => observer.disconnect();
}

/**
 * The editor of a Kanban or Scheduler editor dialog from `component`. It gets the inputs it declares of the factory's
 * context and emits each new draft, a patch of the record, from its `change` output. The dialog focuses a control drawn
 * when it opens; a control drawn later takes focus when it appears, unless focus is already in the editor.
 */
export function dialogEditor<R, C extends object>(appRef: ApplicationRef, injector: Injector, component: Type<unknown>): (el: HTMLElement, ctx: C) => { read(): Partial<R>; destroy(): void } {
  return (el, ctx) => {
    let draft: Partial<R> = {};
    const ref = mountComponent<Partial<R>>(appRef, injector, component, ctx, (v) => void (draft = v));
    const host = ref.location.nativeElement as HTMLElement;
    el.append(host);
    const selector = `[autofocus], ${FOCUSABLE}`;
    const stop = host.querySelector(selector)
      ? () => {}
      : watchControl(host, selector, (c) => {
          if (!host.contains(activeIn(host))) c.focus();
          stop();
        });
    return {
      read: () => draft,
      destroy() {
        stop();
        ref.destroy();
      },
    };
  };
}

/**
 * Renders `template` into `el` as a view attached to the application, so it is change detected and
 * injects from where the template is declared. Drawn at once; `destroy` removes its nodes.
 */
export function mountTemplate<C>(appRef: ApplicationRef, template: TemplateRef<C>, el: HTMLElement, context: C): { update(context: C): void; destroy(): void } {
  const view = template.createEmbeddedView(context);
  appRef.attachView(view);
  view.detectChanges();
  el.append(...view.rootNodes);
  return {
    update(next) {
      // Written into the context the view has: Angular warns when the object itself is replaced.
      const held = view.context as Record<string, unknown>;
      for (const k of Object.keys(held)) if (!(k in (next as object))) delete held[k];
      Object.assign(held, next);
      view.detectChanges();
    },
    destroy() {
      for (const n of view.rootNodes) n.remove();
      view.destroy();
    },
  };
}

/** Columns with an `fsGridCell` template in `cells` become columns whose `mount` renders the template. */
export function templateColumns<R>(appRef: ApplicationRef, columns: readonly ColumnDef<R>[], cells: QueryList<GridCell<R>> | undefined): ColumnDef<R>[] {
  const templates = new Map(cells?.map((c) => [c.column, c.template]));
  return columns.map((c) => {
    const template = templates.get(c.id);
    if (!template) return c;
    const context = (at: CellContext<R>): GridCellContext<R> => ({ $implicit: at.value, value: at.value, record: at.record, column: c });
    return {
      ...c,
      mount: (el: HTMLElement, at: CellContext<R>) => {
        const view = mountTemplate(appRef, template, el, context(at));
        return { update: (next: CellContext<R>) => view.update(context(next)), unmount: view.destroy };
      },
    };
  });
}
