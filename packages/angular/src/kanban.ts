/**
 * Angular wrapper over the framework-free Kanban board. An `<ng-template fsKanbanCard let-record>` child
 * renders each card as a view attached to the application. Changes of `columns`, `lanes`, `filter`, `sort`,
 * and `cardHeight` go through the board's setters, so the board, its scroll, selection, and focus survive
 * them; `overdue` goes through the board's `update` and `now` is passed once as a stable function that calls the latest input;
 * a change of an input with neither recreates the board. An `editor` component renders in the
 * board's editor dialog. Board events are outputs; the board instance is `engine`.
 */
import type { Id, Store } from '@flowact/data';
import type { MenuInfo, OpenInfo } from '@flowact/dom';
import { createKanban, type CardEditorContext, type KanbanColumn, type Kanban as KanbanEngine, type KanbanEvents, type KanbanOptions, type KanbanLane, type KanbanFirstView } from '@flowact/kanban';
import { kanbanFirstView } from '@flowact/first-view';
import {
  ApplicationRef,
  Component,
  ContentChild,
  Directive,
  ElementRef,
  EventEmitter,
  Injector,
  Input,
  Output,
  TemplateRef,
  PLATFORM_ID,
  inject,
  type AfterViewInit,
  type OnChanges,
  type OnDestroy,
  type SimpleChanges,
  type Type,
} from '@angular/core';
import { createChanged, dialogEditor, mountTemplate, liveChanged } from './templates.ts';
import { writeFirstView } from './first-view.ts';
import { useInLanguage } from './in-language.ts';
import { defined, KANBAN, keysOf, live as liveOf, picked } from './options.ts';

/** What an `fsKanbanCard` template gets: the card's record as the implicit `let-record`, and by name. */
export interface KanbanCardContext<R> {
  readonly $implicit: R;
  readonly record: R;
  /** The card's position in its cell. */
  readonly index: number;
}

/** `<ng-template fsKanbanCard let-record>`: renders each card. Read when a card element is first filled. */
@Directive({ selector: 'ng-template[fsKanbanCard]' })
export class KanbanCard<R = unknown> {
  readonly template: TemplateRef<KanbanCardContext<R>> = inject(TemplateRef);
}

const CREATE = keysOf(KANBAN, 'recreate');
const LIVE = keysOf(KANBAN, 'live');
const UPDATE = keysOf(KANBAN, 'update');
const OPTIONS = keysOf(KANBAN, 'recreate', 'setter', 'update', 'live');

@Component({
  selector: 'fs-kanban',
  template: '',
  host: { '[style.display]': "'block'", '[style.height]': "'100%'" },
})
export class Kanban<R = unknown> implements AfterViewInit, OnChanges, OnDestroy {
  /**
   * The rows in the first HTML of a server render, as a table that the view replaces when it starts. `card` gives the text of a card, which only the app knows. At most `rows` cards in a cell, default 50; `nonce` is the CSP nonce of the table's `<style>`. Default none.
   */
  @Input() firstView?: KanbanFirstView<R> | undefined;
  @Input({ required: true }) store!: Store<R>;
  @Input({ required: true }) column!: KanbanOptions<R>['column'];
  @Input({ required: true }) columns!: readonly KanbanColumn[];
  @Input() lane?: KanbanOptions<R>['lane'];
  @Input() lanes?: readonly KanbanLane[] | undefined;
  @Input({ required: true }) rank!: KanbanOptions<R>['rank'];
  @Input() filter?: ((record: R) => boolean) | undefined;
  /** Orders each cell by these keys, then rank. See `KanbanOptions.sort`. A change goes through `setSort`. */
  @Input() sort?: KanbanOptions<R>['sort'];
  /** px, or `'auto'` for cards as tall as their content. See `KanbanOptions.cardHeight`. A change goes through `setCardHeight`. */
  @Input({ required: true }) cardHeight!: KanbanOptions<R>['cardHeight'];
  @Input() laneHeight?: number | undefined;
  @Input() columnWidth?: number | undefined;
  @Input() label?: string | undefined;
  /** Replaces some or all of the board's `DEFAULT_MESSAGES`. A change recreates the board. */
  @Input() messages?: KanbanOptions<R>['messages'];
  @Input() icons?: KanbanOptions<R>['icons'];
  @Input() fields?: KanbanOptions<R>['fields'];
  /** The zone the default editor's time fields show and write in. See `KanbanOptions.zone`. A change recreates the board. */
  @Input() zone?: string | undefined;
  @Input() calendar?: KanbanOptions<R>['calendar'];
  @Input() timeEditorMessages?: KanbanOptions<R>['timeEditorMessages'];
  /** The default editor's date grid and its first weekday. See `KanbanOptions.dateGrid`. A change recreates the board. */
  @Input() dateGrid?: KanbanOptions<R>['dateGrid'];
  /** The date and time inputs as the suite's own sections. See `KanbanOptions.segmentedInput`. A change recreates the board. */
  @Input() segmentedInput?: KanbanOptions<R>['segmentedInput'];
  @Input() weekStart?: number | undefined;
  /** A time each card shows at its foot. See `KanbanOptions.cardDate`. A change recreates the board. */
  @Input() cardDate?: KanbanOptions<R>['cardDate'];
  /** The end of the `cardDate` range, the overdue mark and its clock. See `KanbanOptions.cardEnd`. A change recreates the board. */
  @Input() cardEnd?: KanbanOptions<R>['cardEnd'];
  @Input() overdue?: KanbanOptions<R>['overdue'];
  @Input() readOnly?: KanbanOptions<R>['readOnly'];
  @Input() canDrop?: KanbanOptions<R>['canDrop'];
  /** Moving and renaming columns by hand. See `KanbanOptions.columnEdit`. A change recreates the board. */
  @Input() columnEdit?: KanbanOptions<R>['columnEdit'];
  @Input() canChangeColumn?: KanbanOptions<R>['canChangeColumn'];
  @Input() now?: KanbanOptions<R>['now'];
  /** Locale, hour cycle and `Intl` calendar id of the `cardDate` text. A change recreates the board. */
  @Input() locale?: string | undefined;
  @Input() hourCycle?: KanbanOptions<R>['hourCycle'];
  @Input() calendarSystem?: string | undefined;
  /** Field holding a card's relations to other cards. See `KanbanOptions.relations`. A change recreates the board. */
  @Input() relations?: KanbanOptions<R>['relations'];
  /**
   * Replaces the default card editor. Gets the inputs it declares of `record` and `fields` (the `fields` input), and
   * emits every new draft, a patch of the record, from its `change` output. Read when the board is created.
   */
  @Input() editor?: Type<unknown> | undefined;
  /** The picked cards. Given, the board is controlled. See `KanbanOptions.selection`. A change goes through `setSelection`. */
  @Input() selection?: readonly Id[] | undefined;
  /** The collapsed columns and lanes. See `KanbanOptions.collapsed`. A change goes through `setCollapsed`. */
  @Input() collapsed?: KanbanOptions<R>['collapsed'];

