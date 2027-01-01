/** Conditional formats of an XLSX sheet (ECMA-376 Part 1, 18.3.1.18): a part of its own, which `toXlsx` runs through the sheet. */
import { columnLetter, type CellStyle, type ConditionalFormats, type HexColor, type SheetRange } from './sheet.ts';
import { areaRef, argb, int, intern, oneOf, xmlAttr, xmlText, type WriteConditions } from './xlsx.ts';

/** What a conditional format gives the cells it is true for, over their own look. */
export type ConditionalStyle = Pick<CellStyle, 'bold' | 'italic' | 'fill' | 'color'>;

/**
 * A look the spreadsheet gives cells by their value and keeps in step with it. Where two of them set the same thing,
 * the first in the list goes first.
 */
export type ConditionalFormat = {
  /** The cells it is for, as one or more blocks. */
  readonly ranges: readonly SheetRange[];
} & (
  | {
      /** The cells that compare so with `value`, or with `between` lie from it to `to`. A date is its serial number (`dateSerial`). */
      readonly kind: 'compare';
      readonly op: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'atLeast' | 'atMost' | 'between';
      readonly value: number | string;
      readonly to?: number | string;
      readonly style: ConditionalStyle;
    }
  | { readonly kind: 'text'; readonly op: 'contains' | 'notContains' | 'startsWith' | 'endsWith'; readonly text: string; readonly style: ConditionalStyle }
  /** The cells a formula is true for, such as `LEN(B2)=0`, written for the first cell of the first range. Never build one from text a user typed. */
  | { readonly kind: 'formula'; readonly formula: string; readonly style: ConditionalStyle }
  /** The `count` largest cells, or the smallest. Cells equal to the last one count too. */
  | { readonly kind: 'rank'; readonly count: number; readonly pick?: 'largest' | 'smallest'; readonly style: ConditionalStyle }
  | { readonly kind: 'average'; readonly side: 'over' | 'under'; readonly style: ConditionalStyle }
  /** Fills each cell by its place between the smallest value and the largest, with the second of three colours halfway. */
  | { readonly kind: 'scale'; readonly colors: readonly [HexColor, HexColor] | readonly [HexColor, HexColor, HexColor] }
  /** A bar in the cell, from zero to its value. */
  | { readonly kind: 'bar'; readonly color: HexColor }
);

const COMPARE = { equals: 'equal', notEquals: 'notEqual', greaterThan: 'greaterThan', lessThan: 'lessThan', atLeast: 'greaterThanOrEqual', atMost: 'lessThanOrEqual', between: 'between' } as const;
const X14 = 'xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main"';

const lookXml = ({ bold, italic, fill, color }: ConditionalStyle): string => {
  const font = (bold ? '<b/>' : '') + (italic ? '<i/>' : '') + (color === undefined ? '' : `<color rgb="${argb(color)}"/>`);
  return `<dxf>${font && `<font>${font}</font>`}${fill === undefined ? '' : `<fill><patternFill patternType="solid"><fgColor rgb="${argb(fill)}"/><bgColor rgb="${argb(fill)}"/></patternFill></fill>`}</dxf>`;
};

/**
 * The conditional formats of a sheet, and what goes into its extension list: the 2007 bar has no axis and no room for
 * a negative value, so each one names a 2010 bar there, which programs that know none leave out.
 */
