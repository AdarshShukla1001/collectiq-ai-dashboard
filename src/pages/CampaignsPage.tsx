import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Upload } from 'lucide-react';
import { EmptyRow, Section } from '@/components/assistant/Section';
import { LoadProblem } from '@/components/LoadProblem';
import { CampaignDialog } from '@/components/cases/CampaignDialog';
import { Button } from '@/components/ui/button';
import { StatusChip } from '@/components/ui/StatusChip';
import { useAssistant } from '@/hooks/use-assistant';
import { CAMPAIGN_TYPES } from '@/lib/cases';
import { fetchCampaigns } from '@/lib/supabase';
import { formatDate } from '@/lib/utils';
import type { Campaign } from '@/types';

/** Every campaign: payment reminders for loans, and questions put to groups of people. */
export function CampaignsPage() {
  const { data } = useAssistant();
  const [loans, setLoans] = useState<Campaign[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetchCampaigns().then((found) => { setLoans(found); setFailed(false); }, (error) => {
      console.error('Could not load campaigns:', error);
      setFailed(true);
    });
    // The shared data reloads whenever a call or campaign changes.
  }, [data]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-bold">Campaigns</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild><Link to="/upload"><Upload /> Loan reminders</Link></Button>
          <Button onClick={() => setAdding(true)}><Plus /> New campaign</Button>
        </div>
      </header>
      {failed && <LoadProblem />}
      <Section title="Loan reminders">
        {loans === null ? <EmptyRow>{failed ? 'Not loaded.' : 'Loading…'}</EmptyRow> : loans.length === 0 ? <EmptyRow>None yet. Upload loans to make the first one.</EmptyRow> : (
          <ul className="divide-y">
            {loans.map((campaign) => (
              <Row key={campaign.id} to={`/campaigns/${campaign.id}`} name={campaign.name} status={campaign.status}
                note={`${campaign.total_accounts} loans`} created={campaign.created_at} />
            ))}
          </ul>
        )}
      </Section>
      <Section title="Leads, feedback and other questions">
        {!data?.campaigns.length ? <EmptyRow>None yet. Ask several people the same questions with New campaign.</EmptyRow> : (
          <ul className="divide-y">
            {data.campaigns.map((campaign) => (
              <Row key={campaign.id} to={`/call-campaigns/${campaign.id}`} name={campaign.name} status={campaign.status}
                note={new Map(CAMPAIGN_TYPES).get(campaign.type) ?? ''} created={campaign.created_at} />
            ))}
          </ul>
        )}
      </Section>
      {adding && <CampaignDialog onClose={() => setAdding(false)} />}
    </div>
  );
}

function Row({ to, name, note, status, created }: { to: string; name: string; note: string; status: string; created: string }) {
  return (
    <li>
      <Link to={to} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3.5 text-sm hover:bg-accent/60 sm:px-5">
        <span className="min-w-0 flex-1 basis-48">
          <span className="block font-medium">{name}</span>
          <span className="block text-[13px] text-muted-foreground">{note}</span>
        </span>
        <StatusChip status={status} />
        <span className="w-24 text-right text-[13px] text-muted-foreground">{formatDate(created)}</span>
      </Link>
    </li>
  );
}
