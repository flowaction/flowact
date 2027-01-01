# flowact/dom

A framework-free DOM virtual list and scene PNG and print helpers (see the PNG and print section below). Only rows inside the scroll window (and overscan) stay in the DOM, and row elements are reused when the window moves. Each row element gets one `RowView` made by the factory, and every view it makes is `destroy`ed exactly once. So a wrapper can mount a framework component inside a row and rely on unmount. Window math lives in `flowact/virtual`. When the rows run past the length a browser lays out (`MAX_EXTENT_PX`), the canvas stops there and the window slides inside it (`ScrollCap`). A small scroll step moves the rows by its own distance, and a drag of the scrollbar lands where it points. Every draw puts the row elements back in the page in the order they are on screen, top to bottom with the pinned row at its own place, so a screen reader meets even a reused element in the order it is drawn (WCAG 1.3.2). The fewest elements move (one scroll step moves the one row it recycled), and the element holding focus never does, because moving it would take its focus away; the others fall in place around it.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/dom`.

The list is used by the Scheduler agenda and resource timeline and by the React and Vue `VirtualList` wrappers. Kanban uses only the card factory shape (`RowFactory`, `RowView`). Grid and Gantt need two axes and sticky headers, so they have their own renderer on top of `flowact/virtual` instead of this list.

## API

```ts
const list = createVirtualList(container, {
  count: 10_000,
  rowHeight: 32,                     // row height (px), or (index) => px for rows of their own heights
  item: (index) => records[index],
  row: (el) => ({                    // RowFactory. el is already in the DOM
    update(item, index) { el.textContent = item.title; }, // on first draw, and on every reuse and refresh
    destroy() {},
  }),
  overscanPx: 400,                   // default ROW_OVERSCAN_PX (400)
  rowClass: 'my-row',                // class added to each row element
  pin: 42,                           // row index kept in the DOM even outside the scroll window
});
list.element;          // scroll element. the caller sets its size
list.mounted;          // { start, end }: index range of the scroll window. a pinned row stays in the DOM even outside it
list.setCount(n);      // changes the row count and calls update again for each mounted row
list.refresh();        // calls update again for each mounted row after the data behind item changes
list.setPin(i);        // changes the pinned row. null, negative, or >= count means no pin
list.scrollToIndex(i);
list.destroy();
```

`pin` keeps the row that holds focus or the Tab stop in the DOM as the same element, even outside the scroll window. That element is not reused for another index, so focus and row identity (for example `data-key`) survive scrolling. The Scheduler agenda uses it for the Tab stop row.

| export | Kind |
|---|---|
| `createVirtualList(container, options)` | Creates a list. Returns a `VirtualList` |
| `VirtualListOptions<T>` | The options above |
| `VirtualList` | `element`, `mounted`, `setCount`, `refresh`, `setPin`, `scrollToIndex`, `destroy` |
| `RowFactory<T>` | `(el: HTMLElement) => RowView<T>` |
| `RowView<T>` | `update(item, index)`, `destroy()`. Kanban `card`, Scheduler `eventContent`, and Grid `mount` follow the same shape |
| `readDensity(el)` | Returns `el`'s computed `--fs-density` as a number. 1 when there is no value or the value is 0 or less. When no row, slot, or card height option is given, a component uses `default height x density` |
| `onThemeChange(el, fn)`, `THEME_CHANGE` | Calls `fn` when `el` or one of its ancestors dispatches the `fs-themechange` event. Returns a function that stops it. `applyPreset` of `flowact/theme` dispatches this event on the root. |
| `keyBetween(a, b)`, `keysBetween(a, b, n)`, `evenKeys(n)`, `isOrderKey(key)` | Order keys, the text a Kanban card and a Grid row keep their place by. `flowact/kanban` exports the same functions |

## What a view reports about selecting and opening

Every view reports the picked records and the record to open in the same shape. An app can keep one selection across several views and open its own detail screen from any of them. Only the types are here. The option names and the rules are in each view's README (for example [Gantt](https://github.com/flowaction/flowact/blob/main/packages/gantt/README.md#selecting-and-opening)).

```ts
interface SelectionChange { ids: readonly Id[] }                // what onSelectionChange is given
interface OpenInfo<R> { id: Id; record: R; part: OpenPart; start?: number; event: Event } // what onOpen is given
type OpenPart = 'item' | 'row' | 'undated' | 'more' | 'card' | 'node';
```

- `SelectionChange.ids` is every picked record. It is the whole list after the change, not a part of it, so the app can hold it as it is and hand it to another view.
- `OpenPart` is the place the gesture hit. `item` is a box on a time axis (a Gantt bar or segment, a Scheduler event, a Timeline view item), `row` a table row, `undated` an entry in a list of records with no dates, `more` a `+2 more` entry, `card` a Kanban card and `node` a Graph box. A minor version can add a value, so a `switch` on it needs a `default` branch.
- `OpenInfo.start` is the starting minute of the box that was hit, in a view that draws one record as several boxes (a repeating Scheduler event). A view with one box per record leaves it out.
- `OpenInfo.event` is the gesture's `dblclick` or `keydown`. Calling `preventDefault()` on it inside the handler stops what the view itself does with that gesture. Without `onOpen` nothing changes.

### A menu the app draws

```ts
interface MenuInfo<R> extends OpenInfo<R> { x: number; y: number } // what onMenu is given
```

- `onMenu` is asked by a right click, by a long press lifted in place, and by Shift+F10 or the menu key on the focused record. It gets the same `id`, `record`, `part`, and `start` as `onOpen`.
- `x` and `y` are client pixels, ready for `position: fixed`: under the pointer, or for a key at the lower inline start corner of the focused record.
- `event` is a `contextmenu`, a `touchend`, or a `keydown`. `preventDefault()` on it keeps the browser's menu, or the view's own, from opening. Without it, and without `onMenu`, that menu opens as before.
- A long press also picks a record up for a drag, so it is reported as the finger lifts, and only when the finger did not move. A text field inside a record keeps the browser's menu.
- The app draws the menu, puts the focus in it, and gives the focus back to the record when it closes.

## Locking edits

Locking one record and refusing one place to drop on also has the same shape in every view, so an app can pass one function to all four. Only the types live here; the option names and rules are in the view READMEs (for example [Gantt](https://github.com/flowaction/flowact/blob/main/packages/gantt/README.md#locking-edits)).

```ts
type ReadOnly<R> = boolean | ((record: R) => boolean);          // what readOnly takes
interface DropPlace { start?: number; end?: number; lane?: Scalar | null; column?: Scalar; parent?: Id | null }
interface DropQuery<R> { record: R; to: DropPlace }             // what canDrop is given
```

- `true` locks the whole view; a function locks the records it answers true for. A locked record draws no handles, and no pointer, finger or keyboard gesture moves it, resizes it, deletes it, links it or opens an in-place editor on it. A keyboard attempt is read out by the view's live region. Selecting, opening and copying still work. The view asks once per shown record while it draws, so the cost follows what is on screen, not what is stored.
- `DropPlace` is filled in only on the axes the view lays records out on, so every member is optional. `start` and `end` are the wall-clock minutes the record would take, filled in by Gantt, Scheduler and Timeline view. `lane` is what would hold the record (the Scheduler resource, the Timeline view lane, the Kanban lane), with `null` for the view's unnamed lane. `column` is Kanban's alone. `parent` is the tree parent the record would hang under, `null` for the top level, filled in by the Gantt alone and only by the gestures that change a parent (a row drag, Alt+Arrow, and a drop from outside). So one test such as `to.lane === 'ann'` or `to.parent === 'p2'` means the same thing whichever view asks.
- One gesture fills in only the axes it writes, so an app reads what it was given (`'parent' in to`). A time rule and a parent rule live in one function, told apart by that.
- When `canDrop` answers false, the place is shown as blocked while the drag runs (not by colour alone: the border shape and the cursor change too), releasing there writes nothing, and a keyboard step reads why. The view asks **only when the place changes**, not on every pointer move.
- The app holds the rule. Permissions, status flows and qualifications have no meaning in the view, only the answer of the function.

## Dragging in from outside

An element of the app, such as a card of work with no dates, can be dragged into a Scheduler, a Timeline view, or a Gantt. The app makes the element a source and gives the view `dropIn`, which makes the record.

```ts
import { dragSource } from 'flowact/dom';

