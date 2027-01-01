import { useMessages } from '@flowact/angular/in-language';
import type { Attrs, ContentsItem } from '@flowact/ui';
import { CONTENTS_CLASS, CONTENTS_LABEL, CONTENTS_START, contentsAttrs, type ContentsState, mountContents, pressContents } from '@flowact/ui/internal';
import { Component, computed, effect, ElementRef, input, output, signal, untracked, viewChild } from '@angular/core';
import { FsAttrs } from './attrs.ts';
import { maybeNumber, mounted } from './form-control.ts';

/** Links to the headings of a long page, with the one the reader is at marked. */
@Component({
  selector: 'fs-table-of-contents',
  imports: [FsAttrs],
  template: `<nav #nav [class]="css.root" [attr.aria-label]="name()" [hidden]="!rows().length">
    <ul [class]="css.list">
      @for (item of rows(); track item.id) {
        <li><a [class]="css.link" [fsAttrs]="link(item)" (click)="press($event, item.id)">{{ item.label }}</a></li>
      }
    </ul>
  </nav>`,
  host: { '[style.display]': `'block'`, '[style.min-width]': `'0'` },
})
export class TableOfContents {
  readonly target = input<string | HTMLElement>();
  readonly headings = input<string>();
  readonly items = input<readonly ContentsItem[]>();
  readonly offset = input(undefined, { transform: maybeNumber });
  readonly label = input<string>();
  private readonly words = useMessages('labels', () => undefined);
  protected readonly name = computed(() => this.label() ?? this.words()?.contents ?? CONTENTS_LABEL);
  /** Runs on a plain press. Call `event.preventDefault()` to scroll in the app's own way. */
  readonly navigate = output<{ id: string; event: MouseEvent }>();
  protected readonly css: Readonly<Record<string, string>> = CONTENTS_CLASS;
  protected readonly rows = computed(() => this.items() ?? this.state().items);
  private readonly state = signal<ContentsState>(CONTENTS_START);
  private readonly nav = viewChild.required<ElementRef<HTMLElement>>('nav');
  private handle: ReturnType<typeof mountContents> | undefined;

  constructor() {
    const options = () => ({ target: this.target(), headings: this.headings(), items: this.items(), offset: this.offset() });
    mounted(() => {
      this.handle = mountContents(this.nav().nativeElement, () => untracked(options), (next) => this.state.set(next));
      return () => this.handle?.stop();
    });
    effect(() => {
      options();
      untracked(() => this.handle?.update());
    });
  }

  protected link(item: ContentsItem): Attrs {
    return contentsAttrs(item, this.state().current);
  }

  protected press(event: MouseEvent, id: string): void {
    pressContents(id, event, () => this.navigate.emit({ id, event }), (one) => this.handle?.press(one));
  }
}
