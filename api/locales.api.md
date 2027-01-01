# @flowact/locales API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export interface LanguagePack extends Pack {
}

export type LanguageTexts = {
    readonly [K in keyof Pack]?: K extends 'locale' ? string : K extends 'plotParts' ? {
        readonly [P in keyof Pack['plotParts']]?: Partial<Pack['plotParts'][P]>;
    } : Partial<Pack[K]>;
};
```
