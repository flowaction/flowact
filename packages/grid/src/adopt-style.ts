export { onThemeChange, readDensity } from '@flowact/dom';
export { adoptStyle } from '@flowact/ui-css';

/**
 * Shared theme font tokens with no fallback: an unset token leaves the declaration invalid at computed-value time, so
 * these inherited properties inherit the page font as they did before any theme.
 */
export const THEME_FONT = 'font-family:var(--fs-font);font-size:calc(100% * var(--fs-text-scale));letter-spacing:var(--fs-letter-spacing)';
