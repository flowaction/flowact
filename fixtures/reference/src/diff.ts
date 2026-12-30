const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Leaf paths, joined with `.`, where `a` and `b` differ; a key present on one side only counts. */
export function changedPaths(a: unknown, b: unknown, at = ''): string[] {
  if (Object.is(a, b)) return [];
  if (!isObject(a) || !isObject(b) || Array.isArray(a) !== Array.isArray(b)) return [at];
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].flatMap((k) => changedPaths(a[k], b[k], at ? `${at}.${k}` : k));
}