  @Output() readonly selectionChange: EventEmitter<KanbanEvents['selectionChange']> = new EventEmitter();
  @Output() readonly focusChange: EventEmitter<KanbanEvents['focusChange']> = new EventEmitter();
  @Output() readonly dragStart: EventEmitter<KanbanEvents['dragStart']> = new EventEmitter();
  @Output() readonly dragCancel: EventEmitter<KanbanEvents['dragCancel']> = new EventEmitter();
  @Output() readonly move: EventEmitter<KanbanEvents['move']> = new EventEmitter();
  @Output() readonly moveRefused: EventEmitter<KanbanEvents['moveRefused']> = new EventEmitter();
  @Output() readonly collapsedChange: EventEmitter<KanbanEvents['collapsedChange']> = new EventEmitter();
  @Output() readonly columnChange: EventEmitter<KanbanEvents['columnChange']> = new EventEmitter();
  @Output() readonly open: EventEmitter<OpenInfo<R>> = new EventEmitter();
  @Output() readonly menu: EventEmitter<MenuInfo<R>> = new EventEmitter();

  @ContentChild(KanbanCard) card?: KanbanCard<R>;

  /** The board instance, from view init until destroy. */
  engine: KanbanEngine<R> | null = null;

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly browser = inject(PLATFORM_ID) === 'browser';
  private readonly filled = useInLanguage('kanban', this, () => {
    if (!this.engine) return;
    this.ngOnDestroy();
    this.create();
  });
  private readonly appRef = inject(ApplicationRef);
  private readonly injector = inject(Injector);

  ngAfterViewInit(): void {
    if (this.browser) this.create();
    else if (this.firstView) writeFirstView(this.host, kanbanFirstView(defined(this.filled, OPTIONS), this.firstView));
  }

  ngOnChanges(changes: SimpleChanges): void {
    const board = this.engine;
    if (!board) return;
    if (CREATE.some((k) => createChanged(changes[k])) || LIVE.some((k) => liveChanged(changes[k]))) {
      this.ngOnDestroy();
      this.create();
      return;
    }
    // One draw for a change of an option or a new inline function; none for any other change detection.
    if ([...UPDATE, ...LIVE].some((k) => changes[k])) board.update(picked(this, UPDATE));
    if (changes['columns']) board.setColumns(this.columns);
    if (changes['lanes']) board.setLanes(this.lanes ?? []);
    if (changes['filter']) board.setFilter(this.filter);
    if (changes['sort']) board.setSort(this.sort ?? null);
    if (changes['cardHeight']) board.setCardHeight(this.cardHeight);
    if (changes['selection'] && this.selection) board.setSelection(this.selection);
    if (changes['collapsed'] && this.collapsed) board.setCollapsed(this.collapsed);
  }

  ngOnDestroy(): void {
    this.engine?.destroy();
    this.engine = null;
  }

  private create(): void {
    this.engine = createKanban<R>(this.host, {
      ...defined(this.filled, OPTIONS),
      ...liveOf(() => this, LIVE),
      ...(this.editor && { editor: dialogEditor<R, CardEditorContext<R>>(this.appRef, this.injector, this.editor) }),
      onSelectionChange: (e) => this.selectionChange.emit(e),
      onFocusChange: (e) => this.focusChange.emit(e),
      onDragStart: (e) => this.dragStart.emit(e),
      onDragCancel: (e) => this.dragCancel.emit(e),
      onMove: (e) => this.move.emit(e),
      onMoveRefused: (e) => this.moveRefused.emit(e),
      onCollapsedChange: (e) => this.collapsedChange.emit(e),
      onColumnChange: (e) => this.columnChange.emit(e),
      onOpen: (o) => this.open.emit(o),
      ...(this.menu.observed && { onMenu: (m) => this.menu.emit(m) }),
      card: (el) => {
        let view: ReturnType<typeof mountTemplate<KanbanCardContext<R>>> | undefined;
        return {
          update: (record, index) => {
            const context = { $implicit: record, record, index };
            if (view) view.update(context);
            else if (this.card) view = mountTemplate(this.appRef, this.card.template, el, context);
          },
          destroy: () => view?.destroy(),
        };
      },
    });
  }
}
