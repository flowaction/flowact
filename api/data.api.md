# @flowact/data API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export interface Aggregate<R> {
    readonly key: string;
    readonly fn: AggregateFn;
    readonly value: (record: R) => number | null;
}

export type AggregateFn = 'sum' | 'avg' | 'min' | 'max' | 'count';

export type Aggregates = Readonly<Record<string, number | null>>;

export interface Bucket extends WallRange {
    readonly count: number;
    readonly aggregates: Aggregates;
}

export type BucketAggregate<R> = Aggregate<R> | {
    readonly key: string;
    readonly fn: 'countUnique';
    readonly value: (record: R) => Scalar;
} | {
    readonly key: string;
    readonly fn: (records: readonly R[]) => number | null;
};

export type BucketBy = (BucketOptions & {
    readonly unit: BucketUnit;
    readonly range: WallRange;
}) | {
    readonly ranges: readonly WallRange[];
};

export interface BucketOptions {
    readonly weekStart?: number;
    readonly calendarSystem?: string;
}

export interface BucketQuery<R> {
    readonly time: (record: R) => WallTime | null | undefined;
    readonly by: BucketBy;
    readonly aggregates?: readonly BucketAggregate<R>[];
}

export interface BucketRequest {
    readonly kind: 'bucket';
    readonly time: string;
    readonly by: BucketBy;
    readonly zone: string;
    readonly query?: ServerQuery;
    readonly aggregates: readonly FieldAggregate[];
    readonly signal: AbortSignal;
}

export interface BucketResult {
    readonly kind: 'bucket';
    readonly buckets: readonly Bucket[];
}

export type BucketUnit = 'day' | 'week' | 'month' | 'quarter' | 'year';

export interface CalculatedField {
    readonly id: string;
    readonly expression: Expression;
}

export interface CalculatedSupport {
    readonly functions: readonly ExpressionFunction[];
    readonly filter: readonly FilterSupport[];
    readonly group?: readonly ('value' | BucketUnit)[];
}

export interface Change<R> {
    readonly id: Id;
    readonly before?: R;
    readonly after?: R;
    readonly index?: number;
    readonly from?: number;
}

export interface ChangeRecorder {
    readonly since: Instant;
    readonly changes: readonly FieldChange[];
    subscribe(listener: (added: readonly FieldChange[]) => void): () => void;
    dispose(): void;
}

export interface ChangeRecorderOptions<R> {
    readonly fields: Readonly<Record<string, (record: R) => unknown>>;
    readonly now?: () => Instant;
}

export interface ChangeRequest {
    readonly ids?: readonly Id[];
    readonly fields?: readonly string[];
    readonly from?: Instant;
    readonly to?: Instant;
    readonly signal: AbortSignal;
}

export type ColumnFilter = {
    readonly kind: 'text';
    readonly op: 'contains' | 'equals' | 'startsWith' | 'endsWith' | 'notContains' | 'notEquals';
    readonly value: string;
} | {
    readonly kind: 'number';
    readonly min?: number;
    readonly max?: number;
} | {
    readonly kind: 'compare';
    readonly op: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan';
    readonly value: number;
} | {
    readonly kind: 'date';
    readonly from?: string;
    readonly to?: string;
} | RelativeFilter | {
    readonly kind: 'set';
    readonly values: readonly Scalar[];
} | {
    readonly kind: 'blank';
    readonly blank: boolean;
};

export type ComputeRequest = BucketRequest | PivotRequest;

export type ComputeResult = BucketResult | PivotResult;

export interface ConnectOptions<R> {
    readonly getId: (record: R) => Id;
    readonly owns?: (record: R) => boolean;
    readonly hold?: boolean;
    readonly onReject?: (error: unknown, reverted: readonly Transaction<R>[]) => void;
}

