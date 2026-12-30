import type { SlotsType } from 'vue';

/**
 * Slots an app may leave out, by what each is given. Written as functions: from `footer?: Scope` Vue makes a slot whose
 * scope may be undefined, unless the app sets `exactOptionalPropertyTypes`.
 */
export type MaybeSlots<Scopes extends object> = SlotsType<{ [Name in keyof Scopes]?: (scope: Scopes[Name]) => any }>;
