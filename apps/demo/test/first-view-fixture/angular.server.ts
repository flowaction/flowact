import { App, providers } from './angular.ts';
import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';

const start = (context: BootstrapContext) => bootstrapApplication(App, { providers: [...providers, provideServerRendering()] }, context);
/** The body of the page Angular writes: the app and the state it hydrates from. */
export const render = async () => /<body[^>]*>([\s\S]*)<\/body>/.exec(await renderApplication(start, { document: '<!DOCTYPE html><html><head></head><body><app-root></app-root></body></html>', url: '/' }))![1]!;
