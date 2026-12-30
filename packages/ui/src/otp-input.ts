import { INPUT_CSS, type FieldSize } from './input.ts';

export interface OtpInputProps {
  value?: string;
  defaultValue?: string;
  /** How many characters the code has. 6 unless said, or the sum of `groups`. */
  length?: number;
  /** How many boxes stand together, `[3, 3]` for one. */
  groups?: readonly number[];
  /** What is between two groups. A short line unless said. */
  separator?: string;
  /** Which characters it takes: digits unless said. A regular expression is asked about each one. */
  pattern?: 'digits' | 'letters' | 'alphanumeric' | RegExp;
  /** Shows a dot for each character. */
  masked?: boolean;
  /** One character that stands in each empty box. */
  placeholder?: string;
  size?: FieldSize;
  /** `one-time-code` unless said, so a phone offers the code it was sent. */
  autoComplete?: string;
  name?: string;
  form?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  /** Outside a Field, marks the control as wrong. */
  invalid?: boolean;
}

/** The numbers of the boxes, group by group. */
export function otpGroups(props: Pick<OtpInputProps, 'length' | 'groups'>): number[][] {
  const length = props.length ?? (props.groups?.length ? props.groups.reduce((sum, n) => sum + n, 0) : 6);
  const out: number[][] = [];
  let at = 0;
  for (const size of [...(props.groups ?? []), Infinity]) {
    const group: number[] = [];
    while (group.length < size && at < length) group.push(at++);
    if (group.length) out.push(group);
  }
  return out;
}
/** What a box shows. The input over the boxes holds the code itself. */
export const otpChar = (props: Pick<OtpInputProps, 'masked' | 'placeholder'>, char: string | null): string => (char === null ? (props.placeholder ?? '') : props.masked ? '•' : char);

export const OTP_INPUT_CSS =
  INPUT_CSS +
  '.fs-otp{--_h:var(--fs-control-md);display:inline-flex;align-items:center;gap:8px;max-width:100%;color:var(--fs-fg)}.fs-otp[data-size="sm"]{--_h:var(--fs-control-sm)}.fs-otp[data-size="lg"]{--_h:var(--fs-control-lg)}' +
  // `data-` attributes of the library say which box typing goes to. The boxes are only drawn, so no ARIA is on them.
  '.fs-otp-group{display:flex;gap:6px;min-width:0}.fs-otp-box{position:relative;display:flex;align-items:center;justify-content:center;flex:0 1 var(--_h);min-width:0;width:var(--_h);height:var(--_h);padding:0;font-weight:600;font-variant-numeric:tabular-nums}.fs-otp-box:not([data-filled]){color:var(--fs-muted-fg);font-weight:400}.fs-otp-box[data-active]{border-color:var(--fs-field-focus-border);--_focus:var(--fs-field-focus);z-index:1}' +
  '.fs-otp-box[data-fake-caret]{color:transparent}.fs-otp-box[data-fake-caret]::after{content:"";position:absolute;width:1px;height:45%;background:var(--fs-fg);animation:fs-otp-caret 1s step-end infinite}@keyframes fs-otp-caret{50%{opacity:0}}@media (prefers-reduced-motion:reduce){.fs-otp-box::after{animation:none}}' +
  '.fs-otp:has([aria-invalid="true"]) .fs-otp-box{border-color:var(--fs-danger);--_shadow:var(--fs-field-invalid)}.fs-otp:has(input:disabled){opacity:.5}.fs-otp:has(input[readonly]) .fs-otp-box{background:var(--fs-muted)}' +
  '.fs-otp-sep{flex:none;color:var(--fs-muted-fg)}.fs-otp-sep:empty{width:10px;height:2px;border-radius:1px;background:var(--fs-border-strong)}' +
  '@media (forced-colors:active){.fs-otp-box[data-active]{outline:2px solid Highlight;outline-offset:1px}}';
