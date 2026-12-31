import { provideZonelessChangeDetection, type Type } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { example, root } from './page.ts';

// The class of the example is the last one of its file: what stands before it is what it uses.
const classes = Object.values(await example<Record<string, unknown>>(import.meta.glob('../../.parts/angular/*.ts'))).filter((one) => typeof one === 'function');
const app = await createApplication({ providers: [provideZonelessChangeDetection()] });
app.bootstrap(classes.at(-1) as Type<unknown>, root);
