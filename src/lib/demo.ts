/* eslint-disable @typescript-eslint/no-explicit-any */
// Sample data for showing the app without an account. Nothing here reaches Supabase or
// Bolna: it stands in for both, in this tab's memory, and is gone after a reload.
import { normalizePhone } from '../../api/_lib/phone';
import { isFinished, solveBy, type Priority } from '../../api/_lib/case-rules';
import { readLoanRows } from '../../api/_lib/loan-rows';
import { addDays, dayKey } from '@/lib/dates';

type Row = Record<string, any>;
type Listener = { table: string; notify: (payload: { eventType: string; new: Row }) => void };

const now = Date.now();
const minutesAgo = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const today = dayKey(new Date());
const endOfDay = (days: number) => `${addDays(today, days)}T23:59:00+05:30`;

const contacts: Row[] = [
  { id: 'c-priya', name: 'Priya Nair', phone: '+919876500001', company: 'Bloom Cafe', relationship: 'customer', notes: null },
  { id: 'c-rahul', name: 'Rahul Verma', phone: '+919876500002', company: 'Verma Packaging', relationship: 'vendor', notes: 'Best reached before noon.' },
  { id: 'c-ananya', name: 'Ananya Rao', phone: '+919876500003', company: 'Northstar Ventures', relationship: 'investor', notes: null },
  { id: 'c-imran', name: 'Imran Sheikh', phone: '+919876500004', company: 'Sheikh Traders', relationship: 'customer', notes: null },
  { id: 'c-meera', name: 'Meera Joshi', phone: '+919876500005', company: null, relationship: 'candidate', notes: null },
  { id: 'c-rajesh', name: 'Rajesh Kumar', phone: '+919876510011', company: null, relationship: 'customer', notes: null },
  { id: 'c-sunita', name: 'Sunita Devi', phone: '+919876510012', company: null, relationship: 'customer', notes: null },
  { id: 'c-amit', name: 'Amit Patel', phone: '+919876510013', company: null, relationship: 'customer', notes: null },
  { id: 'c-sneha', name: 'Sneha Gupta', phone: '+919876510014', company: null, relationship: 'customer', notes: null },
  { id: 'c-farhan', name: 'Farhan Ali', phone: '+919876510015', company: 'Ali Motors', relationship: 'customer', notes: null },
  { id: 'c-meena', name: 'Meena Joshi', phone: '+919876530001', company: 'Payments desk', relationship: 'other', notes: null },
  { id: 'c-kavita', name: 'Kavita Menon', phone: '+919876520001', company: 'Menon Bakery', relationship: 'lead', notes: null },
  { id: 'c-deepak', name: 'Deepak Singh', phone: '+919876520002', company: null, relationship: 'lead', notes: null },
  { id: 'c-lata', name: 'Lata Iyer', phone: '+919876520003', company: 'Iyer Textiles', relationship: 'lead', notes: null },
  { id: 'c-vikram', name: 'Vikram Rao', phone: '+919876520004', company: null, relationship: 'lead', notes: null },
].map((row, index) => ({ ...row, do_not_call: false, created_at: minutesAgo(9000 + index) }));

const call = (row: Row): Row => ({
  bolna_call_id: `sample-${row.id}`, contact_id: null, source_item_id: null, phone: null, goal: null, questions: [],
  status: 'completed', caller_type: null, urgency: null, result: null, summary: null, answer: null, transcript: null,
  error_message: null, matter_id: null, campaign_id: null, purpose: null, created_at: row.started_at, ...row,
});

