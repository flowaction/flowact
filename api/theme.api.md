# @flowact/theme API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export declare const ACCENTS: {
    readonly red: {
        readonly l: 0.58;
        readonly c: 0.21;
        readonly h: 25;
    };
    readonly orange: {
        readonly l: 0.66;
        readonly c: 0.19;
        readonly h: 48;
    };
    readonly amber: {
        readonly l: 0.76;
        readonly c: 0.16;
        readonly h: 75;
    };
    readonly yellow: {
        readonly l: 0.86;
        readonly c: 0.16;
        readonly h: 95;
    };
    readonly lime: {
        readonly l: 0.79;
        readonly c: 0.19;
        readonly h: 128;
    };
    readonly green: {
        readonly l: 0.6;
        readonly c: 0.16;
        readonly h: 148;
    };
    readonly emerald: {
        readonly l: 0.62;
        readonly c: 0.14;
        readonly h: 163;
    };
    readonly teal: {
        readonly l: 0.6;
        readonly c: 0.11;
        readonly h: 185;
    };
    readonly cyan: {
        readonly l: 0.66;
        readonly c: 0.12;
        readonly h: 215;
    };
    readonly sky: {
        readonly l: 0.64;
        readonly c: 0.14;
        readonly h: 237;
    };
    readonly blue: {
        readonly l: 0.56;
        readonly c: 0.19;
        readonly h: 260;
    };
    readonly indigo: {
        readonly l: 0.5;
        readonly c: 0.2;
        readonly h: 275;
    };
    readonly violet: {
        readonly l: 0.54;
        readonly c: 0.22;
        readonly h: 292;
    };
    readonly purple: {
        readonly l: 0.52;
        readonly c: 0.22;
        readonly h: 305;
    };
    readonly fuchsia: {
        readonly l: 0.6;
        readonly c: 0.25;
        readonly h: 325;
    };
    readonly pink: {
        readonly l: 0.62;
        readonly c: 0.21;
        readonly h: 355;
    };
    readonly rose: {
        readonly l: 0.6;
        readonly c: 0.21;
        readonly h: 12;
    };
    readonly brown: {
        readonly l: 0.52;
        readonly c: 0.07;
        readonly h: 55;
    };
};

export type AccentName = keyof typeof ACCENTS;

export declare const CATEGORICAL: {
    readonly suite: string[];
    readonly vivid: string[];
    readonly muted: string[];
    readonly pastel: string[];
    readonly deep: string[];
    readonly safe: string[];
    readonly 'brewer-set2': string[];
    readonly 'brewer-dark2': string[];
    readonly glacier: string[];
    readonly candy: string[];
};

export type CategoricalName = keyof typeof CATEGORICAL;

export interface CheckResult {
    readonly ok: boolean;
    readonly failures: readonly PairResult[];
    readonly exempt: readonly PairResult[];
    readonly vision: readonly VisionResult[];
    readonly checked: number;
}

export type Contrast = 'standard' | 'high';

export declare const DEFAULT_DISPLAY: Display;

export declare const DIVERGING: {
    readonly 'red-blue': string[];
    readonly 'purple-green': string[];
    readonly 'brown-teal': string[];
};

export type Deficiency = 'protan' | 'deutan' | 'tritan';

export type DensityName = 'compact' | 'standard' | 'comfortable' | 'spacious';

export interface DesignToken {
    readonly $type: string;
    readonly $value: unknown;
}

export interface DesignTokens {
    readonly fs: Readonly<Record<string, DesignToken>>;
}

export interface Display {
    readonly mode: Mode | 'system';
    readonly contrast: Contrast;
    readonly vision: 'default' | 'red-green' | 'blue-yellow';
    readonly density?: DensityName;
    readonly scale: 90 | 95 | 100 | 105 | 110;
    readonly textSize: 90 | 95 | 100 | 110 | 120;
    readonly motion: 'full' | 'reduced' | 'none';
    readonly a11y: {
        readonly underline: boolean;
        readonly patterns: boolean;
        readonly spacing: boolean;
        readonly buttonFill: boolean;
    };
    readonly output: 'screen' | 'print' | 'presentation';
}

export type DivergingName = keyof typeof DIVERGING | 'accent-gray';

export declare const FONTS: {
    readonly system: FontSet;
    readonly 'neutral-sans': FontSet;
    readonly korean: FontSet;
    readonly plex: FontSet;
    readonly humanist: FontSet;
    readonly legible: FontSet;
    readonly mono: FontSet;
    readonly 'serif-heading': FontSet;
};

export type FontName = keyof typeof FONTS;

export interface FontSet {
    readonly body: string;
    readonly heading: string;
}

