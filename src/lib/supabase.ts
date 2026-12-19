/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable react-hooks/set-state-in-effect */
import { createClient } from '@supabase/supabase-js';
import type { Borrower, Campaign, Call, CallWithBorrower, CampaignMetrics } from '@/types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

// Create a mock client for demo when no credentials provided
function createMockClient() {
  return {
    from: () => ({
      select: () => ({
        eq: () => ({
          single: () => Promise.resolve({ data: null, error: null }),
        }),
        order: () => Promise.resolve({ data: [], error: null }),
        count: 'exact',
      }),
      insert: () => ({
        select: () => ({
          single: () => Promise.resolve({ data: null, error: null }),
        }),
      }),
      update: () => ({
        eq: () => Promise.resolve({ error: null }),
      }),
    }),
    channel: () => ({
      on: () => ({
        subscribe: () => ({}),
      }),
    }),
    removeChannel: () => {},
  } as any;
}

/** False when no Supabase keys are set; the app then runs as an empty demo. */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

// Single client instance for the browser
export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        realtime: {
          params: {
            eventsPerSecond: 10,
          },
        },
      })
    : createMockClient();

// Campaign operations
export async function fetchCampaigns(): Promise<Campaign[]> {
  const { data, error } = await supabase
    .from('campaigns')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching campaigns:', error);
    return [];
  }

  return (data || []).map((campaign: any) => ({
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

export async function createCampaign(
  name: string,
  totalAccounts: number
): Promise<Campaign | null> {
  const { data, error } = await supabase
    .from('campaigns')
    .insert({
      campaign_name: name,
      total_customers: totalAccounts,
      status: 'draft',
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating campaign:', error);
    return null;
  }

  return data;
}

export async function updateCampaignStatus(
  id: string,
  status: string
): Promise<boolean> {
  const { error } = await supabase
    .from('campaigns')
    .update({ status })
    .eq('id', id);

  if (error) {
    console.error('Error updating campaign:', error);
    return false;
  }

  return true;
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

// Borrower operations
export async function insertBorrowers(
  borrowers: Omit<Borrower, 'id' | 'created_at'>[]
): Promise<Borrower[]> {
  const { data, error } = await supabase
    .from('borrowers')
    .insert(borrowers)
    .select();

  if (error) {
    console.error('Error inserting borrowers:', error);
    return [];
  }

  return data || [];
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

export async function createCalls(
  calls: Omit<Call, 'id' | 'created_at'>[]
): Promise<Call[]> {
  const { data, error } = await supabase
    .from('calls')
    .insert(calls)
    .select();

  if (error) {
    console.error('Error creating calls:', error);
    return [];
  }

  return data || [];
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

export async function updateCallStatus(
  id: string,
  updates: Partial<Call>
): Promise<boolean> {
  const { error } = await supabase
    .from('calls')
    .update(updates)
    .eq('id', id);

  if (error) {
    console.error('Error updating call:', error);
    return false;
  }

  return true;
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

export async function fetchDashboardMetrics(): Promise<{
  totalCalls: number;
  callsToday: number;
  completedToday: number;
  completedCalls: number;
  inProgressCalls: number;
  ptpCount: number;
  ptpAmount: number;
  connectRate: number;
  ptpRate: number;
}> {
  const { data, error } = await supabase
    .from('calls')
    .select('*');

  // Uploaded borrowers stay queued until dialled, so they are not calls yet.
  const calls = error || !data
    ? []
    : data.filter((c: any) => c.call_status !== 'queued');

  const isCompleted = (c: any) => c.call_status === 'completed';
  const today = new Date().toDateString();
  const callsToday = calls.filter(
    (c: any) => c.started_at && new Date(c.started_at).toDateString() === today
  );
  const ptpCalls = calls.filter((c: any) => c.call_outcome === 'ptp_confirmed');

  const totalCalls = calls.length;
  const completedCalls = calls.filter(isCompleted).length;
  const ptpCount = ptpCalls.length;

  return {
    totalCalls,
    callsToday: callsToday.length,
    completedToday: callsToday.filter(isCompleted).length,
    completedCalls,
    inProgressCalls: calls.filter((c: any) =>
      ['initiated', 'calling'].includes(c.call_status)
    ).length,
    ptpCount,
    ptpAmount: ptpCalls.reduce(
      (sum: number, c: any) => sum + (c.ptp_amount || 0),
      0
    ),
    connectRate:
      totalCalls > 0 ? Math.round((completedCalls / totalCalls) * 100) : 0,
    ptpRate:
      completedCalls > 0 ? Math.round((ptpCount / completedCalls) * 100) : 0,
  };
}

export async function fetchCallVolumeByHour(): Promise<
  { hour: string; count: number }[]
> {
  const { data: calls, error } = await supabase
    .from('calls')
    .select('started_at')
    .not('started_at', 'is', null);

  if (error || !calls) {
    return [];
  }

  const hourCounts: Record<string, number> = {};

  for (let i = 9; i <= 20; i++) {
    const hour = `${i % 12 || 12} ${
      i < 12 ? 'AM' : 'PM'
    }`;

    hourCounts[hour] = 0;
  }

  calls.forEach((call: any) => {
    if (call.started_at) {
      const date = new Date(call.started_at);

      const hour24 = date.getHours();

      if (hour24 >= 9 && hour24 <= 20) {
        const hour = `${hour24 % 12 || 12} ${
          hour24 < 12 ? 'AM' : 'PM'
        }`;

        hourCounts[hour] =
          (hourCounts[hour] || 0) + 1;
      }
    }
  });

  return Object.entries(hourCounts).map(
    ([hour, count]) => ({
      hour,
      count,
    })
  );
}

export async function fetchOutcomeBreakdown(): Promise<
  { name: string; value: number; color: string }[]
> {
  const { data: calls, error } = await supabase
    .from('calls')
    .select('call_status, call_outcome');

  if (error || !calls) {
    return [];
  }

  const outcomeColors: Record<string, string> = {
    ptp_confirmed: '#00E5A0',
    disputed: '#FF4757',
    callback_requested: '#F5A623',
    escalate: '#A78BFA',
    PTP_CONFIRMED: '#00E5A0',
    DISPUTED: '#FF4757',
    CALLBACK_REQUESTED: '#F5A623',
    ESCALATE: '#A78BFA',
    no_answer: '#4E5464',
    failed: '#FF4757',
    unclear: '#8A8F9E',
  };

  const outcomeLabels: Record<string, string> = {
    ptp_confirmed: 'PTP Confirmed',
    disputed: 'Disputed',
    callback_requested: 'Callback',
    escalate: 'Escalated',
    PTP_CONFIRMED: 'PTP Confirmed',
    DISPUTED: 'Disputed',
    CALLBACK_REQUESTED: 'Callback',
    ESCALATE: 'Escalated',
    no_answer: 'No Answer',
    failed: 'Failed',
    unclear: 'Unclear',
  };

  const counts: Record<string, number> = {};

  calls.forEach((call: any) => {
    // Queued and in-progress calls have no outcome yet.
    if (!call.call_outcome && call.call_status !== 'completed') return;

    const outcome = call.call_outcome || 'unclear';

    counts[outcome] =
      (counts[outcome] || 0) + 1;
  });

  return Object.entries(counts).map(
    ([outcome, value]) => ({
      name:
        outcomeLabels[outcome] || outcome,
      value,
      color:
        outcomeColors[outcome] || '#4E5464',
    })
  );
}

// Trigger call via API
export async function triggerCall(
  callId: string
): Promise<{
  success: boolean;
  bolnaCallId?: string;
  error?: string;
}> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;

    const response = await fetch(
      '/api/calls',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          call_id: callId,
        }),
      }
    );

    const result = await response.json();

    return { ...result, success: response.ok && result.success === true };
  } catch (error) {
    console.error(
      'Error triggering call:',
      error
    );

    return {
      success: false,
      error: 'Failed to trigger call',
    };
  }
}

// Webhook handler
export async function handleBolnaWebhook(payload: {
  call_id: string;
  status: string;
  duration: number;
  transcript: string;
  extracted_data: {
    outcome: string;
    ptp_date?: string;
    ptp_amount?: number;
  };
}): Promise<boolean> {
  try {
    const { data: callData, error: findError } =
      await supabase
        .from('calls')
        .select('id')
        .eq(
          'bolna_call_id',
          payload.call_id
        )
        .single();

    if (findError || !callData) {
      console.error(
        'Call not found for bolna_call_id:',
        payload.call_id
      );

      return false;
    }

    const { error: updateError } =
      await supabase
        .from('calls')
        .update({
          call_status: payload.status,
          call_outcome:
            payload.extracted_data.outcome,
          ptp_date:
            payload.extracted_data.ptp_date ||
            null,
          ptp_amount:
            payload.extracted_data
              .ptp_amount || null,
          transcript: payload.transcript,
          duration_seconds:
            payload.duration,
        })
        .eq('id', callData.id);

    if (updateError) {
      console.error(
        'Error updating call from webhook:',
        updateError
      );

      return false;
    }

    return true;
  } catch (error) {
    console.error(
      'Webhook handler error:',
      error
    );

    return false;
  }
}