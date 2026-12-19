import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PhoneOutgoing, Plus } from 'lucide-react';
import { LoadState } from '@/components/assistant/LoadState';
import { CampaignDialog } from '@/components/cases/CampaignDialog';
import { CaseDialog } from '@/components/cases/CaseDialog';
import { ImportButton } from '@/components/cases/ImportButton';
import { ScoreBadge } from '@/components/cases/ScoreBadge';
import { Button } from '@/components/ui/button';
import { useAssistant } from '@/hooks/use-assistant';
import { STAGE_LABELS } from '@/lib/cases';
import { STAGES } from '../../api/_lib/case-rules';
import type { Matter } from '@/types/assistant';

const HEAT = ['hot', 'warm', 'cold'];
const heat = (lead: Matter) => (HEAT.indexOf(lead.details.score ?? '') + HEAT.length + 1) % (HEAT.length + 1);

export function LeadsPage() {
  const { data } = useAssistant();
  const [dialog, setDialog] = useState<'lead' | 'campaign' | null>(null);
  const leads = data?.matters.filter((matter) => matter.type === 'lead') ?? [];
  const callable = leads.filter((lead) => {
    const contact = data?.contacts.find((candidate) => candidate.id === lead.contact_id);
    return lead.stage === 'new' && contact && !contact.do_not_call;
  });

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-bold">Leads</h1>
        <div className="flex flex-wrap gap-2">
          <ImportButton type="lead" />
          <Button variant="outline" onClick={() => setDialog('lead')}><Plus /> Add lead</Button>
          <Button disabled={callable.length === 0} onClick={() => setDialog('campaign')}><PhoneOutgoing /> Call {callable.length || ''} new leads</Button>
        </div>
      </header>
      {!data ? <LoadState /> : leads.length === 0 ? (
        <p className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          No leads yet. Import a list, add one, or let the assistant find them when people call.
        </p>
      ) : (
        <div className="flex snap-x gap-4 overflow-x-auto pb-3">
          {STAGES.lead.map((stage) => {
            const own = leads.filter((lead) => lead.stage === stage).sort((a, b) => heat(a) - heat(b) || b.created_at.localeCompare(a.created_at));
            return (
              <section key={stage} aria-label={STAGE_LABELS[stage]} className="w-[260px] shrink-0 snap-start rounded-lg bg-card p-2 xl:w-auto xl:min-w-0 xl:flex-1">
                <h2 className="flex justify-between px-2 pb-3 pt-1 text-sm font-semibold">
                  {STAGE_LABELS[stage]} <span className="font-normal tabular-nums text-muted-foreground">{own.length}</span>
                </h2>
                <ul className="space-y-2">
                  {own.map((lead) => <LeadCard key={lead.id} lead={lead} name={data.contacts.find(({ id }) => id === lead.contact_id)?.name ?? 'Unknown caller'} />)}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      {dialog === 'lead' && <CaseDialog type="lead" onClose={() => setDialog(null)} />}
      {dialog === 'campaign' && <CampaignDialog type="lead" people={callable.map((lead) => lead.contact_id!)} onClose={() => setDialog(null)} />}
    </div>
  );
}

function LeadCard({ lead, name }: { lead: Matter; name: string }) {
  const { need, amount, score } = lead.details;
  return (
    <li>
      <Link to={`/cases/${lead.id}`} className="block space-y-1.5 rounded-md border bg-background p-3 hover:border-foreground/25">
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0 text-sm font-medium">{name}</span>
          {score && <ScoreBadge score={score} />}
        </span>
        {need && <span className="line-clamp-2 block text-[13px] text-muted-foreground">{need}</span>}
        {amount && <span className="block text-[13px]">{amount}</span>}
      </Link>
    </li>
  );
}
