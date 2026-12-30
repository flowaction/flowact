import { Directive, inject, Injector } from '@angular/core';

/** The injector of the place it stands at, for a template the app wrote somewhere else: `<ng-container fsHere #here="fsHere" [ngTemplateOutletInjector]="here.injector">`. */
@Directive({ selector: '[fsHere]', exportAs: 'fsHere' })
export class FsHere {
  readonly injector = inject(Injector);
}
