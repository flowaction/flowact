<!-- UI kit chat, Svelte: the sections of ui-chat-react.tsx. -->
<script lang="ts">
  import { Attachment, AttachmentGroup, Avatar, Bubble, BubbleGroup, BubbleReactions, Button, CodeBlock, CopyButton, Marker, Message, MessageActions, MessageAvatar, MessageContent, MessageFooter, MessageGroup, MessageHeader, MessageName, MessageScroller, MessageStatus, MessageTime, PromptInput, Questionnaire, Shimmer, Trace, TraceStep, TypingIndicator } from '@flowact/ui-svelte';
  import type { QuestionnaireAnswers } from '@flowact/ui';
  import { change } from './ui-basics-setup.ts';
  import { answered, CHECK_LIST, choiceOnly, CODE, createShort, createTalk, failed, FILES, fileStatus, FRENCH, LOG, LONG, MARKUP, PICTURE, QUESTIONS, SHORT, SHORT_QUESTIONS, slow, START, stepsWhile, TOKENS, went } from './ui-chat-setup.ts';

  let talk = $state.raw(START);
  const act = createTalk((next) => (talk = next));
  let short = $state.raw(SHORT);
  const one = createShort((next) => (short = next));
  let draft = $state('');
  let running = $state(true);
  let held = $state.raw<QuestionnaireAnswers>({});
  const VARIANTS = ['primary', 'secondary', 'muted', 'tinted', 'outline', 'ghost', 'danger'] as const;
</script>