const item = { data: job, duration: 90, label: job.title, onDrop: () => removeFromList(job) };
const stop = dragSource(card, item); // stop() takes the listeners off
card.addEventListener('click', () => scheduler.dropIn(item)); // the way without a drag

createScheduler(el, { store, fields, dropIn: ({ data, to, allDay }) => ({ id: newId(), title: data.title }) });
```

- `dragSource(element, item)` follows pointer events, so a mouse, a pen, and a finger all work. A mouse drags at once. A finger holds for half a second first, so a list of sources still scrolls. Escape gives up. `item` can be a function, read as each drag starts; null from it starts none.
- A copy of the element follows the pointer, and the element has `data-dragging` while it is dragged, for a style of the app's own.
- `duration` is in wall-clock minutes, and in work minutes for a Gantt. Without it the view uses its own default length. `label` is what a refusal calls the item. `onDrop` is called once a view has written the record.
- `dropIn({ data, to, allDay })` returns the record, or null for something that cannot go there. The view writes the times and the lane, or in a Gantt the start, the parent and the place among the rows, into it and stores it, in one undo step. It is asked for each place the drag comes over, so it stores nothing itself.
- A record the view's store already holds, returned as it is, moves instead of being added.
- `canDrop` and `readOnly` of the view judge the place as they do for its own records. A refused place is drawn dashed with the reason, and a drop there writes nothing.
- The view's `dropIn(item)` method opens its editor on the same record, and Save writes it. A Gantt without an `editor` writes it at once. Call it from a click, which the Enter key also sends on a button, so nobody has to drag.

## PNG and print

Renders an `flowact/export` scene to an element, to PNG, and to print in the browser. All three draw the scene SVG that `toSvg` writes, so the screen, the PNG, and the paper match the SVG.

```ts
import { printPages, toPng, toSvgElement } from 'flowact/dom';
import { paginate } from 'flowact/export';