export interface Connection<R> {
    readonly ready: Promise<void>;
    readonly complete: boolean;
    readonly aggregates: ServerAggregates | undefined;
    readonly aggregatesStale: boolean;
    subscribe(listener: () => void): () => void;
    readonly pending: number;
    idle(): Promise<void>;
    flush(): Promise<void>;
    discard(): void;
    dispose(): void;
    refresh(): void;
    rows?(query: ServerQuery, branch?: RowBranch): RowWindow;
    loadRows?(request: RowRequest): Promise<RowPage<R>>;
    readonly getId?: (record: R) => Id;
    period?(range: WallRange, zone: string, overlaps: (record: R, range: WallRange) => boolean): Promise<void>;
}

export type DataProvider<R> = FullProvider<R> | RangeProvider<R>;

export interface DerivedRows {
    readonly rows: readonly Row[];
    readonly count: number;
    readonly totals: Aggregates;
    indexOf(id: Id): number;
}

export interface Draft<R> {
    get(id: Id): R | undefined;
    add(record: R, index?: number): Id;
    update(id: Id, patch: Partial<R> | ((record: R) => R)): void;
    remove(id: Id): void;
}

export type Expression = {
    readonly kind: 'value';
    readonly value: Scalar;
} | {
    readonly kind: 'column';
    readonly id: string;
} | {
    readonly kind: 'call';
    readonly fn: ExpressionFunction;
    readonly args: readonly Expression[];
} | {
    readonly kind: 'total';
    readonly fn: AggregateFn | 'countUnique';
    readonly of: Expression;
};

export type ExpressionFunction = 'add' | 'subtract' | 'multiply' | 'divide' | 'negate' | 'join' | 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'atLeast' | 'atMost' | 'if' | 'and' | 'or' | 'not' | 'round' | 'abs' | 'min' | 'max' | 'ifEmpty' | 'isEmpty' | 'days' | 'addDays';

export interface FieldAggregate {
    readonly key: string;
    readonly field: string;
    readonly fn: AggregateFn | 'countUnique';
}

export interface FieldChange {
    readonly id: Id;
    readonly field: string;
    readonly at: Instant;
    readonly before?: unknown;
    readonly after: unknown;
}

export type FieldOf<R, V> = {
    [K in keyof R]-?: R[K] extends V | undefined ? K : never;
}[keyof R];

export interface FilterCondition {
    readonly kind: 'condition';
    readonly key: string;
    readonly filter: ColumnFilter;
    readonly not?: boolean;
}

export interface FilterGroup {
    readonly kind: 'and' | 'or';
    readonly nodes: readonly FilterNode[];
}

export type FilterNode = FilterCondition | FilterGroup;

export type FilterSupport = Extract<ColumnFilter, {
    kind: 'text';
}>['op'] | Exclude<ColumnFilter['kind'], 'text' | 'relative'>;

export interface FullProvider<R> extends Saving<R> {
    load(): Promise<readonly R[] | LoadResult<R>>;
    loadRows?: never;
    loadPeriod?: never;
    loadChanges?(request: ChangeRequest): Promise<readonly FieldChange[]>;
    loadComputed?(request: ComputeRequest): Promise<ComputeResult | null>;
}

export interface GroupItem extends BucketOptions {
    readonly col: string;
    readonly unit?: BucketUnit;
}

export interface GroupLevel<R> {
    readonly value: (record: R) => Scalar;
    readonly order?: readonly Scalar[];
    readonly label?: (value: Scalar) => string;
    readonly compare?: (a: Scalar, b: Scalar) => number;
}

export interface GroupSupport {
    readonly keys: Readonly<Record<string, readonly ('value' | BucketUnit)[]>>;
    readonly depth: number;
}

export interface HistoryKeyEvent {
    readonly key: string;
    readonly ctrlKey: boolean;
    readonly metaKey: boolean;
    readonly altKey: boolean;
    readonly shiftKey: boolean;
}

export type Id = string | number;

