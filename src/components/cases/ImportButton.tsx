import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useApiAction } from '@/hooks/use-api-action';
import { byRow, readCsv } from '@/lib/csv';

const PERSON = {
  name: ['name', 'customer_name', 'full_name', 'customer'],
  phone: ['phone', 'mobile', 'phone_number', 'mobile_number', 'contact_number'],
};
const FIELDS = {
  complaint: { ...PERSON, title: ['problem', 'complaint', 'issue', 'title', 'subject'], category: ['category', 'type'], priority: ['priority', 'severity', 'urgency'], wants: ['wants', 'request'] },
  lead: { ...PERSON, company: ['company', 'business'], need: ['need', 'requirement', 'purpose', 'product'], amount: ['amount', 'loan_amount', 'budget'] },
};
const EXAMPLE = {
  complaint: 'name, phone, problem, category, priority',
  lead: 'name, phone, company, need, amount',
};

/** Adds complaints or leads from a CSV file, and says which rows could not be used. */
export function ImportButton({ type }: { type: 'complaint' | 'lead' }) {
  const { busy, run } = useApiAction();
  const picker = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const noun = type === 'complaint' ? 'complaints' : 'leads';

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setProblems([]);
    try {
      const csv = await readCsv(file, FIELDS[type]);
      const rows = csv.rows.map((row) => ({
        ...row,
        category: String(row.category ?? '').toLowerCase().replace(/\s+/g, '_'),
        priority: String(row.priority ?? '').toLowerCase(),
      }));
      const result = await run('/api/cases', { action: 'import', type, rows });
      if (!result) return;
      const errors = byRow([...csv.errors, ...(result.errors as string[])]);
      const joined = Number(result.joined) > 0 ? `. ${result.joined} were already open` : '';
      toast.success(`Added ${result.added} ${noun}${joined}`);
      setProblems(errors);
      if (errors.length === 0) setOpen(false);
    } catch (error) {
      console.error('Could not read the file:', error);
      setProblems(['This file could not be read. Save it as CSV and try again']);
    }
  };

  return (
    <>
      <Button variant="outline" onClick={() => { setProblems([]); setOpen(true); }}><Upload /> Import CSV</Button>
      <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <DialogContent className="bg-card sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Import {noun}</DialogTitle>
            <DialogDescription>Up to 200 rows. Only the name and phone{type === 'complaint' ? ', and the problem,' : ''} are required.</DialogDescription>
          </DialogHeader>
          <p className="rounded-md bg-secondary px-3 py-2 font-mono text-[13px]">{EXAMPLE[type]}</p>
          {problems.length > 0 && (
            <div role="alert" className="text-sm">
              <p className="font-medium">These rows were not added</p>
              <ul className="mt-1 max-h-40 space-y-1 overflow-y-auto text-muted-foreground">
                {problems.map((problem) => <li key={problem}>{problem}</li>)}
              </ul>
            </div>
          )}
          <input ref={picker} type="file" accept=".csv,text/csv" className="hidden" aria-label={`CSV file of ${noun}`}
            onChange={(event) => { void handleFile(event.target.files?.[0]); event.target.value = ''; }} />
          <div className="flex justify-end"><Button disabled={busy} onClick={() => picker.current?.click()}>{busy ? 'Adding…' : 'Choose a file'}</Button></div>
        </DialogContent>
      </Dialog>
    </>
  );
}