const svg = toSvgElement(scene);                               // an <svg> element ready to append
const blob = await toPng(scene, { scale: 2 });                 // image/png Blob
await printPages(paginate(scene, { size: 'A4' }));             // resolves when the print dialog closes
```

| Item | Behavior |
|---|---|
| `toSvgElement(scene, options)` | Rebuilds the scene SVG that `toSvg` writes with `createElementNS` and `setAttribute` alone and returns it as an `<svg>` element. `options` are `toSvg`'s. On a page that enforces [Trusted Types](https://www.w3.org/TR/trusted-types/) (`require-trusted-types-for 'script'`), Chrome and WebKit block `innerHTML`, `DOMParser`, and `Range.createContextualFragment`, so this is the only way to put a scene on screen there, and it needs no policy. `printPages` builds its pages with it too |
| `toPng(scene, { scale })` | `scale` (default 1) is pixels per scene px. The size is `ceil(width x scale)` x `ceil(height x scale)`. The scene SVG is drawn inside an outer SVG of `ceil(width)` x `ceil(height)` px, because each browser rounds the natural size of a fractional-size SVG image (an A4 page is 793.70 x 1122.52) its own way and stretches the drawing to that size. Fonts are `'embed'` data URLs (an SVG image drawn by canvas). The background is transparent. Throws `RangeError` if `scale` is not a positive finite number or the browser cannot make a canvas or PNG of that size. If the blob URL image cannot load (a page CSP `img-src` or a request interceptor blocks `blob:`), it rejects with the `EncodingError` DOMException from `img.decode()` as is. If the browser rejects an embedded font, the image still loads and draws with a fallback font |
| `printPages(pages)` | Puts a `div.fs-print` holding one SVG per page at the end of body, puts `@page { size: <page px>; margin: 0 }`, a rule that hides the other children of body in print media, and the `@font-face` rules of the scene SVG in one adopted sheet of the document, and calls `print()`. In print media the margin and padding of `html` and `body` are 0. On `afterprint` it removes both and resolves. If `print()` returns without `beforeprint` (a call ignored in the [HTML print steps](https://html.spec.whatwg.org/multipage/timers-and-user-prompts.html#printing)), it removes both and rejects with a `NotAllowedError` DOMException. If called while an earlier call waits for `afterprint`, it adds nothing and rejects with an `InvalidStateError` DOMException (because one `afterprint` ends every waiting call). If `print()` throws, it removes both and rejects with that error. If `beforeprint` comes again while waiting for `afterprint`, it treats the earlier print's `afterprint` as lost, removes both before the new print is laid out, and resolves. Fonts are `'name'` (`local()`), so printing uses installed fonts. An empty list or a list that mixes page sizes throws `RangeError` |
| External requests | None. Images and embedded fonts in the SVG load as data URLs, the PNG as a blob URL |
| Bundle size | The three helpers together are 7,578 B gzip. Most of it is `toSvg` |

Full signatures are in [`api/dom.api.md`](https://github.com/flowaction/flowact/blob/main/api/dom.api.md).

## Known limitations

- Row heights are given, not measured from the rows' content. `setCount` reads a `rowHeight` function again.
- Printing uses installed fonts. If you pass the bytes of a font that is not installed, the browser fallback font stretches or shrinks a single-font line to the scene width (`textLength`), and a multi-font LTR line is drawn glyph by glyph at scene positions.
- WebKit does not stretch to `textLength` for an RTL line with two or more fonts or for a single-font line in a font with kerning, so the end of that line can differ from the scene. A multi-font LTR line has an `x` per glyph, so it is at scene positions.
- In an environment where `beforeprint` comes but `afterprint` does not (`print()` in headless Chrome), the print elements stay until the next `beforeprint` (a user print), the Promise does not settle, and calls in between get `InvalidStateError`. They are not visible in screen media. After a real `print()`, headless Chrome also rejects `page.pdf()` with "Page is already being printed". The next `beforeprint` removes them and resolves, so that print captures the app screen. There is no timeout (a real dialog can stay open for any length of time).
- Stub `print()` in headless browser E2E tests. A real `print()` emits no `afterprint` in headless Chrome, hangs in Firefox, and gives `NotAllowedError` in WebKit. The stub dispatches `beforeprint` and returns, and dispatches `afterprint` when the print ends. Playwright `page.pdf()` emits its own `beforeprint`, so it ends a printPages call that waits on a stubbed print. To capture the print DOM as PDF, block that one `beforeprint`.
- If `print()` returns without `beforeprint`, it counts as not printed. A sandbox iframe without `allow-modals`, a browser that ignores the call, and headless WebKit do this. If called before the document finishes loading (including inside a `load` handler), the HTML spec defers the print until after load. This also rejects and removes the elements, so the deferred print captures the app screen. Call it after load. Headless WebKit fires neither event; whether desktop Safari fires `beforeprint` inside `print()` is not confirmed.
- One page size. Pages of different sizes are not printed in one call.
- Trusted Types (`require-trusted-types-for 'script'`). This package uses no markup sink, so a page never has to make a policy for it. Scenes go on screen through `toSvgElement`, and `printPages` uses it too. The `blob:` SVG of `toPng` is an image, not a sink. Chrome and WebKit enforce it; Firefox has no Trusted Types.
- Strict CSP (`default-src 'self'; style-src 'self'`). `printPages` puts the `@font-face` rules of the scene SVG in the same adopted sheet as the print rules instead of a `<style>` inside the SVG, so they are not blocked and printed text draws in the scene fonts. `local()` fonts do not go through `font-src`. `toPng` reads a `blob:` SVG image, so `img-src` must include `blob:` (`img-src 'self' blob:`). Without it, an `img-src` violation and an `EncodingError` from `img.decode()`. No browser API draws an SVG on a canvas without an image, and `createImageBitmap(svgBlob)` rejects with `InvalidStateError` in Chrome, Firefox, and WebKit.
