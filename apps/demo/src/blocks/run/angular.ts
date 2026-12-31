import { NgComponentOutlet } from '@angular/common';
import { Component, provideZonelessChangeDetection, type Type } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Toaster } from '@flowact/ui-angular';
import { block, root } from './page.ts';

// The class of the block is the last one of its file: what stands before it is what it uses.
const classes = Object.values(await block<Record<string, unknown>>(import.meta.glob(['../angular/*.ts', '!../angular/{orders,plan}.ts']))).filter((one) => typeof one === 'function');
@Component({ selector: 'app-root', imports: [NgComponentOutlet, Toaster], template: '<ng-container *ngComponentOutlet="block" /><fs-toaster />' })
class App {
  protected readonly block = classes.at(-1) as Type<unknown>;
}
const app = await createApplication({ providers: [provideZonelessChangeDetection()] });
app.bootstrap(App, root);
