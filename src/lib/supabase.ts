/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from '@supabase/supabase-js';
import { createSampleClient, sampleApi } from '@/lib/demo';
import type { Campaign, CallWithBorrower, CampaignMetrics } from '@/types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

/** False when no Supabase keys are set; the app then always shows sample data. */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

const SAMPLE_KEY = 'collectiq-sample-data';

/** True while this tab shows sample data instead of the real account. */
export const isSampleData = !isSupabaseConfigured || sessionStorage.getItem(SAMPLE_KEY) === 'on';

/** Switches this tab between sample data and the real account. */
export function showSampleData(on: boolean) {
  if (on) sessionStorage.setItem(SAMPLE_KEY, 'on');
  else sessionStorage.removeItem(SAMPLE_KEY);
  window.location.reload();
}

// Single client instance for the browser
export const supabase = isSampleData
  ? createSampleClient()
  : createClient(supabaseUrl, supabaseAnonKey, {
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });

/** Sends a signed-in POST to one of the app's own endpoints. Never throws. */
export async function postApi(
  path: string,
  body: Record<string, unknown>
): Promise<{ success: boolean; error?: string; [key: string]: unknown }> {
  if (isSampleData) return { success: false, ...(await sampleApi(path, body)) };
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    const response = await fetch(path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    return { ...result, success: response.ok && result.success === true };
  } catch (error) {
    console.error(`${path} failed:`, error);
    // `unreachable`: the request may still have gone through, so a retry must reuse its ID.
    return { success: false, unreachable: true, error: 'Could not reach the server. Check your connection and try again' };
  }
}

// The database returns this many rows at most in one reply.
const PAGE = 1000;

/** Reads every row of a table, newest first, however many there are. Throws when it fails. */
export async function fetchAll<T>(table: string, columns = '*'): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await supabase.from(table).select(columns)
      .order('created_at', { ascending: false }).order('id', { ascending: true })
      .range(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data as T[]));
    if (data.length < PAGE) return rows;
  }
}

// Campaign operations
/** Loan campaigns, newest first. Throws when they cannot be loaded. */
export async function fetchCampaigns(): Promise<Campaign[]> {
  return (await fetchAll<any>('campaigns')).map((campaign: any) => ({
    ...campaign,
    name: campaign.campaign_name,
    total_accounts: campaign.total_customers,
  }));
}

export async function fetchCampaign(id: string): Promise<Campaign | null> {
  const { data, error } = await supabase
    .from('campaigns')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    console.error('Error fetching campaign:', error);
    return null;
  }

  return {
    ...data,
    name: data.campaign_name,
    total_accounts: data.total_customers,
  };
}

export async function updateCampaignName(
  id: string,
  name: string
): Promise<boolean> {
  const { error } = await supabase
    .from('campaigns')
    .update({ campaign_name: name })
    .eq('id', id);

  if (error) {
    console.error('Error updating campaign name:', error);
    return false;
  }

  return true;
}

// Call operations

// The UI uses status/outcome and a nested borrower; the database row is flat.
function toCallWithBorrower(row: any): CallWithBorrower {
  return {
    ...row,
    status: row.call_status === 'initiated' ? 'calling' : row.call_status,
    outcome: row.call_outcome,
    borrower: {
      name: row.borrower_name,
      phone: row.phone_number,
      loan_account: row.loan_account,
      overdue_amount: row.overdue_amount,
      due_date: row.due_date,
      language: row.language,
      bucket: row.bucket,
    },
  };
}

export async function fetchCalls(
  campaignId: string
): Promise<CallWithBorrower[]> {
  const { data, error } = await supabase
    .from('calls')
    .select('*')
    .eq('campaign_id', campaignId)
    .order('created_at', { ascending: true });

  if (error) {
    console.error('Error fetching calls:', error);
    return [];
  }

  return (data || []).map(toCallWithBorrower);
}

/** Narrows loaded calls for display; totals should use the full list. */
export function filterCalls(
  calls: CallWithBorrower[],
  filters: { outcome: string; status: string; search: string }
): CallWithBorrower[] {
  const search = filters.search.trim().toLowerCase();

  return calls.filter(
    (call) =>
      (filters.outcome === 'all' || call.outcome === filters.outcome) &&
      (filters.status === 'all' || call.status === filters.status) &&
      (!search ||
        call.borrower.name.toLowerCase().includes(search) ||
        call.borrower.phone.includes(search))
  );
}

export async function fetchCall(
  id: string
): Promise<CallWithBorrower | null> {
  const { data, error } = await supabase
    .from('calls')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    console.error('Error fetching call:', error);
    return null;
  }

  return toCallWithBorrower(data);
}

export async function fetchCampaignMetrics(
  campaignId: string
): Promise<CampaignMetrics | null> {
  const { data, error } = await supabase
    .from('campaign_metrics')
    .select('*')
    .eq('campaign_id', campaignId)
    .single();

  if (error) {
    console.error('Error fetching metrics:', error);
    return null;
  }

  return data;
}

// Trigger call via API
export function triggerCall(callId: string) {
  return postApi('/api/calls', { call_id: callId });
}
