# @flowact/dom API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export interface DragItem {
    readonly data: unknown;
    readonly duration?: number;
    readonly label?: string;
    readonly onDrop?: () => void;
}

export interface DropIn {
    readonly data: unknown;
    readonly to: DropPlace;
    readonly allDay: boolean;
}

export interface DropPlace {
    readonly start?: number;
    readonly end?: number;
    readonly lane?: Scalar | null;
    readonly column?: Scalar;
    readonly parent?: Id | null;
}

export interface DropQuery<R> {
    readonly record: R;
    readonly to: DropPlace;
}

export type FirstViewCell = string | readonly string[];

export interface FirstViewColumn {
    readonly header: string;
    readonly width?: number;
    readonly align?: 'start' | 'center' | 'end' | undefined;
    readonly sort?: 'asc' | 'desc' | undefined;
}

export interface FirstViewOptions {
    readonly rows?: number;
    readonly nonce?: string;
}

export interface FirstViewRow {
    readonly cells: readonly FirstViewCell[];
    readonly group?: boolean;
    readonly indent?: number;
    readonly at?: number;
    readonly span?: number;
    readonly covers?: readonly number[];
}

export interface FirstViewTable {
    readonly label?: string | undefined;
    readonly title?: string;
    readonly columns: readonly FirstViewColumn[];
    readonly bands?: readonly (readonly {
        readonly from: number;
        readonly to: number;
        readonly label: string;
    }[])[];
    readonly filters?: boolean;
    readonly rows: readonly FirstViewRow[];
    readonly more?: number;
    readonly foot?: readonly FirstViewRow[];
    readonly rowHeight?: number | undefined;
    readonly itemHeight?: number;
}

export interface MenuInfo<R> extends OpenInfo<R> {
    readonly x: number;
    readonly y: number;
}

export interface OpenInfo<R> {
    readonly id: Id;
    readonly record: R;
    readonly part: OpenPart;
    readonly start?: number;
    readonly event: Event;
}

export type OpenPart = 'item' | 'row' | 'undated' | 'more' | 'card' | 'node';

export interface PngOptions {
    readonly scale?: number;
}

export interface RankField<R> extends RecordField<R, string> {
    readonly order?: RankOrder;
}

export interface RankOrder {
    valid(rank: string): boolean;
    compare(a: string, b: string): number;
    between(a: string | null, b: string | null, n: number): string[];
    even(n: number): string[];
}

export type ReadOnly<R> = boolean | ((record: R) => boolean);

export type RowFactory<T> = (el: HTMLElement) => RowView<T>;

export interface RowView<T> {
    update(item: T, index: number): void;
    destroy(): void;
}

export interface SelectionChange {
    readonly ids: readonly Id[];
}

export declare const THEME_CHANGE = "fs-themechange";

export type TooltipFactory<C> = (box: HTMLElement, ctx: C) => TooltipView<C>;

export interface TooltipView<C> {
    update(ctx: C): void;
    destroy(): void;
}

export interface VirtualList {
    readonly element: HTMLElement;
    readonly mounted: {
        readonly start: number;
        readonly end: number;
    };
    setCount(count: number): void;
    refresh(): void;
    setPin(index: number | null): void;
    scrollToIndex(index: number): void;
    destroy(): void;
}

export interface VirtualListOptions<T> {
    readonly count: number;
    readonly rowHeight: number | ((index: number) => number);
    readonly item: (index: number) => T;
    readonly row: RowFactory<T>;
    readonly overscanPx?: number;
    readonly rowClass?: string;
    readonly pin?: number;
}

export declare function createVirtualList<T>(container: HTMLElement, options: VirtualListOptions<T>): VirtualList;

export declare function dragSource(el: HTMLElement, item: DragItem | (() => DragItem | null)): () => void;

export declare function evenKeys(n: number): string[];

export declare function isOrderKey(key: unknown): key is string;

export declare function keyBetween(a: string | null, b: string | null): string;

export declare function keysBetween(a: string | null, b: string | null, n: number): string[];

export declare function onThemeChange(el: Element, fn: () => void): () => void;

export declare function printPages(pages: readonly Scene[]): Promise<void>;

export declare function readDensity(el: Element): number;

export declare function toPng(scene: Scene, options?: PngOptions): Promise<Blob>;

export declare function toSvgElement(scene: Scene, options?: SvgOptions): SVGSVGElement;
```