const assistant_calls: Row[] = [
  call({
    id: 'a-priya', contact_id: 'c-priya', direction: 'inbound', phone: '+919876500001', caller_name: 'Priya Nair',
    caller_type: 'customer', urgency: 'urgent', duration_seconds: 94, started_at: minutesAgo(18),
    summary: 'Her order of 500 printed cups is 4 days late and the cafe opens a new outlet on Tuesday. She needs a firm delivery date today.',
    transcript: 'assistant: Hello, this is the AI assistant for the founder. Who is calling, please?\nuser: Hi, this is Priya from Bloom Cafe. Mera order abhi tak nahi aaya.\nassistant: I am sorry about that, Priya. Which order is it?\nuser: 500 printed cups. It is four days late, and our new outlet opens on Tuesday.\nassistant: Understood. What would help you most right now?\nuser: Just tell me the exact delivery date, today please.\nassistant: I will pass this on as urgent and someone will get back to you today.\nuser: Okay, thank you.',
  }),
  call({
    id: 'a-ananya', contact_id: 'c-ananya', direction: 'inbound', phone: '+919876500003', caller_name: 'Ananya Rao',
    caller_type: 'investor', urgency: 'today', duration_seconds: 71, started_at: minutesAgo(74),
    summary: 'Wants a 30-minute catch-up before their partner meeting, and asked for the November revenue numbers.',
    transcript: 'assistant: Hello, this is the AI assistant for the founder. Who is calling, please?\nuser: Ananya from Northstar Ventures.\nassistant: Hello Ananya. How can I help?\nuser: I would like thirty minutes with him, Monday at 4 works for me. And please ask him to send the November revenue numbers.\nassistant: Monday at 4 PM, thirty minutes, and the November revenue numbers. I will pass that on.',
  }),
  call({
    id: 'a-imran', contact_id: 'c-imran', direction: 'outbound', phone: '+919876500004', caller_name: 'Imran Sheikh',
    caller_type: 'customer', urgency: 'can_wait', duration_seconds: 48, started_at: minutesAgo(132), result: 'done',
    goal: 'Ask when invoice 1042 for ₹45,000 will be paid', questions: ['Which day will the payment be made?'],
    answer: 'He will transfer the full ₹45,000 on Monday.',
    summary: 'Imran confirmed the invoice and promised the full amount on Monday by bank transfer.',
    transcript: 'assistant: Hello, I am an AI assistant calling about invoice 1042. Am I speaking with Imran?\nuser: Haan ji, boliye.\nassistant: May I know when the payment of forty-five thousand rupees will be made?\nuser: Monday ko kar dunga, poora amount.\nassistant: Monday, the full amount. Thank you, Imran ji.',
  }),
  call({
    id: 'a-spam', direction: 'inbound', phone: '+911409000000', caller_name: null, caller_type: 'sales_spam', urgency: 'can_wait',
    duration_seconds: 19, started_at: minutesAgo(171), summary: 'A recorded offer for a pre-approved business loan. The assistant ended the call politely.',
    transcript: 'assistant: Hello, this is the AI assistant for the founder. Who is calling, please?\nuser: Sir, you have a pre-approved business loan.\nassistant: Thank you, we are not interested. Goodbye.',
  }),
  call({
    id: 'a-meera', contact_id: 'c-meera', direction: 'inbound', phone: '+919876500005', caller_name: 'Meera Joshi',
    caller_type: 'candidate', urgency: 'can_wait', duration_seconds: 56, started_at: minutesAgo(1500),
    summary: 'Asked whether the product designer role is still open. She can start in January.',
    transcript: 'assistant: Hello, this is the AI assistant for the founder. Who is calling, please?\nuser: This is Meera, I applied for the product designer role. Is it still open?\nassistant: I will check and get back to you. When could you start?\nuser: In January.',
  }),
  call({
    id: 'a-sunita', contact_id: 'c-sunita', matter_id: 'm-sunita', direction: 'inbound', phone: '+919876510012', caller_name: 'Sunita Devi',
    caller_type: 'customer', urgency: 'urgent', duration_seconds: 83, started_at: minutesAgo(330),
    summary: 'The December EMI of ₹8,500 was taken from her account twice. She needs one of them back for rent.',
    transcript: 'assistant: Hello, this is the AI assistant. How can I help?\nuser: Meri EMI do baar kat gayi hai. 8,500 do baar.\nassistant: I am sorry, Sunita ji. I will pass this on as urgent.\nuser: Please jaldi, mujhe rent dena hai.',
  }),
  call({
    id: 'a-kavita', contact_id: 'c-kavita', matter_id: 'm-kavita', direction: 'inbound', phone: '+919876520001', caller_name: 'Kavita Menon',
    caller_type: 'customer', urgency: 'today', duration_seconds: 102, started_at: minutesAgo(190),
    summary: 'Wants ₹3 lakh for a second oven before the wedding season. Has run the bakery for six years.',
    transcript: 'assistant: Hello, this is the AI assistant. How can I help?\nuser: I run a bakery and need a loan for a second oven.\nassistant: How much do you need, and when?\nuser: About three lakh, before the end of January.',
  }),
];

const item = (row: Row): Row => ({
  body: null, direction: null, amount: null, due_at: null, status: 'open', matter_id: null, purpose: null, updated_at: row.created_at, ...row,
});

