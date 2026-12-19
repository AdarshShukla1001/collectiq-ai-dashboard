import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, Pause, Play } from 'lucide-react';
import { LoadState } from '@/components/assistant/LoadState';
import { Section } from '@/components/assistant/Section';
import { Button } from '@/components/ui/button';
import { StatusChip } from '@/components/ui/StatusChip';
import { useApiAction } from '@/hooks/use-api-action';
import { useAssistant } from '@/hooks/use-assistant';
import { SCORE_LABELS } from '@/lib/cases';
import { callStatusLabel } from '@/lib/labels';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import type { AssistantCall } from '@/types/assistant';

/** One campaign: who is called, and what each person answered. */
export function PeopleCampaignPage() {
  const { id } = useParams<{ id: string }>();
  const { data } = useAssistant();
  const { busy, run } = useApiAction();
  const [members, setMembers] = useState<string[] | null>(null);
  const [calls, setCalls] = useState<AssistantCall[]>([]);

  useEffect(() => {
    void supabase.from('campaign_contacts').select('contact_id').eq('campaign_id', id)
      .then(({ data: rows }: { data: { contact_id: string }[] | null }) => setMembers((rows ?? []).map((row) => row.contact_id)));
  }, [id]);
  useEffect(() => {
    // Read here, as the shared data only holds recent calls.
    void supabase.from('assistant_calls').select('*').eq('campaign_id', id).order('created_at', { ascending: false })
      .then(({ data: rows }: { data: AssistantCall[] | null }) => { if (rows) setCalls(rows); });
  }, [id, data]);

  if (!data || !members) return <LoadState />;
  const campaign = data.campaigns.find((candidate) => candidate.id === id);
  if (!campaign) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <p className="font-medium">This campaign was not found</p>
        <Link to="/campaigns" className="text-sm text-info hover:underline">See all campaigns</Link>
      </div>
    );
  }

  const people = members.map((contactId) => {
    const contact = data.contacts.find((candidate) => candidate.id === contactId);
    // Calls are newest first, so this is the latest try.
    const call = calls.find((candidate) => candidate.contact_id === contactId);
    return { contactId, contact, call };
  });
  const answered = people.filter(({ call }) => call?.status === 'completed').length;
  // A lead campaign is judged by how many good leads it found.
  const scores = campaign.type !== 'lead' ? [] : Object.entries(SCORE_LABELS).flatMap(([score, label]) => {
    const count = data.matters.filter((matter) =>
      matter.type === 'lead' && matter.details.score === score && people.some(({ call }) => call?.matter_id === matter.id)).length;
    return count ? [`${count} ${label.toLowerCase()}`] : [];
  });
  const running = campaign.status === 'running';

  const act = async () => {
    const result = await run('/api/campaigns', { kind: 'people', id, action: running ? 'pause' : 'start' });
    if (!result) return;
    if (running) toast.success('Paused. Calls already placed will finish');
    else if (result.error) toast.warning(`Bolna refused a call: ${result.error}`);
    else toast.success(result.afterHours ? 'Started. Calls go out from 9 AM to 7 PM' : 'Started. You can close this page; the calls go on');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link to="/campaigns" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> All campaigns</Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <h1 className="flex flex-wrap items-center gap-3 text-[22px] font-bold">{campaign.name} <StatusChip status={campaign.status} /></h1>
          <p className="max-w-[60ch] text-sm text-muted-foreground">{campaign.goal}</p>
        </div>
        {campaign.status !== 'completed' && (
          <Button variant={running ? 'outline' : 'default'} disabled={busy} onClick={() => void act()}>
            {running ? <><Pause /> Pause</> : <><Play /> {campaign.status === 'draft' ? `Start calling ${members.length} people` : 'Continue'}</>}
          </Button>
        )}
      </header>
      {campaign.last_error && (
        <p role="alert" className="rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm">Paused because Bolna refused several calls: {campaign.last_error}</p>
      )}
      {campaign.questions.length > 0 && (
        <Section title="Questions">
          <ol className="list-decimal space-y-1 py-4 pl-9 pr-4 text-sm sm:pl-10">{campaign.questions.map((question) => <li key={question}>{question}</li>)}</ol>
        </Section>
      )}
      <Section title="Answers" aside={[`${answered} of ${members.length} people reached`, ...scores].join(', ')}>
        <ul className="divide-y">
          {people.map(({ contactId, contact, call }) => {
            const text = call?.answer ?? (call?.status === 'completed' ? call.summary : call?.error_message);
            return (
              <li key={contactId} className="grid gap-x-6 gap-y-1 px-4 py-3.5 text-sm sm:grid-cols-[11rem_1fr_auto] sm:px-5">
                <Link to={`/contacts/${contactId}`} className="font-medium underline-offset-4 hover:underline">{contact?.name ?? 'Removed contact'}</Link>
                <span className={cn(!text && 'text-muted-foreground')}>{text ?? '—'}</span>
                {call
                  ? <Link to={`/assistant-calls/${call.id}`} className="text-[13px] text-muted-foreground underline-offset-4 hover:underline">{callStatusLabel(call)}</Link>
                  : <span className="text-[13px] text-muted-foreground">{contact?.do_not_call ? 'Asked not to be called' : 'Not called yet'}</span>}
              </li>
            );
          })}
        </ul>
      </Section>
    </div>
  );
}
