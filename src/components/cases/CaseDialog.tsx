import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { NativeSelect } from '@/components/assistant/NativeSelect';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useApiAction } from '@/hooks/use-api-action';
import { useAssistant } from '@/hooks/use-assistant';
import { CATEGORY_LABELS, PRIORITY_LABELS } from '@/lib/cases';
import { formatPhone } from '@/lib/utils';

const SOMEONE_NEW = 'new';

/** Adds a complaint or a lead that did not come in by phone. */
export function CaseDialog({ type, onClose }: { type: 'complaint' | 'lead'; onClose: () => void }) {
  const { data } = useAssistant();
  const { busy, run } = useApiAction();
  const navigate = useNavigate();
  const contacts = data?.contacts ?? [];
  const [contactId, setContactId] = useState(contacts.length && type === 'complaint' ? '' : SOMEONE_NEW);
  const [form, setForm] = useState({ name: '', phone: '', company: '', title: '', category: 'payment', priority: 'normal', wants: '', need: '', amount: '' });
  const set = (field: keyof typeof form) => (event: { target: { value: string } }) => setForm({ ...form, [field]: event.target.value });
  const complaint = type === 'complaint';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const { name, phone, company, title, category, priority, wants, need, amount } = form;
    const result = await run('/api/cases', {
      action: 'create', type,
      ...(contactId === SOMEONE_NEW ? { name, phone, company } : { contact_id: contactId }),
      ...(complaint ? { title, category, priority, wants } : { need, amount }),
    });
    if (!result) return;
    toast.success(result.joined ? 'They are already an open lead' : complaint ? 'Complaint added' : 'Lead added');
    onClose();
    navigate(`/cases/${result.id}`);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto bg-card sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{complaint ? 'Add a complaint' : 'Add a lead'}</DialogTitle>
          <DialogDescription>{complaint ? 'For problems that did not come in by phone.' : 'Someone who may want a loan.'}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="case-contact">{complaint ? 'Customer' : 'Person'}</Label>
            <NativeSelect id="case-contact" required value={contactId} onChange={(event) => setContactId(event.target.value)}>
              <option value="" disabled>Choose a contact</option>
              <option value={SOMEONE_NEW}>Someone new</option>
              {contacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.name} ({formatPhone(contact.phone)})</option>)}
            </NativeSelect>
          </div>
          {contactId === SOMEONE_NEW && (
            <>
              <div className="space-y-2">
                <Label htmlFor="case-name">Name</Label>
                <Input id="case-name" required maxLength={120} value={form.name} onChange={set('name')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="case-phone">Mobile number</Label>
                <Input id="case-phone" type="tel" required placeholder="98765 43210" value={form.phone} onChange={set('phone')} />
              </div>
            </>
          )}
          {complaint ? (
            <>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="case-title">What is the problem?</Label>
                <Input id="case-title" required maxLength={200} placeholder="Charged twice for the November EMI" value={form.title} onChange={set('title')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="case-category">About</Label>
                <NativeSelect id="case-category" value={form.category} onChange={set('category')}>
                  {Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </NativeSelect>
              </div>
              <div className="space-y-2">
                <Label htmlFor="case-priority">How urgent</Label>
                <NativeSelect id="case-priority" value={form.priority} onChange={set('priority')}>
                  {Object.entries(PRIORITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </NativeSelect>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="case-wants">What do they want? (optional)</Label>
                <Textarea id="case-wants" rows={2} maxLength={600} value={form.wants} onChange={set('wants')} />
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="case-need">What do they need? (optional)</Label>
                <Input id="case-need" maxLength={600} placeholder="A loan for a delivery van" value={form.need} onChange={set('need')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="case-amount">Amount (optional)</Label>
                <Input id="case-amount" maxLength={120} placeholder="₹3 lakh" value={form.amount} onChange={set('amount')} />
              </div>
            </>
          )}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Adding…' : 'Add'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