const items: Row[] = [
  item({ id: 'i-1', call_id: 'a-priya', contact_id: 'c-rahul', kind: 'task', title: 'Call Rahul at Verma Packaging and get a firm delivery date for the 500 printed cups', created_at: minutesAgo(16) }),
  item({ id: 'i-2', call_id: 'a-priya', contact_id: 'c-priya', kind: 'draft', title: 'Reply to Priya Nair', body: 'Hi Priya, sorry for the delay with your 500 cups. I am checking with our supplier right now and will send you the exact delivery date today.', created_at: minutesAgo(16) }),
  item({ id: 'i-3', call_id: 'a-ananya', contact_id: 'c-ananya', kind: 'meeting', title: 'Meeting with Ananya Rao', body: '30-minute catch-up before their partner meeting', due_at: `${addDays(today, 2)}T16:00:00+05:30`, created_at: minutesAgo(72) }),
  item({ id: 'i-4', call_id: 'a-ananya', contact_id: 'c-ananya', kind: 'draft', title: 'Reply to Ananya Rao', body: 'Hi Ananya, good to hear from you. That time works for me. I will send the November revenue numbers before we speak.', created_at: minutesAgo(72) }),
  item({ id: 'i-5', call_id: 'a-imran', contact_id: 'c-imran', kind: 'payment', title: 'Payment from Imran Sheikh', direction: 'collect', amount: 45000, due_at: endOfDay(2), created_at: minutesAgo(131) }),
  item({ id: 'i-6', call_id: null, contact_id: 'c-rahul', kind: 'payment', title: 'Payment to Rahul Verma', direction: 'pay', amount: 18500, due_at: endOfDay(-1), created_at: minutesAgo(2900) }),
  item({ id: 'i-7', call_id: 'a-meera', contact_id: 'c-meera', kind: 'task', title: 'Send Meera the designer brief', status: 'approved', created_at: minutesAgo(1495) }),
  item({ id: 'i-9', call_id: 'a-sunita', contact_id: 'c-meena', matter_id: 'm-sunita', kind: 'task', title: 'Ask the payments desk when the second ₹8,500 will be refunded to Sunita', created_at: minutesAgo(328) }),
  item({ id: 'i-10', contact_id: null, matter_id: 'm-farhan', call_id: null, kind: 'task', title: 'Check the records for loan LN202615 and find out why Farhan Ali disputes it', created_at: minutesAgo(1400) }),
  item({ id: 'i-11', call_id: 'a-kavita', contact_id: 'c-kavita', matter_id: 'm-kavita', kind: 'task', title: 'Call Kavita Menon and fix a meeting', created_at: minutesAgo(188) }),
  item({ id: 'i-12', call_id: 'a-priya', contact_id: 'c-rahul', kind: 'promise', title: 'Send the corrected invoice', due_at: endOfDay(-1), created_at: minutesAgo(1600) }),
];

const matter = (row: Row): Row => ({
  type: 'complaint', stage: 'new', priority: 'normal', due_at: null, source: 'call', loan_id: null, loan_call_id: null, closed_at: null, details: {}, ...row,
});
const matters: Row[] = [
  matter({ id: 'm-sunita', contact_id: 'c-sunita', title: 'EMI of ₹8,500 taken twice', priority: 'urgent', due_at: minutesAgo(90), details: { category: 'payment' }, created_at: minutesAgo(329) }),
  matter({ id: 'm-farhan', contact_id: 'c-farhan', title: 'Farhan Ali disputes loan LN202615', stage: 'working', source: 'loan', loan_id: 'l-15', loan_call_id: 'b-15', due_at: solveBy('normal', new Date(now - 1400 * 60_000)), details: { category: 'payment', wants: 'Says he closed this loan in October and has the receipt.' }, created_at: minutesAgo(1400) }),
  matter({ id: 'm-amit', contact_id: 'c-amit', title: 'Branch did not give a payment receipt', stage: 'solved', priority: 'low', source: 'form', details: { category: 'service' }, closed_at: minutesAgo(2000), created_at: minutesAgo(5000) }),
  matter({ id: 'm-kavita', contact_id: 'c-kavita', type: 'lead', stage: 'qualified', title: 'Loan for a second bakery oven', details: { need: 'A second oven for her bakery', amount: '₹3 lakh', timing: 'Before the end of January', score: 'hot', reason: 'Six years in business and a clear date' }, created_at: minutesAgo(189) }),
  matter({ id: 'm-lata', contact_id: 'c-lata', type: 'lead', stage: 'contacted', source: 'csv', title: 'Lead: Lata Iyer', details: { need: 'May expand next year', score: 'cold', reason: 'No plan before summer' }, created_at: minutesAgo(4000) }),
  matter({ id: 'm-deepak', contact_id: 'c-deepak', type: 'lead', source: 'csv', title: 'Two-wheeler loan', details: { need: 'Two-wheeler loan', amount: '₹90,000' }, created_at: minutesAgo(400) }),
  matter({ id: 'm-vikram', contact_id: 'c-vikram', type: 'lead', source: 'csv', title: 'Lead: Vikram Rao', created_at: minutesAgo(401) }),
];