export declare const GRAYS: {
    readonly neutral: {
        readonly l: 0.5;
        readonly c: 0;
        readonly h: 0;
    };
    readonly cool: {
        readonly l: 0.5;
        readonly c: 0.012;
        readonly h: 250;
    };
    readonly warm: {
        readonly l: 0.5;
        readonly c: 0.011;
        readonly h: 65;
    };
    readonly steel: {
        readonly l: 0.5;
        readonly c: 0.024;
        readonly h: 240;
    };
    readonly sand: {
        readonly l: 0.5;
        readonly c: 0.018;
        readonly h: 85;
    };
    readonly sage: {
        readonly l: 0.5;
        readonly c: 0.017;
        readonly h: 150;
    };
    readonly plum: {
        readonly l: 0.5;
        readonly c: 0.019;
        readonly h: 320;
    };
    readonly olive: {
        readonly l: 0.5;
        readonly c: 0.021;
        readonly h: 112;
    };
};

export type GrayName = keyof typeof GRAYS;

export declare const ICON_NAMES: readonly [
    "chevron-down",
    "chevron-up",
    "chevron-left",
    "chevron-right",
    "more-vertical",
    "more-horizontal",
    "x",
    "plus",
    "minus",
    "check",
    "calendar",
    "clock",
    "search",
    "filter",
    "sort-asc",
    "sort-desc",
    "arrow-up",
    "arrow-down",
    "zoom-in",
    "zoom-out",
    "reset",
    "today",
    "repeat",
    "settings",
    "grip-vertical",
    "trash",
    "pencil",
    "link",
    "alert",
    "info",
    "maximize",
    "download"
];

export declare const ITEMS: {
    readonly gray: {
        readonly l: 0.55;
        readonly c: 0.01;
        readonly h: 250;
    };
    readonly brown: {
        readonly l: 0.52;
        readonly c: 0.07;
        readonly h: 55;
    };
    readonly orange: {
        readonly l: 0.66;
        readonly c: 0.19;
        readonly h: 48;
    };
    readonly yellow: {
        readonly l: 0.76;
        readonly c: 0.16;
        readonly h: 75;
    };
    readonly lime: {
        readonly l: 0.79;
        readonly c: 0.19;
        readonly h: 128;
    };
    readonly green: {
        readonly l: 0.6;
        readonly c: 0.16;
        readonly h: 148;
    };
    readonly teal: {
        readonly l: 0.6;
        readonly c: 0.11;
        readonly h: 185;
    };
    readonly cyan: {
        readonly l: 0.66;
        readonly c: 0.12;
        readonly h: 215;
    };
    readonly sky: {
        readonly l: 0.64;
        readonly c: 0.14;
        readonly h: 237;
    };
    readonly blue: {
        readonly l: 0.56;
        readonly c: 0.19;
        readonly h: 260;
    };
    readonly indigo: {
        readonly l: 0.5;
        readonly c: 0.2;
        readonly h: 275;
    };
    readonly violet: {
        readonly l: 0.54;
        readonly c: 0.22;
        readonly h: 292;
    };
    readonly purple: {
        readonly l: 0.52;
        readonly c: 0.22;
        readonly h: 305;
    };
    readonly pink: {
        readonly l: 0.62;
        readonly c: 0.21;
        readonly h: 355;
    };
    readonly red: {
        readonly l: 0.58;
        readonly c: 0.21;
        readonly h: 25;
    };
    readonly rose: {
        readonly l: 0.6;
        readonly c: 0.21;
        readonly h: 12;
    };
};

export type IconMap = Partial<Record<IconName, string>>;

export type IconName = (typeof ICON_NAMES)[number];

export interface IconSet {
    readonly name: string;
    readonly stroke?: number;
    readonly icons: IconMap;
}

export type ItemName = keyof typeof ITEMS;

export type Mode = 'light' | 'dark' | 'dim' | 'black';

export type ModeOverride = Readonly<Record<string, string>>;

export interface Oklch {
    readonly l: number;
    readonly c: number;
    readonly h: number;
}

export interface PairResult {
    readonly fg: string;
    readonly bg: string;
    readonly ratio: number;
    readonly min: number;
    readonly exempt: boolean;
}

export interface Preset {
    readonly name: string;
    readonly gray: GrayName;
    readonly accent: AccentName | `#${string}`;
    readonly style: StyleName;
    readonly radius?: RadiusName;
    readonly font: FontName;
    readonly numeric?: 'tabular' | 'proportional';
    readonly surface?: Surface;
    readonly selection?: SelectionStyle;
    readonly chart?: {
        readonly categorical?: CategoricalName;
        readonly sequential?: SequentialName;
        readonly diverging?: DivergingName;
    };
    readonly time?: Partial<TimeStyle>;
    readonly modes?: Partial<Record<Mode, ModeOverride>>;
    readonly defaultMode?: Mode;
    readonly display?: Partial<Display>;
    readonly ui?: UiName;
    readonly icons?: IconSet;
}

