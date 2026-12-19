import { useState, type FormEvent } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAssistant } from '@/hooks/use-assistant';
import { useItemAction } from '@/hooks/use-item-action';
import { dayKey } from '@/lib/dates';
import type { Item } from '@/types/assistant';

/** Less common actions for a payment, meeting or task. */
export function ItemMenu({ item, callGoal }: { item: Item; callGoal?: string }) {
  const { openCall } = useAssistant();
  const { run } = useItemAction(item);
  const [editing, setEditing] = useState(false);
  const active = item.status === 'open' || item.status === 'approved';

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${item.title}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {active && callGoal && (
            <DropdownMenuItem onSelect={() => openCall({ contactId: item.contact_id, goal: callGoal })}>
              Ask the assistant to call
            </DropdownMenuItem>
          )}
          {active && <DropdownMenuItem onSelect={() => setEditing(true)}>Edit</DropdownMenuItem>}
          {item.kind === 'task' && item.status === 'approved' && (
            <DropdownMenuItem onSelect={() => void run('reopen', {}, 'Moved back to Needs you')}>Move back to Needs you</DropdownMenuItem>
          )}
          {item.status === 'done' && <DropdownMenuItem onSelect={() => void run('reopen')}>Mark as not done</DropdownMenuItem>}
          {active && <DropdownMenuItem onSelect={() => void run('dismiss')}>Dismiss</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
      {editing && <EditDialog item={item} onClose={() => setEditing(false)} />}
    </>
  );
}

const timeIn = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(date));

function EditDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const { busy, run } = useItemAction(item);
  const [title, setTitle] = useState(item.title);
  const [amount, setAmount] = useState(item.amount ? String(item.amount) : '');
  const [day, setDay] = useState(item.due_at ? dayKey(item.due_at) : '');
  // Midnight stands for "no time given".
  const [time, setTime] = useState(item.due_at && timeIn(item.due_at) !== '00:00' ? timeIn(item.due_at) : '');
  const isMeeting = item.kind === 'meeting';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const clock = isMeeting ? time || '00:00' : '23:59';
    const saved = await run('edit', {
      title,
      due_at: day ? `${day}T${clock}:00+05:30` : null,
      ...(item.kind === 'payment' ? { amount: amount ? Number(amount) : null } : {}),
    });
    if (saved) onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="bg-card sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit {item.kind}</DialogTitle>
          <DialogDescription>Correct anything the assistant misheard.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-title">Title</Label>
            <Input id="edit-title" required maxLength={600} value={title} onChange={(event) => setTitle(event.target.value)} />
          </div>
          {item.kind === 'payment' && (
            <div className="space-y-2">
              <Label htmlFor="edit-amount">Amount in rupees</Label>
              <Input id="edit-amount" type="number" min="1" step="any" inputMode="decimal" value={amount}
                onChange={(event) => setAmount(event.target.value)} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="edit-day">{isMeeting ? 'Day' : 'Due date'}</Label>
              <Input id="edit-day" type="date" value={day} onChange={(event) => setDay(event.target.value)} />
            </div>
            {isMeeting && (
              <div className="space-y-2">
                <Label htmlFor="edit-time">Time in India</Label>
                <Input id="edit-time" type="time" value={time} onChange={(event) => setTime(event.target.value)} />
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>Save</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
