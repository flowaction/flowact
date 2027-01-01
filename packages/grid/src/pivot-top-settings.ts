/** The pivot panel's settings of which members a level shows (`GridPivotLevel` `keep`). Nothing here is in a panel that does not pass `pivotTopSettings`. */
import { DEFAULT_PIVOT_TOP_PANEL_MESSAGES, type PivotTopPanelMessages } from './messages.ts';
import type { GridPivotKeep } from './pivot.ts';

declare const settingsBrand: unique symbol;
/** The `topMembers` option's type, a function whose shape is internal: `pivotTopSettings` is its one value. */
export type PivotTopSettings = ((internal: never) => unknown) & { readonly [settingsBrand]: true };

interface TopLevel {
  readonly doc: Document;
  /** The field's name. */
  readonly name: string;
  /** The level's `keep` now. */
  readonly keep: () => GridPivotKeep | undefined;
  /** What members are ranked by, by `GridPivotKeep.by`. */
  readonly names: readonly string[];
  /** A labelled select in the dialog, after those before it. */
  readonly choice: <T extends string>(label: string, all: readonly T[], current: T, name: (v: T) => string, taken: (v: T) => boolean, pick: (v: T) => void) => HTMLElement;
  readonly add: (el: HTMLElement) => void;
  readonly set: (keep: GridPivotKeep | undefined, said: string) => void;
}

const PICKS = ['all', 'largest', 'smallest'] as const;
const REST = ['group', 'hide', 'drop'] as const;
const COUNT = 10;
const MAX_COUNT = 10_000;

const settings = (given: Partial<PivotTopPanelMessages>) => {
  const msgs = { ...DEFAULT_PIVOT_TOP_PANEL_MESSAGES, ...given };
  return {
    text: (level: string, { count, pick = 'largest' }: GridPivotKeep): string => msgs.topLevel(level, count, pick),
    draw({ doc, name, keep, names, choice, add, set }: TopLevel): void {
      const now = keep();
      const put = (next: Partial<GridPivotKeep> | null): void => {
        const all: GridPivotKeep | undefined = next === null ? undefined : { count: COUNT, ...keep(), ...next };
        set(all, msgs.topSet(name, all?.count ?? null, all?.pick ?? 'largest', names[all?.by ?? 0] ?? '', all?.others ?? 'group'));
        for (const el of more) el.hidden = !all;
      };
      choice(msgs.topMembers, PICKS, now ? (now.pick ?? 'largest') : 'all', msgs.topPick, () => false, (pick) => put(pick === 'all' ? null : { pick }));
      const count = doc.createElement('label');
      count.className = 'fs-pivot-choice';
      const field = doc.createElement('span');
      field.className = 'fs-field';
      const box = doc.createElement('input');
      box.type = 'number';
      box.min = '1';
      box.max = String(MAX_COUNT);
      box.step = '1';
      box.value = String(now?.count ?? COUNT);
      box.addEventListener('change', () => {
        const n = Math.min(Math.max(Math.round(box.valueAsNumber) || keep()?.count || COUNT, 1), MAX_COUNT);
        box.value = String(n);
        if (n !== keep()?.count) put({ count: n });
      });
      field.append(box);
      count.append(msgs.topCount, field);
      add(count);
      const more: readonly HTMLElement[] = [
        count,
        choice(msgs.topBy, names.map((_, i) => String(i)), String(now?.by ?? 0), (i) => names[Number(i)]!, () => false, (i) => put({ by: Number(i) })),
        choice(msgs.topOthers, REST, now?.others ?? 'group', msgs.topRest, () => false, (others) => put({ others })),
      ];
      for (const el of more) el.hidden = !now;
    },
  };
};
export type TopSettings = typeof settings;

/** The `topMembers` option of `createPivotPanel`. */
export const pivotTopSettings = settings as unknown as PivotTopSettings;