export type RadiusName = '0' | '2' | '4' | '6' | '8' | '12' | '16' | 'full';

export declare const SEQUENTIAL: {
    readonly viridis: string[];
    readonly cividis: string[];
    readonly magma: string[];
    readonly blues: string[];
    readonly greens: string[];
};

export declare const STYLES: {
    readonly standard: {
        readonly radius: "6";
        readonly border: 1;
        readonly shadow: "weak";
        readonly density: "standard";
        readonly selection: "fill";
        readonly surface: "solid";
    };
    readonly sharp: {
        readonly radius: "0";
        readonly border: 1;
        readonly shadow: "none";
        readonly density: "standard";
        readonly selection: "bar";
        readonly surface: "solid";
    };
    readonly soft: {
        readonly radius: "12";
        readonly border: 0;
        readonly shadow: "medium";
        readonly density: "comfortable";
        readonly selection: "fill";
        readonly surface: "layered";
    };
    readonly flat: {
        readonly radius: "4";
        readonly border: 0;
        readonly shadow: "none";
        readonly density: "standard";
        readonly selection: "fill";
        readonly surface: "solid";
    };
    readonly outline: {
        readonly radius: "6";
        readonly border: 1.5;
        readonly shadow: "none";
        readonly density: "standard";
        readonly selection: "outline";
        readonly surface: "solid";
    };
    readonly elevated: {
        readonly radius: "8";
        readonly border: 0;
        readonly shadow: "strong";
        readonly density: "comfortable";
        readonly selection: "fill";
        readonly surface: "layered";
    };
    readonly dense: {
        readonly radius: "2";
        readonly border: 1;
        readonly shadow: "none";
        readonly density: "compact";
        readonly selection: "bar";
        readonly surface: "solid";
    };
    readonly rounded: {
        readonly radius: "16";
        readonly border: 1;
        readonly shadow: "weak";
        readonly density: "spacious";
        readonly selection: "fill";
        readonly surface: "layered";
    };
};

export type Scale = readonly string[];

export type SelectionStyle = 'fill' | 'outline' | 'bar';

export type SequentialName = keyof typeof SEQUENTIAL | 'accent-ramp';

export type StyleName = keyof typeof STYLES;

export type Surface = 'solid' | 'layered' | 'translucent';

export interface TimeStyle {
    readonly nonworking: 'shade' | 'pattern' | 'hide';
    readonly today: 'line' | 'band' | 'none';
    readonly critical: 'color' | 'fade-others' | 'outline';
    readonly baseline: 'bar-below' | 'ghost' | 'hide';
    readonly slack: 'dashed' | 'none';
    readonly progress: 'fill' | 'stripe';
}

export type Tokens = Readonly<Record<string, string>>;

export declare const UI_STYLES: readonly [
    "clean",
    "tonal",
    "crisp",
    "soft"
];

export type UiName = (typeof UI_STYLES)[number];

export interface VisionResult {
    readonly a: string;
    readonly b: string;
    readonly deficiency: Deficiency;
    readonly distance: number;
}

export declare function applyDisplay(root: HTMLElement, display: Partial<Display>): void;

export declare function applyPreset(root: HTMLElement, preset: Preset, display?: Partial<Display>): () => void;

export declare function checkDisplay(display: Partial<Display>): void;

export declare function checkPreset(preset: Preset, display?: Partial<Display>): CheckResult;

export declare function contrast(a: string, b: string): number;

export declare function decodePreset(code: string, presets?: readonly Preset[]): Preset;

export declare function definePreset(input: PresetInput): Preset;

export declare function effectiveDisplay(preset: Preset, display?: Partial<Display>): Display;

export declare function encodePreset(preset: Preset, base?: Preset): string;

export declare function ensureContrast(fg: string, bg: string, min: number): string;

export declare function hexToOklch(hex: string): Oklch;

export declare function luminance(hex: string): number;

export declare function makeScale(seed: Oklch, mode: Mode, level?: Contrast, neutral?: boolean): Scale;

export declare function oklabDistance(a: string, b: string): number;

export declare function oklchToHex(color: Oklch): string;

export declare function onColor(bg: string, light?: string, dark?: string): string;

export declare function parseHex(hex: string): Rgb;

export declare function presetCss(preset: Preset, display?: Partial<Display>, selector?: string): string;

export declare function presetTokens(preset: Preset, display?: Partial<Display>): DesignTokens;

export declare function readColor(raw: string): string | undefined;

export declare function resolvePreset(preset: Preset, display?: Partial<Display>): Tokens;

export declare function shadcnPreset(css: string): Preset;

export declare function simulate(hex: string, kind: Deficiency): string;

export declare function toHex(rgb: Rgb): string;
```
