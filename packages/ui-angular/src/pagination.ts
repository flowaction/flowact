import { useMessages } from '@flowact/angular/in-language';
import type { Attrs, ButtonSize, PaginationMessages } from '@flowact/ui';
import { adoptWith, goPage, mountNext, mountPrevious, PAGE_CLASS, pageCountOf, pageLook, PAGINATION_CSS, PAGINATION_MESSAGES, pressPages } from '@flowact/ui/internal';
import { booleanAttribute, Component, computed, input, output } from '@angular/core';
import { Pagination as Root, PaginationEllipsis, PaginationFirst, PaginationItem, PaginationLast, PaginationLink, PaginationList, PaginationNext, PaginationPrevious } from '@ui-sdk/angular/pagination';
import { FsAttrs } from './attrs.ts';
import { FsMount } from './mount.ts';
import { given } from './part.ts';

// Each step comes twice: a page with an address is a link, one without is a button, and a template names its elements.
@Component({
  selector: 'fs-pagination',
  imports: [Root, PaginationEllipsis, PaginationFirst, PaginationItem, PaginationLast, PaginationLink, PaginationList, PaginationNext, PaginationPrevious, FsAttrs, FsMount],
  template: `<nav
      uiPagination
      #root="uiPagination"
      class="fs-pages"
      [attr.aria-label]="label() ?? texts().label"
      [page]="page()"
      [defaultPage]="defaultPage()"
      [pageCount]="count()"
      [siblings]="siblings()"
      [boundaries]="boundaries()"
      [getHref]="$any(getHref())"
      [disabled]="disabled()"
      (beforePageChange)="go($event.value, $event.event)"
      (pageChange)="pageChange.emit($event)"
    >
      <ul uiPaginationList class="fs-pages-list" #list="uiPaginationList" [fsMount]="adopt" (click)="press($event, root.state().page)">
        @if (showEnds()) {
        <li uiPaginationItem>
          @if (getHref()) {
            <a uiPaginationFirst [class]="endClass" [fsAttrs]="endLook()" [attr.aria-label]="texts().first"><span class="fs-page-end"><span [fsMount]="previousIcon"></span><span [fsMount]="previousIcon"></span></span></a>
          } @else {
            <button type="button" uiPaginationFirst [class]="endClass" [fsAttrs]="endLook()" [attr.aria-label]="texts().first"><span class="fs-page-end"><span [fsMount]="previousIcon"></span><span [fsMount]="previousIcon"></span></span></button>
          }
        </li>
        }
        <li uiPaginationItem>
          @if (getHref()) {
            <a uiPaginationPrevious [class]="stepClass()" [fsAttrs]="stepLook()" [attr.aria-label]="texts().previous"><span [fsMount]="previousIcon"></span>@if (!iconOnly()) {<span class="fs-page-text">{{ texts().previousText }}</span>}</a>
          } @else {
            <button type="button" uiPaginationPrevious [class]="stepClass()" [fsAttrs]="stepLook()" [attr.aria-label]="texts().previous"><span [fsMount]="previousIcon"></span>@if (!iconOnly()) {<span class="fs-page-text">{{ texts().previousText }}</span>}</button>
          }
        </li>
        @for (item of list.state().items; track item) {
          <li uiPaginationItem>
            @if (typeof item !== 'number') {
              <span uiPaginationEllipsis class="fs-page-gap">…</span>
            } @else if (getHref()) {
              <a uiPaginationLink [page]="item" [class]="pageClass" [fsAttrs]="look()" [attr.aria-label]="texts().page(item)">{{ item }}</a>
            } @else {
              <button type="button" uiPaginationLink [page]="item" [class]="pageClass" [fsAttrs]="look()" [attr.aria-label]="texts().page(item)">{{ item }}</button>
            }
          </li>
        }
        <li uiPaginationItem>
          @if (getHref()) {
            <a uiPaginationNext [class]="stepClass()" [fsAttrs]="stepLook()" [attr.aria-label]="texts().next">@if (!iconOnly()) {<span class="fs-page-text">{{ texts().nextText }}</span>}<span [fsMount]="nextIcon"></span></a>
          } @else {
            <button type="button" uiPaginationNext [class]="stepClass()" [fsAttrs]="stepLook()" [attr.aria-label]="texts().next">@if (!iconOnly()) {<span class="fs-page-text">{{ texts().nextText }}</span>}<span [fsMount]="nextIcon"></span></button>
          }
        </li>
        @if (showEnds()) {
        <li uiPaginationItem>
          @if (getHref()) {
            <a uiPaginationLast [class]="endClass" [fsAttrs]="endLook()" [attr.aria-label]="texts().last"><span class="fs-page-end"><span [fsMount]="nextIcon"></span><span [fsMount]="nextIcon"></span></span></a>
          } @else {
            <button type="button" uiPaginationLast [class]="endClass" [fsAttrs]="endLook()" [attr.aria-label]="texts().last"><span class="fs-page-end"><span [fsMount]="nextIcon"></span><span [fsMount]="nextIcon"></span></span></button>
          }
        </li>
        }
      </ul>
      <span class="fs-pages-status" role="status">{{ texts().status(root.state().page, count()) }}</span>
    </nav>`,
  host: { '[style.display]': `'contents'` },
})
export class Pagination {
  /** With `[(page)]`. Left out, the component keeps the page, from `defaultPage`. */
  readonly page = input<number>();
  readonly defaultPage = input<number>();
  readonly total = input<number>();
  readonly pageSize = input<number>();
  readonly pageCount = input<number>();
  readonly siblings = input(1);
  readonly boundaries = input(1);
  readonly showEnds = input(false, { transform: booleanAttribute });
  readonly iconOnly = input(false, { transform: booleanAttribute });
  readonly getHref = input<(page: number) => string>();
  readonly size = input<ButtonSize>();
  readonly disabled = input(false, { transform: booleanAttribute });
  /** Name of the landmark, for a second pagination on the page. */
  readonly label = input<string>();
  readonly messages = input<Partial<PaginationMessages>>();
  protected readonly told = useMessages('pagination', () => this.messages());
  readonly pageChange = output<number>();
  readonly navigate = output<{ value: number; event: Event }>();
  protected readonly texts = computed(() => ({ ...PAGINATION_MESSAGES, ...this.told() }));
  protected readonly count = computed(() => pageCountOf(given({ pageCount: this.pageCount(), total: this.total(), pageSize: this.pageSize() })));
  protected readonly look = computed<Attrs>(() => pageLook(this.size(), false));
  protected readonly endLook = computed<Attrs>(() => pageLook(this.size(), true));
  protected readonly stepLook = computed<Attrs>(() => pageLook(this.size(), this.iconOnly()));
  protected readonly stepClass = computed<string>(() => (this.iconOnly() ? PAGE_CLASS : `${PAGE_CLASS} fs-page-step`));
  protected readonly go = (page: number, event?: Event): void => goPage(page, event, (value, press) => this.navigate.emit({ value, event: press }));
  protected readonly press = (event: Event, page: number): void => pressPages(event, page, (value, press) => this.navigate.emit({ value, event: press }));
  protected readonly pageClass: string = PAGE_CLASS;
  protected readonly endClass: string = PAGE_CLASS;
  protected readonly adopt: (el: Element) => void = adoptWith(PAGINATION_CSS);
  protected readonly previousIcon: (el: Element) => void = mountPrevious;
  protected readonly nextIcon: (el: Element) => void = mountNext;
}
