import { useState, type FormEvent } from 'react';
import { PhoneOutgoing, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect } from '@/components/assistant/NativeSelect';
import { useAssistant, type CallRequest } from '@/hooks/use-assistant';
import { startAssistantCall, updateItem } from '@/lib/assistant';
import { RELATIONSHIPS } from '@/lib/labels';
import { formatPhone } from '@/lib/utils';

const SOMEONE_NEW = 'new';

/** Asks who to call, the goal, and up to three questions. Also used to edit and approve a suggestion. */
export function CallDialog({ request, onClose }: { request: CallRequest; onClose: () => void }) {
  const { data, refresh } = useAssistant();
  const { item } = request;
  const contacts = data?.contacts ?? [];
  // Picked once per form, so pressing the button twice cannot ring someone twice.
  const [callId] = useState(() => crypto.randomUUID());
  const [contactId, setContactId] = useState(request.contactId ?? item?.contact_id ?? (contacts.length ? '' : SOMEONE_NEW));
  const [person, setPerson] = useState({ name: '', phone: '', company: '', relationship: 'other' });
  const [goal, setGoal] = useState(request.goal ?? item?.title ?? '');
  const [questions, setQuestions] = useState(['']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const contact = contacts.find((candidate) => candidate.id === contactId);

  const finish = async (result: { success: boolean; error?: string; [key: string]: unknown }, message: string) => {
    await refresh();
    setBusy(false);
    if (!result.success) {
      setError(result.error ?? 'That did not work. Please try again');
      return;
    }
    if (result.unsure) toast.warning('Bolna did not confirm this call. Check whether the phone rang before trying again');
    else toast.success(message);
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    const fields = {
      ...(contactId === SOMEONE_NEW ? person : { contact_id: contactId }),
      questions: questions.filter((question) => question.trim()),
    };
    const result = item
      ? await updateItem(item.id, 'approve', { ...fields, title: goal })
      : await startAssistantCall({ ...fields, id: callId, goal });
    await finish(result, `Calling ${contact?.name ?? person.name}`);
  };

  const handleSaveOnly = async () => {
    if (!item) return;
    setBusy(true);
    setError('');
    await finish(await updateItem(item.id, 'edit', { title: goal }), 'Saved');
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto bg-card sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{item ? 'Edit and approve' : 'New call'}</DialogTitle>
          <DialogDescription>
            The assistant says it is an AI, asks your questions, and brings back the answer.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="call-contact">Who to call</Label>
            <NativeSelect id="call-contact" required value={contactId} onChange={(event) => setContactId(event.target.value)}>
              <option value="" disabled>Choose a contact</option>
              {contacts.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}{option.company ? `, ${option.company}` : ''} ({formatPhone(option.phone)})
                </option>
              ))}
              <option value={SOMEONE_NEW}>Someone new</option>
            </NativeSelect>
          </div>

          {contactId === SOMEONE_NEW && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="call-name">Name</Label>
                <Input id="call-name" required maxLength={120} value={person.name}
                  onChange={(event) => setPerson({ ...person, name: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="call-phone">Mobile number</Label>
                <Input id="call-phone" type="tel" required placeholder="98765 43210" value={person.phone}
                  onChange={(event) => setPerson({ ...person, phone: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="call-company">Company (optional)</Label>
                <Input id="call-company" maxLength={120} value={person.company}
                  onChange={(event) => setPerson({ ...person, company: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="call-relationship">They are a</Label>
                <NativeSelect id="call-relationship" value={person.relationship}
                  onChange={(event) => setPerson({ ...person, relationship: event.target.value })}>
                  {RELATIONSHIPS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </NativeSelect>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="call-goal">Goal</Label>
            <Textarea id="call-goal" required rows={3} maxLength={600} value={goal}
              placeholder="Ask Rahul for the new delivery date"
              onChange={(event) => setGoal(event.target.value)} />
          </div>

          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Questions to ask (optional)</legend>
            {questions.map((question, index) => (
              <div key={index} className="flex gap-2">
                <Input aria-label={`Question ${index + 1}`} maxLength={200} value={question}
                  placeholder={index === 0 ? 'Which day will it arrive?' : ''}
                  onChange={(event) => setQuestions(questions.map((old, i) => (i === index ? event.target.value : old)))} />
                {questions.length > 1 && (
                  <Button type="button" variant="ghost" size="icon" aria-label={`Remove question ${index + 1}`}
                    onClick={() => setQuestions(questions.filter((_, i) => i !== index))}>
                    <X />
                  </Button>
                )}
              </div>
            ))}
            {questions.length < 3 && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setQuestions([...questions, ''])}>
                <Plus /> Add a question
              </Button>
            )}
          </fieldset>

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <p className="mr-auto text-[13px] text-muted-foreground">Calls go out from 9 AM to 9 PM.</p>
            {item && (
              <Button type="button" variant="outline" disabled={busy || !goal.trim()} onClick={handleSaveOnly}>
                Save only
              </Button>
            )}
            <Button type="submit" disabled={busy}>
              <PhoneOutgoing /> {busy ? 'Starting…' : item ? 'Approve and call' : 'Call now'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
