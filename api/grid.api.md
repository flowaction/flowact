# @flowact/grid API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export { type CalculatedField, type CalculatedSupport, type ColumnFilter, type Expression, type ExpressionFunction, type FilterCondition, type FilterGroup, type FilterNode, type SortItem } from '@flowact/data';

export { type FirstViewOptions, type RankField, type RankOrder } from '@flowact/dom';

export { type IconMap, type IconName } from '@flowact/time-editor/icons';

export interface AllRows<R> {
    readonly rows: readonly Row[];
    readonly records: ReadonlyMap<Id, R>;
    readonly totals?: Aggregates;
    readonly groupBy?: readonly GroupLevel<R>[];
    readonly changed: boolean;
}

export interface BandMessages {
    bandMenu(name: string): string;
    bandToggled(name: string, collapsed: boolean, columns: number): string;
    bandMoved(name: string, place: 'before' | 'after', target: string): string;
    bandNotMoved(name: string, why: 'parent' | 'pinned' | 'end', parent: string): string;
}

export interface CalculatedColumn {
    readonly id: string;
    readonly header: string;
    readonly expression: Expression;
    readonly total?: AggregateFn | 'totals';
}

export interface CalculatedMessages {
    readonly addCalculated: string;
    readonly editCalculated: string;
    readonly removeCalculated: string;
    readonly addCalculatedValue: string;
    readonly calculatedValues: string;
    calculatedColumn(formula: string): string;
    readonly formulaName: string;
    readonly formula: string;
    readonly formulaTotal: string;
    readonly noTotal: string;
    readonly fromTotals: string;
    readonly suggestions: string;
    readonly saveFormula: string;
    readonly cancelFormula: string;
    readonly deleteFormula: string;
    firstRow(value: string): string;
    readonly formulaComplete: string;
    formulaError(error: FormulaError): string;
    formulaFault(fault: 'column' | 'cycle' | 'value', column?: string): string;
    calculatedSaved(name: string): string;
    calculatedRemoved(name: string): string;
}

export interface CalculatedValue {
    readonly header: string;
    readonly expression: Expression;
}

export interface CellContext<R> {
    readonly id: Id;
    readonly value: Scalar;
    readonly record: R;
}

export interface CellEditor {
    readonly el: HTMLElement;
    read(): Scalar | undefined;
    ownsKey?(e: KeyboardEvent): boolean;
    ownsFocus?(el: Element): boolean;
    focus?(): void;
    aria?(attributes: Readonly<Record<string, string>>): void;
    destroy?(): void;
}

export interface CellError {
    readonly row: Id;
    readonly col: string;
    readonly text: string;
    readonly message: string;
}

export interface CellNote {
    readonly text: string;
    readonly author?: string;
    readonly at?: string;
}

export interface CellRange {
    readonly rows: readonly Id[];
    readonly cols: readonly string[];
}

export interface CellView<R> {
    update(cell: CellContext<R>): void;
    unmount(): void;
}

export interface ColumnDef<R> {
    readonly id: string;
    readonly header: string;
    readonly value?: (record: R) => Scalar;
    readonly values?: (record: R) => readonly Scalar[];
    readonly time?: TimeField<R>;
    readonly duration?: DurationField<R>;
    readonly dateFormat?: Pick<Intl.DateTimeFormatOptions, 'era' | 'year' | 'month' | 'day' | 'weekday' | 'hour' | 'minute' | 'second' | 'dateStyle' | 'timeStyle'>;
    readonly workDay?: {
        readonly hoursPerDay: number;
        readonly daysPerWeek: number;
    };
    readonly width?: number;
    readonly minWidth?: number;
    readonly flex?: number;
    readonly priority?: number;
    readonly pin?: Pin;
    readonly align?: 'start' | 'center' | 'end';
    readonly type?: ColumnType;
    readonly sortable?: boolean;
    readonly compare?: (a: Scalar, b: Scalar) => number;
    readonly groupable?: boolean | readonly BucketUnit[];
    readonly filterable?: boolean;
    readonly searchable?: boolean;
    readonly headerBands?: readonly string[];
    readonly bandShow?: 'expanded' | 'collapsed' | 'always';
    readonly wrap?: boolean;
    readonly render?: (el: HTMLElement, value: Scalar, record: R) => void;
    readonly mount?: (el: HTMLElement, cell: CellContext<R>) => CellView<R>;
    readonly format?: (value: Scalar, record: R) => string;
    readonly cellClass?: (value: Scalar, record: R) => string | undefined;
    readonly set?: (record: R, value: Scalar) => R;
    readonly editable?: (record: R) => boolean;
    readonly merge?: boolean;
    readonly colSpan?: (record: R) => number;
    readonly parse?: (text: string, record: R) => Scalar | Error;
    readonly editor?: string;
    readonly options?: readonly Scalar[];
    readonly validate?: (value: Scalar, record: R) => string | null | PromiseLike<string | null>;
    readonly aggregate?: AggregateFn | ((records: readonly R[]) => number | null);
}

export interface ColumnGroup {
    readonly col: string;
    readonly unit?: BucketUnit;
}

export interface ColumnPanel<R> {
    setColumnState(state: ColumnState): void;
    setColumns(columns: readonly ColumnDef<R>[]): void;
    destroy(): void;
}

