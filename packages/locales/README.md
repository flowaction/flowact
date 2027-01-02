# flowact/locales: language packs

A language pack holds every text the views and the basic UI write by themselves, on screen and for a screen reader, in one language. It is plain data, one module per language. An app that imports no pack gets none of this in its bundle.

| Language | Import | Checked by a native reader |
|---|---|---|
| English | nothing to import, the default. `import { en } from 'flowact/locales/en'` for an English part of a page in another language | the texts the others are made from |
| German | `import { de } from 'flowact/locales/de'` | No |
| Spanish | `import { es } from 'flowact/locales/es'` | No |
| French | `import { fr } from 'flowact/locales/fr'` | No |
| Japanese | `import { ja } from 'flowact/locales/ja'` | No |
| Korean | `import { ko } from 'flowact/locales/ko'` | No |
| Simplified Chinese | `import { zhCN } from 'flowact/locales/zh-CN'` | No |

The project translates the texts itself. "No" in the last column means that nobody who reads the language natively has checked them yet.

## Use

In a framework, `Language` (the `fsLanguage` directive in Angular) gives a pack to the components in it, popups included.

```tsx
'use client';

import { Gantt, Language, Select } from 'flowact/react';
import { ko } from 'flowact/locales/ko';

<Language pack={ko}>
  <Select items={items} />
  <Gantt store={store} fields={fields} columns={columns} />
</Language>
```

| Rule | Detail |
|---|---|
| What it sets | The default of every `messages` option, and of `locale`, which dates and numbers follow. A view in it also gets the texts of its time editors and of its links |
| What wins | A `messages` or `locale` given to a component itself, key by key. An inner `Language` wins over an outer one |
| `locale` | The tag of the pack unless given, so `<Language pack={ko} locale="ko-KR-u-hc-h23">` changes the notation alone. Without `pack` it sets the locale alone |
| A pack of your own | A set or a text it leaves out is in English. Type it as `LanguageTexts`, which a text added by a minor release does not break. `LanguagePack` is the complete one |
| `lang` | The element `Language` draws carries the tag of the pack. Popups, such as the list of a Select, a menu, or a dialog, are drawn inside that element and take it too. The rest of the page does not: when all of it is in this language, set `lang` on `<html>` as well |
| Server rendering | Nothing is global. One server renders two languages at the same time |
| React Server Components | A pack holds functions, which cannot pass from a server component to a client one. Write `Language` and the import of the pack in a file with `'use client'` |

Without a framework, pass the sets as options. The keys are the same.

| View | Options |
|---|---|
| Grid, Scheduler, Kanban, Timeline view | `messages` with the set of its name (`ko.grid`), and `timeEditorMessages: ko.timeEditor` |
| Gantt | `messages: ko.gantt`, `timeEditorMessages: ko.timeEditor`, and `gridMessages: ko.grid` for its table |
| Graph, Chart | `messages` with the set of its name |
| `checkRows`, `importRefusal` of `flowact/export` | `messages: ko.fileImport` |
| Plot | `messages: ko.plot`, and `partMessages: ko.plotParts` for its series |

```ts
import { createGantt } from 'flowact/gantt';
import { createGrid } from 'flowact/grid';
import { ko } from 'flowact/locales/ko';

createGrid(el, { source, columns, locale: ko.locale, messages: ko.grid, timeEditorMessages: ko.timeEditor });
createGantt(el, { store, fields, columns, locale: ko.locale, messages: ko.gantt, gridMessages: ko.grid, timeEditorMessages: ko.timeEditor });
```

A function the app calls itself is outside every component, so it takes its set by option in a framework too: `pert({ messages: ko.pert })`, `sparkline(el, values, { messages: ko.chart })`, and the `header` of `wbsColumn`, `assignmentColumn`, `durationColumn`, `predecessorColumn`, and `baselineColumn`.

## Add a language

1. Copy `src/ko.ts` to `src/<tag>.ts`, where `<tag>` is the language tag (`de`, `pt-BR`), and rename its one export to match.
2. Set `locale` to the tag, and translate every text. The type `LanguagePack` is made from the English defaults, so a missing key and an extra key are type errors.
3. Run `pnpm --filter @flowact/locales typecheck` and `pnpm --filter @flowact/locales test`. The test finds every file in `src` and fails on a missing key, a text still in English, an empty text, and a function that drops one of its arguments.
4. Add the language to the table above and to the guide page "Languages".

| Rule | Detail |
|---|---|
| Order of work | `src/en.ts` lists the sets by view and by component. The English of a set is in its package |
| Words | A button or a menu item is short, in the form business apps of the language use. One term for one idea in the whole pack |
| Functions | Plural forms, cases, particles, and the order of words belong in the function of the text. `Intl.PluralRules` is the way for a language with several plural forms |
| Arguments | Dates and numbers arrive as text in the locale. Do not format them again |
| Letters of lengths | The editors read what `units` writes, so its four texts must differ |

These terms return in many sets. Choose the word for each before you start.

| Group | Terms |
|---|---|
| Plan | task, summary task, milestone, link, predecessor, successor, lag, elapsed, baseline, deadline, constraint, progress, slack, critical, resource, load, over-allocated |
| Time | start, end, finish, duration, event, today, work week |
| Table | row, column, cell, filter, sort, group, pivot, total |
| Board and diagram | card, lane, node, series |
| Actions | clear, remove, delete, cancel, close, save, retry, undo, redo, expand, collapse |
| States | loading, read only, selected, empty |
