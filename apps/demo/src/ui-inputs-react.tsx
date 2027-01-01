/** UI kit inputs, React. StrictMode, so a double mount shows. */
import { Button, ColorPicker, Field, FileUpload, Form, NumberInput, OtpInput, Rating, Slider, TagsInput } from '@flowact/ui-react';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { change, mountPage } from './ui-basics-setup.ts';
import { COLOR_WORDS, EARLY_LATE, EURO, FILES, FILE_WORDS, HEART, HEX, KEPT, PERCENT, QUARTERS, RANGE_WORDS, SCORE_WORDS, SIZES, STEP_WORDS, SWATCHES, TAG_WORDS, degrees, names, noDraft, refuse, sent, fileStatus, tidy } from './ui-inputs-setup.ts';

function Page() {
  const [guests, setGuests] = useState<number | null>(2);
  const [volume, setVolume] = useState<number>(40);
  const [budget, setBudget] = useState<readonly number[]>([20, 60]);
  const [code, setCode] = useState<string>('');
  const [score, setScore] = useState<number | null>(null);
  const [skills, setSkills] = useState<readonly string[]>(['type', 'color']);
  const [files, setFiles] = useState<readonly File[]>(FILES);
  const [accent, setAccent] = useState<string | null>('#0091ff');

  return (
    <main className="ui-inputs">
      <section id="number">
        <h2>NumberInput</h2>
        <NumberInput aria-label="Guests" value={guests} onChange={(next) => (change('guests', String(next)), setGuests(next))} onChangeEnd={(next) => change('guests-end', String(next))} min={0} max={12} />
        <NumberInput aria-label="Price" format={EURO} locale="de-DE" step={0.5} defaultValue={1234.5} />
        <NumberInput aria-label="Discount" format={PERCENT} step={0.05} min={0} max={1} defaultValue={0.25} wheel />
        <NumberInput aria-label="Weight" prefix="about" suffix="kg" largeStep={5} placeholder="0" size="sm" />
        <NumberInput aria-label="Copies" stepper="sides" size="lg" defaultValue={1} messages={STEP_WORDS} />
        <NumberInput aria-label="Year" stepper="none" format={{ useGrouping: false }} defaultValue={2026} />
        <NumberInput aria-label="Cost" format={EURO} max={50} defaultValue={20} onChange={(next) => change('cost', String(next))} onChangeEnd={(next) => change('cost-end', String(next))} />
        <NumberInput aria-label="Wrong number" invalid defaultValue={3} />
        <NumberInput aria-label="Fixed number" readOnly defaultValue={7} />
        <NumberInput aria-label="Number off" disabled defaultValue={7} />
      </section>

      <section id="slider">
        <h2>Slider</h2>
        <Slider aria-label="Volume" value={volume} onChange={(next) => (change('volume', String(next)), setVolume(next))} onChangeEnd={(next) => change('volume-end', String(next))} valueLabel="text" />
        <Slider aria-label="Budget" value={budget} onChange={(next) => (change('budget', next.join('+')), setBudget(next))} onChangeEnd={(next) => change('budget-end', next.join('+'))} valueLabel="text" format={EURO} locale="en-US" step={5} minStepsBetween={2} />
        <Slider aria-label="Warmth" min={10} max={30} step={0.5} largeStep={5} defaultValue={21} format={degrees} valueLabel="always" />
        <Slider aria-label="Tank" marks={SIZES} step={10} defaultValue={50} valueLabel="thumb" />
        <Slider aria-label="Hours" max={24} defaultValue={[8, 18]} thumbLabels={EARLY_LATE} size="sm" />
        <Slider aria-label="Dates" defaultValue={[10, 40, 90]} messages={RANGE_WORDS} marks={QUARTERS} />
        <Slider aria-label="Depth" orientation="vertical" marks={SIZES} defaultValue={30} />
        <Slider aria-label="Fixed slider" readOnly defaultValue={30} />
        <Slider aria-label="Slider off" disabled defaultValue={30} />
      </section>

      <section id="otp">
        <h2>OtpInput</h2>
        <OtpInput aria-label="Code" value={code} onChange={(next) => (change('code', next), setCode(next))} onComplete={(next) => change('code-full', next)} />
        <OtpInput aria-label="Grouped code" groups={[3, 3]} placeholder="0" defaultValue="123" />
        <OtpInput aria-label="Ticket" groups={[2, 4]} separator="/" pattern="alphanumeric" size="lg" />
        <OtpInput aria-label="Pin" length={4} masked defaultValue="12" size="sm" autoComplete="off" />
        <OtpInput aria-label="Letters" length={4} pattern="letters" />
        <OtpInput aria-label="Hex" length={4} pattern={HEX} invalid defaultValue="ff" />
        <OtpInput aria-label="Fixed code" length={4} readOnly defaultValue="1234" />
        <OtpInput aria-label="Code off" length={4} disabled />
      </section>

      <section id="rating">
        <h2>Rating</h2>
        <Rating aria-label="Score" value={score} onChange={(next) => (change('score', String(next)), setScore(next))} clearable />
        <Rating aria-label="Half steps" step={0.5} defaultValue={3.5} size="lg" />
        <Rating aria-label="Average" readOnly step={0.1} defaultValue={4.2} size="sm" />
        <Rating aria-label="Hearts" icon={HEART} max={3} defaultValue={2} messages={SCORE_WORDS} />
        <Rating aria-label="Rating off" disabled defaultValue={2} />
      </section>

      <section id="tags">
        <h2>TagsInput</h2>
        <TagsInput aria-label="Skills" value={skills} onChange={(next) => (change('skills', next.join('+')), setSkills(next))} clearable placeholder="Add a skill" />
        <TagsInput aria-label="Three at most" max={3} separators={[';', ' ']} placeholder="Up to three" />
        <TagsInput aria-label="Letters only" validate={tidy} duplicates addOnBlur={false} size="sm" />
        <TagsInput aria-label="French tags" defaultValue={['un', 'deux']} messages={TAG_WORDS} clearable size="lg" />
        <TagsInput aria-label="Wrong tags" invalid />
        <TagsInput aria-label="Fixed tags" readOnly defaultValue={['kept']} />
        <TagsInput aria-label="Tags off" disabled defaultValue={['kept']} />
      </section>

      <section id="files">
        <h2>FileUpload</h2>
        <FileUpload aria-label="Attachments" value={files} onChange={(next) => (change('files', names(next)), setFiles(next))} onReject={(next) => change('refused', next.map((one) => one.reasons.join(' ')).join('+'))} multiple maxFiles={6} accept="image/*,.pdf,.txt,.csv" maxSize={100_000} minSize={1} validate={noDraft} fileStatus={fileStatus} description="Pictures and texts, up to 100 kB" />
        <FileUpload aria-label="Picture" variant="button" accept={['image/*']} capture="user" description="One picture" />
        <FileUpload aria-label="Folder" variant="button" directory list={false} />
        <FileUpload aria-label="French file" messages={FILE_WORDS} preview={false} />
        <FileUpload aria-label="Files off" variant="button" disabled />
      </section>

      <section id="color">
        <h2>ColorPicker</h2>
        <ColorPicker aria-label="Accent" value={accent} onChange={(next) => (change('accent', String(next)), setAccent(next))} onChangeEnd={(next) => change('accent-end', String(next))} swatches={SWATCHES} clearable />
        <ColorPicker aria-label="Shadow" alpha format="rgb" defaultValue="rgb(0 0 0 / 0.4)" size="sm" />
        <ColorPicker aria-label="No color yet" placeholder="Pick one" size="lg" format="hsl" eyeDropper={false} />
        <ColorPicker aria-label="French color" messages={COLOR_WORDS} invalid />
        <ColorPicker aria-label="Fixed color" readOnly defaultValue="#30a46c" />
        <ColorPicker aria-label="Color off" disabled defaultValue="#30a46c" />
        <ColorPicker aria-label="Open color" inline alpha format="oklch" defaultValue="#8e4ec6" swatches={SWATCHES} />
      </section>

      <section id="kept">
        <h2>An app that refuses every change</h2>
        <NumberInput aria-label="Kept number" value={KEPT.number} onChange={refuse} />
        <Slider aria-label="Kept slider" value={KEPT.slider} onChange={refuse} />
        <OtpInput aria-label="Kept code" value={KEPT.code} onChange={refuse} />
        <Rating aria-label="Kept score" value={KEPT.score} onChange={refuse} />
        <TagsInput aria-label="Kept tags" value={KEPT.tags} onChange={refuse} />
        <ColorPicker aria-label="Kept color" value={KEPT.color} onChange={refuse} swatches={SWATCHES} />
      </section>

      <section id="form">
        <h2>In a form</h2>
        <Form onSubmit={sent} aria-label="Everything">
          <Field label="Seats" name="seats" required description="All of these work in a form.">
            <NumberInput min={1} />
          </Field>
          <Field label="Between" name="between">
            <Slider defaultValue={[20, 80]} />
          </Field>
          <Field label="Login code" name="login" required>
            <OtpInput length={4} />
          </Field>
          <Field label="Topics" name="topics" required>
            <TagsInput defaultValue={['news']} />
          </Field>
          <Field label="Resume" name="resume" required>
            <FileUpload variant="button" />
          </Field>
          <Field label="Paint" name="paint" required>
            <ColorPicker clearable />
          </Field>
          <Field label="Stars" name="stars" required>
            <Rating />
          </Field>
          <Field label="Off in a field" name="off" disabled>
            <TagsInput defaultValue={['kept']} />
          </Field>
          <Field label="Color off in a field" disabled>
            <ColorPicker defaultValue="#30a46c" clearable />
          </Field>
          <Button type="submit" variant="primary">Send</Button>
          <Button type="reset">Reset</Button>
        </Form>
      </section>
    </main>
  );
}

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
mountPage({ unmount: () => root.unmount() });