export interface ColumnPanelMessages extends Pick<GridMessages, 'columns' | 'moveDown' | 'moveUp' | 'pinLeft' | 'pinRight'> {
    readonly findColumn: string;
    columnsFound(count: number): string;
    placeOf(column: string): string;
    pinnedSide(side: 'left' | 'right'): string;
    readonly showAllColumns: string;
    readonly resetColumns: string;
    columnShown(column: string): string;
    columnHidden(column: string): string;
    columnMoved(column: string, up: boolean, position: number, count: number): string;
    columnPinned(column: string, side: 'left' | 'right' | null): string;
    readonly allColumnsShown: string;
    readonly columnsReset: string;
    lastColumn(column: string): string;
}

export interface ColumnPanelOptions<R> {
    readonly columns: readonly ColumnDef<R>[];
    readonly columnState?: ColumnState;
    readonly onColumnStateChange?: (state: ColumnState) => void;
    readonly firstState?: ColumnState;
    readonly messages?: Partial<ColumnPanelMessages>;
    readonly icons?: IconMap;
}

export interface ColumnSetting {
    readonly id: string;
    readonly width: number;
    readonly pin: Pin | null;
    readonly hidden: boolean;
}

export interface ColumnState {
    readonly columns: readonly ColumnSetting[];
    readonly sort: readonly SortItem[];
    readonly filters: Readonly<Record<string, ColumnFilter>>;
    readonly where?: FilterNode;
    readonly group?: readonly ColumnGroup[];
    readonly calculated?: readonly CalculatedColumn[];
    readonly collapsedBands?: readonly (readonly string[])[];
    readonly collapsedColumns?: readonly string[];
    readonly formatRules?: readonly FormatRule[];
}

export type ColumnType = 'text' | 'number' | 'date' | 'set';

export declare const DEFAULT_BAND_MESSAGES: BandMessages;

export declare const DEFAULT_CALCULATED_MESSAGES: CalculatedMessages;

export declare const DEFAULT_COLUMN_PANEL_MESSAGES: Required<Omit<ColumnPanelMessages, keyof GridMessages>>;

export declare const DEFAULT_FILTER_PANEL_MESSAGES: Required<Omit<FilterPanelMessages, keyof GridMessages>>;

export declare const DEFAULT_FORMAT_DIALOG_MESSAGES: FormatDialogMessages;

export declare const DEFAULT_FORMAT_MESSAGES: FormatMessages;

export declare const DEFAULT_MESSAGES: Required<GridMessages>;

export declare const DEFAULT_PIVOT_PANEL_MESSAGES: Required<PivotPanelMessages>;

export declare const DEFAULT_PIVOT_TOP_MESSAGES: PivotTopMessages;

export declare const DEFAULT_PIVOT_TOP_PANEL_MESSAGES: PivotTopPanelMessages;

export declare const DEFAULT_VIEW_MESSAGES: ViewMessages;

export declare const DETAIL_COLUMN = "fs-detail";

export declare const EDITORS: Readonly<Record<string, <R>(ctx: EditorContext<R>) => CellEditor>>;

export declare const EMPTY_SELECTION: GridSelection;

export interface EditorContext<R> {
    readonly doc: Document;
    readonly column: ColumnDef<R>;
    readonly record: R;
    readonly value: Scalar;
    readonly typed: string | null;
    readonly changed: () => void;
    readonly numbers: NumberEditing;
    readonly time: TimeEditing;
}

export type EditorFactory<R> = (ctx: EditorContext<R>) => CellEditor;

export interface FilterPanel<R> {
    setWhere(where: FilterNode | undefined): void;
    setColumns(columns: readonly ColumnDef<R>[]): void;
    destroy(): void;
}

export interface FilterPanelMessages extends Pick<GridMessages, 'clearFilter' | 'compareNumber' | 'dateRange' | 'filter' | 'filterOperator' | 'filterPlaceholder' | 'from' | 'hasDate' | 'isBlank' | 'isNotBlank' | 'maximum' | 'minimum' | 'noDate' | 'numberRange' | 'operator' | 'relativeDates' | 'setFilter' | 'setFilterName' | 'to'> {
    readonly panel: string;
    group(join: 'and' | 'or', depth: number): string;
    readonly match: string;
    join(join: 'and' | 'or'): string;
    condition(position: number, count: number): string;
    readonly column: string;
    readonly compare: string;
    readonly is: string;
    readonly isNot: string;
    values(header: string): string;
    readonly addCondition: string;
    readonly addGroup: string;
    readonly removeCondition: string;
    readonly removeGroup: string;
    added(item: string, position: number, count: number): string;
    removed(item: string): string;
    joined(join: string): string;
    readonly apply?: string;
    readonly applied?: string;
    readonly noColumns: string;
    readonly notEditable: string;
}

export interface FilterPanelOptions<R> {
    readonly columns: readonly ColumnDef<R>[];
    readonly where?: FilterNode;
    readonly onWhereChange?: (where: FilterNode | undefined) => void;
    readonly support?: QuerySupport;
    readonly apply?: boolean;
    readonly locale?: string;
    readonly messages?: Partial<FilterPanelMessages>;
    readonly icons?: IconMap;
}

