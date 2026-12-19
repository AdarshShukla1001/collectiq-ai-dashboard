import { useState } from 'react';
import { Plus } from 'lucide-react';
import { LoadState } from '@/components/assistant/LoadState';
import { EmptyRow } from '@/components/assistant/Section';
import { CaseDialog } from '@/components/cases/CaseDialog';
import { ComplaintList } from '@/components/cases/ComplaintList';
import { FilterButtons } from '@/components/cases/FilterButtons';
import { ImportButton } from '@/components/cases/ImportButton';
import { Button } from '@/components/ui/button';
import { useAssistant } from '@/hooks/use-assistant';
import { useNow } from '@/hooks/use-now';
import { isLate, isOpen, sortComplaints, STAGE_LABELS } from '@/lib/cases';
import { STAGES } from '../../api/_lib/case-rules';

export function ComplaintsPage() {
  const { data } = useAssistant();
  const now = useNow(60);
  const [filter, setFilter] = useState('active');
  const [adding, setAdding] = useState(false);

  const all = data?.matters.filter((matter) => matter.type === 'complaint') ?? [];
  const matches = (value: string) => all.filter((complaint) =>
    value === 'active' ? isOpen(complaint) : value === 'late' ? isLate(complaint, now) : complaint.stage === value);
  const options = [['active', 'All open'], ['late', 'Late'], ...STAGES.complaint.map((stage) => [stage, STAGE_LABELS[stage]])]
    .map(([value, label]) => ({ value, label, count: matches(value).length }));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-bold">Complaints</h1>
        <div className="flex gap-2">
          <ImportButton type="complaint" />
          <Button onClick={() => setAdding(true)}><Plus /> Add complaint</Button>
        </div>
      </header>
      {!data ? <LoadState /> : (
        <>
          <FilterButtons label="Filter complaints" options={options} value={filter} onChange={setFilter} />
          <div className="rounded-lg border bg-card">
            {matches(filter).length === 0
              ? <EmptyRow>{all.length === 0 ? 'No complaints yet. They appear when a customer calls with a problem or disputes a loan.' : 'None here.'}</EmptyRow>
              : <ComplaintList complaints={sortComplaints(matches(filter))} />}
          </div>
        </>
      )}
      {adding && <CaseDialog type="complaint" onClose={() => setAdding(false)} />}
    </div>
  );
}
