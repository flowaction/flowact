/** The records of the table blocks. Put your own in their place. */
export interface Order { readonly id: string; readonly customer: string; readonly state: 'Open' | 'Packed' | 'Sent' | 'Late'; readonly region: 'North' | 'South' | 'East'; readonly sum: number; readonly day: string }
const NAMES = ['Clara Mendes', 'Tomas Berg', 'Priya Nair', 'Leo Fischer', 'Amara Diallo', 'Mei Tanaka', 'Oscar Lind', 'Sara Costa'];
const STATES = ['Open', 'Sent', 'Packed', 'Sent', 'Late'] as const;
const REGIONS = ['North', 'South', 'East'] as const;
export const ORDERS: readonly Order[] = Array.from({ length: 24 }, (_, i) => ({ id: `A-${2041 + i}`, customer: NAMES[(i * 5) % 8]!, state: STATES[(i * 3) % 5]!, region: REGIONS[(i * 7) % 3]!, sum: 60 + ((i * 137) % 900), day: `2027-01-${String(28 - i).padStart(2, '0')}` }));
export const TONE = { Open: 'info', Packed: 'warning', Sent: 'success', Late: 'danger' } as const;
const money = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const short = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const euros = (sum: number) => money.format(sum);
export const dayText = (day: string) => short.format(Date.parse(day));