export interface LoadResult<R> {
    readonly records: readonly R[];
    readonly aggregates?: ServerAggregates;
}

export type Origin = 'user' | 'undo' | 'redo' | 'load';

export declare class OwnerChangeError extends Error {
    readonly code = "owner-change";
    readonly id: Id;
    constructor(id: Id);
}

export interface PeriodRequest {
    readonly period: WallRange;
    readonly zone: string;
    readonly signal: AbortSignal;
}

export interface PivotCell {
    readonly count: number;
    readonly aggregates: Aggregates;
}

export type PivotFieldLevel = {
    readonly kind: 'value';
    readonly field: string;
    readonly order?: readonly Scalar[];
    readonly keep?: PivotKeep;
} | {
    readonly kind: 'date';
    readonly field: string;
    readonly by: BucketBy | (BucketOptions & {
        readonly unit: BucketUnit;
    });
    readonly keep?: PivotKeep;
};

export interface PivotKeep {
    readonly count: number;
    readonly by?: string;
    readonly pick?: 'largest' | 'smallest';
    readonly others?: 'group' | 'hide' | 'drop';
}

export type PivotLevel<R> = ({
    readonly kind: 'value';
} & Omit<GroupLevel<R>, 'label'>) | {
    readonly kind: 'date';
    readonly time: (record: R) => WallTime | null | undefined;
    readonly by: BucketBy | (BucketOptions & {
        readonly unit: BucketUnit;
    });
};

export type PivotMember = {
    readonly kind: 'value';
    readonly value: Scalar;
} | ({
    readonly kind: 'bucket';
} & WallRange) | {
    readonly kind: 'outside' | 'empty' | 'unreadable' | 'others';
};

export interface PivotQuery<R> {
    readonly rows: readonly PivotLevel<R>[];
    readonly columns: readonly PivotLevel<R>[];
    readonly values?: readonly BucketAggregate<R>[];
    readonly maxCells?: number;
}

export interface PivotRequest {
    readonly kind: 'pivot';
    readonly rows: readonly PivotFieldLevel[];
    readonly columns: readonly PivotFieldLevel[];
    readonly zone: string;
    readonly query?: ServerQuery;
    readonly aggregates: readonly FieldAggregate[];
    readonly formulas?: readonly {
        readonly key: string;
        readonly expression: Expression;
    }[];
    readonly collapsedColumns?: readonly (readonly (Scalar | readonly [
        string
    ])[])[];
    readonly signal: AbortSignal;
}

export interface PivotResult {
    readonly kind: 'pivot';
    readonly rows: readonly (readonly PivotMember[])[];
    readonly columns: readonly (readonly PivotMember[])[];
    readonly cells: readonly (readonly PivotCell[])[];
}

export declare class PivotSizeError extends RangeError {
    readonly code = "pivot-size";
    readonly maxCells: number;
    constructor(maxCells: number);
}

export interface PivotSupport {
    readonly keep?: boolean;
    readonly collapsedColumns?: boolean;
}

export type PivotTopLevel<R> = PivotLevel<R> & {
    readonly keep?: PivotKeep;
};

export interface PivotTopQuery<R> extends PivotQuery<R> {
    readonly rows: readonly PivotTopLevel<R>[];
    readonly columns: readonly PivotTopLevel<R>[];
}

export interface QuerySupport {
    readonly sort: readonly string[];
    readonly maxSort: number;
    readonly filter: Readonly<Record<string, readonly FilterSupport[]>>;
    readonly where?: WhereSupport;
    readonly search?: boolean;
    readonly group?: GroupSupport;
    readonly tree?: boolean;
    readonly calculated?: CalculatedSupport;
    readonly pivot?: PivotSupport;
}

