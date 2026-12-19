import { useState } from 'react';
import { toast } from 'sonner';
import { useAssistant } from '@/hooks/use-assistant';
import { updateItem, type ItemAction } from '@/lib/assistant';
import type { Item } from '@/types/assistant';

const CONFIRMATIONS: Partial<Record<ItemAction, string>> = {
  keep: 'Moved to your tasks',
  edit: 'Saved',
  dismiss: 'Dismissed',
  broken: 'Marked as not kept',
  reopen: 'Put back',
};

/** Runs one action at a time on an item, reports the outcome, and offers to undo. */
export function useItemAction(item: Item) {
  const { refresh } = useAssistant();
  const [busy, setBusy] = useState(false);

  const run = async (action: ItemAction, fields: Record<string, unknown> = {}, message?: string) => {
    if (busy) return false;
    setBusy(true);
    const result = await updateItem(item.id, action, fields);
    await refresh();
    setBusy(false);

    if (!result.success) {
      toast.error(result.error ?? 'That did not work. Please try again');
    } else if (result.unsure) {
      toast.warning('Bolna did not confirm this call. Check whether the phone rang before trying again');
    } else if (action !== 'approve') {
      toast.success(message ?? CONFIRMATIONS[action] ?? 'Done', {
        action: ['done', 'dismiss', 'keep', 'broken'].includes(action)
          ? { label: 'Undo', onClick: () => void updateItem(item.id, 'reopen').then(refresh) }
          : undefined,
      });
    }
    return result.success;
  };

  return { busy, run };
}
