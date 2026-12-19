import { useEffect, useState } from 'react';
import { loanStats, type CallRow } from '@/lib/loan-stats';
import { fetchAll, fetchCampaigns } from '@/lib/supabase';
import type { Campaign } from '@/types';

const EMPTY = loanStats([]);

/** Loan call totals and campaigns, read again every 30 seconds. Old numbers stay up while new ones load. */
export function useLoanStats() {
  const [state, setState] = useState({ stats: EMPTY, campaigns: [] as Campaign[], loading: true, failed: false });

  useEffect(() => {
    let open = true;
    const load = async () => {
      try {
        const [calls, campaigns] = await Promise.all([
          fetchAll<CallRow>('calls', 'campaign_id, call_status, call_outcome, ptp_amount, started_at'),
          fetchCampaigns(),
        ]);
        if (open) setState({ stats: loanStats(calls), campaigns, loading: false, failed: false });
      } catch (error) {
        console.error('Could not load the loan totals:', error);
        if (open) setState((old) => ({ ...old, loading: false, failed: true }));
      }
    };
    void load();
    const interval = setInterval(load, 30_000);
    return () => {
      open = false;
      clearInterval(interval);
    };
  }, []);

  return state;
}