export interface RangeProvider<R> extends Saving<R> {
    load?: never;
    loadRows?(request: RowRequest): Promise<RowPage<R>>;
    loadPeriod?(request: PeriodRequest): Promise<readonly R[]>;
    readonly support?: QuerySupport;
    loadChanges?(request: ChangeRequest): Promise<readonly FieldChange[]>;
    loadComputed?(request: ComputeRequest): Promise<ComputeResult | null>;
}

export interface RecordField<R, V> {
    read(record: R): V | undefined;
    write(record: R, value: V): R;
}

export declare class ReentrantTransactError extends Error {
    readonly code = "reentrant";
    constructor(call: 'transact' | 'undo' | 'redo');
}

export interface Relation {
    readonly source: Id;
    readonly kind?: string;
}

export type RelationField<R> = RecordField<R, readonly Relation[]>;

export interface RelativeDatesOptions extends BucketOptions {
    readonly zone: string;
    readonly now?: Instant;
}

export interface RelativeFilter {
    readonly kind: 'relative';
    readonly unit: BucketUnit;
    readonly from: number;
    readonly to: number;
}

export type Row = {
    readonly kind: 'group';
    readonly key: string;
    readonly depth: number;
    readonly value: Scalar;
    readonly count: number;
    readonly collapsed: boolean;
    readonly aggregates: Aggregates;
    readonly footer?: true;
} | {
    readonly kind: 'record';
    readonly id: Id;
    readonly group: string | null;
    readonly level: number;
    readonly hasChildren: boolean;
    readonly expanded: boolean;
    readonly context: boolean;
};

export interface RowBranch {
    readonly parent: readonly Scalar[];
    readonly count?: number;
}

export interface RowGroup {
    readonly value: Scalar;
    readonly count: number;
    readonly rows?: number;
    readonly aggregates?: Aggregates;
}

export interface RowPage<R> {
    readonly records: readonly R[];
    readonly groups?: readonly RowGroup[];
    readonly children?: readonly number[];
    readonly end: boolean;
    readonly cursor?: unknown;
    readonly total?: number;
    readonly totals?: Aggregates;
}

export interface RowQuery<R> {
    readonly filter?: (record: R) => boolean;
    readonly sort?: readonly SortKey<R>[];
    readonly groupBy?: readonly GroupLevel<R>[];
    readonly parent?: (record: R) => Id | null | undefined;
    readonly collapsedGroups?: ReadonlySet<string>;
    readonly collapsed?: ReadonlySet<Id>;
    readonly expandedGroups?: ReadonlySet<string>;
    readonly expanded?: ReadonlySet<Id>;
    readonly aggregates?: readonly BucketAggregate<R>[];
}

export interface RowRequest {
    readonly query: ServerQuery;
    readonly parent?: readonly Scalar[];
    readonly start: number;
    readonly count: number;
    readonly cursor?: unknown;
    readonly signal: AbortSignal;
}

export interface RowSource<R> {
    ids(): readonly Id[];
    get(id: Id): R | undefined;
}

export interface RowWindow {
    readonly length: number;
    readonly counted: boolean;
    readonly end: boolean;
    readonly totals: Aggregates | undefined;
    readonly totalsStale: boolean;
    id(index: number): Id | undefined;
    group(index: number): RowGroup | undefined;
    children(index: number): number;
    indexOf(key: Id): number;
    error(index: number): unknown;
    show(start: number, end: number): void;
    retry(): void;
    insert(index: number, id: Id): void;
    subscribe(listener: () => void): () => void;
    dispose(): void;
}

export interface SaveRefusal {
    readonly id: Id;
    readonly error: unknown;
}

export interface SaveResult<R> {
    readonly records?: readonly R[];
    readonly removed?: readonly Id[];
    readonly aggregates?: ServerAggregates;
    readonly refused?: readonly SaveRefusal[];
}

export interface Saving<R> {
    save(changes: readonly Change<R>[]): Promise<SaveResult<R>>;
    subscribe?(push: (result: SaveResult<R>) => void): () => void;
}

export type Scalar = string | number | boolean | null;

