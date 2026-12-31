import { Component, signal } from '@angular/core';
import {
  Button,
  Dialog,
  Field,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Stack,
  Text,
  toast,
  Trigger,
} from '@flowact/ui-angular';

const NAME = 'Greenhouse retrofit';

/** Two ways to be careful: an undo for what is small, and the name typed again for what is not. */
@Component({
  selector: 'app-delete-confirm',
  imports: [
    Button,
    Dialog,
    Field,
    Input,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Stack,
    Text,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="3">
      <ul fsItemList divided>
        @if (draft()) {
          <li>
            <div fsItem>
              <div fsItemContent>
                <div fsItemTitle>Draft of the second phase</div>
                <p fsItemDescription>Goes at once, and can come back.</p>
              </div>
              <div fsItemActions>
                <button fsButton (press)="removeDraft()">Delete</button>
              </div>
            </div>
          </li>
        }
        @if (plan()) {
          <li>
            <div fsItem>
              <div fsItemContent>
                <div fsItemTitle>{{ NAME }}</div>
                <p fsItemDescription>42 tasks and 5 files. Cannot come back.</p>
              </div>
              <div fsItemActions>
                <button fsButton tone="danger" [fsTrigger]="dialog">Delete</button>
                <fs-dialog
                  #dialog
                  title="Delete {{ NAME }}?"
                  description="Its 42 tasks and 5 files go with it, for everyone."
                  size="sm"
                  (openChange)="typed.set('')"
                >
                  <div fsStack [gap]="4">
                    <fs-field label="Type {{ NAME }} to go on">
                      <input fsInput autocomplete="off" [(value)]="typed" />
                    </fs-field>
                    <div fsStack direction="row" [gap]="2" justify="end">
                      <button fsButton variant="ghost" (press)="dialog.close()">
                        Keep it
                      </button>
                      <button
                        fsButton
                        variant="primary"
                        tone="danger"
                        [disabled]="typed().trim() !== NAME"
                        (press)="
                          dialog.close();
                          plan.set(false);
                          toast('' + NAME + ' is deleted')
                        "
                      >
                        Delete for good
                      </button>
                    </div>
                  </div>
                </fs-dialog>
              </div>
            </div>
          </li>
        }
      </ul>
      @if (!(draft() && plan())) {
        <div fsStack direction="row" [gap]="2" align="center">
          <p fsText tone="muted" size="sm">Deleted here only.</p>
          <button fsButton size="sm" (press)="draft.set(true); plan.set(true)">
            Bring both back
          </button>
        </div>
      }
    </div>
  `,
})
export class DeleteConfirm {
  protected readonly NAME = NAME;
  protected readonly toast = toast;
  protected readonly draft = signal(true);
  protected readonly plan = signal(true);
  protected readonly typed = signal('');
  protected readonly removeDraft = () => {
    this.draft.set(false);
    toast('The draft is deleted', {
      action: {
        label: 'Undo',
        onPress: () => {
          this.draft.set(true);
        },
      },
    });
  };
}
