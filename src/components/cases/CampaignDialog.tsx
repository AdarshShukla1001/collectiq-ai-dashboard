import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { NativeSelect } from '@/components/assistant/NativeSelect';
import { QuestionsField } from '@/components/assistant/QuestionsField';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useApiAction } from '@/hooks/use-api-action';
import { useAssistant } from '@/hooks/use-assistant';
import { CAMPAIGN_TYPES } from '@/lib/cases';
import { relationshipLabel } from '@/lib/labels';
import type { CallCampaign } from '@/types/assistant';

const START: Record<CallCampaign['type'], { goal: string; questions: string[] }> = {
  lead: {
    goal: 'Find out whether they need a loan, and how soon',
    questions: ['What do you need the loan for?', 'How much do you need?', 'When do you need it?'],
  },
  feedback: {
    goal: 'Ask how happy they are with our service',
    questions: ['How was your experience, from 1 to 5?', 'What should we do better?'],
  },
  general: { goal: '', questions: [''] },
};

/** Sets up a campaign that puts the same questions to several people. It does not start it. */
export function CampaignDialog({ type: first = 'lead', people = [], onClose }: { type?: CallCampaign['type']; people?: string[]; onClose: () => void }) {
  const { data } = useAssistant();
  const { busy, run } = useApiAction();
  const navigate = useNavigate();
  const contacts = (data?.contacts ?? []).filter((contact) => !contact.do_not_call);
  const [type, setType] = useState(first);
  const [name, setName] = useState('');
  const [goal, setGoal] = useState(START[first].goal);
  const [questions, setQuestions] = useState(START[first].questions);
  const [chosen, setChosen] = useState(() => new Set(people));
  const [search, setSearch] = useState('');

  const words = search.trim().toLowerCase();
  const shown = contacts.filter((contact) =>
    [contact.name, contact.company, relationshipLabel(contact.relationship)].some((text) => (text ?? '').toLowerCase().includes(words))
  );
  const allShown = shown.length > 0 && shown.every((contact) => chosen.has(contact.id));
  const toggle = (ids: string[], on: boolean) => {
    const next = new Set(chosen);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    setChosen(next);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const result = await run('/api/campaigns', {
      action: 'create', type, name, goal, questions: questions.filter((question) => question.trim()), contact_ids: [...chosen],
    });
    if (!result) return;
    onClose();
    navigate(`/call-campaigns/${result.id}`);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto bg-card sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New campaign</DialogTitle>
          <DialogDescription>The assistant calls each person and asks the same questions. Nobody is called until you start it.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="campaign-name">Name</Label>
              <Input id="campaign-name" required maxLength={120} placeholder="December leads" value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="campaign-type">Kind</Label>
              <NativeSelect id="campaign-type" value={type} onChange={(event) => {
                const next = event.target.value as CallCampaign['type'];
                setType(next);
                // Text someone has changed is theirs to keep.
                if (goal === START[type].goal) setGoal(START[next].goal);
                if (questions.join() === START[type].questions.join()) setQuestions(START[next].questions);
              }}>
                {CAMPAIGN_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </NativeSelect>
            </div>
          </div>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Who to call ({chosen.size} chosen)</legend>
            <Input aria-label="Search people" placeholder="Search by name, company, or kind such as lead" value={search} onChange={(event) => setSearch(event.target.value)} />
            <div className="max-h-44 overflow-y-auto rounded-md border">
              {shown.length > 0 && (
                <label className="flex cursor-pointer items-center gap-3 border-b bg-secondary/50 px-3 py-2 text-sm">
                  <Checkbox checked={allShown} onCheckedChange={(on) => toggle(shown.map(({ id }) => id), on === true)} /> Everyone listed
                </label>
              )}
              {shown.map((contact) => (
                <label key={contact.id} className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-accent/60">
                  <Checkbox checked={chosen.has(contact.id)} onCheckedChange={(on) => toggle([contact.id], on === true)} />
                  <span className="min-w-0 flex-1 truncate">{contact.name}</span>
                  <span className="text-[13px] text-muted-foreground">{relationshipLabel(contact.relationship)}</span>
                </label>
              ))}
              {shown.length === 0 && <p className="px-3 py-4 text-sm text-muted-foreground">Nobody matches.</p>}
            </div>
          </fieldset>
          <div className="space-y-2">
            <Label htmlFor="campaign-goal">Goal</Label>
            <Textarea id="campaign-goal" required rows={2} maxLength={600} value={goal} onChange={(event) => setGoal(event.target.value)} />
          </div>
          <QuestionsField questions={questions} onChange={setQuestions} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy || chosen.size === 0}>{busy ? 'Saving…' : 'Create campaign'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