const loan = (id: string, contact_id: string, borrower_name: string, overdue_amount: number, over: Row = {}): Row => ({
  id: `l-${id}`, contact_id, borrower_name, overdue_amount, loan_account: `LN2026${id}`, due_date: addDays(today, -20), language: 'hinglish',
  bucket: '0-30', status: 'due', promised_date: null, promised_amount: null, paid_at: null, created_at: minutesAgo(1500), ...over,
});

const borrower = (id: string, name: string, overdue: number, over: Row): Row => ({
  id, campaign_id: 'k-1', borrower_name: name, phone_number: `98765100${id.slice(-2)}`, loan_id: `l-${id.slice(-2)}`, loan_account: `LN2026${id.slice(-2)}`,
  overdue_amount: overdue, due_date: addDays(today, -20), language: 'hinglish', bucket: '0-30', call_status: 'completed',
  call_outcome: null, ptp_date: null, ptp_amount: null, transcript: null, summary: null, sentiment: null,
  duration_seconds: 50, bolna_call_id: `sample-${id}`, started_at: minutesAgo(240), created_at: minutesAgo(300),
  contact_id: contacts.find((row) => row.name === name)?.id ?? null, error_message: null, ...over,
});

const tables: Record<string, Row[]> = {
  contacts, assistant_calls, items, matters,
  call_campaigns: [], campaign_contacts: [],
  loans: [
    loan('11', 'c-rajesh', 'Rajesh Kumar', 12000, { status: 'promised', promised_date: addDays(today, 1), promised_amount: 12000 }),
    loan('12', 'c-sunita', 'Sunita Devi', 8500),
    loan('13', 'c-amit', 'Amit Patel', 22000, { status: 'promised', promised_date: addDays(today, -2), promised_amount: 22000 }),
    loan('14', 'c-sneha', 'Sneha Gupta', 6700),
    loan('15', 'c-farhan', 'Farhan Ali', 31000, { status: 'disputed' }),
  ],
  campaigns: [{ id: 'k-1', campaign_name: 'December reminders', status: 'paused', total_customers: 5, created_at: minutesAgo(300) }],
  calls: [
    borrower('b-11', 'Rajesh Kumar', 12000, { call_outcome: 'ptp_confirmed', ptp_date: addDays(today, 1), ptp_amount: 12000, summary: 'Will pay the full amount tomorrow by UPI.', transcript: 'assistant: Namaste, kya main Rajesh ji se baat kar rahi hoon?\nuser: Haan ji.\nassistant: Aapki ₹12,000 ki EMI pending hai.\nuser: Kal UPI se kar dunga.' }),
    borrower('b-12', 'Sunita Devi', 8500, { call_outcome: 'callback_requested', started_at: minutesAgo(232), summary: 'Busy at work. Asked for a call in the evening.' }),
    borrower('b-13', 'Amit Patel', 22000, { call_status: 'no_answer', call_outcome: 'no_answer', duration_seconds: 0, started_at: minutesAgo(228) }),
    borrower('b-15', 'Farhan Ali', 31000, { call_outcome: 'disputed', started_at: minutesAgo(1400), summary: 'Says he closed this loan in October and has the receipt.', transcript: 'assistant: Aapki ₹31,000 ki payment pending hai.\nuser: Maine October mein loan close kar diya tha. Receipt hai mere paas.' }),
    borrower('b-14', 'Sneha Gupta', 6700, { call_status: 'queued', duration_seconds: null, bolna_call_id: null, started_at: null }),
  ],
};

const listeners = new Set<Listener>();
function changed(table: string, eventType: string, row: Row) {
  setTimeout(() => listeners.forEach((listener) => listener.table === table && listener.notify({ eventType, new: row })), 0);
}

