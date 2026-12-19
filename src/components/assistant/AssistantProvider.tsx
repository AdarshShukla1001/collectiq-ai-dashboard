import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { CallDialog } from '@/components/assistant/CallDialog';
import { AssistantContext, type CallRequest } from '@/hooks/use-assistant';
import { fetchAssistantData, watchAssistantData, type AssistantData } from '@/lib/assistant';

/** Says so when a call under way has just ended, whichever screen is open. */
function announce(before: AssistantData, after: AssistantData) {
  const previous = new Map(before.calls.map((call) => [call.id, call.status]));
  for (const call of after.calls) {
    const was = previous.get(call.id);
    if (!was || was === call.status || ['completed', 'no_answer', 'failed'].includes(was)) continue;
    const name = call.caller_name ?? 'Unknown caller';
    if (call.status === 'completed') {
      toast.success(`Call with ${name} finished`, { description: call.answer ?? call.summary ?? undefined, duration: 8000 });
    } else if (call.status === 'no_answer') {
      toast.warning(`${name} did not answer`);
    } else if (call.status === 'failed') {
      toast.error(`The call to ${name} failed`, { description: call.error_message ?? undefined });
    }
  }
}

/** Loads the assistant's data once for every screen and keeps it up to date. */
export function AssistantProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AssistantData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [request, setRequest] = useState<CallRequest | null>(null);
  const latest = useRef<AssistantData | null>(null);
  const loads = useRef(0);

  const refresh = useCallback(async () => {
    const load = ++loads.current;
    try {
      const next = await fetchAssistantData();
      // A slower, older load must not replace a newer one.
      if (load !== loads.current) return;
      if (latest.current) announce(latest.current, next);
      latest.current = next;
      setData(next);
      setError(null);
    } catch (failure) {
      console.error('Could not load the assistant data:', failure);
      if (load === loads.current) setError(failure instanceof Error ? failure.message : 'Unknown error');
    }
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 150);
    };
    soon();
    const stop = watchAssistantData(soon);
    // Catches anything missed while the laptop slept or the connection dropped.
    const interval = setInterval(refresh, 60_000);
    window.addEventListener('focus', soon);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener('focus', soon);
      stop();
    };
  }, [refresh]);

  const state = useMemo(
    () => ({ data, error, refresh, openCall: (next: CallRequest = {}) => setRequest(next) }),
    [data, error, refresh]
  );

  return (
    <AssistantContext.Provider value={state}>
      {children}
      {request && <CallDialog request={request} onClose={() => setRequest(null)} />}
    </AssistantContext.Provider>
  );
}