<main class="ui-chat">
  <section id="talk">
    <h2>MessageScroller and PromptInput</h2>
    <div class="ui-talk">
      <MessageScroller onReachStart={() => change('start', '')}>
        <Marker>Today</Marker>
        {#each talk.lines as one (one.id)}
          <Message side={one.mine ? 'end' : 'start'} turn={one.status !== undefined} busy={one.busy === true}>
            {#if !one.mine}<MessageAvatar><Avatar name="Ada Lovelace" size="sm" /></MessageAvatar>{/if}
            <MessageContent>
              <MessageHeader><MessageName>{one.mine ? 'You' : 'Ada'}</MessageName><MessageTime>{one.time}</MessageTime></MessageHeader>
              {#each one.files ?? [] as name (name)}<Attachment {name} size="sm" />{/each}
              {#if one.text}<Bubble variant={one.mine ? 'primary' : 'secondary'}>{one.text}</Bubble>{:else if one.busy}<TypingIndicator label="Ada is typing" />{/if}
              <MessageFooter>
                {#if one.status}<MessageStatus>{one.status}</MessageStatus>{/if}
                <MessageActions reveal="hover" aria-label="Message actions"><CopyButton value={one.text} size="xs" /></MessageActions>
              </MessageFooter>
            </MessageContent>
          </Message>
        {/each}
      </MessageScroller>
    </div>
    <PromptInput label="Message" placeholder="Write a message" attach busy={talk.busy} onSubmit={act.send} onStop={act.stop} />
    <div class="ui-row"><Button onPress={act.older}>Load older</Button><Button onPress={act.receive}>Receive one</Button></div>
  </section>

  <section id="short">
    <h2>A short conversation, and a slow server</h2>
    <div class="ui-talk is-short">
      <MessageScroller messages={{ label: 'Short talk', toEnd: 'To the end' }} onReachStart={() => change('short', '')}>
        <MessageGroup>
          {#each short as line (line.id)}
            <Message busy={line.busy === true}><MessageContent><Bubble>{line.text}</Bubble></MessageContent></Message>
          {/each}
        </MessageGroup>
      </MessageScroller>
    </div>
    <PromptInput label="Slow" attach onSubmit={slow} />
    <div class="ui-row"><Button onPress={one.more}>Say more</Button><Button onPress={one.again}>Say it better</Button><Button onPress={went}>It went</Button><Button onPress={failed}>It failed</Button></div>
  </section>

  <section id="bubbles">
    <h2>Bubble, Marker and Message</h2>
    {#each VARIANTS as variant (variant)}<Bubble {variant}>{variant}</Bubble>{/each}
    <BubbleGroup>
      <Bubble side="end" variant="primary">On the other side</Bubble>
      <Bubble side="end" variant="primary">With an answer<BubbleReactions label="Two thumbs up">+2</BubbleReactions></Bubble>
      <Bubble>Reactions on top<BubbleReactions side="top" align="start"><span>3 likes</span></BubbleReactions></Bubble>
    </BubbleGroup>
    <Marker>12 March</Marker>
    <Marker tone="primary">3 unread messages</Marker>
    <Marker variant="plain">Ada joined</Marker>
    <Marker variant="border">Chapter two</Marker>
    <Marker tone="danger" live="polite">Connection lost</Marker>
    <MessageGroup>
      <Message side="end">
        <MessageAvatar align="start"><Avatar name="Alan Turing" size="sm" /></MessageAvatar>
        <MessageContent>
          <Bubble variant="primary">First of two</Bubble>
          <Bubble variant="primary">Second of two</Bubble>
          <MessageFooter>
            <MessageStatus tone="danger">Not sent</MessageStatus>
            <MessageActions aria-label="Message actions"><Button size="xs" variant="ghost">Try again</Button></MessageActions>
          </MessageFooter>
        </MessageContent>
      </Message>
    </MessageGroup>
    <Shimmer>Thinking it over</Shimmer>
    <TypingIndicator />
  </section>

  <section id="attachments">
    <h2>Attachment</h2>
    <AttachmentGroup label="Sent files">
      <Attachment name="report.pdf" detail="PDF, 1.2 MB" onOpen={() => change('open', 'report')} onRemove={() => change('remove', 'report')} />
      <Attachment name="map.png" src={PICTURE} detail="PNG" href="#map" />
      <Attachment name="notes.txt" state="idle" detail="Waiting" />
      <Attachment name="orders.csv" state="uploading" progress={40} onRemove={() => change('remove', 'orders')} />
      <Attachment name="film.mp4" state="uploading" />
      <Attachment name="scan.tiff" state="processing" />
      <Attachment name="huge.zip" state="error" detail="Larger than 20 MB"><Button size="xs" variant="ghost">Retry</Button></Attachment>
    </AttachmentGroup>
    <AttachmentGroup wrap>
      <Attachment name="small.txt" size="sm" detail="Small" />
      <Attachment name="tiny.txt" size="xs" onRemove={() => change('remove', 'tiny')} />
      <Attachment name="Checklist" icon={CHECK_LIST} state="error" />
    </AttachmentGroup>
    <AttachmentGroup wrap>
      <Attachment name="map.png" orientation="vertical" src={PICTURE} detail="PNG" onRemove={() => change('remove', 'map')} />
      <Attachment name="letter.doc" orientation="vertical" size="sm" detail="DOC" />
    </AttachmentGroup>
  </section>

  <section id="code">
    <h2>CodeBlock and CopyButton</h2>
    <CodeBlock title="total.ts" language="TypeScript" code={CODE} tokens={TOKENS} lineNumbers highlight="3,5" />
    <CodeBlock code="npm install" />
    <CodeBlock title="Change" code={CODE} added={[100]} removed="99" lineNumbers startLine={98} />
    <CodeBlock title="Query" code={'select name\nfrom orders\nwhere late'} html={MARKUP}>
      {#snippet actions()}<Button size="xs" variant="ghost">Run</Button>{/snippet}
    </CodeBlock>
    <CodeBlock title="Wrapped" code={LONG} wrap copy={false} />
    <CodeBlock title="Log" size="sm" code={LOG} maxRows={6} />
    <CodeBlock size="sm" tone="danger" code="Error: no answer after 30 s" />
    <div class="ui-row">
      <CopyButton value="copied text" onCopy={(done) => change('copy', String(done))} />
      <CopyButton value={() => 'late text'} showLabel variant="outline" size="md" />
      <CopyButton value="x" showLabel disabled messages={{ copy: 'Copier' }} />
    </div>
  </section>

  <section id="trace">
    <h2>Trace</h2>
    <Button onPress={() => (running = !running)}>Finish or run again</Button>
    <Trace>
      {#each stepsWhile(running) as { detail, ...step } (step.label)}
        {#if detail}<TraceStep {...step}>{detail}</TraceStep>{:else}<TraceStep {...step} />{/if}
      {/each}
      <TraceStep label="Check the sources" state="done" defaultOpen onOpenChange={(open) => change('sources', String(open))}>
        <Trace>
          <TraceStep label="Order handbook" href="#handbook" />
          <TraceStep label="Packing list" icon={CHECK_LIST} />
          <TraceStep label="Run the query" state="done"><CodeBlock size="sm" code="select 1" /></TraceStep>
        </Trace>
      </TraceStep>
    </Trace>
  </section>

  <section id="steps">
    <h2>Questionnaire, one at a time</h2>
    <Questionnaire aria-label="Shipping" questions={QUESTIONS} shortcuts="letters" onChange={(answers) => answered('answers', answers)} onStepChange={(name) => change('step', name)} onSubmit={(answers) => answered('submit', answers)} />
  </section>
  <section id="all">
    <h2>Questionnaire, all together</h2>
    <Questionnaire aria-label="Order" questions={SHORT_QUESTIONS} layout="all" shortcuts="numbers" defaultValue={{ size: { choices: ['l'], text: '' } }} errors={{ email: 'Already used.' }} messages={{ submit: 'Order' }} onSubmit={(answers) => answered('order', answers)} />
    <Questionnaire aria-label="Sending" questions={SHORT_QUESTIONS.slice(0, 1)} layout="all" loading />
    <Questionnaire aria-label="Held by the app" questions={SHORT_QUESTIONS.slice(0, 1)} layout="all" bind:value={() => held, choiceOnly((next) => (held = next))} />
  </section>

  <form
    id="prompts"
    onsubmit={(event) => {
      event.preventDefault();
      change('form', String(new FormData(event.currentTarget).get('note')));
    }}
  >
    <h2>PromptInput</h2>
    <PromptInput label="With files" attach accept=".csv,image/*" maxFiles={3} maxSize={5000} defaultFiles={FILES} {fileStatus} onReject={(files) => change('reject', files.map((one) => one.reasons.join('+')).join())} onSubmit={({ files }) => change('files', String(files.length))} />
    <PromptInput label="Note" name="note" submitOn="mod+enter" minRows={3} maxRows={5} value={draft} onChange={(next) => (draft = next)} messages={FRENCH} onSubmit={({ text }) => change('note', text)}>
      <Button size="sm" variant="ghost" onPress={() => (draft = 'A draft')}>Use a draft</Button>
    </PromptInput>
    <PromptInput label="Busy" busy onStop={() => change('stop', 'busy')} />
    <PromptInput label="Disabled" placeholder="Closed" disabled attach />
    <Button type="submit">Save</Button>
  </form>
</main>
