import { NgComponentOutlet } from '@angular/common';
import { Component, provideZonelessChangeDetection, type Type } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Toaster } from '@flowact/ui-angular';
import { block, root } from './page.ts';

// A file may hold the parts of the block too. The block has the name of its file.
const name = new URLSearchParams(location.search).get('name')!.replace(/(?:^|-)(\w)/g, (_, c: string) => c.toUpperCase());
const found = await block<Record<string, Type<unknown>>>(import.meta.glob(['../angular/*.ts', '!../angular/{orders,plan}.ts']));
const Block = found[name] ?? Object.values(found).at(-1);
@Component({ selector: 'app-root', imports: [NgComponentOutlet, Toaster], template: '<ng-container *ngComponentOutlet="block" /><fs-toaster />' })
class App {
  protected readonly block = Block as Type<unknown>;
}
const app = await createApplication({ providers: [provideZonelessChangeDetection()] });
app.bootstrap(App, root);
