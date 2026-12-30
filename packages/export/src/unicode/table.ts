/**
 * Readers for the tables `tools/ucd-tables.mjs` writes beside this file: comma-separated base 36 numbers, decoded on
 * first use.
 */
const unpack = (data: string): number[] => data.split(',').map((n) => parseInt(n, 36));

/**
 * Lookup over ascending runs of code points sharing one value. `data` holds per run the distance of its first code
 * point from the previous run's and the index of its value in `names`.
 */
export function rangeTable<T extends string>(names: string, data: string): (codePoint: number) => T {
  let starts: Uint32Array | undefined;
  let values: T[] = [];
  return (codePoint) => {
    if (!starts) {
      const list = names.split(' ') as T[], numbers = unpack(data);
      starts = new Uint32Array(numbers.length / 2);
      values = new Array<T>(starts.length);
      for (let i = 0, at = 0; i < starts.length; i++) {
        starts[i] = at += numbers[2 * i]!;
        values[i] = list[numbers[2 * i + 1]!]!;
      }
    }
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid]! <= codePoint) lo = mid;
      else hi = mid - 1;
    }
    return values[lo]!;
  };
}

/** Code point pairs. `data` holds per pair the distance of its first code point from the previous pair's and the offset of the second from the first. */
export function pairTable(data: string): () => ReadonlyMap<number, number> {
  let map: Map<number, number> | undefined;
  return () => {
    if (!map) {
      const numbers = unpack(data);
      map = new Map();
      for (let i = 0, at = 0; i < numbers.length; i += 2) map.set((at += numbers[i]!), at + numbers[i + 1]!);
    }
    return map;
  };
}
