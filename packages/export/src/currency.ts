/**
 * A number format code (`CellStyle.formatCode`) that writes a currency as the locale does: where the sign stands, the
 * space beside it, how many decimals, and where the minus goes. `currencyFormat('EUR', 'de-DE')` is `#,##0.00 "€"`, with
 * a no-break space. The separators are not in the code: each program writes those of whoever opens the file, in groups
 * of three. Without `locale` that of the runtime. Throws a RangeError for text that is no currency code.
 */
export function currencyFormat(currency: string, locale?: string): string {
  const nf = new Intl.NumberFormat(locale, { style: 'currency', currency });
  const code = (n: number): string => {
    const parts = nf.formatToParts(n);
    const decimals = parts.find((p) => p.type === 'fraction')?.value.length ?? 0;
    let number = `#,##0${decimals ? `.${'0'.repeat(decimals)}` : ''}`;
    let out = '';
    for (const { type, value } of parts) {
      if (type === 'integer') {
        out += number;
        number = ''; // The groups after the first are in it.
      } else if (type !== 'group' && type !== 'decimal' && type !== 'fraction') out += `"${value.replaceAll('"', '')}"`;
    }
    return out.replaceAll('""', '');
  };
  const plus = code(1);
  const minus = code(-1);
  // A format of one section puts a minus in front by itself.
  return minus === `"-"${plus}` || minus === `"-${plus.slice(1)}` ? plus : `${plus};${minus}`;
}
