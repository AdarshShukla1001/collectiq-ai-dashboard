import { normalizePhone } from '../../api/_lib/phone';
import { postApi, supabase } from '@/lib/supabase';
import type { AssistantCall, CollectionsPromise, Contact, Item } from '@/types/assistant';

export interface AssistantData {
  contacts: Contact[];
  calls: AssistantCall[];
  items: Item[];
  promises: CollectionsPromise[];
}

// Enough for weeks of calls; older ones stay in the database.
const MAX_ROWS = 500;

/** Loads everything the assistant screens show. Throws when any part fails. */
export async function fetchAssistantData(): Promise<AssistantData> {
  const newest = { ascending: false };
  const [contacts, calls, items, promises] = await Promise.all([
    supabase.from('contacts').select('*').order('name', { ascending: true }).limit(MAX_ROWS),
    supabase.from('assistant_calls').select('*').order('created_at', newest).limit(MAX_ROWS),
    supabase.from('items').select('*').order('created_at', newest).limit(MAX_ROWS),
    supabase.from('calls').select('id, borrower_name, ptp_amount, ptp_date, started_at')
      .eq('call_outcome', 'ptp_confirmed').order('created_at', newest).limit(MAX_ROWS),
  ]);
  const failed = [contacts, calls, items, promises].find((result) => result.error);
  if (failed?.error) throw new Error(failed.error.message);
  return { contacts: contacts.data, calls: calls.data, items: items.data, promises: promises.data } as AssistantData;
}

/** Runs `onChange` whenever a call or item changes. Returns a function that stops it. */
export function watchAssistantData(onChange: () => void): () => void {
  const channel = supabase
    .channel('assistant')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'assistant_calls' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'calls' }, onChange)
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

export type ItemAction = 'approve' | 'keep' | 'edit' | 'dismiss' | 'done' | 'reopen';

export const updateItem = (id: string, action: ItemAction, fields: Record<string, unknown> = {}) =>
  postApi('/api/items', { ...fields, id, action });

export const startAssistantCall = (fields: Record<string, unknown>) => postApi('/api/assistant-calls', fields);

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