function conditionalXml(formats: readonly ConditionalFormat[], looks: Map<string, number>): readonly [string, string] {
  const bars: string[] = [];
  const text = (s: string) => `"${s.replaceAll('"', '""')}"`;
  const term = (v: number | string | undefined): string => {
    if (v === undefined || (typeof v === 'number' && !Number.isFinite(v))) throw new RangeError(`a conditional format compares with a finite number or a text, got ${v}`);
    return `<formula>${xmlText(typeof v === 'number' ? String(v) : text(v))}</formula>`;
  };
  const xml = formats.map((f, i) => {
    const [first] = f.ranges;
    if (!first) throw new RangeError('a conditional format needs a range');
    const at = columnLetter(first.col) + (first.row + 1);
    const rule = (type: string, attrs: string, inner: string) => `<cfRule type="${type}"${'style' in f ? ` dxfId="${intern(looks, lookXml(f.style))}"` : ''} priority="${i + 1}"${attrs}>${inner}</cfRule>`;
    const made = (): string => {
      switch (f.kind) {
        case 'compare':
          return rule('cellIs', ` operator="${oneOf(Object.values(COMPARE), COMPARE[f.op], 'op')}"`, term(f.value) + (f.op === 'between' ? term(f.to) : ''));
        case 'text': {
          // SEARCH ignores case as the other three do, and reads `?`, `*` and `~` as more than themselves.
          const find = `SEARCH(${text(f.text.replace(/[~?*]/g, '~$&'))},${at})`;
          const end = (side: string) => `${side}(${at},${f.text.length})=${text(f.text)}`;
          const [type, op, formula] = { contains: ['containsText', 'containsText', `NOT(ISERROR(${find}))`], notContains: ['notContainsText', 'notContains', `ISERROR(${find})`], startsWith: ['beginsWith', 'beginsWith', end('LEFT')], endsWith: ['endsWith', 'endsWith', end('RIGHT')] }[f.op] as [string, string, string];
          return rule(type, ` operator="${op}" text="${xmlAttr(f.text)}"`, `<formula>${xmlText(formula)}</formula>`);
        }
        case 'formula':
          return rule('expression', '', `<formula>${xmlText(f.formula)}</formula>`);
        case 'rank':
          return rule('top10', `${f.pick === 'smallest' ? ' bottom="1"' : ''} rank="${int(f.count, 1, 1000, 'count')}"`, '');
        case 'average':
          return rule('aboveAverage', f.side === 'under' ? ' aboveAverage="0"' : '', '');
        case 'scale': {
          const stops = f.colors.length === 3 ? ['type="min"', 'type="percent" val="50"', 'type="max"'] : ['type="min"', 'type="max"'];
          return rule('colorScale', '', `<colorScale>${stops.map((s) => `<cfvo ${s}/>`).join('')}${f.colors.map((c) => `<color rgb="${argb(c)}"/>`).join('')}</colorScale>`);
        }
        case 'bar': {
          const color = `rgb="${argb(f.color)}"`;
          const id = `{00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}}`;
          bars.push(
            `<x14:conditionalFormatting xmlns:xm="http://schemas.microsoft.com/office/excel/2006/main"><x14:cfRule type="dataBar" id="${id}"><x14:dataBar minLength="0" maxLength="100" gradient="0"><x14:cfvo type="autoMin"/><x14:cfvo type="autoMax"/><x14:negativeFillColor ${color}/><x14:axisColor rgb="FF808080"/></x14:dataBar></x14:cfRule><xm:sqref>${f.ranges.map((r) => areaRef(r)).join(' ')}</xm:sqref></x14:conditionalFormatting>`,
          );
          return rule('dataBar', '', `<dataBar><cfvo type="min"/><cfvo type="max"/><color ${color}/></dataBar><extLst><ext ${X14} uri="{B025F937-C7B1-47D3-B67F-A62EFF666E3E}"><x14:id>${id}</x14:id></ext></extLst>`);
        }
      }
    };
    return `<conditionalFormatting sqref="${f.ranges.map((r) => areaRef(r)).join(' ')}">${made()}</conditionalFormatting>`;
  });
  return [xml.join(''), bars.length ? `<extLst><ext ${X14} uri="{78C0D931-6437-407d-A8EE-F0AAD7539E65}"><x14:conditionalFormattings>${bars.join('')}</x14:conditionalFormattings></ext></extLst>` : ''];
}

/** Conditional formats for `Sheet.conditionalFormats`, the first one first. An empty list writes none. */
export function conditionalFormats(formats: readonly ConditionalFormat[]): ConditionalFormats {
  const write: WriteConditions = (looks) => conditionalXml(formats, looks);
  return write as unknown as ConditionalFormats;
}
