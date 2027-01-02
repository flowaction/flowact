# flowact/kanban

Kanban board model and DOM board. The model derives a lane x column grid from a record source (`Store` or `RowSource` from `flowact/data`), plans card moves, and applies each move in one store transaction. It is pure logic with no DOM. `createKanban` builds a board screen on top of this model without a framework.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/kanban`.

| pastel light | midnight dark |
| --- | --- |
| ![Kanban with a full board, pastel light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/kanban-with-a-full-board-pastel-light.png) | ![Kanban with a full board, midnight dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/kanban-with-a-full-board-midnight-dark.png) |

| sand light | retro dark |
| --- | --- |
| ![Kanban with a full board, sand light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/kanban-with-a-full-board-sand-light.png) | ![Kanban with a full board, retro dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/kanban-with-a-full-board-retro-dark.png) |

More samples and presets are in the [Kanban gallery](https://github.com/flowaction/flowact/blob/main/docs/gallery.md#kanban).

## First example

Three cards in three columns. The page holds `<div id="app" style="height: 360px"></div>`. The view fills it, so it needs a height.

```ts
import { createStore } from 'flowact/data';
import { createKanban } from 'flowact/kanban';

const store = createStore({
  getId: (card) => card.id,
  records: [
    { id: 1, title: 'Write the guide', status: 'todo', order: 'a0' },
    { id: 2, title: 'Draw the icons', status: 'todo', order: 'a1' },
    { id: 3, title: 'Fix the search', status: 'doing', order: 'a0' },
  ],
});