export type FormatColor = FormatTone | `#${string}`;

export interface FormatDialogMessages {
    readonly formatRules: string;
    formatRulesOf(header: string): string;
    readonly formatNoRules: string;
    readonly formatNewRule: string;
    readonly formatKind: string;
    formatKindName(kind: 'match' | 'largest' | 'smallest' | 'over' | 'under' | 'scale' | 'bar'): string;
    readonly formatCount: string;
    readonly formatMeaning: string;
    formatMeaningAt(place: 'smallest' | 'middle' | 'largest'): string;
    readonly formatNoTone: string;
    readonly formatNoMiddle: string;
    readonly formatName: string;
    readonly formatAdd: string;
    readonly formatDone: string;
    formatAct(act: 'earlier' | 'later' | 'delete', rule: string): string;
    formatSaid(act: 'added' | 'moved' | 'deleted', rule: string, position: number, count: number): string;
    formatRefused(why: 'value' | 'count' | 'many', max: number): string;
}

export interface FormatMessages {
    formatRange(from: string | null, to: string | null): string;
    formatRank(count: number, pick: 'largest' | 'smallest'): string;
    formatAverage(side: 'over' | 'under'): string;
    readonly formatScale: string;
    readonly formatBar: string;
    formatTone(tone: FormatTone): string;
    formatCell(tone: string | null, rule: string): string;
    formatPlace(percent: number): string;
    formatShare(percent: number): string;
}

export type FormatRule = {
    readonly col: string;
    readonly name?: string;
} & ({
    readonly kind: 'match';
    readonly filter: ColumnFilter;
    readonly color: FormatColor;
} | {
    readonly kind: 'rank';
    readonly count: number;
    readonly pick?: 'largest' | 'smallest';
    readonly color: FormatColor;
} | {
    readonly kind: 'average';
    readonly side: 'over' | 'under';
    readonly color: FormatColor;
} | {
    readonly kind: 'scale';
    readonly colors: readonly (FormatColor | 'none')[];
} | {
    readonly kind: 'bar';
    readonly color: FormatColor;
});

export type FormatRulesDialog = ((internal: never) => unknown) & {
    readonly [dialogBrand]: true;
};

export type FormatTone = 'danger' | 'warning' | 'success' | 'info' | 'neutral';

export interface FormulaError {
    readonly kind: 'empty' | 'syntax' | 'column' | 'function' | 'arguments' | 'cycle' | 'total' | 'single' | 'size';
    readonly from: number;
    readonly to: number;
    readonly text: string;
}

export interface Grid<R> {
    getRows(): DerivedRows;
    getSelection(): GridSelection | GridQuerySelection;
    setSelection(selection: GridSelectionInput): void;
    selectAll(): void;
    getSelectionSummary(): SelectionSummary | null;
    copy(options?: GridClipboard): Promise<boolean>;
    setColumns(columns: readonly ColumnDef<R>[]): void;
    setRowClass(rowClass: GridOptions<R>['rowClass']): void;
    setRowHeights(heights: RowHeights<R> | undefined): void;
    setPinnedRows(pinned: PinnedRows): void;
    setOpenDetails(ids: readonly Id[]): void;
    setPage(page: GridPage | null): void;
    getPage(): GridPageInfo | null;
    getOpenDetails(): readonly Id[];
    setSearch(search: GridSearch | null): boolean;
    findNext(step?: 1 | -1): boolean;
    getFound(): GridFound | null;
    setQuery(query: RowQuery<R>): void;
    editRow(id: Id, col?: string): boolean;
    openNote(id: Id, col: string): boolean;
    focusCell(row: number, col: number): void;
    scrollToRecord(id: Id): boolean;
    getColumnState(): ColumnState;
    getView(): GridView;
    setColumnState(state: ColumnState): void;
    pinColumn(id: string, pin: Pin | null): void;
    getPivotRefusal(): 'partial-data' | 'too-large' | null;
    getPivotSeries(): PivotSeries;
    getPivotFilter(row: number, col: number): FilterNode | null;
    destroy(): void;
}

export type GridBands = {
    readonly [bandsBrand]: true;
};

export type GridCalculated = ((internal: never) => unknown) & {
    readonly [calculatedBrand]: true;
};

export interface GridCalculatedOptions {
    readonly locked?: boolean;
}

export interface GridClipboard {
    readonly headers?: boolean;
    readonly cut?: boolean;
}

export interface GridDraft<R> {
    update(id: Id, patch: (record: R) => R): void;
}

export interface GridFocus {
    readonly row: number;
    readonly col: number;
    readonly data: Row | null;
}

export type GridFormatRules = ((internal: never) => unknown) & {
    readonly [formatsBrand]: true;
};

export interface GridFormatRulesOptions {
    readonly dialog?: FormatRulesDialog;
}

export interface GridFound {
    readonly at: number;
    readonly count: number;
}