function rowsOf(table: string): Row[] {
  if (table !== 'campaign_metrics') return tables[table] ?? [];
  return tables.campaigns.map((campaign) => {
    const own = tables.calls.filter((row) => row.campaign_id === campaign.id);
    const promised = own.filter((row) => row.call_outcome === 'ptp_confirmed');
    const completed = own.filter((row) => row.call_status === 'completed');
    return {
      campaign_id: campaign.id, total_calls: own.length, completed_calls: completed.length, ptp_count: promised.length,
      ptp_amount_total: promised.reduce((sum, row) => sum + row.ptp_amount, 0),
      disputes: own.filter((row) => row.call_outcome === 'disputed').length,
      escalations: own.filter((row) => row.call_outcome === 'escalate').length,
      avg_duration_seconds: completed.length
        ? Math.round(completed.reduce((sum, row) => sum + row.duration_seconds, 0) / completed.length) : 0,
    };
  });
}

/** The few query steps this app uses, run over the arrays above. */
class SampleQuery {
  private table: string;
  private tests: ((row: Row) => boolean)[] = [];
  private one = false;
  private write: (() => Row[]) | null = null;
  private sort: ((a: Row, b: Row) => number) | null = null;
  private first = 0;
  private max = Infinity;

  constructor(table: string) {
    this.table = table;
  }
  select() { return this; }
  eq(column: string, value: unknown) { this.tests.push((row) => row[column] === value); return this; }
  not(column: string, _operator: string, value: unknown) { this.tests.push((row) => (row[column] ?? null) !== value); return this; }
  in(column: string, options: unknown[]) { this.tests.push((row) => options.includes(row[column])); return this; }
  limit(count: number) { this.max = count; return this; }
  range(from: number, to: number) { this.first = from; this.max = to - from + 1; return this; }
  order(column: string, { ascending = true } = {}) {
    const before = this.sort;
    this.sort = (a, b) => before?.(a, b) || String(a[column] ?? '').localeCompare(String(b[column] ?? '')) * (ascending ? 1 : -1);
    return this;
  }
  single() { this.one = true; return this; }
  private matching() { return rowsOf(this.table).filter((row) => this.tests.every((test) => test(row))); }
  insert(value: Row | Row[]) {
    this.write = () => [value].flat().map((row) => {
      const added = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row };
      tables[this.table].push(added);
      changed(this.table, 'INSERT', added);
      return added;
    });
    return this;
  }
  update(fields: Row) {
    this.write = () => this.matching().map((row) => {
      Object.assign(row, fields);
      changed(this.table, 'UPDATE', row);
      return row;
    });
    return this;
  }
  then(done: (result: { data: any; error: { message: string } | null }) => unknown) {
    let rows = (this.write ? this.write() : this.matching()).map((row) => ({ ...row }));
    if (this.sort) rows = rows.sort(this.sort);
    rows = rows.slice(this.first, this.first + this.max);
    // Like the database, asking for one row that does not exist is an error.
    const missing = this.one && rows.length === 0;
    return Promise.resolve({ data: this.one ? rows[0] ?? null : rows, error: missing ? { message: 'No row found' } : null }).then(done);
  }
}

