import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyRow, Section } from '@/components/assistant/Section';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useItemAction } from '@/hooks/use-item-action';
import { cn } from '@/lib/utils';
import type { Item } from '@/types/assistant';

/** Replies written from each call. Nothing is sent from here: the founder copies the text. */
export function Drafts({ items }: { items: Item[] }) {
  const ready = items.filter((item) => item.status !== 'done').length;
  return (
    <Section title="Drafts" aside={ready > 0 && `${ready} ready to send`}>
      {items.length === 0 && <EmptyRow>No drafts yet. When a call needs a reply, one is written for you here.</EmptyRow>}
      <ul className="divide-y">
        {items.map((item) => <Draft key={item.id} item={item} />)}
      </ul>
    </Section>
  );
}

function Draft({ item }: { item: Item }) {
  const { busy, run } = useItemAction(item);
  // Null while not editing, so an update from elsewhere still shows.
  const [text, setText] = useState<string | null>(null);
  const sent = item.status === 'done';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text ?? item.body ?? '');
      toast.success('Copied. Paste it into WhatsApp or email');
    } catch {
      toast.error('Could not copy. Select the text and copy it yourself');
    }
  };
  const save = async () => {
    if (text !== null && (await run('edit', { body: text }))) setText(null);
  };

  return (
    <li className="space-y-3 px-4 py-4 sm:px-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className={cn('text-sm font-medium', sent && 'text-muted-foreground')}>{item.title}</h3>
        {sent && <span className="flex items-center gap-1 text-[13px] text-muted-foreground"><Check className="size-3.5" /> Sent</span>}
      </div>
      {text === null ? (
        <p className={cn('max-w-[65ch] whitespace-pre-wrap text-sm leading-relaxed', sent && 'text-muted-foreground')}>{item.body}</p>
      ) : (
        <Textarea aria-label={item.title} autoFocus rows={4} maxLength={4000} value={text} onChange={(event) => setText(event.target.value)} />
      )}
      {!sent && (
        <div className="flex flex-wrap gap-2">
          {text === null ? (
            <>
              <Button size="sm" variant="outline" onClick={copy}><Copy /> Copy</Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void run('done', {}, 'Marked as sent')}><Check /> Mark sent</Button>
              <Button size="sm" variant="ghost" onClick={() => setText(item.body ?? '')}>Edit</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run('dismiss')}>Dismiss</Button>
            </>
          ) : (
            <>
              <Button size="sm" disabled={busy || !text.trim()} onClick={save}>Save</Button>
              <Button size="sm" variant="ghost" onClick={() => setText(null)}>Cancel</Button>
            </>
          )}
        </div>
      )}
    </li>
  );
}
