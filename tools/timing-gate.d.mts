/** `node:assert/strict` checks for timing thresholds. FLOWACT_TIMING=report logs a failed one instead of throwing. */
export declare const timing: {
  ok(value: unknown, message?: string): void;
  equal(actual: unknown, expected: unknown, message?: string): void;
  deepEqual(actual: unknown, expected: unknown, message?: string): void;
};