createKanban(document.querySelector<HTMLElement>('#app')!, {
  store,
  column: 'status',
  columns: [{ id: 'todo', label: 'To do' }, { id: 'doing', label: 'In progress' }, { id: 'done', label: 'Done' }],
  rank: 'order', // where a card stands in its column, as text that sorts. `keysBetween` makes such keys
  cardHeight: 56,
  card: (el) => ({ update: (card) => void (el.textContent = card.title), destroy() {} }),
});
```

## API overview

```ts
const board = deriveBoard(store, {
  column: 'status',                 // field that holds the column id
  columns: [{ id: 'todo', label: 'To do' }, { id: 'doing', label: 'Doing', limit: { max: 5, perLane: new Map([['team-a', 2]]), policy: 'block' } }],
  lane: 'team',                     // when omitted, one lane whose id is null
  lanes: [{ id: 'team-a', label: 'A' }],
  rank: 'order',                    // string field that holds the order key
  filter: (r) => r.title.includes(q),
  sort: [{ value: (r) => r.due ?? null, dir: 'asc' }], // when omitted, rank order
});
board.cell('doing', 'team-a');     // { ids, count, limit, wip: 'ok' | 'at' | 'over' }
const plan = board.planMove(['c1', 'c7'], { column: 'doing', lane: 'team-a', index: 0 });
if (plan.ok) applyMove(store, plan); // one transaction, one undo step. If the store changed in the meantime: { ok: false, refusal: { kind: 'stale' } }
```

- Field mapping takes field names. Reads and patch writes use the same name, so a plan emits a `Partial<R>` patch directly.
- `planMove` returns `{ ok: true, patches, warnings }` or `{ ok: false, refusal }`. If all cards to move are already in the target cell, and among the visible cards of that cell they sit together at the target index in the requested order, `patches` is an empty array and `applyMove` writes nothing (no transaction and no undo step). The same holds when cards hidden by the filter sit between them, before them, or after them. A drop does not change the relative order of cards the user could not see. Refusal reasons are `unknown-column`, `unknown-lane`, `unknown-card`, `wip`.
- `planRebalance(column, lane)` reassigns shorter keys to one cell and keeps its order.
- `keyBetween(a, b)`, `keysBetween(a, b, n)`, `evenKeys(n)`, `isOrderKey(k)` are order key tools.
- The source type of `deriveBoard(source, config)` is `BoardSource` (`RowSource` with an optional `version`), and the config type is `BoardConfig`. Column and lane definitions are `KanbanColumn` (`id`, `label`, optional `limit`) and `KanbanLane` (`id`, `label`). The limit is `WipLimit` (`max`, `perLane`, `policy`), and the state is `WipState` (`'ok'`, `'at'`, `'over'`).
- The type of the field name mapping is `FieldOf<R, V>` from `flowact/data`.
- The resulting `Board` has `columns` (`BoardColumn[]`), `lanes` (`BoardLane[]`), `cells` (`BoardCell[][]`), `cell(column, lane?)`, `planMove(ids, target)`, `planRebalance(column, lane?)`. The move target is `MoveTarget` (`column`, optional `lane`, `index`).
- `MovePlan` is `{ ok: true, patches: CardPatch[], warnings: WipBreach[], version }` or `{ ok: false, refusal }`. The refusal reason type is `MoveRefusal` (`kind` is `'stale'`, `'unknown-column'`, `'unknown-lane'`, `'unknown-card'`, or `'wip'`). The result of `applyMove` is `ApplyResult` (`{ ok: true, tx }` or a `stale` refusal). The `reason` of `MoveRefusal` may gain members in a minor release. Give a `switch` over one a `default` branch that refuses or skips what it does not know ([Compatibility and versioning](https://github.com/flowaction/flowact/blob/main/docs/compatibility.md), growing unions).

## Messages

All text shown on screen or read by the live region lives in one table, `KanbanMessages`. When the store refuses a drop or an editor save (a `beforeCommit` hook throws, for example the store-wide overlap refusal of `flowact/scheduling` `refuseOverlap`), nothing is written and the board emits `messages.writeFailed(error)` (by default the `message` of the thrown error). The editor stays open, keeps the input, and shows that text in its error slot. A drop sends `cannotMove(name, writeFailed(error))` to the notice above the card and to the live region, and calls `dragCancel`. The `OverlapRefusal` message is developer-facing English, so an app that turns on that hook replaces `writeFailed`. The defaults are exported as `DEFAULT_MESSAGES`. `messages` may pass only part of the table, and missing entries use the defaults. Messages that insert values are functions. Undo and redo announcements are `Undone` and `Redone`, the same as Grid and Gantt. The board reads `messages` at creation. The built-in text is English only, and translations go in through this table. For messages that take a count (`column`, `lane`, `cell`, `cards`, `related`, the limit in `refused`), the English default is singular for 1 (`1 card`) and plural otherwise (`2 cards`, `0 cards`). The `N of M` form follows M (`1 of 3 cards`). For other languages, pick the plural rule inside that function with `Intl.PluralRules` or similar. Card date text does not follow this table. It follows the `locale`, `hourCycle`, `calendarSystem` options (card date row).

## Rules

| Item | Behavior |
|---|---|
| Column and lane values not in the definitions | They are not dropped. After the defined columns, the board appends one column per value (`defined: false`, sorted by value: boolean, number, text, NaN, `null`, ascending within each kind. The NaN position matches the `flowact/data` group order and does not depend on record order). Lanes work the same way. A missing value counts as `null`. Moves into these columns and lanes are refused with `unknown-column` and `unknown-lane`. Moves out of them are allowed |
| Nested fields | `column`, `lane`, `rank` also accept a `RecordField` accessor from `flowact/data` (`{ read(record), write(record, value) }`, where `write` returns a copy) in place of a key. It reads and writes values that a service nests, such as Jira `fields.status.name`, as they are. The patch of an accessor field is the whole value of each top-level key that `write` changed, so the stored record keeps its nested structure and only the path the accessor points to changes. For one card, the fields are written in the order column, lane, rank, each on top of the previous result, so two fields under the same top-level key both survive. The React and Vue wrappers recreate the board when an accessor changes, so do not create a new accessor on every render |
| Order | Ascending by rank (code unit comparison). If `rank` is a `RankField`, the board compares with its `order` (`RankOrder`: `valid`, `compare`, `between`, `even`) and makes new ranks with it. This is for services that use another notation, such as decimal strings. Equal ranks keep source order. A card without a rank goes to the end of the cell |
| Sort | With `sort` (a list of `SortKey` from `flowact/data`, `{ value, dir }`), each cell is ordered by those keys first, and equal keys by the rank order above. Keys compare as in `deriveRows` (empty values last in either direction, text with a numeric collator). While sorted, `planMove` does not read `index` and writes no rank. It writes only the column or lane field that changes and writes nothing for cards already in the target cell, so a move within a cell has empty `patches`. So when the sort is cleared, the cell returns to the rank order the user last set. The WIP check is the same. An empty array means no sort |
| filter | Filtered cards leave `ids` but still count in `count` and in the WIP calculation. A move `index` counts visible cards |
| `index` | The position among the visible cards after the moving cards are removed. An out-of-range value clamps to either end. Multiple cards are placed together in the order passed |
| WIP | `max` is the limit for the whole column, and `perLane` is the limit per lane. When a move adds cards and exceeds a limit, `block` refuses the move, and `warn` (default) plans it and records it in `warnings`. Reordering inside a cell that is already over its limit is not blocked |
| Key reassignment | If a neighbor rank is missing, is not in key format, or is out of order, or if the new key exceeds 64 characters, the whole target cell is renumbered within the same plan |
| stale plan | A plan records the source `version` at derive time. `applyMove` writes nothing and refuses with `stale` if the store `version` differs or a planned card is missing (this prevents a throw on deleted cards, overwriting cards that someone else moved, and rank collisions with cards inserted between the same neighbors). A plan from a source without `version` checks only that the cards exist. After a refusal, derive the board again and plan again |

## Order keys

An order key is a base-62 string made of an integer part and a fraction part. The leading character of the integer part sets its digit count (`a` to `z` are 1 to 26 digits, `Z` to `A` are 1 to 26 digits below 0), so prepending or appending changes only the integer part, by 1, and the length grows as log62. Between keys with the same integer part, the board uses the midpoint of the fraction digits. The fraction part never ends in `0`.

After 10,000 inserts at the front, or at the back, the longest key is 4 characters. Repeated inserts at the same spot make longer keys, so a board move renumbers the cell before a key exceeds 64 characters.

## DOM board

```ts
const kanban = createKanban(container, {
  store, column: 'status', columns, lane: 'team', lanes, rank: 'order',
  cardHeight: 56,                       // px for every card, or 'auto' for cards as tall as their content
  card: (el) => ({                      // same factory as flowact/dom RowView
    update(record, index) { el.textContent = record.title; },
    destroy() {},                       // exactly once per view
  }),
  laneHeight: 240,                      // card area height of one lane (px). Default is 4 cards
  columnWidth: 272,                     // column width (px). Default 272
  label: 'Sprint board',                // board accessible name. Default "Kanban board"
  selection: ids,                       // the picked card ids; given, it is controlled
  onSelectionChange: ({ ids }) => keep(ids),
  onOpen: ({ id, record, part, event }) => panel(record), // a double click, Enter and Ctrl/Cmd+Enter. part is always 'card'
  onMenu: ({ record, x, y, event }) => (event.preventDefault(), menu(record, x, y)), // a right click, a long press, and Shift+F10
  messages: { cards: (n) => `${n} cards` }, // replace some messages. See the Messages section
  relations: 'links',                   // field with the relation list between cards. See the relations row
  cardDate: keyField('due', isoDate),   // time field shown at the bottom of the card. See the card date row
  cardEnd: keyField('end', isoDate),    // end field shown with cardDate as one range text
  overdue: (r) => r.status !== 'done',  // cards that can get the overdue mark. true for every card
  now: () => clock(),                   // the now of the overdue test (zone wall clock). Default runtime clock
  locale: 'de-DE', hourCycle: 'h23', calendarSystem: 'persian', // card date text format
});
kanban.element;                         // scroll root element of the board
kanban.getBoard();                      // Board last derived from the store
kanban.getSelection();                  // the picked ids, in pick order
kanban.setSelection(ids);               // draws those cards as picked; reports nothing
kanban.destroy();
```

| Item | Behavior |
|---|---|
| Layout | Below the column header row (collapse ghost icon button, name, count badge, WIP state text), each lane has a header row and a cell row. Columns and lanes collapse and expand with the header's button. A collapsed column header shows the button only |
| WIP display | The count badge takes a tone (warning at the limit, danger over it and for `blocked`), the header gets a 3px bottom line, next to the text `at limit`, `over limit`, or `blocked` (the limit is `block` and the cell has reached it). If the column limit is fine and only a lane limit is hit, it shows `... in a lane`. A cell shows the state with its border color and its accessible name |
| Virtualization | Each cell is a fixed-height window. Only the cards in the overlap of the cell scroll window and the board scroll window, plus one card above and one below, are in the DOM. Card elements are reused from one pool for the whole board and are attached by card id, so a change within the same cell does not replace elements |
| Card heights | `cardHeight` is the height of every card in px. With `'auto'` each card is as tall as its content. See [Cards as tall as their content](#cards-as-tall-as-their-content) |
| Selection | Click selects one card. Ctrl/Cmd click toggles (other cells included). Shift click selects a range in the same cell as the anchor. Selection is one state, `{ ids, anchor }` |
| pointer drag | Mouse and pen start a drag as soon as the pointer moves more than 5px while pressed. If the pressed card is in the selection, the whole selection moves in board order. Moving cards leave their cell, and a placeholder appears at the target position. The drop position is the number of non-moving cards, in the cell layout before the drag, whose center is above the pointer. So while the pointer is over the pressed card, the drop position is where that card was, and a single card or a selection contiguous in board order writes nothing when it does not move or is dropped back. A scattered selection is gathered and written even when dropped in place (the same as keyboard Space-Space). Auto scroll runs within 48px of the cell and board edges. Escape cancels. The click and double click that end a drag do not select or open the editor |
| touch drag | A 500ms long press on a card (`LONG_PRESS_MS` from `flowact/dom/internal`) starts a drag in place, and from then on the flow matches pointer drag. If the touch moves more than 15px (`LONG_PRESS_TOLERANCE_PX`) from the press point during the press, or the browser starts scrolling, the board drops the press and only scrolls. Releasing before 500ms is a normal click (selection). Cards have `touch-action: manipulation`, so a touch without a long press scrolls the cell and the board even when it starts on a card, and a cell full of cards still scrolls by touch. A cell and a board at their end hand the scroll on to the page. Once a drag starts, the board prevents the touchmove default action, so nothing scrolls during the drag. The non-passive listener that blocks touchmove is attached to the board root and the pressed element only during a pen press and during a drag. So touches before a long press and touches outside cards have no non-passive touchmove listener, and Chrome does not hold their first touchmove and scroll until the page main thread handles them. Chrome decides on the first touchmove whether to send the touch as cancelable, based on the listeners under it, so when the lifted card leaves the DOM after a long press, the listener on the board root covers that spot. Releasing after a long press without moving drops at the original position, so nothing is written. The `touchend` that ends a touch drag has its default action prevented, so the browser sends no click or double click, and the dropped card is not selected and the editor does not open. The board also blocks during a pen press, for environments where a pen also emits touch events (stylus). Touch events go to the element first pressed even when the drag detaches the card from the DOM, so the board root and the pressed element block together. `contextmenu` is blocked during the press and the drag, and the iOS long-press callout and text selection are turned off with `-webkit-touch-callout: none` and `-webkit-user-select: none`. Two-finger touch is not handled separately (if a second finger moves more than 15px during the press, the press is dropped, and during a drag a second finger also moves the ghost). The reasons for the values are in the touch long-press values section below |
| Drag while sorted | With `sort`, a drag does not change the order inside a cell. There is one drop position per cell, the place where the sort puts the first moving card (the pointer's vertical position is not read). So in the original cell it is the original place, and a drop writes nothing. In a keyboard drag, the arrows change only the cell (up and down to the neighboring lane, left and right to the neighboring column). Keys that do not leave the cell, such as Home and End, keep the position and read `messages.sorted` (`The board is sorted: cards keep the sort order inside a cell.`) after the position. On pickup, the keyboard reads it after the position too, and a pointer sends only that text to the live region. A drop writes only the column or lane field, and the card shows at the place the sort sets. The `to.index` of `move` and the position in the drop announcement are that place too. |
| keyboard | Only one card is in the tab order (roving tabindex). If no card is visible, the first open cell is in the tab order. Arrows and Home, End move between cards, columns, and lanes. From a card or from an empty cell, an arrow moves to the nearest open cell in that direction. If that cell has cards, focus goes to a card. If it is empty, focus stops on that cell. Moving to an empty cell leaves the tab stop where it was. Up and down movement inside a cell happens only between cards. Space picks up, arrows move the drop position, Space or Enter drops, and Escape cancels. Ctrl/Cmd Space toggles selection. If `relations` is set, R moves focus to the next related card and Shift R to the previous related card (relations row). A screen reader in browse mode can receive R before the board and use it for its own command (region navigation and so on). In that case R reaches the board in focus mode. The live region reads the pickup, the position, and the result. If the drop position hits a `block` limit, the refusal reason is read along with the position on pickup and on each position move. When the same message is announced twice in a row, the second text carries one zero-width space at its end, so a screen reader reads it again (`announce` of `flowact/dom/internal`). Card elements are reused on a scroll, so every draw puts each cell's cards back in the page in the order they are on screen (`placeInOrder`). Only the card holding focus stays; the others fall in place around it. NVDA hands the keys to a focused card without a switch of its mode. NVDA takes the first Escape to go back to its browse mode, so under NVDA a move is cancelled with a second Escape. |
| Drop | `planMove`, then `applyMove`. A drop at the original position (counted by visible cards) writes nothing and reads `notMoved` (`Task 2 did not move: still at ...`). A refusal (WIP block, columns and lanes not in the definitions) returns the card to its place, and the board shows the reason below itself and reads it. On `stale`, the board derives again and plans once more. If the result is `stale` again, it shows the reason |
| External changes | Store changes are batched and derived again once, on the next animation frame. If the focused card and the selected cards remain, focus and selection are kept. Focus follows a card that moved to another cell. If the focused card disappears, is filtered out, or is collapsed, focus and the tab stop pass to the next card in the same cell, else the previous card, then a card in the nearest lane of the same column (the lane below on a tie). If the column has no visible card, focus moves to that cell, or to the header button that collapsed it if the cell is collapsed, and the first card holds the tab stop |
| ARIA | The board is a `region`, a cell is a `list`, or a `listbox` while it has no card, so that NVDA hands it the arrow keys (its accessible name has the column, lane, count, and WIP), and a card is a `listitem` (the card content is its name, with `aria-posinset` and `aria-setsize`, and the selection state and operation hints in `aria-describedby`). The header title is a `heading` that holds the count and the WIP state. The relation badge is an `img` named with the related card count (`4 related cards`), so the count also goes into the card name. The overdue mark is an `img` too, named `messages.overdue` (`Overdue`), so it goes into the card name before the date |
| RTL | The board reads the direction from the container's computed CSS `direction` when it is created. There is no option. The read direction is fixed on the board root's `direction`, so layout and arrows stay consistent even if the host direction changes later. To change the direction, create the board again. With `rtl`, columns are placed from right to left (CSS grid), and the lane header, cards, relation badge, card date, refusal notice, and the ghost's count badge flip together through CSS logical properties (`inset-inline`, `padding-inline-end`). The button of a collapsed column or lane is `◂`. ArrowLeft and ArrowRight follow the visual direction for both focus movement and keyboard drag (in RTL, ArrowLeft goes to the next column). The drop position depends only on the cell under the pointer and the vertical position, so a mirrored pointer drag and a touch long-press drag write the same diff as in LTR. The board changes horizontal scroll only by relative moves (`scrollLeft += distance`), so edge auto scroll, scroll to card, and scroll preservation in setters behave the same in RTL. The drag ghost uses screen coordinates, so it sits to the lower right of the pointer in RTL too. The card factory sets the text direction inside a card view. Column names and card dates that overflow keep the start of their own direction and end in the ellipsis (`dir="auto"`). A card date that fits keeps the board's start-side alignment. The output scene (`kanbanScene`) puts a column name or card date that the scene font cuts at the inner edge on the start side of the direction `textDirection` (`flowact/export`) gives it. |
| card date | If option `cardDate` (`TimeField` from `flowact/time`) is set, each card shows that value at its bottom (`.fs-kb-date`). A date-only value shows a date (`dateStyle: 'medium'`), and a value with a time shows the date and time (`timeStyle: 'short'`). The value is read in the wall clock of the board `zone` and formatted with `dateText` from `flowact/time`. The format follows `locale` (default runtime locale), `hourCycle` (default locale value), and `calendarSystem` (`Intl` calendar id, default locale calendar). Empty and unreadable values show no text. The text follows the card content, so it also goes into the card name, and it is appended after the card view's `update`. It is display only and writes nothing. The three options do not change stored values or the move and editor save diffs. The board creates only two formatters, at creation, and rewrites only cards whose record changed. All four options are read at creation. This option is distinct from the work calendar option `calendar`. To show the date elsewhere in the card, call `dateText` from the card view with the same options |
| Card range and overdue | Option `cardEnd` (`TimeField`) is read only with `cardDate`. When both values are present and differ, the card shows one range text (`Mar 2 – 5, 2026`) with `formatRange` of `Intl.DateTimeFormat`. A date-only end runs through that day, so its date is written as is. When both have a time, the date and time format is used; when either is date-only, both use the date format (no midnight is written for a date-only value. The time of the side with a time leaves the text, but the overdue test uses that time). With an empty end only the start shows, and with an empty start only the end. When the end is before the start (for a date-only end, when its day is before the start date), the end is dropped, only the start shows, and the overdue test uses the start. With option `overdue` `true`, or a function that returns `true` for a card, the card is overdue when the last date shown (the end, else the start) is before `now()`. For a date-only value, when that day is before today (the date of `now()`). The same instant is not overdue. An overdue card gets the `data-overdue` attribute, its date text takes the `--fs-kb-late` color, and a warning icon (`img`, named `messages.overdue`) goes before it. Color is not the only signal. The test compares times only, and the board knows no state meaning such as done. The function picks the cards (`(r) => r.status !== 'done'`). The function is called when a card with a date is drawn, and `now` only for cards the function picks. `now` (`() => WallTime`) is the wall clock of the board `zone`, by default the runtime clock read in `zone`. The test runs when a card is drawn, so a card whose record does not change keeps its mark as time passes, until the board is created again or that card is drawn again. All three options are read at creation and do not change stored values or the move and editor save diffs. The output scene writes the same range text, draws the date of an overdue card in the same `--fs-kb-late` color as the screen, and puts `messages.overdue` in the card name. It draws no icon. |
| Relations | Option `relations` is the field that reads a card's relation list. It takes a key or a `RelationField` from `flowact/data` (a list accessor of `{ source, kind? }`). Related cards are bidirectional. The board merges the cards a card points to and the cards that point to it, and counts the same card once. Relations that point to the card itself or to a record not in the store are not counted or drawn, and are not removed from the record. Moves do not write the relation field. An editor save writes it only when relations were added or removed through the default editor's relation field (card editor section). A card with related cards shows a `⇄` badge and a count at the top of its end side (right in LTR, left in RTL). The badge count is bidirectional, so it also counts relations where another card points to this card. The card editor's relation field shows only the relations in this record's field (outgoing relations), so the badge count and the editor list count can differ. Incoming relations are edited in the editor of the card that points to this one. Related cards of the focused card get a dashed border (distinguished by line style, not only by color). R moves focus through the visible related cards (not filtered out and not collapsed) in board order (lane, column, order within the cell) and scrolls to each. After focus moves to a related card, R keeps cycling through the related cards of the first card. Moving focus to another card starts over from that card. The live region reads `Related card 1 of 4.`, or `No related cards shown.` if no related card is visible. `kind` is not read. There is no schedule calculation or move restriction. On every store change, the board recounts relations in time proportional to the record count |

### Cards as tall as their content

```ts
createKanban(container, { ...options, cardHeight: 'auto', laneHeight: 640 });
kanban.setCardHeight('auto');           // or a number, on a board already on screen
```

- Each card is as tall as what its `card` view draws, its `cardDate` included, in whole px. Nothing is cut or padded. The `card` view must not set a height in percent of the card.
- The board measures a card when it is drawn, and again whenever its size changes: another record or text, a font that arrives, a theme, a picture that loads, or a card view that writes late, as a React component does. The app calls nothing.
- Only the cards in view and those within 200px of it are in the page. A card not drawn yet counts with an estimate, 96px at first and the mean of the measured cards when that is far from it. So the length of a cell's scrollbar is exact only for the cards seen.
- When a height above the view changes, the board moves the cell's scroll position by as much, so the cards being read stay where they are. A cell scrolled to its top stays at its top. `scrollToCard`, `focusCard`, and the keys keep their card in view while the cards around it are measured.
- In a drag the drop position is as tall as the card the drag started from, also when several cards move. A card goes after the cards whose middle is above the pointer, as with cards of one height.
- Without `laneHeight` a lane is as tall as four cards of 96px (424px at density 1). A card taller than its cell shows its top when focus moves to it, and the cell scrolls to the rest, so choose a `laneHeight` above the tallest card.
- On systems whose scrollbars take room, each cell keeps that room free, so the text does not wrap anew when the bar comes.
- `setCardHeight` keeps the card at the top of each cell there, also from a number to `'auto'` and back.

### Columns moved and renamed by hand

`kanbanColumnEdit` lets the user put the columns in another order and rename them. It is an import of its own, so a board without it stays as small as it was. The columns stay yours: the board tells you of the change and shows it when you pass the new columns back.

```ts
import { createStore } from 'flowact/data';
import { createKanban, kanbanColumnEdit } from 'flowact/kanban';

