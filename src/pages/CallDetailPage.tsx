import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Phone,
  User,
  PhoneCall,
} from 'lucide-react';

import { fetchCall, supabase, triggerCall as startCall } from '@/lib/supabase';

import { Section } from '@/components/assistant/Section';
import { Transcript } from '@/components/assistant/Transcript';
import { StatusChip } from '@/components/ui/StatusChip';

import {
  formatRupees,
  formatPhone,
  formatDate,
  formatDuration,
  outcomeLabel,
} from '@/lib/utils';

import { toast } from 'sonner';
import type { CallWithBorrower } from '@/types';

export function CallDetailPage() {
  const { id } = useParams<{
    id: string;
  }>();

  const navigate = useNavigate();

  const [call, setCall] =
    useState<CallWithBorrower | null>(
      null
    );

  const [loading, setLoading] =
    useState(true);

  const [triggering, setTriggering] =
    useState(false);

  useEffect(() => {
    if (!id) return;
    const load = async () => {
      setCall(await fetchCall(id));
      setLoading(false);
    };
    void load();
    // The status and result appear here as the call goes on.
    const channel = supabase.channel(`call-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'calls', filter: `id=eq.${id}` }, () => void load())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [id]);

  // Trigger AI Call
  const triggerCall = async () => {
    if (!call) return;
  
    try {
      setTriggering(true);
  
      const result = await startCall(call.id);
  
      if (result.success && result.unsure) toast.warning('Bolna did not confirm this call. Check whether the phone rang before trying again');
      else if (result.success) toast.success('Calling now');
      else toast.error(result.error || 'The call could not be placed');
    } catch (error) {
      console.error(error);
  
      toast.error('The call could not be placed');
    } finally {
      setTriggering(false);
    }
  };
  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="skeleton-shimmer h-8 w-64 rounded" />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <div className="space-y-4 lg:col-span-3">
            <div className="skeleton-shimmer h-40 rounded-lg" />

            <div className="skeleton-shimmer h-32 rounded-lg" />
          </div>

          <div className="lg:col-span-2">
            <div className="skeleton-shimmer h-80 rounded-lg" />
          </div>
        </div>
      </div>
    );
  }

  if (!call) {
    return (
      <div className="flex flex-col items-center justify-center h-full">
        <Phone
          className="w-10 h-10 mb-3"
          style={{ color: '#7A8090' }}
        />

        <p
          className="text-[14px] font-medium"
          style={{ color: '#8A8F9E' }}
        >
          Call not found
        </p>

        <button
          className="mt-4 flex items-center gap-2 text-[12px] font-medium"
          style={{ color: '#4D9EFF' }}
          onClick={() =>
            navigate('/campaigns')
          }
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to campaigns
        </button>
      </div>
    );
  }

  return (
    <div
      className="max-w-5xl mx-auto space-y-6"
      style={{ color: '#E8EAF0' }}
    >
      <button
        className="flex items-center gap-2 text-[12px] font-medium transition-colors hover:opacity-80"
        style={{
          color: '#4D9EFF',
          fontFamily:
            "'DM Sans', sans-serif",
        }}
        onClick={() =>
          navigate(
            call.campaign_id ? `/campaigns/${call.campaign_id}` : '/campaigns'
          )
        }
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to campaign
      </button>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Left Column */}
        <div className="space-y-4 lg:col-span-3">
          {/* Borrower Info Card */}
          <div
            className="rounded-lg p-5"
            style={{
              backgroundColor:
                '#111318',

              border:
                '1px solid #242830',
            }}
          >
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center"
                  style={{
                    backgroundColor:
                      '#1A1E26',
                  }}
                >
                  <User
                    className="w-5 h-5"
                    style={{
                      color: '#4D9EFF',
                    }}
                  />
                </div>

                <div>
                  <h2
                    className="text-[16px] font-bold"
                    style={{
                      color: '#E8EAF0',
                      fontFamily:
                        "'DM Sans', sans-serif",
                    }}
                  >
                    {call.borrower?.name ||
                      'Unknown'}
                  </h2>

                  <p
                    className="text-[12px]"
                    style={{
                      color: '#7A8090',
                      fontFamily:
                        "'IBM Plex Mono', monospace",
                    }}
                  >
                    {formatPhone(
                      call.borrower?.phone ||
                        ''
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={triggerCall}
                  disabled={triggering || call.status === 'calling'}
                  className="flex items-center gap-2 px-3 py-2 rounded-md text-[12px] font-semibold transition-all hover:opacity-90 disabled:opacity-50"
                  style={{
                    backgroundColor:
                      '#4D9EFF',
                    color: '#fff',
                  }}
                >
                  <PhoneCall className="w-3.5 h-3.5" />

                  {triggering
                    ? 'Calling...'
                    : 'Trigger AI Call'}
                </button>

                <StatusChip
                  status={call.status}
                  size="md"
                  pulse={
                    call.status ===
                    'calling'
                  }
                />
              </div>
            </div>

            <div
              className="grid grid-cols-3 gap-4 pt-4"
              style={{
                borderTop:
                  '1px solid #242830',
              }}
            >
              <div>
                <p
                  className="text-[10px] uppercase tracking-wider mb-1"
                  style={{
                    color: '#7A8090',
                  }}
                >
                  Loan Account
                </p>

                <p
                  className="text-[13px] font-medium"
                  style={{
                    color: '#E8EAF0',
                    fontFamily:
                      "'IBM Plex Mono', monospace",
                  }}
                >
                  {call.borrower
                    ?.loan_account || '—'}
                </p>
              </div>

              <div>
                <p
                  className="text-[10px] uppercase tracking-wider mb-1"
                  style={{
                    color: '#7A8090',
                  }}
                >
                  Overdue Amount
                </p>

                <p
                  className="text-[13px] font-semibold"
                  style={{
                    color: '#00E5A0',
                    fontFamily:
                      "'IBM Plex Mono', monospace",
                  }}
                >
                  {formatRupees(
                    call.borrower
                      ?.overdue_amount || 0
                  )}
                </p>
              </div>

              <div>
                <p
                  className="text-[10px] uppercase tracking-wider mb-1"
                  style={{
                    color: '#7A8090',
                  }}
                >
                  Due Date
                </p>

                <p
                  className="text-[13px] font-medium"
                  style={{
                    color: '#E8EAF0',
                    fontFamily:
                      "'IBM Plex Mono', monospace",
                  }}
                >
                  {call.borrower?.due_date
                    ? formatDate(
                        call.borrower
                          .due_date
                      )
                    : '—'}
                </p>
              </div>
            </div>
          </div>

        </div>

        <div className="space-y-4 lg:col-span-2">
          <Section title="Result">
            <div className="space-y-3 px-5 py-4 text-sm">
              <p className="font-medium">{call.outcome ? outcomeLabel(call.outcome) : 'No result yet'}</p>
              {(call.ptp_amount || call.ptp_date) && (
                <p>
                  Promised {call.ptp_amount ? formatRupees(call.ptp_amount) : 'a payment'}
                  {call.ptp_date && ` by ${formatDate(call.ptp_date)}`}
                </p>
              )}
              {call.summary && <p className="leading-relaxed text-muted-foreground">{call.summary}</p>}
              {call.duration_seconds ? <p className="text-muted-foreground">{formatDuration(call.duration_seconds)} on the phone</p> : null}
            </div>
          </Section>
        </div>
      </div>

      <Section title="Transcript">
        <div className="px-5 py-5">
          <Transcript text={call.transcript} name={call.borrower?.name || 'Borrower'} />
        </div>
      </Section>
    </div>
  );
}
