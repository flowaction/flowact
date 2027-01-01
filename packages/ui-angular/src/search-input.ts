import { useMessages } from '@flowact/angular/in-language';
import type { Attrs, FieldSize, SearchMessages } from '@flowact/ui';
import { mountSearch, SEARCH_MESSAGES, searcher } from '@flowact/ui/internal';
import { booleanAttribute, Component, computed, DestroyRef, inject, input, output } from '@angular/core';
import { FsAttrs } from './attrs.ts';
import { FormValue } from './form-control.ts';
import { Input, InputClear, InputGroup } from './input.ts';
import { FsMount } from './mount.ts';
import { InputGroupAddon, Spinner } from './parts.ts';

/** A box to search with. `aria` reaches the input itself, with any other native attribute in it, an `id` too. */
@Component({
  selector: 'fs-search-input',
  imports: [FsAttrs, FsMount, Input, InputClear, InputGroup, InputGroupAddon, Spinner],
  template: `<div fsInputGroup [size]="size()">
    <span fsInputGroupAddon>
      @if (loading()) {
        <span fsSpinner size="sm" [label]="text().loading"></span>
      } @else {
        <span class="fs-icon fs-icon-slot" [fsMount]="glass"></span>
      }
    </span>
    <input fsInput type="search" [fsAttrs]="attrs()" [invalid]="wrong()" [value]="now()" [defaultValue]="defaultValue()" [disabled]="disabled()" [readOnly]="readOnly()" [required]="required()" (valueChange)="changed($event)" (keydown)="key($event)" (search)="$event.stopPropagation()" />
    @if (clearable()) {
      <button fsInputClear type="button" [messages]="{ clear: text().clear }"></button>
    }
  </div>`,
  host: { '[style.display]': `'contents'` },
})
export class SearchInput extends FormValue {
  readonly value = input<string>();
  readonly defaultValue = input<string>();
  readonly valueChange = output<string>();
  /** Enter, or the text emptied. With `delay` also once typing pauses. */
  readonly search = output<string>();
  readonly delay = input<number>();
  readonly loading = input(false, { transform: booleanAttribute });
  readonly clearable = input(true, { transform: booleanAttribute });
  readonly name = input<string>();
  readonly placeholder = input<string>();
  readonly size = input<FieldSize>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly readOnly = input(false, { transform: booleanAttribute });
  readonly required = input(false, { transform: booleanAttribute });
  readonly aria = input<Attrs>({});
  readonly messages = input<Partial<SearchMessages>>();
  protected readonly told = useMessages('search', () => this.messages());
  protected readonly now = this.filled(this.value, () => '');
  protected readonly glass = mountSearch;
  protected readonly text = computed<SearchMessages>(() => ({ ...SEARCH_MESSAGES, ...this.told() }));
  protected readonly attrs = computed<Attrs>(() => ({ title: this.text().search, name: this.name(), placeholder: this.placeholder(), ...this.aria() }));
  private readonly searcher = searcher(() => ({ delay: this.delay(), clearable: this.clearable(), onSearch: (value) => this.search.emit(value) }));

  constructor() {
    super();
    inject(DestroyRef).onDestroy(this.searcher.stop);
  }

  protected changed(value: string): void {
    this.report(this.value, this.valueChange, value);
    this.searcher.changed(value);
  }

  protected key(event: KeyboardEvent): void {
    this.searcher.key(event);
  }
}
