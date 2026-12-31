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

export interface DropZone {
    readonly root: HTMLElement;
    over(item: DragItem, x: number, y: number): void;
    leave(): void;
    drop(item: DragItem, x: number, y: number): void;
}

export interface EdgeScroll {
    readonly move: (x: number, y: number) => void;
    readonly stop: () => void;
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

export declare const LONG_PRESS_MS = 500;

export declare const LONG_PRESS_TOLERANCE_PX = 15;

export interface MenuInfo<R> extends OpenInfo<R> {
    readonly x: number;
    readonly y: number;
}

export declare const ORDER_KEYS: RankOrder;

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

export interface Tooltip {
    sync(): void;
    destroy(): void;
}

export interface TooltipAnchor {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

export type TooltipFactory<C> = (box: HTMLElement, ctx: C) => TooltipView<C>;

export interface TooltipHost<C> {
    readonly scroller: HTMLElement;
    readonly rtl: boolean;
    at(node: Element): TooltipTarget | null;
    shown(key: string): HTMLElement | null;
    context(el: HTMLElement, key: string): C | null;
    busy(): boolean;
    draw: TooltipFactory<C>;
}

export interface TooltipTarget {
    readonly el: HTMLElement;
    readonly key: string;
}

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

export declare const activeIn: (node: Node) => Element | null;

export declare function adoptStyle(el: Element, css: string): void;

export declare function announce(region: Element, text: string): void;

export declare function createTooltip<C>(root: HTMLElement, host: TooltipHost<C>): Tooltip;

export declare function createVirtualList<T>(container: HTMLElement, options: VirtualListOptions<T>): VirtualList;

export declare function dragSource(el: HTMLElement, item: DragItem | (() => DragItem | null)): () => void;

export declare function dropFirstView(host: Element): void;

export declare function dropZone(zone: DropZone): () => void;

export declare function edgeScroll(el: HTMLElement, onScroll: () => void, inset?: () => number): EdgeScroll;

export declare function evenKeys(n: number): string[];

export declare function firstViewHtml(table: FirstViewTable, first?: boolean | FirstViewOptions): string;

export declare function firstViewRows(first?: boolean | FirstViewOptions): number;

export declare function holdPan(el: HTMLElement, pointer: number, dragging: () => boolean, also?: EventTarget | null): void;

export declare function isOrderKey(key: unknown): key is string;

export declare function keyBetween(a: string | null, b: string | null): string;

export declare function keysBetween(a: string | null, b: string | null, n: number): string[];

export declare function onThemeChange(el: Element, fn: () => void): () => void;

export declare function paintedColor(el: Element): ((color: string, over: string) => string) | null;

export declare function placeInOrder(els: Iterable<Element>, stays?: (el: Element) => boolean): void;

export declare function placeTooltip(anchor: TooltipAnchor, w: number, h: number, width: number, height: number, rtl: boolean): {
    x: number;
    y: number;
};

export declare function printPages(pages: readonly Scene[]): Promise<void>;

export declare function ranksBetween(order: RankOrder, left: string | null | undefined, right: string | null | undefined, n: number): string[] | null;

export declare function readDensity(el: Element): number;

export declare function reportFault(error: unknown, view: Window | null | undefined): void;

export declare const rootOf: (node: Node) => Document | ShadowRoot;

export declare function sceneColor(el: Element): (value: string) => string;

export declare function screenTextWidth(el: Element): ((s: string, size: number, weight: number) => number) | null;

export declare function toPng(scene: Scene, options?: PngOptions): Promise<Blob>;

export declare function toSvgElement(scene: Scene, options?: SvgOptions): SVGSVGElement;

export declare function watchMenu<R>(root: HTMLElement, hit: (target: Element) => Omit<OpenInfo<R>, 'event'> | null, onMenu: (menu: MenuInfo<R>) => void): () => void;
```