export function createSampleClient(): any {
  return {
    from: (table: string) => new SampleQuery(table),
    channel: () => {
      const own: Listener[] = [];
      const channel = {
        own,
        on: (_type: string, filter: { table: string }, notify: Listener['notify']) => {
          const listener = { table: filter.table, notify };
          own.push(listener);
          listeners.add(listener);
          return channel;
        },
        subscribe: () => channel,
      };
      return channel;
    },
    removeChannel: (channel: { own?: Listener[] }) => channel.own?.forEach((listener) => listeners.delete(listener)),
    auth: { getSession: async () => ({ data: { session: null } }) },
  };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const client = createSampleClient();
const change = (table: string, id: string, fields: Row) => client.from(table).update(fields).eq('id', id);
const find = (table: string, id: unknown) => tables[table].find((row) => row.id === id);

/** Plays a pretend call from ringing to its answer. */
async function playCall(id: string, sourceItemId: string | null, about: Row | undefined) {
  await wait(1500);
  await change('assistant_calls', id, { status: 'ringing' });
  await wait(2500);
  await change('assistant_calls', id, { status: 'in_progress' });
  await wait(5000);

  const placed = find('assistant_calls', id)!;
  const story = sourceItemId === 'i-1';
  const deliveryDay = new Intl.DateTimeFormat('en-IN', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${addDays(today, 2)}T12:00:00Z`));
  const answer = story
    ? `The cups leave the factory tomorrow and arrive on ${deliveryDay}.`
    : placed.purpose === 'check_solved' ? 'Yes, it is fully solved now. Thank you.'
    : about?.type === 'complaint' ? 'The second charge was found. The refund reaches the account today.'
    : about?.type === 'lead' ? 'Needs about ₹2 lakh next month for new stock.'
    : 'This is a sample answer. With your own account, the person\'s real reply appears here.';
  await change('assistant_calls', id, {
    status: 'completed', result: 'done', urgency: 'today', duration_seconds: 41, answer,
    summary: story ? `Rahul said the 500 cups were held up at printing. They now arrive on ${deliveryDay}.` : 'A sample call, so nobody was rung.',
    transcript: story
      ? `assistant: Hello, I am an AI assistant calling for the founder. Am I speaking with Rahul?\nuser: Haan, bolo.\nassistant: When will the 500 printed cups be delivered?\nuser: Printing mein delay tha. Kal nikal jayega, ${deliveryDay} tak pahunch jayega.\nassistant: So they arrive on ${deliveryDay}. Thank you, Rahul.`
      : `assistant: Hello, I am an AI assistant. ${placed.goal}\nuser: (sample reply)`,
  });
  if (sourceItemId) await change('items', sourceItemId, { status: 'done', updated_at: new Date().toISOString() });
  if (about) await settleCase(about, placed);
  if (story) {
    await client.from('items').insert(item({
      id: 'i-8', call_id: id, contact_id: 'c-priya', kind: 'task', created_at: new Date().toISOString(),
      title: `Call Priya back and tell her the 500 cups arrive on ${deliveryDay}`,
    }));
  }
}

/** What the server does after a call about a complaint or a lead. */
async function settleCase(about: Row, placed: Row) {
  const step = (title: string, purpose: string | null) => client.from('items').insert(item({
    call_id: placed.id, contact_id: about.contact_id, matter_id: about.id, kind: 'task', title, purpose, created_at: new Date().toISOString(),
  }));
  if (placed.purpose === 'check_solved') {
    await moveCase(about, 'solved');
  } else if (about.type === 'complaint' && placed.contact_id !== about.contact_id) {
    const first = find('contacts', about.contact_id)?.name.split(' ')[0] ?? 'them';
    await step(`Call ${first} back with the update: ${placed.answer}`, 'check_solved');
  } else if (about.type === 'lead' && ['new', 'contacted'].includes(about.stage)) {
    await change('matters', about.id, { stage: 'qualified', details: { ...about.details, need: 'Stock for the shop', amount: '₹2 lakh', timing: 'Next month', score: 'warm', reason: 'Clear need, but still comparing lenders' } });
  }
}

async function moveCase(about: Row, stage: string) {
  const finished = isFinished(stage);
  const reopened = about.type === 'complaint' && isFinished(about.stage) && !finished;
  await change('matters', about.id, {
    stage, closed_at: finished ? new Date().toISOString() : null, ...(reopened ? { due_at: solveBy(about.priority) } : {}),
  });
  if (about.loan_id && find('loans', about.loan_id)?.status !== 'paid') await change('loans', about.loan_id, { status: finished ? 'due' : 'disputed' });
  if (stage === 'won') await change('contacts', about.contact_id, { relationship: 'customer' });
  if (finished) await client.from('items').update({ status: 'dismissed' }).eq('matter_id', about.id).eq('kind', 'task').eq('status', 'open');
}

function startCall(body: Row, contact: Row, goal: string, sourceItemId: string | null, extra: Row = {}): Row {
  if (contact.do_not_call) return { error: `${contact.name} asked not to be called` };
  const about = find('matters', extra.matter_id);
  if (about?.type === 'complaint') {
    void change('matters', about.id, { stage: extra.purpose ? 'checking' : about.stage === 'new' ? 'working' : about.stage }).then(() => undefined);
  }
  const id = body.id && !sourceItemId ? body.id : crypto.randomUUID();
  client.from('assistant_calls').insert(call({
    id, contact_id: contact.id, source_item_id: sourceItemId, direction: 'outbound', phone: contact.phone,
    caller_name: contact.name, goal, questions: (body.questions ?? []).filter(Boolean), status: 'queued',
    duration_seconds: null, started_at: new Date().toISOString(), ...extra,
  })).then(() => void playCall(id, sourceItemId, about));
  return { success: true, call_id: id };
}

function pickContact(body: Row, fallback?: string | null): Row | { error: string } {
  const saved = find('contacts', body.contact_id ?? (body.phone ? null : fallback));
  if (saved) return saved;
  const phone = normalizePhone(body.phone);
  if (!body.name?.trim()) return { error: 'Who should I call? Choose a contact or add a number' };
  if (!phone) return { error: 'Enter a 10-digit Indian mobile number, or start with + and the country code' };
  const added = {
    id: crypto.randomUUID(), name: body.name.trim(), phone, company: body.company || null,
    relationship: body.relationship || 'other', notes: null, do_not_call: false, created_at: new Date().toISOString(),
  };
  tables.contacts.push(added);
  return added;
}

/** Stands in for the server endpoints. */
export async function sampleApi(path: string, body: Row): Promise<Row> {
  await wait(250);
  if (path === '/api/assistant-calls') {
    if (!body.goal?.trim()) return { error: 'What should the assistant find out? Add a goal' };
    const contact = pickContact(body);
    return 'error' in contact ? contact : startCall(body, contact, body.goal.trim(), null, { matter_id: body.matter_id ?? null });
  }
  if (path === '/api/items') {
    const target = find('items', body.id);
    if (!target) return { error: 'This item no longer exists' };
    const updated_at = new Date().toISOString();
    if (body.action === 'approve') {
      if (target.status !== 'open') return { error: 'This was already handled' };
      const contact = pickContact(body, target.contact_id);
      if ('error' in contact) return contact;
      const goal = body.title?.trim() || target.title;
      if (contact.do_not_call) return { error: `${contact.name} asked not to be called` };
      await change('items', target.id, { status: 'approved', title: goal, contact_id: contact.id, updated_at });
      return startCall(body, contact, goal, target.id, { matter_id: target.matter_id, purpose: target.purpose });
    }
    if (body.action === 'edit') {
      const fields = Object.fromEntries(['title', 'body', 'amount', 'due_at'].filter((key) => key in body).map((key) => [key, body[key]]));
      await change('items', target.id, { ...fields, updated_at });
    } else {
      const status = { keep: 'approved', done: 'done', dismiss: 'dismissed', broken: 'broken', reopen: 'open' }[body.action as string];
      await change('items', target.id, { status, updated_at });
    }
    return { success: true };
  }
  if (path === '/api/calls') {
    void playLoanCall(body.call_id);
    return { success: true };
  }
  if (path === '/api/cases') return sampleCases(body);
  if (path === '/api/loans') return sampleLoans(body);
  if (path === '/api/campaigns') return sampleCampaigns(body);
  return { error: 'Not available with sample data' };
}

async function playLoanCall(id: string) {
  await change('calls', id, { call_status: 'initiated', started_at: new Date().toISOString() });
  await wait(3000);
  await change('calls', id, {
    call_status: 'completed', call_outcome: 'callback_requested', duration_seconds: 32, summary: 'A sample call, so nobody was rung.',
  });
}

async function addCase(type: string, row: Row, source: string): Promise<Row> {
  if (type === 'complaint' && !row.title?.trim()) return { error: 'What is the problem? Describe it in a few words' };
  const contact = pickContact({ relationship: type === 'lead' ? 'lead' : 'customer', ...row });
  if ('error' in contact) return contact;
  const open = type === 'lead' && matters.find((known) => known.type === 'lead' && known.contact_id === contact.id && !isFinished(known.stage));
  if (open) return { success: true, id: open.id, joined: true };
  const id = crypto.randomUUID();
  const priority = (['urgent', 'low'].includes(row.priority) ? row.priority : 'normal') as Priority;
  await client.from('matters').insert(matter({
    id, type, contact_id: contact.id, source, priority,
    title: type === 'complaint' ? row.title.trim() : row.need?.trim() || `Lead: ${contact.name}`,
    due_at: type === 'complaint' ? solveBy(priority) : null,
    details: type === 'complaint' ? { category: row.category || 'other', wants: row.wants || null } : { need: row.need || null, amount: row.amount || null },
  }));
  if (type === 'complaint') {
    await client.from('items').insert(item({ call_id: null, contact_id: null, matter_id: id, kind: 'task', title: `Find an answer for ${contact.name}: ${row.title.trim()}`, created_at: new Date().toISOString() }));
  }
  return { success: true, id, joined: false };
}

async function sampleCases(body: Row): Promise<Row> {
  if (body.action === 'create') return addCase(body.type, body, 'form');
  if (body.action === 'import') {
    const result = { success: true, added: 0, joined: 0, errors: [] as string[] };
    for (const [index, row] of (body.rows as Row[]).entries()) {
      const added = await addCase(body.type, row, 'csv');
      if (added.error) result.errors.push(`Row ${row.row ?? index + 1}: ${added.error}`);
      else if (added.joined) result.joined += 1;
      else result.added += 1;
    }
    return result;
  }
  const about = find('matters', body.id);
  if (!about) return { error: 'This case no longer exists' };
  if (body.action === 'check') {
    return startCall({}, find('contacts', about.contact_id)!, `Ask whether this problem is solved: ${about.title}`, null, { matter_id: about.id, purpose: 'check_solved' });
  }
  if (body.action === 'move') await moveCase(about, body.stage);
  else await change('matters', about.id, { priority: body.priority, due_at: solveBy(body.priority) });
  return { success: true };
}

async function sampleLoans(body: Row): Promise<Row> {
  if (body.action !== 'upload') {
    const disputed = matters.some((row) => row.loan_id === body.id && row.type === 'complaint' && !isFinished(row.stage));
    await change('loans', body.id, {
      status: body.action === 'due' && disputed ? 'disputed' : body.action, paid_at: body.action === 'paid' ? new Date().toISOString() : null,
    });
    return { success: true };
  }
  const { rows } = readLoanRows(body.rows);
  const campaign = { id: crypto.randomUUID(), campaign_name: body.name, status: 'draft', total_customers: rows.length };
  await client.from('campaigns').insert(campaign);
  for (const row of rows) {
    const contact = tables.contacts.find((known) => known.phone === row.phone) ?? (pickContact({ ...row, relationship: 'customer' }) as Row);
    const id = tables.loans.find((known) => known.loan_account === row.loan_account)?.id ?? crypto.randomUUID();
    const { name, phone, ...fields } = row;
    if (find('loans', id)) await change('loans', id, fields);
    else await client.from('loans').insert({ ...loan('', contact.id, name, 0), ...fields, id, created_at: new Date().toISOString() });
    await client.from('calls').insert({
      ...borrower('b-00', name, 0, {}), ...fields, id: crypto.randomUUID(), campaign_id: campaign.id, loan_id: id, contact_id: contact.id, phone_number: phone,
      call_status: 'queued', started_at: null, duration_seconds: null, bolna_call_id: null, created_at: new Date().toISOString(),
    });
  }
  return { success: true, campaign_id: campaign.id };
}

async function sampleCampaigns(body: Row): Promise<Row> {
  if (body.action === 'create') {
    const id = crypto.randomUUID();
    await client.from('call_campaigns').insert({ id, name: body.name, goal: body.goal, questions: body.questions, type: body.type, status: 'draft', last_error: null });
    await client.from('campaign_contacts').insert(body.contact_ids.map((contact_id: string) => ({ campaign_id: id, contact_id })));
    return { success: true, id };
  }
  const table = body.kind === 'loan' ? 'campaigns' : 'call_campaigns';
  await change(table, body.id, { status: body.action === 'pause' ? 'paused' : 'running' });
  if (body.action === 'pause') return { success: true };

  const running = () => find(table, body.id)?.status === 'running';
  void (async () => {
    if (body.kind === 'loan') {
      for (const row of tables.calls.filter((known) => known.campaign_id === body.id && known.call_status === 'queued')) {
        if (!running()) return;
        const { status } = find('loans', row.loan_id) ?? { status: 'due' };
        if (status === 'paid' || status === 'disputed') await change('calls', row.id, { call_status: 'skipped', error_message: `This loan is ${status}` });
        else await playLoanCall(row.id);
      }
    } else {
      const campaign = find(table, body.id)!;
      for (const { contact_id } of tables.campaign_contacts.filter((row) => row.campaign_id === body.id)) {
        if (!running()) return;
        if (assistant_calls.some((row) => row.campaign_id === body.id && row.contact_id === contact_id)) continue;
        const about = campaign.type === 'lead' ? matters.find((row) => row.type === 'lead' && row.contact_id === contact_id) : undefined;
        startCall({ questions: campaign.questions }, find('contacts', contact_id)!, campaign.goal, null, { campaign_id: body.id, matter_id: about?.id ?? null });
        await wait(2500);
      }
      await wait(9500);
    }
    if (running()) await change(table, body.id, { status: 'completed' });
  })();
  return { success: true, started: 1 };
}