interface Task { id: string; title: string; status: string; order: string }

const board = createKanban<Task>(document.querySelector<HTMLElement>('#app')!, {
  store: createStore<Task>({ getId: (task) => task.id, records: [{ id: '1', title: 'Write the offer', status: 'todo', order: 'a0' }] }),
  column: 'status',
  columns: [{ id: 'todo', label: 'To do' }, { id: 'doing', label: 'Doing' }, { id: 'done', label: 'Done' }],
  rank: 'order',
  cardHeight: 56,
  card: (el) => ({ update: (task) => void (el.textContent = task.title), destroy() {} }),
  columnEdit: kanbanColumnEdit,
  canChangeColumn: ({ kind, columns }) => kind === 'rename' || columns.at(-1)?.id === 'done' || 'Done stays last',
  onColumnChange: ({ columns }) => board.setColumns(columns),
});
```

| Part | What it does |
|---|---|
| Move by pointer | Drag a column header. A line shows where the column goes, and the board scrolls when the pointer is near its side. By touch, hold the header until it lifts, then drag. Escape cancels |
| Move by keys | Ctrl+Shift+Left and Ctrl+Shift+Right on the collapse button of the column. They follow the screen, right to left too. The focus stays on the column |
| Rename | Double click the header, press F2 on its button, or hold it by touch and lift without moving. Enter or leaving the field saves, Escape cancels. An empty name changes nothing |
| `onColumnChange({ kind, id, columns })` | `kind` is `'move'` or `'rename'`, `id` the column, and `columns` the whole list after the change, limits included. Pass it to `setColumns`, or to the `columns` prop. Without that the board stays as it is. It is `columnChange` in Vue and Angular |
| `canChangeColumn(change)` | Returns false, or a text that says why, to refuse. The line turns to the danger color, nothing is reported, and the board shows and reads out the reason |
| Cards | No card is written or moved. A card names its column by `id`, which a rename does not change |
| Collapsed columns, limits, lanes | They go along by `id`. A collapsed column is moved and renamed as any other |
| Undo | The columns are not in the card store, so Ctrl/Cmd+Z on the board does not undo them. Keep them in your own store to undo each change in one step |
| Turned off | `readOnly: true` turns it off. A column with no definition, made from a value of a card, cannot be moved or renamed |
| Texts | `messages` also takes the entries of `DEFAULT_COLUMN_MESSAGES` |

### Default card

`kanbanCard(parts)` returns a card view factory for the `card` option. The top row holds a key (12px muted tabular figures), a flag (an `img` with color and `aria-label`), and an edit button (xs ghost); below come a title clipped at two lines (14/500), label badges, a 4px progress bar, and a bottom row with a due chip (calendar icon, warning with `tone: 'warning'`), counts, and an avatar stack on the right. The board knows no field names, so each part takes a function of the record; a part whose function is missing or returns `undefined` is not drawn. `cardHeight` sets the card height, so give a value that holds the parts shown (about 164px with every part). With `cardHeight: 'auto'` the title and the labels are not clipped.

```ts
createKanban(container, {
  ...options,
  cardHeight: 164,
  card: kanbanCard<Task>({
    title: (t) => t.title,
    key: (t) => t.key,
    flag: (t) => (t.priority === 'high' ? { label: 'High priority', tone: 'danger', icon: 'arrow-up' } : undefined),
    labels: (t) => t.labels.map((l) => ({ text: l.name, color: l.color })), // an item color name (`--fs-item-<name>`) or a CSS color
    progress: (t) => t.done / t.total,                                       // 0 to 1
    due: (t) => ({ text: 'Dec 18', label: 'Due December 18', tone: 'warning' }),
    counts: [{ icon: 'check', value: (t) => `${t.done}/${t.total}`, label: (v) => `Subtasks ${v} done` }],
    people: (t) => t.assignees.map((p) => ({ name: p.name, color: p.color })), // up to three, else two and `+n`
    editLabel: (t) => `Edit ${t.title}`,                                     // the edit button and its name
  }),
});
```

It draws the icons `calendar`, `check`, `alert`, `arrow-up`, `arrow-down`, `link`, and `more-horizontal`, which follow the `icons` option and the preset icon set. A press on an element with a `data-fs-edit` attribute inside a card selects the card and opens its editor. The default card's edit button has the attribute, and a card view the app makes can open the editor the same way. The edit button is not in the tab order (Enter on the card does the same). The card's name is still its visible text, so it holds the key, title, labels, due date, counts, and initials in order.

The card surface reads its fill from `--fs-kb-card` (`--fs-bg`, so it stands apart from the cell) and the card tokens of `flowact/ui-css` (`--fs-card-border-width`, `--fs-radius-card`, `--fs-elev-card`), and a selected card gets a 2px `--fs-primary` ring. Card content the app draws sits in the same surface.

### CSS variables and theme tokens

Board colors change through the CSS variables of `.fs-kb`. The default of each variable points to a shared theme token (`--fs-*` of `flowact/theme`), and the value in parentheses applies when the token is absent. The board adds the default token block of `flowact/ui-css` (`TOKENS_CSS`) to the document, so a page without a theme gets the `clean` values of the `default` preset (colors, control sizes, corners). Cells and the board background are data surfaces, so they follow `--fs-surface-1` and `--fs-surface-2`; those two are not in the default token block, so the values in parentheses apply.

| Variable | Token it points to (fallback) | Used for |
|---|---|---|
| `--fs-kb-bg` | `--fs-surface-1` (`#f4f5f7`) | board background, column headers |
| `--fs-kb-cell` | `--fs-surface-2` (`#e9ebef`) | cells |
| `--fs-kb-card` | `--fs-bg` (`#fff`) | cards |
| `--fs-kb-text` | `--fs-fg` (`#172b4d`) | text |
| `--fs-kb-muted` | `--fs-muted-fg` (`#44546f`) | card counts, dates, relation counts |
| `--fs-kb-accent` | `--fs-primary` (`#0c5bd0`) | selection, drop position, drag badge |
| `--fs-kb-warn` | `--fs-warning` (`#8f3d00`) | WIP limit reached |
| `--fs-kb-over` | `--fs-danger` (`#ae2e24`) | WIP limit exceeded, blocked drop, notices, errors |
| `--fs-kb-late` | `--fs-on-danger-subtle` (`#ae2e24`) | date text of an overdue card (screen and output scene) |

