/** How a person writes a number: one reader for the cells of a file, and for what is typed, pasted, or filtered in a view. */
import type { ImportReading } from './import.ts';

/** What a text is in each way it can be read, and whether that has to be asked. */
export interface Ways<V> {
  readonly ways: Partial<Record<ImportReading, V>>;
  readonly asks: boolean;
}

/** No date or number is longer, and the patterns below take seconds on a cell of many thousand spaces. */
export const MAX_VALUE = 100;

const POINT = /^[+-]?(?:[1-9]\d{0,2}(?:,\d{2,3})*,\d{3}|\d+)?(?:\.\d+)?$/;
const COMMA = /^[+-]?(?:[1-9]\d{0,2}(?:\.\d{3})+|\d+)?(?:,\d+)?$/;
const SPACED = /^([+-]?\d{1,3}(?:[\s'’]\d{3})+)([.,]\d+)?$/;

const SMALL = /^[+-]?\d(?:\.\d{1,16})?e-\d{1,3}$/i;

/** The number a text with a decimal point stands for, or undefined where a number cannot hold all of its digits, as with that of a card. */
function held(text: string): number | undefined {
  const value = Number(text);
  const [whole = '', part = ''] = text.replace(/^[+-]?0*/, '').split('.');
  const rest = part.replace(/0+$/, '');
  if ((whole + rest).replace(/^0+/, '').length <= 15) return value;
  // A program writes a fraction with up to 17 digits, and those come back as they were.
  return whole.length <= 15 && String(Math.abs(value)) === `${whole || '0'}.${rest}` ? value : undefined;
}

export function numberWays(given: string): Ways<number> {
  if (SMALL.test(given)) return { ways: { point: Number(given), ...(!given.includes('.') && { comma: Number(given) }) }, asks: false };
  const text = given.replace(/^([+\-−]?)\s*\p{Sc}\s*|\s*\p{Sc}$/gu, '$1').replace('−', '-').replace(SPACED, (_, whole: string, rest = '') => whole.replace(/[\s'’]/g, '') + rest);
  if (!/\d/.test(text)) return { ways: {}, asks: false };
  const ways: Partial<Record<ImportReading, number>> = {};
  const put = (reading: 'point' | 'comma', plain: string): void => {
    const value = held(plain);
    if (value !== undefined) ways[reading] = value;
  };
  if (POINT.test(text)) put('point', text.replaceAll(',', ''));
  if (COMMA.test(text)) put('comma', text.replaceAll('.', '').replace(',', '.'));
  return { ways, asks: ways.point !== undefined && ways.comma !== undefined && ways.point !== ways.comma };
}

/** A number in a text. */
export interface NumberInText {
  /** The number as the locale writes it. Undefined where the digits are not written that way, or can be read in two ways. */
  readonly value: number | undefined;
  /** What stands beside the digits, without spaces, the sign and the brackets: `€`, `%`, `kg`, or ''. The number is as written, so `12%` is 12. */
  readonly unit: string;
  /** Every number the digits can stand for in some locale: 1.234 and 1234 for `1.234`. */
  readonly ways: readonly number[];
}

export interface NumberReader {
  /** The number in `text`, or undefined for a text without a digit. */
  read(text: string): NumberInText | undefined;
  /** The number with the decimal sign of the locale, every digit it has and no group separators. `read` gives the same number back. */
  write(value: number): string;
}

/** Marks that turn the direction of a text and have no meaning in a number. */
const DIRECTION = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
/** What a Japanese or Chinese keyboard writes for `!` to `~`. */
const WIDE = /[\uff01-\uff5e]/g;
const escaped = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Undefined where a number cannot hold the digits of `plain`, which has a point and no groups: 12345678901234567 would be stored as another number. */
function exact(plain: string): number | undefined {
  const value = Number(plain);
  if (!Number.isFinite(value)) return undefined;
  const [digits = ''] = plain.split(/e/i);
  const [whole = '', part = ''] = digits.replace(/^0+(?=\d)/, '').split('.');
  const rest = part.replace(/0+$/, '');
  if ((whole + rest).replace(/^0+/, '').length <= 15 || String(value) === whole + (rest && `.${rest}`) + plain.slice(digits.length)) return value;
  return rest === '' && digits === plain && BigInt(whole || '0') === BigInt(value) ? value : undefined;
}

/**
 * Reads and writes numbers as `locale` does, the runtime's without one. A text that the locale does not write is not
 * guessed at: `1.5` is no number in `de-DE`, and `1.234` is none in `fr-FR`, which has no use for that point. Groups may
 * also stand apart with spaces or apostrophes, a minus may be a hyphen or a minus sign, and brackets around an amount
 * make it negative.
 */
export function numberReader(locale?: string): NumberReader {
  const format = new Intl.NumberFormat(locale);
  const parts = format.formatToParts(12_345.6);
  const decimal = parts.find((p) => p.type === 'decimal')?.value ?? '.';
  // Austria writes `12 345,6` and `€ 12.345,60`.
  const groups = [parts, new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).formatToParts(12_345.6)].flatMap((all) => all.find((p) => p.type === 'group')?.value ?? []);
  const comma = decimal === ',';
  const { numberingSystem } = format.resolvedOptions();
  const digit = new Intl.NumberFormat(locale, { useGrouping: false, numberingSystem });
  const digits = new Map(Array.from({ length: 10 }, (_, i) => [digit.format(i), String(i)]));
  const plain = new RegExp(`^(?:\\d+(?:${escaped(decimal)}\\d*)?|${escaped(decimal)}\\d+)(?:e[+-]?\\d+)?$`, 'i');

  const number = (core: string): Pick<NumberInText, 'value' | 'ways'> => {
    if (plain.test(core)) {
      const value = exact(core.replace(decimal, '.'));
      // Without its groups, a text of another locale may still be meant: the caller that knows better looks at `ways`.
      return { value, ways: [...new Set([value, ...Object.values(numberWays(core).ways)])].filter((n) => n !== undefined) };
    }
    const own = [...core].map((c) => (c === decimal && !comma ? '.' : groups.includes(c) && !/[.,]/.test(c) ? ' ' : c)).join('');
    const { ways, asks } = numberWays(own);
    const value = asks && !groups.some((g) => core.includes(g)) ? undefined : ways[comma ? 'comma' : 'point'];
    return { value, ways: Object.values(ways) };
  };
  return {
    read(given) {
      const wide = given.replace(DIRECTION, '').replace(WIDE, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
      if (wide.length > MAX_VALUE) return undefined;
      const text = Array.from(wide, (c) => digits.get(c) ?? c).join('').replace('٪', '%').trim();
      let from = text.search(/\d/);
      if (from < 0) return undefined;
      let to = text.length;
      while (!/\d/.test(text[to - 1]!)) to--;
      if (text[from - 1] === decimal) from--;
      if (text[to] === decimal) to++;
      let [head, tail] = [text.slice(0, from), text.slice(to)];
      let less = false;
      const signs = head.match(/[-+\u2212]/g) ?? [];
      if (signs.length === 1) {
        less = signs[0] !== '+';
        head = head.replace(signs[0], '');
      } else if (!signs.length && /\(/.test(head) && /\)/.test(tail)) {
        less = true;
        head = head.replace('(', '');
        tail = tail.replace(')', '');
      }
      const { value, ways } = number(text.slice(from, to));
      const signed = (n: number): number => (less ? -n : n);
      return { value: value === undefined ? undefined : signed(value), unit: (head + tail).replace(/\s/g, ''), ways: ways.map(signed) };
    },
    write: (value) => String(value).replace('.', decimal),
  };
}
