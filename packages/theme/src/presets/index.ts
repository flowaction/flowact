import type { Preset } from '../preset.ts';
import { defaultPreset } from './default.ts';
import { classic } from './classic.ts';
import { minimal } from './minimal.ts';
import { soft } from './soft.ts';
import { dense } from './dense.ts';
import { touch } from './touch.ts';
import { graphite } from './graphite.ts';
import { paper } from './paper.ts';
import { midnight } from './midnight.ts';
import { dim } from './dim.ts';
import { nature } from './nature.ts';
import { sunset } from './sunset.ts';
import { ocean } from './ocean.ts';
import { plum } from './plum.ts';
import { sand } from './sand.ts';
import { frost } from './frost.ts';
import { pastel } from './pastel.ts';
import { nocturne } from './nocturne.ts';
import { symmetric } from './symmetric.ts';
import { retro } from './retro.ts';
import { terminal } from './terminal.ts';
import { korean } from './korean.ts';
import { accessible } from './accessible.ts';
import { highContrast } from './high-contrast.ts';
import { colorSafe } from './color-safe.ts';
import { colorSafeTritan } from './color-safe-tritan.ts';
import { print } from './print.ts';
import { presentation } from './presentation.ts';
import { wireframe } from './wireframe.ts';
import { brandSeed } from './brand-seed.ts';

export { defaultPreset, classic, minimal, soft, dense, touch, graphite, paper, midnight, dim, nature, sunset, ocean, plum, sand, frost, pastel, nocturne, symmetric, retro, terminal, korean, accessible, highContrast, colorSafe, colorSafeTritan, print, presentation, wireframe, brandSeed };

/** The 30 built-in presets. Importing this pulls every preset; import one file to take only it. */
export const PRESETS: readonly Preset[] = [defaultPreset, classic, minimal, soft, dense, touch, graphite, paper, midnight, dim, nature, sunset, ocean, plum, sand, frost, pastel, nocturne, symmetric, retro, terminal, korean, accessible, highContrast, colorSafe, colorSafeTritan, print, presentation, wireframe, brandSeed];
