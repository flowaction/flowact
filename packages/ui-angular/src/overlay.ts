import type { FocusTarget, OpenChangeDetails } from '@flowact/ui';
import { openDetails } from '@flowact/ui/internal';
import { booleanAttribute, Directive, ElementRef, inject, Injector, input, type OnInit, output, runInInjectionContext, type Signal } from '@angular/core';
import { menuContextTrigger } from '@ui-sdk/core/renderer';
import { type PrimitiveHandle, usePart } from '@ui-sdk/angular/primitive';

/** `undefined` stays undefined: the component then holds the state itself. */
export const maybe = (value: unknown): boolean | undefined => (value === undefined || value === null ? undefined : booleanAttribute(value));

/** What every overlay has in common, and what `fsTrigger` needs of it. */
@Directive()
export abstract class Overlay {
  readonly open = input<boolean | undefined, unknown>(undefined, { transform: maybe });
  // Undefined unless given: with `open` beside it, `false` is a second say in who holds the state, and is warned about.
  readonly defaultOpen = input<boolean | undefined, unknown>(undefined, { transform: maybe });
  readonly openChange = output<boolean>();

  /** @internal The library's root, once drawn. */
  abstract readonly root: Signal<unknown>;
  /** @internal */
  readonly opensWith: 'press' | 'context' = 'press';
  /** @internal */
  triggerOff(): boolean {
    return false;
  }
}

/** An overlay that focus moves into. */
@Directive()
export abstract class FocusOverlay extends Overlay {
  readonly initialFocus = input<FocusTarget>();
  readonly finalFocus = input<FocusTarget>();
  /** Right before `openChange`, with what opened or closed it. */
  readonly openDetails = output<OpenChangeDetails & { readonly open: boolean }>();

  protected why(change: { readonly value: boolean; readonly reason: string }): void {
    this.openDetails.emit({ open: change.value, ...openDetails(change) });
  }
}

let count = 0;

/**
 * Puts the behaviour of an overlay on the app's own button: `<button fsButton [fsTrigger]="menu">` for a
 * `<fs-dropdown-menu #menu …>` anywhere in the template. For a ContextMenu it goes on the area. One button can open
 * one thing and be explained by another: `[fsTrigger]="[menu, tip]"`. The number of overlays is read once.
 */
@Directive({ selector: '[fsTrigger]' })
export class Trigger implements OnInit {
  readonly fsTrigger = input.required<Overlay | readonly Overlay[]>();
  private readonly injector = inject(Injector);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  ngOnInit(): void {
    const targets = () => [this.fsTrigger()].flat() as Overlay[];
    // One id for every overlay on the element, since each points at its trigger by it.
    const id = this.element.id || `fs-trigger-${count++}`;
    targets().forEach((first, index) => {
      const overlay = () => targets()[index] ?? first;
      const owner = () => (overlay().root() as { handle: PrimitiveHandle<never> } | undefined)?.handle;
      const context = first.opensWith === 'context';
      // The overlay may be drawn after its trigger, so the part reads it when it needs it.
      const handle = {
        get instance() {
          const instance = owner()?.instance as { use: (feature: unknown) => void } | undefined;
          if (context) instance?.use(menuContextTrigger);
          return instance;
        },
        get api() {
          return owner()?.api;
        },
      };
      runInInjectionContext(this.injector, () => usePart(handle as never, (context ? 'context-trigger' : 'trigger') as never, () => ({ id, disabled: overlay().triggerOff() || undefined }) as never));
    });
  }
}