export interface ServerAggregates {
    readonly totals?: Aggregates;
    readonly groups?: Readonly<Record<string, Aggregates>>;
}

export interface ServerQuery {
    readonly sort: readonly SortItem[];
    readonly filters: Readonly<Record<string, ColumnFilter>>;
    readonly zone: string;
    readonly where?: FilterNode;
    readonly search?: string;
    readonly group?: readonly GroupItem[];
    readonly tree?: true;
    readonly calculated?: readonly CalculatedField[];
}

export interface SortItem {
    readonly col: string;
    readonly dir: 'asc' | 'desc';
}

export interface SortKey<R> {
    readonly value: (record: R) => Scalar;
    readonly dir: 'asc' | 'desc';
    readonly compare?: (a: Scalar, b: Scalar) => number;
}

export interface Store<R> {
    get(id: Id): R | undefined;
    has(id: Id): boolean;
    ids(): readonly Id[];
    readonly size: number;
    readonly version: number;
    transact(write: (draft: Draft<R>) => void, options?: TransactOptions): Transaction<R> | null;
    subscribe(listener: (tx: Transaction<R>) => void): () => void;
    beforeCommit(hook: (draft: Draft<R>, changes: readonly Change<R>[], origin: 'user' | 'load') => void): () => void;
    undo(): Transaction<R> | null;
    redo(): Transaction<R> | null;
    forget(tx: Transaction<R>, ids?: Iterable<Id>): void;
    readonly canUndo: boolean;
    readonly canRedo: boolean;
}

export interface StoreOptions<R> {
    readonly getId: (record: R) => Id;
    readonly records?: Iterable<R>;
    readonly historyLimit?: number;
    readonly onListenerError?: (error: unknown, tx: Transaction<R>) => void;
}

export interface TransactOptions {
    readonly origin?: 'user' | 'load';
    readonly meta?: unknown;
}

export interface Transaction<R> {
    readonly changes: readonly Change<R>[];
    readonly origin: Origin;
    readonly meta?: unknown;
}

export interface WhereRefusal {
    readonly kind: 'where' | 'key' | 'filter' | 'not' | 'group' | 'depth';
    readonly key?: string;
}

export interface WhereSupport {
    readonly groups: readonly ('and' | 'or')[];
    readonly depth: number;
    readonly not?: boolean;
}

export declare function bucketEnd(unit: BucketUnit, t: WallTime, options?: BucketOptions): WallTime;

export declare function bucketStart(unit: BucketUnit, t: WallTime, options?: BucketOptions): WallTime;

export declare function connect<R>(store: Store<R>, provider: DataProvider<R>, options: ConnectOptions<R>): Connection<R>;

export declare function createStore<R>(options: StoreOptions<R>): Store<R>;

export declare function deriveBuckets<R>(records: Iterable<R>, query: BucketQuery<R>): BucketResult;

export declare function derivePivot<R>(records: Iterable<R>, query: PivotQuery<R>): PivotResult;

export declare function deriveRows<R>(source: RowSource<R>, query?: RowQuery<R>): DerivedRows;

export declare function deriveTopPivot<R>(records: Iterable<R>, query: PivotTopQuery<R>): PivotResult;

export declare function historyKey(e: HistoryKeyEvent): 'undo' | 'redo' | null;

export declare function pivotFixedCells<R>(query: PivotQuery<R>): number;

export declare function recordChanges<R>(store: Store<R>, options: ChangeRecorderOptions<R>): ChangeRecorder;

export declare function refuseWhere(where: FilterNode, support: QuerySupport | undefined): WhereRefusal | null;

export declare function relativeDates({ unit, from, to }: RelativeFilter, { zone, now, weekStart, calendarSystem }: RelativeDatesOptions): Extract<ColumnFilter, {
    kind: 'date';
}>;

export declare function sameValue(a: unknown, b: unknown): boolean;
```
