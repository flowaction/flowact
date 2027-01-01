import type { ComponentType } from 'react';

/** The README example of every component, which the check writes beside this file. */
const files = import.meta.glob<{ Example: ComponentType }>('./examples/*.tsx', { eager: true });
export const examples = Object.entries(files).flatMap(([file, { Example }]) => (Example ? [{ name: file.slice('./examples/'.length, -'.tsx'.length), Example }] : []));
