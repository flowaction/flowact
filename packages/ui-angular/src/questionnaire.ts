import { useMessages } from '@flowact/angular/in-language';
import { CLASS, type Attrs, type Question, type QuestionnaireAnswers, type QuestionnaireMessages, type QuestionnaireProps } from '@flowact/ui';
import { adoptWith, mountQuestionnaire, QUESTIONNAIRE_STYLE, questionnaireStart, questionnaireView, type Loose, type QuestionnaireHandle } from '@flowact/ui/internal';
import { afterNextRender, afterRenderEffect, booleanAttribute, Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { FsAttrs } from './attrs.ts';
import { host, nextId } from './item-icon.ts';

/** `aria` reaches the form, with any other native attribute in it. */
@Component({
  selector: 'fs-questionnaire',
  imports: [FsAttrs],
  template: `<form novalidate class="fs-quiz" [fsAttrs]="aria()">
    @if (view().progress; as progress) {
      <div class="fs-quiz-progress"><span>{{ progress.text }}</span><progress [fsAttrs]="progress.bar"></progress></div>
    }
    @for (one of view().questions; track one.key) {
      <fieldset class="fs-quiz-item" [fsAttrs]="one.attrs">
        <legend [class]="one.titleClass" [id]="one.titleId">{{ one.title }}</legend>
        @if (one.description) {<p class="fs-quiz-desc" [id]="one.descriptionId">{{ one.description }}</p>}
        @for (choice of one.choices; track choice.key) {
          <label class="fs-quiz-choice">
            <input [fsAttrs]="choice.input" [checked]="choice.checked" />
            <span class="fs-quiz-text"><span>{{ choice.label }}</span>@if (choice.description) {<span class="fs-quiz-hint" [id]="choice.descriptionId">{{ choice.description }}</span>}</span>
            @if (choice.shortcut) {<kbd class="fs-kbd" aria-hidden="true">{{ choice.shortcut }}</kbd>}
          </label>
        }
        @if (one.text; as text) {
          <label class="fs-quiz-own">
            @if (text.label) {<span>{{ text.label }}</span>}
            @if (text.multiline) {<textarea [fsAttrs]="text.attrs" [value]="text.value"></textarea>} @else {<input [fsAttrs]="text.attrs" [value]="text.value" />}
          </label>
        }
        @if (one.error) {<p class="fs-quiz-error" [id]="one.errorId">{{ one.error }}</p>}
      </fieldset>
    }
    <div class="fs-quiz-actions">
      @if (view().back; as back) {<button [class]="css" [fsAttrs]="back.attrs" (click)="goBack()">{{ back.text }}</button>}
      <button [class]="css" [fsAttrs]="view().next.attrs">{{ view().next.text }}@if (view().next.loading) {<span class="fs-spinner" aria-hidden="true"></span>}</button>
    </div>
  </form>`,
  host: { '[style.display]': `'block'`, '[style.width]': `'100%'` },
})
export class Questionnaire {
  readonly questions = input.required<readonly Question[]>();
  readonly layout = input<'steps' | 'all'>();
  readonly value = input<QuestionnaireAnswers>();
  readonly defaultValue = input<QuestionnaireAnswers>();
  readonly step = input<string>();
  readonly defaultStep = input<string>();
  readonly errors = input<Readonly<Record<string, string | undefined>>>();
  readonly shortcuts = input<'letters' | 'numbers'>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly loading = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<QuestionnaireMessages>>();
  protected readonly told = useMessages('questionnaire', () => this.messages());
  readonly aria = input<Attrs>({});
  readonly valueChange = output<QuestionnaireAnswers>();
  readonly stepChange = output<string>();
  readonly submit = output<QuestionnaireAnswers>();
  private readonly id = nextId();
  private readonly drawn = signal<ReturnType<typeof questionnaireStart> | undefined>(undefined);
  private readonly state = computed(() => this.drawn() ?? questionnaireStart(this.props()));
  protected readonly view = computed(() => questionnaireView(this.id, this.props(), this.state()));
  protected readonly css: string = CLASS.button;
  private handle: QuestionnaireHandle | undefined;

  constructor() {
    const element = host();
    afterNextRender(() => {
      adoptWith(...QUESTIONNAIRE_STYLE)(element);
      this.handle = mountQuestionnaire(element.firstElementChild as HTMLFormElement, () => this.props(), (state) => this.drawn.set(state));
    });
    afterRenderEffect(() => {
      this.view();
      this.handle?.update();
    });
    inject(DestroyRef).onDestroy(() => this.handle?.stop());
  }

  private props(): Loose<QuestionnaireProps> {
    return {
      questions: this.questions(),
      layout: this.layout(),
      value: this.value(),
      defaultValue: this.defaultValue(),
      step: this.step(),
      defaultStep: this.defaultStep(),
      errors: this.errors(),
      shortcuts: this.shortcuts(),
      disabled: this.disabled(),
      loading: this.loading(),
      messages: this.told(),
      onChange: (answers) => this.valueChange.emit(answers),
      onStepChange: (name) => this.stepChange.emit(name),
      onSubmit: (answers) => this.submit.emit(answers),
    };
  }

  protected goBack(): void {
    this.handle?.back();
  }
}
