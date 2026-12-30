/**
 * `order` stably sorted by `key[order[j]]`, ascending, as a new array. A radix sort on the keys' bits: a comparator sort
 * of 50,000 points took 17 to 20 ms in V8, this 1.5 to 3 ms. Sort by a second key first to break ties of the
 * first. Keys are finite, or infinite; -0 sorts as 0.
 */
export function sortBy(order: Uint32Array, key: Float64Array): Uint32Array {
  const n = order.length;
  const f = new Float64Array(n);
  for (let j = 0; j < n; j++) f[j] = key[order[j]!]! + 0;
  // The float's bits as an unsigned number in the same order: a negative's bits flipped, a positive's sign bit set.
  let bits: Uint32Array = new Uint32Array(f.buffer);
  for (let j = 0; j < 2 * n; j += 2) {
    const high = bits[j + 1]!;
    if (high & 0x80000000) {
      bits[j] = ~bits[j]!;
      bits[j + 1] = ~high;
    } else bits[j + 1] = high | 0x80000000;
  }
  let from: Uint32Array = order;
  let to: Uint32Array = new Uint32Array(n);
  let spare: Uint32Array = new Uint32Array(2 * n);
  const count = new Uint32Array(0x10001);
  // Four passes of 16 bits, low to high; a pass where every key has the same digit moves nothing.
  for (let pass = 0; pass < 4; pass++) {
    const [word, shift] = [pass >> 1, (pass & 1) * 16];
    count.fill(0);
    for (let j = 0; j < n; j++) count[((bits[2 * j + word]! >>> shift) & 0xffff) + 1]!++;
    if (count.includes(n)) continue;
    for (let d = 1; d <= 0x10000; d++) count[d]! += count[d - 1]!;
    for (let j = 0; j < n; j++) {
      const k = count[(bits[2 * j + word]! >>> shift) & 0xffff]!++;
      to[k] = from[j]!;
      spare[2 * k] = bits[2 * j]!;
      spare[2 * k + 1] = bits[2 * j + 1]!;
    }
    [from, to] = [to, from === order ? new Uint32Array(n) : from];
    [bits, spare] = [spare, bits];
  }
  return from === order ? order.slice() : from;
}

/** 0 to `n` - 1. */
export const indices = (n: number): Uint32Array => {
  const order = new Uint32Array(n);
  for (let j = 0; j < n; j++) order[j] = j;
  return order;
};
