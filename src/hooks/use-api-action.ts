import { useState } from 'react';
import { toast } from 'sonner';
import { useAssistant } from '@/hooks/use-assistant';
import { postApi } from '@/lib/supabase';

/** Sends one request at a time, reloads the data and says how it went. Null when it failed. */
export function useApiAction() {
  const { refresh } = useAssistant();
  const [busy, setBusy] = useState(false);

  const run = async (path: string, body: Record<string, unknown>, message?: string) => {
    if (busy) return null;
    setBusy(true);
    const result = await postApi(path, body);
    await refresh();
    setBusy(false);
    if (!result.success) {
      toast.error(result.error ?? 'That did not work. Please try again');
      return null;
    }
    if (result.unsure) toast.warning('Bolna did not confirm this call. Check whether the phone rang before trying again');
    else if (message) toast.success(message);
    return result;
  };
  return { busy, run };
}
