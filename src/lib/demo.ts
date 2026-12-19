/* eslint-disable @typescript-eslint/no-explicit-any */
// Sample data for showing the app without an account. Nothing here reaches Supabase or
// Bolna: it stands in for both, in this tab's memory, and is gone after a reload.
import { normalizePhone } from '../../api/_lib/phone';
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
].map((row, index) => ({ ...row, created_at: minutesAgo(9000 + index) }));

const call = (row: Row): Row => ({
  bolna_call_id: `sample-${row.id}`, contact_id: null, source_item_id: null, phone: null, goal: null, questions: [],
  status: 'completed', caller_type: null, urgency: null, result: null, summary: null, answer: null, transcript: null,
  error_message: null, created_at: row.started_at, ...row,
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
];

const item = (row: Row): Row => ({
  body: null, direction: null, amount: null, due_at: null, status: 'open', updated_at: row.created_at, ...row,
});

const items: Row[] = [
  item({ id: 'i-1', call_id: 'a-priya', contact_id: 'c-rahul', kind: 'task', title: 'Call Rahul at Verma Packaging and get a firm delivery date for the 500 printed cups', created_at: minutesAgo(16) }),
  item({ id: 'i-2', call_id: 'a-priya', contact_id: 'c-priya', kind: 'draft', title: 'Reply to Priya Nair', body: 'Hi Priya, sorry for the delay with your 500 cups. I am checking with our supplier right now and will send you the exact delivery date today.', created_at: minutesAgo(16) }),
  item({ id: 'i-3', call_id: 'a-ananya', contact_id: 'c-ananya', kind: 'meeting', title: 'Meeting with Ananya Rao', body: '30-minute catch-up before their partner meeting', due_at: `${addDays(today, 2)}T16:00:00+05:30`, created_at: minutesAgo(72) }),
  item({ id: 'i-4', call_id: 'a-ananya', contact_id: 'c-ananya', kind: 'draft', title: 'Reply to Ananya Rao', body: 'Hi Ananya, good to hear from you. That time works for me. I will send the November revenue numbers before we speak.', created_at: minutesAgo(72) }),
  item({ id: 'i-5', call_id: 'a-imran', contact_id: 'c-imran', kind: 'payment', title: 'Payment from Imran Sheikh', direction: 'collect', amount: 45000, due_at: endOfDay(2), created_at: minutesAgo(131) }),
  item({ id: 'i-6', call_id: null, contact_id: 'c-rahul', kind: 'payment', title: 'Payment to Rahul Verma', direction: 'pay', amount: 18500, due_at: endOfDay(-1), created_at: minutesAgo(2900) }),
  item({ id: 'i-7', call_id: 'a-meera', contact_id: 'c-meera', kind: 'task', title: 'Send Meera the designer brief', status: 'approved', created_at: minutesAgo(1495) }),
];

const borrower = (id: string, name: string, overdue: number, over: Row): Row => ({
  id, campaign_id: 'k-1', borrower_name: name, phone_number: `98765100${id.slice(-2)}`, loan_account: `LN2026${id.slice(-2)}`,
  overdue_amount: overdue, due_date: addDays(today, -20), language: 'hinglish', bucket: '0-30', call_status: 'completed',
  call_outcome: null, ptp_date: null, ptp_amount: null, transcript: null, summary: null, sentiment: null,
  duration_seconds: 50, bolna_call_id: `sample-${id}`, started_at: minutesAgo(240), created_at: minutesAgo(300), ...over,
});

const tables: Record<string, Row[]> = {
  contacts, assistant_calls, items,
  campaigns: [{ id: 'k-1', campaign_name: 'December reminders', status: 'paused', total_customers: 4, created_at: minutesAgo(300) }],
  calls: [
    borrower('b-11', 'Rajesh Kumar', 12000, { call_outcome: 'ptp_confirmed', ptp_date: addDays(today, 1), ptp_amount: 12000, summary: 'Will pay the full amount tomorrow by UPI.', transcript: 'assistant: Namaste, kya main Rajesh ji se baat kar rahi hoon?\nuser: Haan ji.\nassistant: Aapki ₹12,000 ki EMI pending hai.\nuser: Kal UPI se kar dunga.' }),
    borrower('b-12', 'Sunita Devi', 8500, { call_outcome: 'callback_requested', started_at: minutesAgo(232), summary: 'Busy at work. Asked for a call in the evening.' }),
    borrower('b-13', 'Amit Patel', 22000, { call_status: 'no_answer', call_outcome: 'no_answer', duration_seconds: 0, started_at: minutesAgo(228) }),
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
  private finish: (rows: Row[]) => any = (rows) => rows;
  private write: (() => Row[]) | null = null;
  private sort: ((a: Row, b: Row) => number) | null = null;
  private max = Infinity;

  constructor(table: string) {
    this.table = table;
  }
  select() { return this; }
  eq(column: string, value: unknown) { this.tests.push((row) => row[column] === value); return this; }
  not(column: string, _operator: string, value: unknown) { this.tests.push((row) => (row[column] ?? null) !== value); return this; }
  limit(count: number) { this.max = count; return this; }
  order(column: string, { ascending = true } = {}) {
    this.sort = (a, b) => String(a[column] ?? '').localeCompare(String(b[column] ?? '')) * (ascending ? 1 : -1);
    return this;
  }
  single() { this.finish = (rows) => rows[0] ?? null; return this; }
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
  then(done: (result: { data: any; error: null }) => unknown) {
    let rows = (this.write ? this.write() : this.matching()).map((row) => ({ ...row }));
    if (this.sort) rows = rows.sort(this.sort);
    return Promise.resolve({ data: this.finish(rows.slice(0, this.max)), error: null }).then(done);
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
async function playCall(id: string, sourceItemId: string | null) {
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
    : 'This is a sample answer. With your own account, the person\'s real reply appears here.';
  await change('assistant_calls', id, {
    status: 'completed', result: 'done', urgency: 'today', duration_seconds: 41, answer,
    summary: story ? `Rahul said the 500 cups were held up at printing. They now arrive on ${deliveryDay}.` : 'A sample call, so nobody was rung.',
    transcript: story
      ? `assistant: Hello, I am an AI assistant calling for the founder. Am I speaking with Rahul?\nuser: Haan, bolo.\nassistant: When will the 500 printed cups be delivered?\nuser: Printing mein delay tha. Kal nikal jayega, ${deliveryDay} tak pahunch jayega.\nassistant: So they arrive on ${deliveryDay}. Thank you, Rahul.`
      : `assistant: Hello, I am an AI assistant. ${placed.goal}\nuser: (sample reply)`,
  });
  if (sourceItemId) await change('items', sourceItemId, { status: 'done', updated_at: new Date().toISOString() });
  if (story) {
    await client.from('items').insert(item({
      id: 'i-8', call_id: id, contact_id: 'c-priya', kind: 'task', created_at: new Date().toISOString(),
      title: `Call Priya back and tell her the 500 cups arrive on ${deliveryDay}`,
    }));
  }
}

function startCall(body: Row, contact: Row, goal: string, sourceItemId: string | null) {
  const id = body.id && !sourceItemId ? body.id : crypto.randomUUID();
  client.from('assistant_calls').insert(call({
    id, contact_id: contact.id, source_item_id: sourceItemId, direction: 'outbound', phone: contact.phone,
    caller_name: contact.name, goal, questions: (body.questions ?? []).filter(Boolean), status: 'queued',
    duration_seconds: null, started_at: new Date().toISOString(),
  })).then(() => void playCall(id, sourceItemId));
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
    relationship: body.relationship || 'other', notes: null, created_at: new Date().toISOString(),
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
    return 'error' in contact ? contact : startCall(body, contact, body.goal.trim(), null);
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
      await change('items', target.id, { status: 'approved', title: goal, contact_id: contact.id, updated_at });
      return startCall(body, contact, goal, target.id);
    }
    if (body.action === 'edit') {
      const fields = Object.fromEntries(['title', 'body', 'amount', 'due_at'].filter((key) => key in body).map((key) => [key, body[key]]));
      await change('items', target.id, { ...fields, updated_at });
    } else {
      const status = { keep: 'approved', done: 'done', dismiss: 'dismissed', reopen: 'open' }[body.action as string];
      await change('items', target.id, { status, updated_at });
    }
    return { success: true };
  }
  if (path === '/api/calls') {
    void (async () => {
      await change('calls', body.call_id, { call_status: 'initiated', started_at: new Date().toISOString() });
      await wait(3000);
      await change('calls', body.call_id, {
        call_status: 'completed', call_outcome: 'callback_requested', duration_seconds: 32, summary: 'A sample call, so nobody was rung.',
      });
    })();
    return { success: true, bolnaCallId: 'sample' };
  }
  return { error: 'Not available with sample data' };
}
