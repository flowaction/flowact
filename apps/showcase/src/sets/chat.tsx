import { Attachment, AttachmentGroup, Avatar, Bubble, Message, MessageAvatar, MessageContent, MessageGroup, MessageHeader, MessageName, MessageTime, PromptInput, Questionnaire, toast, Trace, TraceStep } from '@flowact/ui-react';
import { useState } from 'react';
import { Cell } from './cell.tsx';

const FIRST = [['Hana Seo', '09:12', 'Can the glass come a week earlier?'], ['', '09:14', 'I will ask the supplier. The survey must end first.'], ['Hana Seo', '09:15', 'Thanks. The crew is free from Monday.']] as const;

const ASK = [{ name: 'who', title: 'Who should send the glass?', required: true, choices: [{ value: 'porto', label: 'Porto, on Monday' }, { value: 'lyon', label: 'Lyon, on Friday' }] }];

export default function Chat() {
  const [lines, setLines] = useState<readonly (readonly [string, string, string])[]>(FIRST);
  return (
    <>
      <Cell title="Hana Seo" span={7}>
        <MessageGroup className="set-lines">
          {lines.map(([who, time, text], i) => (
            <Message key={i} side={who ? 'start' : 'end'}>
              {who && <MessageAvatar><Avatar name={who} size="sm" decorative /></MessageAvatar>}
              <MessageContent><MessageHeader><MessageName>{who || 'You'}</MessageName><MessageTime>{time}</MessageTime></MessageHeader><Bubble variant={who ? 'secondary' : 'primary'}>{text}</Bubble></MessageContent>
            </Message>
          ))}
        </MessageGroup>
        <PromptInput label="Message" placeholder="Write to Hana" attach onSubmit={({ text }) => setLines([...lines.slice(-3), ['', 'now', text]])} />
      </Cell>
      <Cell title="Plan assistant" span={5}>
        <Trace>
          <TraceStep label="Read the plan" state="done" time="1.2 s">42 tasks and 4 people.</TraceStep>
          <TraceStep label="Compare delivery dates" state="done" time="3.4 s">Two suppliers can send the glass by Monday.</TraceStep>
          <TraceStep label="Write the answer" state="running" />
        </Trace>
        <AttachmentGroup label="Files" wrap><Attachment name="offer-lisbon.pdf" detail="PDF, 240 KB" /><Attachment name="dates.csv" state="uploading" progress={60} /></AttachmentGroup>
        <Questionnaire questions={ASK} onSubmit={() => void toast.success('The assistant orders the glass')} />
      </Cell>
    </>
  );
}
