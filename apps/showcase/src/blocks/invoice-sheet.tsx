/** An invoice as the customer gets it, with its state, its sums, and what you can do with it. */
import { Badge, Button, Card, CardContent, Column, Columns, Heading, Separator, Stack, Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow, TableScroll, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

const LINES = [{ what: 'Glass, 120 x 80', count: 24, price: 310 }, { what: 'Setting it in, days', count: 6, price: 420 }, { what: 'Crane, hours', count: 5, price: 95 }];
const TAX = 0.23;
const money = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });

export default function InvoiceSheet() {
  const [paid, setPaid] = useState(false);
  const sum = LINES.reduce((all, one) => all + one.count * one.price, 0);
  return (
    <Stack gap={3} style={{ maxInlineSize: 720, marginInline: 'auto' }}>
      <Stack direction="row" gap={2} align="center" justify="end" wrap><Badge tone={paid ? 'success' : 'warning'} role="status" style={{ marginInlineEnd: 'auto' }}>{paid ? 'Paid on January 19' : 'Due on February 2'}</Badge><Button onPress={() => print()}>Print</Button><Button onPress={() => void toast.success('A reminder is on its way')} disabled={paid}>Remind</Button><Button variant="primary" onPress={() => setPaid(!paid)}>{paid ? 'Not paid after all' : 'It is paid'}</Button></Stack>
      <Card><CardContent>
        <Stack gap={5}>
          <Columns columns={{ base: 1, sm: 2 }} gap={4}><Column><Stack gap={1}><Heading as="h3" size={2}>Invoice 2027-014</Heading><Text tone="muted">January 19, 2027</Text></Stack></Column><Column><Stack gap={0}><Text weight="medium">Clara Mendes</Text><Text tone="muted">Rua das Flores 12</Text><Text tone="muted">Lisbon</Text></Stack></Column></Columns>
          <Separator />
          <TableScroll label="Lines of the invoice"><Table style={{ whiteSpace: 'nowrap' }}>
            <TableHeader><TableRow><TableHead>What</TableHead><TableHead align="end">Count</TableHead><TableHead align="end">Price</TableHead><TableHead align="end">Sum</TableHead></TableRow></TableHeader>
            <TableBody>{LINES.map(({ what, count, price }) => <TableRow key={what}><TableCell>{what}</TableCell><TableCell align="end">{count}</TableCell><TableCell align="end">{money.format(price)}</TableCell><TableCell align="end">{money.format(count * price)}</TableCell></TableRow>)}</TableBody>
            <TableFooter><TableRow><TableCell colSpan={3}>Before tax</TableCell><TableCell align="end">{money.format(sum)}</TableCell></TableRow><TableRow><TableCell colSpan={3}>Tax, 23%</TableCell><TableCell align="end">{money.format(sum * TAX)}</TableCell></TableRow><TableRow><TableCell colSpan={3}><strong>To pay</strong></TableCell><TableCell align="end"><strong>{money.format(sum * (1 + TAX))}</strong></TableCell></TableRow></TableFooter>
          </Table></TableScroll>
        </Stack>
      </CardContent></Card>
    </Stack>
  );
}
