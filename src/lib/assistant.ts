import { normalizePhone } from '../../api/_lib/phone';
import { fetchAll, postApi, supabase } from '@/lib/supabase';
import type { AssistantCall, CallCampaign, CollectionsPromise, Contact, Item, Loan, Matter } from '@/types/assistant';

export interface AssistantData {
  contacts: Contact[];
  calls: AssistantCall[];
  items: Item[];
  promises: CollectionsPromise[];
  matters: Matter[];
  loans: Loan[];
  campaigns: CallCampaign[];
}

// Enough for weeks of calls; older ones stay in the database.
const MAX_ROWS = 500;

/** Leaves out promises on loans that were since paid or disputed, and all but the latest per loan. */
function standing(promises: CollectionsPromise[], loans: Loan[]): CollectionsPromise[] {
  const status = new Map(loans.map((loan) => [loan.id, loan.status]));
  const seen = new Set<string>();
  return promises.filter(({ loan_id }) => {
    if (!loan_id) return true;
    if (seen.has(loan_id) || (status.get(loan_id) ?? 'promised') !== 'promised') return false;
    seen.add(loan_id);
    return true;
  });
}

/** Loads everything the assistant screens show. Throws when any part fails. */
export async function fetchAssistantData(): Promise<AssistantData> {
  const newest = { ascending: false };
  const [contacts, loans, results] = await Promise.all([fetchAll<Contact>('contacts'), fetchAll<Loan>('loans'), Promise.all([
    supabase.from('assistant_calls').select('*').order('created_at', newest).limit(MAX_ROWS),
    supabase.from('items').select('*').order('created_at', newest).limit(MAX_ROWS),
    supabase.from('calls').select('id, loan_id, borrower_name, ptp_amount, ptp_date, started_at')
      .eq('call_outcome', 'ptp_confirmed').order('created_at', newest).limit(MAX_ROWS),
    supabase.from('matters').select('*').order('created_at', newest).limit(MAX_ROWS),
    supabase.from('call_campaigns').select('*').order('created_at', newest).limit(MAX_ROWS),
  ])]);
  const failed = results.find((result) => result.error);
  if (failed?.error) throw new Error(failed.error.message);
  const [calls, items, promises, matters, campaigns] = results.map((result) => result.data);
  // Every list of people is shown by name.
  contacts.sort((a, b) => a.name.localeCompare(b.name));
  return { contacts, calls, items, promises: standing(promises, loans), matters, loans, campaigns } as AssistantData;
}

/** Runs `onChange` whenever a call or item changes. Returns a function that stops it. */
export function watchAssistantData(onChange: () => void): () => void {
  const channel = supabase
    .channel('assistant')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'assistant_calls' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'contacts' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'campaigns' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'calls' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'matters' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'loans' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'call_campaigns' }, onChange)
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

export type ItemAction = 'approve' | 'keep' | 'edit' | 'dismiss' | 'done' | 'broken' | 'reopen';

export const updateItem = (id: string, action: ItemAction, fields: Record<string, unknown> = {}) =>
  postApi('/api/items', { ...fields, id, action });

export const startAssistantCall = (fields: Record<string, unknown>) => postApi('/api/assistant-calls', fields);

/** Stops or allows calls to someone. Returns false when it could not be saved. */
export async function setDoNotCall(id: string, on: boolean): Promise<boolean> {
  const { error } = await supabase.from('contacts').update({ do_not_call: on }).eq('id', id);
  if (error) console.error('Could not save the contact:', error.message);
  return !error;
}

/** Saves a contact, or adds one when `id` is null. */
export async function saveContact(
  id: string | null,
  form: { name: string; phone: string; company: string; relationship: string; notes: string }
): Promise<{ id?: string; error?: string }> {
  const phone = normalizePhone(form.phone);
  if (!form.name.trim()) return { error: 'Add a name' };
  if (!phone) return { error: 'Enter a 10-digit Indian mobile number, or start with + and the country code' };

  const fields = {
    name: form.name.trim(), phone, relationship: form.relationship,
    company: form.company.trim() || null, notes: form.notes.trim() || null,
  };
  const table = supabase.from('contacts');
  const { data, error } = await (id ? table.update(fields).eq('id', id) : table.insert(fields)).select('id').single();
  if (error) {
    console.error('Could not save the contact:', error.message);
    return { error: error.code === '23505' ? 'Another contact already has this number' : 'Could not save. Please try again' };
  }
  return { id: data.id };
}