export interface GridMessages {
    readonly selectColumn: string;
    readonly selectAll: string;
    readonly selectRow: string;
    toggleRow(collapsed: boolean): string;
    readonly total: string;
    readonly sheet: string;
    aggregate(fn: AggregateFn): string;
    groupRow(label: string, row: Extract<Row, {
        kind: 'group';
    }>): string;
    groupTotal?(group: string): string;
    readonly staleAggregates: string;
    readonly loading: string;
    loadError(message: string): string;
    readonly retry: string;
    readonly checking: string;
    notNumber(text: string): string;
    notDate(text: string): string;
    notDateTime(text: string): string;
    notDuration(text: string): string;
    notOption(text: string): string;
    writeFailed(error: unknown): string;
    readonly incomplete: string;
    editDiscarded(header: string): string;
    editRefused(header: string): string;
    changedElsewhere(header: string, value: string): string;
    cellChanged?(header: string, value: string): string;
    changedWhileChecking(header: string, value: string): string;
    rowEditing?(name: string, cells: number): string;
    rowInvalid?(cells: readonly {
        readonly header: string;
        readonly message: string;
    }[]): string;
    rowSaved?(cells: number): string;
    readonly rowCancelled?: string;
    readonly saveRow?: string;
    readonly cancelRow?: string;
    readonly noneSelected: string;
    rangeSelected(rows: number, cols: number): string;
    rangesSelected(ranges: number, cells: number): string;
    rowsSelected(rows: number): string;
    selectionSummary?(summary: SelectionSummary, show: (n: number) => string): string;
    allSelected(except: number): string;
    filled(cells: number, rejected?: readonly {
        readonly message: string;
    }[]): string;
    cleared(cells: number, rejected?: readonly {
        readonly message: string;
    }[]): string;
    fillMode(rows: number, cols: number, rtl?: boolean): string;
    fillTarget(count: number, down: boolean, rtl?: boolean): string;
    readonly fillCancelled: string;
    readonly pasteNeedsRange: string;
    pasted(written: number, rejected: readonly {
        readonly message: string;
    }[], cutRows: number, cutCols: number): string;
    readonly copyNeedsShape: string;
    copied(rows: number, cols: number): string;
    cut?(cells: number, rejected?: readonly {
        readonly message: string;
    }[]): string;
    history(kind: 'undo' | 'redo'): string;
    cannotSort(header: string): string;
    maxSort(max: number): string;
    readonly noServerFilter: string;
    cannotFilter(header: string): string;
    readonly whereRefused?: string;
    rowsFound?(rows: number): string;
    found?(found: GridFound | null, header: string, text: string): string;
    readonly cannotSearch?: string;
    readonly numberColumn?: string;
    readonly moveColumn?: string;
    moveRow?(name: string): string;
    readonly moveUp?: string;
    readonly moveDown?: string;
    readonly moveOut?: string;
    readonly moveIn?: string;
    rowsMoved?(rows: number, place: 'before' | 'after' | 'into', target: string): string;
    readonly moveSorted?: string;
    readonly moveGrouped?: string;
    readonly moveRefused?: string;
    readonly detailColumn?: string;
    editValue?(header: string): string;
    toggleDetail?(open: boolean, name: string): string;
    detailOf?(name: string): string;
    readonly openNote?: string;
    noteOn?(header: string): string;
    readonly editNote?: string;
    readonly deleteNote?: string;
    readonly saveNote?: string;
    readonly cancelNote?: string;
    sortPriority(header: string, priority: number): string;
    columnMenu(header: string): string;
    readonly sortAscending: string;
    readonly sortDescending: string;
    readonly unsort: string;
    readonly groupByColumn?: string;
    groupByUnit?(unit: BucketUnit): string;
    readonly ungroup?: string;
    rowsGrouped?(headers: readonly string[]): string;
    readonly pinLeft: string;
    readonly pinRight: string;
    readonly unpin: string;
    readonly moveLeft: string;
    readonly moveRight: string;
    readonly autosize: string;
    readonly resizeWithKeyboard: string;
    readonly hideColumn: string;
    readonly manageColumns: string;
    readonly columns: string;
    filterValues(header: string): string;
    findValues?(header: string): string;
    readonly findPlaceholder?: string;
    selectValues?(found: boolean): string;
    valuesFound?(count: number): string;
    readonly empty: string;
    filterOperator(header: string): string;
    operator(op: TextOp): string;
    compareNumber?(op: CompareOp): string;
    readonly numberRange?: string;
    readonly isBlank?: string;
    readonly isNotBlank?: string;
    relativeDates?(unit: BucketUnit, from: number, to: number): string;
    readonly filterCondition?: string;
    filter(header: string): string;
    readonly filterPlaceholder: string;
    minimum(header: string): string;
    maximum(header: string): string;
    from(header: string): string;
    to(header: string): string;
    readonly dateRange: string;
    readonly noDate: string;
    readonly hasDate: string;
    clearFilter(header: string): string;
    setFilter(count: number | null): string;
    setFilterName(header: string, summary: string): string;
    pivotWeek(day: string): string;
    pivotQuarter(quarter: number, year: string): string;
    pivotRange(first: string, last: string, range: WallRange): string;
    readonly pivotOutside: string;
    readonly pivotUnreadable: string;
    pivotRowHeader(headers: readonly string[]): string;
    readonly pivotCountUnique: string;
    pivotShare?(show: PivotShow): string;
    pivotTooLarge(maxCells: string): string;
    readonly pivotPartialData: string;
    pivotFailed(error: unknown): string;
    readonly pivotStale: string;
}