Tokens the rules read directly. Corners `--fs-radius` (cells), `--fs-radius-card` (cards, drop position), `--fs-radius-badge` (drag badge), `--fs-radius-popover` (notices, relation candidate list). Shadows `--fs-elev-card` (cards), `--fs-elev-popover` (drag shadow, notices, relation candidate list). Font `--fs-font`, text scale `--fs-text-scale`, numeric cells `--fs-numeric`. Focus `--fs-focus-width`, `--fs-focus-offset`, `--fs-ring`. Selected card `--fs-selection` (over the card color), `--fs-on-selection`. WIP badges `--fs-warning-subtle`, `--fs-danger-subtle` and their paired text colors. The pattern for exceeded limits and blocked cells `--fs-status-pattern`. Text colors `--fs-on-primary`, `--fs-on-danger`. Buttons (collapse, edit, remove relation, save, cancel), the count badge, avatars, and the editor dialog and its input groups use the `.fs-btn`, `.fs-badge`, `.fs-avatar`, `.fs-dialog`, and `.fs-field` rules of `flowact/ui-css` and their tokens. Save is the primary button, Cancel is outline, and removing a relation is an xs ghost icon button.

Density. Without `laneHeight`, the lane height is the height of 4 x `--fs-density` cards (rounded to whole cards, at least 1). It is fitted to whole cards so that no card is cut at the lane end. `cardHeight` is a required option, so it does not take the density. With `cardHeight: 'auto'` the card counts 96px here. When `fs-themechange` arrives from an ancestor (`onThemeChange` of `flowact/dom`), the board reads the density again and changes the lane height. `kanbanScene` reads the computed values of the variables and the computed corners of cells and cards, so theme colors and corners go into the scene. The scene text size does not follow `--fs-text-scale`.