export type GridNotes<R> = ((internal: never) => unknown) & {
    readonly [notesBrand]: (record: R) => R;
};

export interface GridNotesOptions<R> {
    readonly read: (record: R, column: string) => CellNote | undefined;
    readonly write?: (record: R, column: string, note: CellNote | undefined) => R;
    readonly render?: (el: HTMLElement, note: CellNote) => void;
}

export interface GridOptions<R> {
    readonly source: GridSource<R>;
    readonly columns: readonly ColumnDef<R>[];
    readonly query?: RowQuery<R>;
    readonly rowHeight?: number;
    readonly headerWrap?: boolean;
    readonly rowHeights?: RowHeights<R>;
    readonly label?: string;
    readonly messages?: Partial<GridMessages & CalculatedMessages & BandMessages & PivotTopMessages & FormatMessages & FormatDialogMessages>;
    readonly icons?: IconMap;
    readonly treeColumn?: string;
    readonly headerFilters?: boolean;
    readonly rowClass?: (row: Row, record: R | undefined) => string | undefined;
    readonly search?: GridSearch;
    readonly columnState?: ColumnState;
    readonly view?: GridView;
    readonly onColumnStateChange?: (state: ColumnState) => void;
    readonly onFocusChange?: (focus: GridFocus) => void;
    readonly rowSelection?: boolean;
    readonly checkboxSelection?: boolean;
    readonly rowOrder?: RowOrder<R>;
    readonly pinnedRows?: PinnedRows;
    readonly stickyGroups?: boolean;
    readonly groupTotals?: GroupTotals;
    readonly rowNumbers?: boolean;
    readonly flashChanges?: boolean;
    readonly notes?: GridNotes<R>;
    readonly calculatedColumns?: GridCalculated;
    readonly formatRules?: GridFormatRules;
    readonly bands?: GridBands;
    readonly autoHeight?: boolean;
    readonly rowDetail?: RowDetailFactory<R>;
    readonly page?: GridPage;
    readonly onPageChange?: (page: GridPageInfo) => void;
    readonly openDetails?: readonly Id[];
    readonly onOpenDetailsChange?: (ids: readonly Id[]) => void;
    readonly cellSelection?: boolean;
    readonly selectAll?: 'received' | 'query';
    readonly rowEditing?: boolean;
    readonly selection?: GridSelectionInput;
    readonly onSelectionChange?: (selection: GridSelection | GridQuerySelection) => void;
    readonly onOpen?: (open: OpenInfo<R>) => void;
    readonly onMenu?: (menu: MenuInfo<R>) => void;
    readonly clipboard?: GridClipboard;
    readonly selectionSummary?: boolean;
    readonly onSelectionSummaryChange?: (summary: SelectionSummary | null) => void;
    readonly onPaste?: (result: PasteResult) => void;
    readonly editors?: Readonly<Record<string, EditorFactory<R>>>;
    readonly onRowsChange?: (rows: DerivedRows) => void;
    readonly onQueryChange?: (query: RowQuery<R>) => void;
    readonly zone?: string;
    readonly calendar?: TimeEditorOptions['calendar'];
    readonly locale?: string;
    readonly hourCycle?: NonNullable<DateTextOptions['hourCycle']>;
    readonly calendarSystem?: string;
    readonly timeEditorMessages?: Partial<TimeEditorMessages>;
    readonly dateGrid?: TimeEditorOptions['dateGrid'];
    readonly segmentedInput?: TimeEditorOptions['segmentedInput'];
    readonly weekStart?: number;
    readonly connection?: Connection<R>;
    readonly support?: QuerySupport;
    readonly pivot?: GridPivot;
    readonly pivotResize?: boolean;
    readonly loadComputed?: (request: ComputeRequest) => Promise<ComputeResult | null>;
    readonly pivotEngine?: GridPivotEngine;
}

export interface GridPage {
    readonly page: number;
    readonly size: number;
}

export interface GridPageInfo extends GridPage {
    readonly pages: number;
    readonly total: number;
}

export interface GridPivot {
    readonly rows: readonly GridPivotLevel[];
    readonly columns: readonly GridPivotLevel[];
    readonly values?: readonly GridPivotValue[];
    readonly calculated?: readonly CalculatedValue[];
}

export type GridPivotEngine = ((internal: never) => unknown) & {
    readonly [engineBrand]: true;
};

export interface GridPivotKeep extends Omit<PivotKeep, 'by'> {
    readonly by?: number;
}

export type GridPivotLevel = string | {
    readonly column: string;
    readonly keep?: GridPivotKeep;
} | {
    readonly column: string;
    readonly unit: BucketUnit;
    readonly weekStart?: number;
    readonly keep?: GridPivotKeep;
} | {
    readonly column: string;
    readonly ranges: readonly WallRange[];
    readonly keep?: GridPivotKeep;
};

export type GridPivotPart = {
    readonly [partBrand]: true;
};

export interface GridPivotValue {
    readonly column: string;
    readonly fn: AggregateFn | 'countUnique' | 'own';
    readonly show?: PivotShow;
}

export interface GridQuerySelection {
    readonly all: {
        readonly query: ServerQuery;
        readonly except: readonly Id[];
    };
    readonly anchor: Id | null;
    readonly ranges: readonly CellRange[];
    readonly ids?: undefined;
}

export interface GridSceneBox {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

export interface GridSceneOptions<R> extends SceneOptions {
    readonly rows?: {
        readonly from: number;
        readonly to: number;
    } | 'selected';
    readonly cells?: Readonly<Record<string, (row: Extract<Row, {
        kind: 'record';
    }>, record: R, box: GridSceneBox) => readonly SceneItem[] | undefined>>;
}

export interface GridSearch {
    readonly text: string;
    readonly filter?: boolean;
}

export interface GridSelection extends SelectionChange {
    readonly anchor: Id | null;
    readonly ranges: readonly CellRange[];
    readonly all?: undefined;
}

export type GridSelectionInput = readonly Id[] | GridSelection | GridQuerySelection;

export interface GridSource<R> extends RowSource<R> {
    subscribe(listener: () => void): () => void;
    transact?(write: (draft: GridDraft<R>) => void): unknown;
    undo?(): unknown;
    redo?(): unknown;
    selectable?(id: Id): boolean;
    editable?(id: Id): boolean;
}

export interface GridView {
    readonly version: 1;
    readonly state: ColumnState;
    readonly collapsedGroups?: readonly string[];
    readonly expandedGroups?: readonly string[];
    readonly collapsed?: readonly Id[];
    readonly expanded?: readonly Id[];
    readonly pivot?: GridPivot;
    readonly openDetails?: readonly Id[];
    readonly page?: GridPage;
}

export type GroupTotals = 'header' | 'footer' | 'both';

export interface LoadAllRowsOptions {
    readonly signal?: AbortSignal;
    readonly onProgress?: (progress: {
        readonly loaded: number;
        readonly total: number | undefined;
    }) => void;
    readonly max?: number;
    readonly pageSize?: number;
}

export declare const MOVE_COLUMN = "fs-move";

export declare const NUMBER_COLUMN = "fs-number";

export interface NumberEditing {
    write(value: number): string;
    read(text: string): Scalar | Error;
}

export interface PasteResult {
    readonly written: number;
    readonly errors: readonly CellError[];
}

export type Pin = 'start' | 'end';

export interface PinnedRows {
    readonly top?: readonly Id[] | undefined;
    readonly bottom?: readonly Id[] | undefined;
    readonly totals?: 'top' | 'bottom' | undefined;
}

export interface PivotPanel<R> {
    setPivot(pivot: GridPivot): void;
    setColumns(columns: readonly ColumnDef<R>[]): void;
    setColumnState(state: ColumnState): void;
    destroy(): void;
}

export interface PivotPanelMessages {
    readonly panel: string;
    zone(zone: PivotPanelZone): string;
    toolbar(zone: string): string;
    readonly moveUp: string;
    readonly moveDown: string;
    readonly settings: string;
    readonly remove: string;
    settingsOf(item: string): string;
    addTo(zone: string): string;
    moveTo(zone: string): string;
    readonly groupBy: string;
    unit(unit: BucketUnit): string;
    readonly summarizeBy: string;
    aggregate(fn: AggregateFn | 'countUnique'): string;
    readonly ownAggregate?: string;
    readonly showAs?: string;
    share?(show: PivotShow | 'value'): string;
    shownAs?(item: string, share: string): string;
    dateLevel(item: string, unit: string): string;
    rangesLevel(item: string): string;
    value(item: string, fn: string): string;
    from(item: string): string;
    to(item: string): string;
    relativeDates?: NonNullable<GridMessages['relativeDates']>;
    filterOperator?: GridMessages['filterOperator'];
    readonly dateRange?: string;
    added(item: string, zone: string, position: number, count: number): string;
    moved(item: string, zone: string, position: number, count: number): string;
    reordered(item: string, up: boolean, position: number, count: number): string;
    removed(item: string, zone: string): string;
    grouped(item: string, unit: string): string;
    summarized(item: string, fn: string): string;
}

export interface PivotPanelOptions<R> {
    readonly columns: readonly ColumnDef<R>[];
    readonly pivot: GridPivot;
    readonly onPivotChange?: (pivot: GridPivot) => void;
    readonly columnState?: ColumnState;
    readonly onColumnStateChange?: (state: ColumnState) => void;
    readonly locale?: string;
    readonly calendarSystem?: string;
    readonly moreValues?: boolean;
    readonly calculatedColumns?: GridOptions<R>['calculatedColumns'];
    readonly topMembers?: PivotTopSettings;
    readonly messages?: Partial<PivotPanelMessages & CalculatedMessages & PivotTopPanelMessages>;
    readonly icons?: IconMap;
}

export type PivotPanelZone = 'fields' | 'rows' | 'columns' | 'values';

export interface PivotPoint {
    readonly time: TimeValue;
    readonly values: readonly (number | null)[];
}

export interface PivotSeries {
    readonly records: readonly PivotPoint[];
    readonly time: Pick<TimeField<PivotPoint>, 'read'>;
    readonly series: readonly {
        readonly label: string;
        value(point: PivotPoint): number | null;
    }[];
}

export type PivotShow = 'percent-of-total' | 'percent-of-row' | 'percent-of-column' | 'running-total-down' | 'running-total-across';

export interface PivotTopMessages {
    readonly pivotOthers: string;
    pivotKept(header: string, count: number, pick: 'largest' | 'smallest', by: string): string;
    pivotTotal(counted: 'all' | 'none' | 'some'): string;
}

export interface PivotTopPanelMessages {
    readonly topMembers: string;
    readonly topCount: string;
    readonly topBy: string;
    readonly topOthers: string;
    topPick(pick: 'all' | 'largest' | 'smallest'): string;
    topRest(others: 'group' | 'hide' | 'drop'): string;
    topLevel(level: string, count: number, pick: 'largest' | 'smallest'): string;
    topSet(field: string, count: number | null, pick: 'largest' | 'smallest', by: string, others: 'group' | 'hide' | 'drop'): string;
}

export type PivotTopSettings = ((internal: never) => unknown) & {
    readonly [settingsBrand]: true;
};

export type PlainGrid<R> = Omit<Grid<R>, 'editRow' | 'copy' | 'getSelectionSummary' | 'setSearch' | 'findNext' | 'getFound' | 'setPage' | 'getPage' | 'setOpenDetails' | 'getOpenDetails' | 'getPivotRefusal' | 'getPivotSeries' | 'getPivotFilter'>;

export type PlainGridOptions<R> = Omit<GridOptions<R>, 'rowEditing' | 'rowNumbers' | 'flashChanges' | 'clipboard' | 'selectionSummary' | 'onSelectionSummaryChange' | 'rowDetail' | 'openDetails' | 'onOpenDetailsChange' | 'rowOrder' | 'stickyGroups' | 'groupTotals' | 'autoHeight' | 'page' | 'onPageChange' | 'cellSelection' | 'search' | 'connection' | 'selectAll' | 'loadComputed' | 'support' | 'pivot' | 'pivotResize' | 'pivotEngine' | 'view'>;

export interface ReadView {
    readonly state: ColumnState;
    readonly refused: readonly ViewRefusal[];
}

export interface RowDetailContext<R> {
    readonly id: Id;
    readonly record: R;
}

export type RowDetailFactory<R> = (el: HTMLElement, detail: RowDetailContext<R>) => {
    update?(detail: RowDetailContext<R>): void;
    unmount?(): void;
};

export type RowHeights<R> = 'auto' | ((record: R) => number | 'auto');

export declare class RowLimitError extends RangeError {
    readonly name = "RowLimitError";
    readonly max: number;
    readonly total: number | undefined;
    constructor(message: string, max: number, total: number | undefined);
}

export interface RowOrder<R> {
    readonly field: FieldOf<R, string> | RankField<R>;
    readonly parent?: FieldOf<R, Id | null> | RecordField<R, Id | null>;
    readonly canDrop?: (drop: DropQuery<R>) => boolean;
}

export declare const SELECT_COLUMN = "fs-select";

export interface SelectedLine<R> {
    readonly label: string;
    value(record: R): number | null;
}

export interface SelectedSeries<R> {
    readonly records: readonly R[];
    readonly time: Pick<TimeField<R>, 'read'>;
    readonly series: readonly SelectedLine<R>[];
}

export interface SelectionSummary {
    readonly cells: number;
    readonly numbers: number;
    readonly sum: number;
    readonly average: number | null;
    readonly min: number | null;
    readonly max: number | null;
}

export interface SheetCellContext<R> {
    readonly record: R;
    readonly column: string;
    readonly value: Scalar;
}

export interface SheetColumn {
    readonly id: string;
    readonly header?: string;
    readonly format?: NumberFormat;
    readonly formatCode?: string;
}

export type SheetFormat = 'csv' | 'xlsx';

export type SheetFormatRules = ((internal: never) => unknown) & {
    readonly [sheetFormatsBrand]: true;
};

export type SheetFormulas = {
    readonly [formulasBrand]: true;
};

export interface SheetOptions<R> {
    readonly format?: SheetFormat;
    readonly columns?: readonly SheetColumn[];
    readonly style?: (cell: SheetCellContext<R>) => CellStyle | undefined;
    readonly bands?: boolean;
    readonly rows?: 'selected' | AllRows<R>;
    readonly autoFilter?: boolean;
    readonly lists?: boolean;
    readonly currency?: Readonly<Record<string, string>>;
    readonly formulas?: SheetFormulas;
    readonly formatRules?: SheetFormatRules;
}

export interface TimeEditing {
    readonly zone: string;
    readonly calendar: TimeEditorOptions['calendar'];
    readonly messages: Partial<TimeEditorMessages>;
    readonly floating: boolean;
    readonly recordZone: string | undefined;
    readonly duration: DurationBasis | undefined;
    readonly dateGrid: TimeEditorOptions['dateGrid'];
    readonly segmentedInput: TimeEditorOptions['segmentedInput'];
    readonly locale: string | undefined;
    readonly hourCycle: TimeEditorOptions['hourCycle'];
    readonly calendarSystem: string | undefined;
    readonly weekStart: number | undefined;
}

export interface ViewMessages {
    viewFilter(column: string, filter: string | null): string;
    viewConditions(conditions: string | null): string;
    viewCondition(column: string, filter: string, not: boolean): string;
    viewJoined(kind: 'and' | 'or', conditions: readonly string[]): string;
    viewSorted(columns: readonly {
        readonly column: string;
        readonly dir: 'asc' | 'desc';
    }[]): string;
    viewGrouped(columns: readonly {
        readonly column: string;
        readonly unit?: BucketUnit;
    }[]): string;
    viewColumns(act: 'hidden' | 'shown', columns: readonly string[]): string;
    viewRule(act: 'added' | 'removed', column: string, rule: string): string;
    viewOther(what: 'rules' | 'layout' | 'calculated'): string;
    viewRefused(part: ViewPart | 'answer', why: ViewRefusalReason, column: string | null): string;
}

export interface ViewOptions<R> extends Pick<GridOptions<R>, 'calculatedColumns' | 'calendarSystem' | 'connection' | 'formatRules' | 'hourCycle' | 'locale' | 'pivot' | 'support' | 'timeEditorMessages' | 'zone'> {
    readonly columns: readonly ColumnDef<R>[];
    readonly messages?: Partial<GridMessages & FormatMessages & ViewMessages>;
    readonly parts?: readonly ViewPart[];
    readonly values?: Readonly<Record<string, readonly Scalar[]>>;
}

export type ViewPart = 'sort' | 'filters' | 'where' | 'group' | 'columns' | 'formatRules';

export interface ViewRefusal {
    readonly part: ViewPart | 'answer';
    readonly col?: string;
    readonly why: ViewRefusalReason;
    readonly text: string;
}

export type ViewRefusalReason = 'shape' | 'column' | 'cannot' | 'server' | 'value' | 'many';

export declare function calculatedColumns<R>(columns: readonly ColumnDef<R>[], state: Pick<ColumnState, 'calculated'> | undefined, options?: {
    readonly zone?: string;
    readonly locale?: string;
}): readonly ColumnDef<R>[];

export declare function createColumnPanel<R>(container: HTMLElement, options: ColumnPanelOptions<R>): ColumnPanel<R>;

export declare function createFilterPanel<R>(container: HTMLElement, options: FilterPanelOptions<R>): FilterPanel<R>;

export declare function createGrid<R>(container: HTMLElement, options: GridOptions<R>): Grid<R>;

export declare function createPivotPanel<R>(container: HTMLElement, options: PivotPanelOptions<R>): PivotPanel<R>;

export declare function createPlainGrid<R>(container: HTMLElement, options: PlainGridOptions<R>): PlainGrid<R>;

export declare function describeView<R>(options: ViewOptions<R>, before: ColumnState, after: ColumnState): readonly string[];

export declare const formatRulesDialog: FormatRulesDialog;

export declare const formulaText: (expression: Expression, columns: readonly Pick<ColumnDef<never>, "id" | "header">[]) => string;

export declare const gridBands: () => GridBands;

export declare const gridCalculated: ({ locked }?: GridCalculatedOptions) => GridCalculated;

export declare function gridFirstView<R>(options: Omit<GridOptions<R>, 'editors' | 'rowDetail'> & {
    readonly rowDetail?: unknown;
}, first?: boolean | FirstViewOptions): string;

export declare function gridFormatRules({ dialog }?: GridFormatRulesOptions): GridFormatRules;

export declare const gridNotes: <R>(options: GridNotesOptions<R>) => GridNotes<R>;

export declare const gridPivot: GridPivotEngine;

export declare const gridPivotFolds: GridPivotPart;

export declare const gridPivotTop: GridPivotPart;

export declare const gridPivotWith: (...parts: readonly GridPivotPart[]) => GridPivotEngine;

export declare function gridScene<R>(grid: PlainGrid<R>, options: GridSceneOptions<R>): Scene;

export declare function gridSheet<R>(grid: PlainGrid<R>, options?: SheetOptions<R>): Sheet;

export declare function loadAllRows<R>(grid: Grid<R>, options?: LoadAllRowsOptions): Promise<AllRows<R>>;

export declare const parseFormula: (text: string, columns: readonly Pick<ColumnDef<never>, "id" | "header">[], options?: {
    readonly for?: "column" | "pivot";
}) => {
    readonly expression: Expression;
} | {
    readonly error: FormulaError;
};

export declare const pivotTopSettings: PivotTopSettings;

export declare function queryOf<R>(defs: readonly ColumnDef<R>[], given: ColumnState, query: RowQuery<R>, zone?: string, dates?: Omit<RelativeDatesOptions, 'zone'>): RowQuery<R>;

export declare function readView<R>(options: ViewOptions<R>, state: ColumnState, answer: unknown): ReadView;

export declare function selectedSeries<R>(grid: Pick<Grid<R>, 'getRows' | 'getSelection' | 'getColumnState'>, options: {
    readonly source: RowSource<R>;
    readonly columns: readonly ColumnDef<R>[];
}, time: string): SelectedSeries<R>;

export declare const sheetFormatRules: SheetFormatRules;

export declare const sheetFormulas: () => SheetFormulas;

export declare function viewSchema<R>(options: ViewOptions<R>, state?: ColumnState): Schema;
```