### touch long-press values

Long-press creation on an empty Scheduler grid reads the same values from `flowact/dom`.

| Value | Reason |
|---|---|
| Tolerance 15px | On a card whose `touch-action` allows pan, Chrome starts a pan at the 16th pixel of movement and ends the pointer with `pointercancel`. With the tolerance at the same value, no range is left that is neither a press nor a scroll. In environments with a smaller touch slop (Android framework default `TOUCH_SLOP` 8dp), the browser starts scrolling first and `pointercancel` ends the press, so the result matches the browser's decision |
| Duration 500ms | Equal to the Android framework default long-press duration. The drag starts at the same moment as the long press users already know, and the `contextmenu` that arrives at that moment is blocked. A shorter value makes a slow scroll start, where the finger pauses and then pushes, likely to become a drag. A longer value delays the drag start |

## Selecting and opening

- Without `selection` the board holds and draws the picked cards itself. Every time the user picks one it reports `onSelectionChange({ ids })`. Given `selection`, it is controlled: it draws that list only and gestures are reported, not applied. They are applied when the app calls `setSelection(ids)`. The same meaning as the grid, Gantt and graph options of the same name.
- `setSelection(ids)` does not fire `selectionChange`, because the app already knows the value. The same set of ids again does nothing. Ids the board does not hold (a missing record, a card a filter hides) and repeated ids are dropped, so they are neither drawn nor reported as a change. The last id left is what a Shift range extends from. `getSelection()` returns the ids picked now, in pick order. When another write or a filter takes a picked card away, the list that is left is reported once through `selectionChange`.
- The gestures that pick are the ones in the board table above (a click picks one, Ctrl/Cmd click toggles, Shift click takes a range inside the cell, and Ctrl/Cmd Space on the keyboard). Controlled, those gestures report without drawing.
- Given `onOpen`, a double click, Enter and Ctrl/Cmd+Enter on a card each report `{ id, record, part, event }` once. `part` is always `'card'`. A click or double click that ended a drag opens nothing.
- Calling `event.preventDefault()` in the handler stops what the board itself does with that gesture (opening the card editor). Without that call, or without `onOpen`, the board does its own action.
- Given `onMenu`, a right click, a long press lifted in place, and Shift+F10 or the menu key each ask the app for a menu on the card: `{ id, record, part, x, y, event }`, with `x` and `y` in client pixels. `event.preventDefault()` keeps the browser's menu shut. The rules are in the [shared part](https://github.com/flowaction/flowact/blob/main/packages/dom/README.md#a-menu-the-app-draws).
- A control the app drew in a card (a button, a link, a field) keeps its own keys and its own double click. The board acts on a gesture that came from the card itself, so Enter on a button in a card presses that button and opens no card. A single click still picks the card. The board's own edit button is out of the tab order, so no key starts there, and its click is what opens the editor.
- The `SelectionChange` and `OpenInfo` types live in [`flowact/dom`](https://github.com/flowaction/flowact/blob/main/packages/dom/README.md#what-a-view-reports-about-selecting-and-opening) and every view uses the same ones. `OpenInfo.part` can gain values in a minor version, so a `switch` on it needs a `default` branch.

## card editor

Pressing Enter on a card or double clicking it opens that card's editor as a modal `dialog` (APG dialog pattern). The default editor edits only the fields the consumer declared. Field names and meanings (task status, sprint, and so on) belong to the consumer, and the board does not know them.

```ts
const kanban = createKanban(container, {
  ...options,
  fields: [
    { key: 'title', label: 'Title' },                       // text input, writes a string
    { key: 'points', label: 'Points', type: 'number' },     // number, null when empty
    { key: 'team', label: 'Team', type: 'select', options: [{ value: 'a', label: 'Team A' }],
      validate: (value, record) => (value === 'a' ? null : 'Team A only') },
    { key: 'due', label: 'Due', time: keyField('due', isoDate) },   // time value editor (flowact/time-editor)
    { key: 'timeline', label: 'Timeline',                   // range. Start and end inputs in one group
      time: keyField(['timeline', 'from'], isoDate), end: keyField(['timeline', 'to'], isoDate) },
    { key: 'estimate', label: 'Estimate', duration: keyDuration('estimate', workUnits(units), 'work'), workDay: units },
    { key: 'links', label: 'Related cards', relations: 'links', cardName: (r) => r.title }, // relation list and add combobox
  ],
  zone: 'Europe/Berlin',                                    // zone for showing and writing time fields. Default is the runtime zone
  calendar,                                                 // WorkCalendar. A chosen non-working day is only marked
  timeEditorMessages: { incomplete: 'Enter the whole value' },  // replace some time input messages
  dateGrid, weekStart: 1,                                   // optional. dateGrid from flowact/time-editor and the first weekday of its rows (0 Sunday to 6 Saturday)
  segmentedInput,                                           // optional. segmentedInput from flowact/time-editor. The default editor's own date sections, the same in every browser
  editor: (el, { record, fields }) => {                     // default editor when omitted
    const text = document.createElement('textarea');
    text.name = 'title';                                    // a name equal to a field key receives that field's validation display
    text.value = record.title;
    el.append(text);
    return { read: () => ({ title: text.value }), destroy() {} };
  },
});
```

| Item | Behavior |
|---|---|
| type | Option `fields` is a list of `CardField` (`key`, `label`, optional `type`, `options`, `validate`, `time`, `end`, `duration`, `workDay`, `relations`, `cardName`), and `editor` is a `CardEditorFactory`. It receives a `CardEditorContext` (`record`, `fields`) and returns a `CardEditor` (`read`, optional `destroy`) |
| Contract | `editor(el, { record, fields })` fills the element `el` that the board created and returns `{ read, destroy? }`. As with the `card` factory, the board owns the element. `read()` returns the record patch on save. `destroy` runs exactly once when the editor closes. Like the cell editor of `flowact/grid`, the editor only builds controls, and the board handles opening, closing, validation, and writing |
| Open | Enter or double click on a card. With neither `fields` nor `editor`, there is no editor. When it opens, the dialog focuses the first control (or the `autofocus` control) |
| Save | Save button, or Enter in an input. An exception thrown by `read()`, a native constraint violation (letters in a number field and so on), field `validate`, and a store write exception are checked in this order. On failure the dialog stays open and shows the reason as an `alert`, and if the related field exists, it gets `aria-invalid` and focus. On success the patch is written with one `store.transact` (one undo step). If no field changed, nothing is written |
| Writes only changed fields | Only the keys of the `read()` result whose value differs from the record at the time the editor opened go into the patch. The comparison uses `sameValue` from `flowact/data` (Date by instant, arrays and plain objects by items, everything else by `Object.is`), so a new `Date` for the same instant or a new array with the same items is not written. This applies equally to the default editor and to a replaced `editor`. If another field changes from outside while the editor is open, that value survives. If the same field also changed from outside, the save written later wins (last writer wins). `validate` also runs only on changed fields |
| Cancel | Escape or Cancel closes without writing and returns focus to the card. If a control in the dialog prevents the Escape default action, the dialog does not close |
| Focus after close | If a save moves the card to another cell, focus follows the card. If the card is filtered out and disappears, focus passes by the same rule as for external changes. If the card became hidden while the editor was open (filtered out or collapsed), closing by save or cancel returns focus to the board's tab stop (the tab stop card, or the first open cell if no card is visible) |
| Card deleted while open | If the card is deleted from the store, the editor closes and reads `Edit discarded: the card was removed.` |
| Time field | If `time` (`TimeField` from `flowact/time`) is set, the board uses `createTimeEditor` from `flowact/time-editor` in place of `type`. A date-only value gets a date input. Otherwise a date-time input shows the value in the board `zone` wall clock, with the zone and offset text attached. A floating value (`isFloating`) shows `Same time in every time zone` in place of the zone. For a range, each end is judged by its own end field and passed to time-editor `floating` as `{ start, end }`. If the field's original zone (`zone(record)`, and for a range, that of each end field) differs from the board `zone`, that zone and offset are attached (time-editor `recordZone`). If `end` is also set, `createRangeEditor` puts the range, with `time` as the start and `end` as the end, in one group named by `label`. The input names are `<label> start` and `<label> end`. A date-only end is inclusive. If the end is before the start, the editor does not save. With `duration` (`DurationField`), the board uses `createDurationEditor`. The `'work'` basis needs `workDay` (without it, `createKanban` throws) |
| Time field writes | For each value, only a value that `changedValue` reports as changed is written with the field `write`. So the value is written in the notation the record was read in (offset form, epoch number or string, record zone, work unit string), and opening and saving without changes writes nothing. Each field writes on top of the record that the previous field wrote, so two fields under one key (`timeline.from`, `timeline.to`) both survive. The `name` of a time input is the field `key`, so the input receives the `validate` display. The value `validate` receives is the value to be written to that key |
| Time field input errors | A partly entered value, a reversed range, or text that is not a duration keeps the dialog open on Enter or Save, shows the editor message (`Enter a complete value` and so on) as an `alert`, and gives that input `aria-invalid` and focus. A non-working day (`calendar`) is only marked, not blocked |
| Repeated time refusal | Saving the second occurrence of a time that occurs twice in the original zone (DST end) to a field with wall clock notation (`isoLocalDateTime`, `minutes`, iCalendar `TZID`) makes the field write throw `AmbiguousTimeError`. The dialog stays open, shows `timeEditorMessages.ambiguousTime(zone)` as an `alert`, and writes nothing. A field with offset notation saves the second occurrence |
| Time options | `zone` (default runtime zone), `calendar` (`WorkCalendar`, default none), `timeEditorMessages` (`Partial<TimeEditorMessages>`). Read at creation. Not passed to a replaced `editor`. There is no recurrence rule editing (that belongs to the Scheduler event editor) |
| date grid | Passing `dateGrid` (imported from `flowact/time-editor`) adds a date grid button after the date and date-time inputs of the default editor (both inputs of a range included), and Alt+ArrowDown also opens the grid. The grid follows the board's `locale`, `calendarSystem` (the locale default calendar if absent), and `weekStart` (default 1, Monday). The stored value of a chosen day is the same regardless of locale, `hourCycle`, and `calendarSystem`. Without `dateGrid`, the grid code is not in the bundle. If `weekStart` is not an integer from 0 to 6, creation throws a RangeError. Not passed to a replaced `editor` |
| date sections | Passing `segmentedInput` (imported from `flowact/time-editor`) shows the default editor's date and time inputs as sections: the same text and keys in every browser, in the order, digits and clock of `locale`, `hourCycle` and `calendarSystem`. Without it the browser's own inputs show and the section code is not in the bundle. A calendar `Intl` writes with words or restarted years (`chinese`, `dangi`, `hebrew`, `japanese`) keeps the browser's input. Not passed to a replaced `editor` |
| Relation field | If `relations` (a key or a `RelationField` from `flowact/data`) is set, a relation editing group replaces `type`. Inside a `group` named by the label are the card's relation list (only the relations in this record's field. Relations where another card points to this card belong to that card's editor), a remove button per item (`×`, named `Remove <relation>`), and below them an add combobox (named `Add related card`). The item text is `relation(name, kind)`, and the default is `Task 4001 (blocks)`. `kind` is shown as is, without interpretation. A relation to a card not in the store shows as `Missing card <id>` and stays unless removed. A relation that points to the card itself also shows as is. The card name is `cardName(record)`, or the id if absent |
| Adding relations | The combobox is an APG list autocomplete (no automatic selection). Typing lists up to 50 cards, in store order, whose `cardName` contains the typed text (case-insensitive) in the listbox. The card itself and cards already in its relations are left out. ArrowDown and ArrowUp move between candidates (wrapping from one end to the other), and Enter adds the chosen candidate. With no chosen candidate, Enter saves. Text typed without choosing a candidate is not added as a relation and is discarded (even if the list is open). Escape closes the open list. If the list is closed, Escape clears the typed text. If there is no text, Escape closes the dialog. A pointer click also adds a candidate. On an add or a removal, the `status` in the group reads `Added <relation>.` or `Removed <relation>.`. After a removal, focus goes to the next remove button, else the previous button, or to the combobox if the list is empty |
| Relation writes | A new relation is `{ source }` only. The editor creates no `kind`. If a service requires a kind, the accessor `write` adds a default. Untouched relations are written as the objects that were read (including `kind` and other properties), in the same order. If nothing was added or removed, nothing is written. So the save diff contains only the relation field. Relations of other cards are not written |
| WIP | A save that changes the column or lane field goes through the same WIP check as a move to that cell. If the limit is `block`, the dialog stays open, shows the same reason as for a drop in one `alert`, and puts `aria-invalid` and `aria-describedby` on the changed fields that led to the refused position. For a column limit, that is the column field. For a cell (column x lane) limit, it is every changed field (both, if both changed). If one field is marked, its label is prefixed to the reason. If two are marked, only the reason, which contains the cell name, is shown without a label. Focus moves to the first marked field (the column field first). `warn` saves. Column or lane values not in the definitions are written, not refused, unlike a drop (the board creates the column or lane for that value) |

### A list inside the dialog

The card editor opens in a modal `dialog` (`showModal()`). A modal dialog paints in the browser's top layer and makes the rest of the page inert. So when another UI kit's select or popover draws its list under `body`, as most do by default, that list sits behind the dialog and takes neither pointer nor focus. Draw the list inside the dialog instead.

```ts
const kanban = createKanban(container, {
  ...options,
  editor: (el, { record }) => {
    // el is inside the dialog, so that dialog is the container to hand the kit.
    const select = mySelect({ value: record.title, container: el.closest('dialog') });
    return { read: () => ({ title: select.value }), destroy: () => select.destroy() };
  },
});
```

| Item | Behaviour |
|---|---|
| Where to draw | The `el` the factory is given is inside the dialog, so pass `el.closest('dialog')` as the kit's container option (`container` of Radix `Select.Portal`, `root` of Floating UI `FloatingPortal`). `el` itself works too. Outside the dialog, or `body`, does not. A kit with no option for choosing that container cannot follow this recipe |
| Escape | The dialog ends the edit on Escape, unless a `keydown` listener prevents the default (`event.preventDefault()`). With a kit that does so while its list is open, the first Escape closes only the list and the second closes the dialog. Stopping propagation alone (`stopPropagation()`) does not help: the browser closes the dialog itself, so the list and the edit close together |
| focus | Use a kit that returns focus to the control that opened the list when it closes. The board does not read focus moves, so a kit that drops focus on `body` neither saves nor closes, but it loses the keyboard |
| Value | The editor holds the chosen value and returns it from `read()`. The write happens once, on Save |
| Native validity | Save refuses with the browser's own message when the dialog holds an `input`, `select`, or `textarea` that is `:invalid`. A hidden native control a kit draws inside the list counts too |
| Wrappers | React, Vue, Angular, and Svelte editor components render inside the same element, so the rule is the same. In React, hold the container in state (`useState<HTMLElement \| null>`) rather than a ref, so the first render after mount sees it |

## runtime API

The runtime API changes settings without recreating the board and reports user actions through callbacks, so a framework wrapper does not need to recreate the board for each option change.

```ts
const kanban = createKanban(container, {
  ...options,
  onMove: ({ ids, from, to, via }) => save(ids, to),   // option callback
  onMoveRefused: ({ refusal }) => toast(refusal.kind),
});
kanban.setColumns(columns);           // definitions and WIP limits
kanban.setLanes(lanes);
kanban.setFilter((r) => r.title.includes(q)); // undefined clears the filter
kanban.setSort([{ value: (r) => r.end ?? null, dir: 'asc' }]); // null restores rank order
kanban.setCardHeight(40);
kanban.setSelection(ids);             // the picked cards. Reports nothing, drops ids the board does not hold
kanban.getSelection();                // the ids picked now, in pick order
kanban.setCollapsed('column', 'done', true);
kanban.isCollapsed('lane', 'team-a');
kanban.setCollapsed(saved);           // exactly these: `{ columns, lanes }`, as `getCollapsed()` and the `collapsed` option have them
kanban.getCollapsed();
kanban.scrollToCard(id);              // false if the card is not visible (missing, filtered out, collapsed)
kanban.focusCard(id);
```

The option type is `KanbanOptions` (it includes `BoardConfig` and `KanbanCallbacks`). `KanbanCallbacks` has an `on<Event>` option for each event of `KanbanEvents`. In payloads, `DragInfo` is `{ ids, via: 'pointer' | 'keyboard' }`, `CardPlace` is `{ column, lane, index }`, and `CollapseKind` is `'column' | 'lane'`.

| event | When and payload |
|---|---|
| `selectionChange` | `{ ids }` (the `SelectionChange` of `flowact/dom`) when the picked cards change. Not emitted if they do not change, for example when the same card is clicked again, nor from `setSelection`. Controlled, a gesture only reports (the selecting and opening section) |
| `focusChange` | `{ id }` when the card holding the tab stop changes. When a card becomes hidden, the id of the card that took over, or `null` if the same column has no card |
| `dragStart` | `{ ids, via }` when the pointer moves past 5px, or when keyboard Space picks up |
| `move` | A drop the store accepted. `{ ids, via, from, to }`. `from[i]` is where `ids[i]` was, and `to` is where the first card landed (column, lane, index counted by visible cards) |
| `moveRefused` | A refused drop (WIP `block`, columns and lanes not in the definitions, `stale` twice). `{ ids, via, to, refusal }`. The store is unchanged |
| `dragCancel` | Escape, a drop outside an open cell, a drop at the original position, a collapse during the drag, a card or cell disappearing during the drag, or the store refusing the drop (a `beforeCommit` hook throws. Nothing is written, and the notice is `cannotMove`) |
| `collapsedChange` | `{ columns, lanes }`, the ids of every collapsed one, when a header button collapses or expands. Save it and pass it back as `collapsed` |
| `columnChange` | `{ kind, id, columns }` when the user moved or renamed a column. Only with `columnEdit`. See [Columns moved and renamed by hand](#columns-moved-and-renamed-by-hand) |

| Rule | Behavior |
|---|---|
| Count | At most once per event per user action. After `dragStart` comes exactly one of `move`, `moveRefused`, `dragCancel` |
| Methods and events | A method does not echo the change it was asked for back as an event (`setCollapsed` does not emit `collapsedChange`, and `focusCard` does not emit `focusChange`). Changes the board makes on its own as a consequence (removing selected cards hidden by the filter and so on) are reported as events. This is the same rule as `setSelection` of `flowact/grid` |
| Callback exceptions | An exception a callback throws is reported with `reportError` like an uncaught error, and the board goes on. This is the same rule as DOM event dispatch (https://dom.spec.whatwg.org/#concept-event-listener-inner-invoke) |
| In-place update | Setters match header and cell elements by column and lane id. Elements whose id remains stay in place, which keeps cell scroll, attached cards, and focus. Board scroll is adjusted so the first cell at the top of the screen start side (top left in LTR, top right in RTL) stays in the same place. `setCardHeight` keeps the top card of each cell |
| Setters during a drag | If the column or lane layout changes, the drag is canceled (`dragCancel`). It is also canceled if the filter hides all cards being moved |
| Collapse state | Stored by column and lane id. A column removed by `setColumns` and added back keeps its collapsed state |

## Scene (SVG, PDF)

```ts
import { paginate, readFont, toPdf, toSvg } from 'flowact/export';
import { kanbanScene } from 'flowact/kanban';

const scene = kanbanScene(kanban, { fonts: [readFont(fontBytes)] });
const svg = toSvg(scene);
const pdf = await toPdf(paginate(scene, { orientation: 'landscape' }));
```

- `kanbanScene(kanban, options)` returns the board as a `Scene` from `flowact/export` (including the `fonts` the text uses and `missing`, the characters that no font has). The option type is `KanbanSceneOptions`, which adds `card` to `SceneOptions` (`fonts`, `theme`, `title`). It is not included in a bundle that uses only `createKanban`. Passing another instance throws `TypeError`, and passing no fonts throws `RangeError`. Call it in a browser, where the board exists.
- Hidden boards and `visible`. A board where the temporary element that reads card text is not rendered throws `RangeError`. This covers `display: none`, a detached host, `visibility: hidden`, a closed `<details>`, `content-visibility: hidden`, and `hidden="until-found"`, and the check is `checkVisibility({ visibilityProperty: true })`. There is no fallback path, so a browser without `checkVisibility` throws `TypeError`, and in a browser that ignores `visibilityProperty`, a `visibility: hidden` board becomes a scene whose card names are `card`. Chromium, Firefox, and WebKit support both. A `display: contents` root is drawn. The `innerText` of an unrendered element equals its `textContent`, so card text lines run together and the scene differs from the screen. `visible: true` also throws `RangeError`, and the scene is always the whole board.
- Scope. The whole board, without screen scroll and virtualization. The scene draws the column heads (card count, WIP limit and state text, limit state underline), the lane heads (card count), and for each lane its cells and all of their cards in board order (`sort`, then rank order). A cell's height is the larger of the height that fits all its cards and the screen `laneHeight`, and the lanes below move down by the added amount. A collapsed column is a 48px-wide cell without cards, and a collapsed lane is its head only. Cards hidden by the filter are left out, as on screen.
- Position. Items are placed with the same sizes as the screen grid (column width, collapsed column 48px, gap and padding 8px, head 40px, lane head 36px, `cardHeight`, `laneHeight`), so cell and card boxes are within 1px of the screen. With `cardHeight: 'auto'` the scene function measures every card at the column width, those not on screen too, and draws it that tall. Without the `card` option a card is taller than on screen when its text in the scene's font needs more room, so no text is cut. With it, `box` is the screen's box. Where scrollbars take room in a cell, the screen's cards are narrower than the scene's and can be taller. The scene coordinate origin is the start-side top corner of the grid, and the width is the sum of the columns (the extra space from `min-width: 100%` of the screen grid is not included).
- Card text. The `card` option (`(ctx) => SceneItem[]`, where `ctx` is `{ id, record, index, box }` and `box` is the card box in scene coordinates) draws inside the card box in place of the screen `card` factory. Without it, the scene draws the text that the screen `card` factory writes. The scene function builds one factory view in a temporary element inside the board root, calls `update(record, index)` for each card, reads the `innerText` lines, then calls `destroy` on the view and removes the element (synchronous, never rendered on screen). The temporary DOM changes of one call are recorded inside the board root as two childList records for adding and removing the element, the changes the factory writes on creation, and the changes `update` writes for each card. A consumer with a MutationObserver on the board receives these records. Each line is wrapped as 13px text within the card width and clipped to the card box. A view that writes text after `update` (a framework wrapper portal and so on) writes that text immediately with `flush()` of `CardView`. The scene function calls `flush` after `update` if it exists, then reads. The card views of the React, Vue, and Svelte wrappers have `flush`, so call the scene function outside the framework's render and effects (in an event handler and so on). If it is called in the same handler after changing a prop that recreates the board, `flush` renders that update first and the temporary element ends up outside the document, so the call throws `RangeError`. Call it after the board is recreated. The relation count (`⇄ N`) and the `cardDate` date text (the range text with `cardEnd`, in the `--fs-kb-late` color for an overdue card) are drawn at their screen positions regardless of the template.
- Accessible structure. The whole board is a figure with the board accessible name (`label`, else `messages.board`). Column and lane heads are paragraphs with the `aria-label` text of the screen heads. A cell is a figure with the screen cell `aria-label`. A card is a figure with the screen card name (the card text lines, `messages.overdue` for an overdue card, and the date joined with `, `, else `messages.card`). The scene `title` defaults to the board accessible name.
- Color. `theme: 'screen'` (default) uses the computed `--fs-kb-*` CSS variables of the board root, and `'default'` uses the screen defaults. A short hex such as `#fff` is expanded to the `#ffffff` form that the PDF writer reads. Selection, focus, relation highlight, drag, drop position, notices, the editor, collapse buttons, and shadows are not drawn.
- RTL. The scene uses the direction the board read at creation, so the scene of an RTL host is `direction: 'rtl'` and is mirrored like the screen, with columns placed from the right and so on. `toPdf` draws an RTL scene in bidirectional order.
- Page break positions. Rows break below the head, below a lane head, between cards, and below a cell. With `cardHeight: 'auto'` they break only between cards where no other column has a card. A stretch longer than the page with no such place is cut at the end of the page, as a cell too tall for one page is. Columns break at the middle of the gap between columns. The repeated head is the column head (`repeat.top` 40).

## Icons

Buttons and toggles draw `currentColor` inline SVG icons instead of text symbols (`aria-hidden`; the button holds the name). The names drawn are `chevron-right` (column and lane toggles), `chevron-down` (editor selects), `x` (removing a relation in the card editor), and the icons of the default card (Default card section). The `icons` option (`Partial<Record<IconName, string>>`, SVG path data or an SVG fragment) overrides some names; a missing name takes the preset icon set that `applyPreset` put on an ancestor root, else the default `line`. Size `--fs-icon-size`, stroke width `--fs-icon-stroke`. When the preset changes, attached icons are drawn again. The option is read at creation, so changing it in a wrapper recreates the board.

## Rows in the first HTML

`kanbanFirstView(options)` gives the rows as an HTML table for a page a server sends, and the framework components do it with `firstView`. With `cardHeight: 'auto'` each card there is as tall as its text. See [`flowact/first-view`](https://github.com/flowaction/flowact/blob/main/packages/first-view/README.md).

## Strict CSP

Strict CSP support: works under `style-src 'self'`. No inline styles. The default CSS is not a `<style>` element but a `CSSStyleSheet` added once per root and text to `adoptedStyleSheets` of the container's root node (the document or a shadow root), and positions and sizes are written through CSSOM (`el.style`). So the rules also reach a container inside a shadow root. Destroying one instance keeps the rules another instance on the same root uses. The Svelte wrapper sets the host height through CSSOM, not a `style` attribute in its markup.

## Locking edits

`readOnly` locks the whole board when `true`, or one record at a time when a function. A locked card is not dragged by pointer, touch or keyboard and opens no editor, and the live region reads why. Selecting, opening and reading out are unchanged, it is not announced as `disabled` to a screen reader, and the app's own buttons and fields drawn inside the card keep their keys. A locked card among the selected ones is left behind while the rest move.

`canDrop({ record, to })` asks whether the record may go in that cell. It is asked while a drag runs and at each keyboard step, and only when the cell changes. Only `to.column` and `to.lane` are filled. The board's own rules, a WIP limit among them, are asked first, so the app is asked only about cells the board allows. A refused cell is drawn with `data-drop="blocked"` and reported as `MoveRefusal`'s `not-allowed`.

## Source notice

The icon paths in `src/icons.ts` come from Lucide `lucide-static` 1.94.0 (ISC), a copy that `tools/icons.mjs` makes from the `line` set of `flowact/theme`. Icons derived from Feather (chevrons, `x`, `plus`, `calendar`, `clock`, and others) are MIT. The tarball `LICENSE` text follows.

```text
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
