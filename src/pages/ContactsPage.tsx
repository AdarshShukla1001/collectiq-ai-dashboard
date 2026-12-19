import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, PhoneOutgoing, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { LoadState } from '@/components/assistant/LoadState';
import { NativeSelect } from '@/components/assistant/NativeSelect';
import { EmptyRow, Section } from '@/components/assistant/Section';
import { ContactHistory } from '@/components/cases/ContactHistory';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useAssistant } from '@/hooks/use-assistant';
import { useNow } from '@/hooks/use-now';
import { saveContact, setDoNotCall } from '@/lib/assistant';
import { dayKey } from '@/lib/dates';
import { RELATIONSHIPS, relationshipLabel } from '@/lib/labels';
import { cn, formatPhone } from '@/lib/utils';
import type { Contact } from '@/types/assistant';

const NEW = 'new';

export function ContactsPage() {
  const { id } = useParams<{ id: string }>();
  const { data } = useAssistant();
  const [search, setSearch] = useState('');
  if (!data) return <LoadState />;

  const words = search.trim().toLowerCase();
  const contacts = data.contacts.filter((contact) =>
    [contact.name, contact.company, contact.phone].some((text) => (text ?? '').toLowerCase().includes(words))
  );
  const selected = data.contacts.find((contact) => contact.id === id);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-bold">Contacts</h1>
        <Button variant="outline" asChild><Link to={`/contacts/${NEW}`}><Plus /> Add contact</Link></Button>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className={cn('rounded-lg border bg-card', id && 'hidden lg:block')}>
          <div className="relative border-b p-3">
            <Search className="absolute left-6 top-[1.375rem] size-4 text-muted-foreground" aria-hidden />
            <Input aria-label="Search contacts" placeholder="Search contacts" className="pl-9" value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
          {contacts.length === 0 && (
            <EmptyRow>{data.contacts.length === 0 ? 'No contacts yet. People are added when they call, or when you call them.' : 'No contacts match.'}</EmptyRow>
          )}
          <ul className="divide-y">
            {contacts.map((contact) => (
              <li key={contact.id}>
                <Link to={`/contacts/${contact.id}`} aria-current={contact.id === id ? 'page' : undefined}
                  className={cn('flex items-center justify-between gap-3 px-4 py-3 hover:bg-accent/60', contact.id === id && 'bg-accent')}>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{contact.name}</span>
                    <span className="block truncate text-[13px] text-muted-foreground">{contact.company ?? formatPhone(contact.phone)}</span>
                  </span>
                  <span className="shrink-0 text-[13px] text-muted-foreground">{relationshipLabel(contact.relationship)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {id === NEW || selected ? (
          <ContactDetail key={id} contact={selected} />
        ) : (
          <p className="hidden rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground lg:block">
            Choose a contact to see their details and past calls.
          </p>
        )}
      </div>
    </div>
  );
}

function ContactDetail({ contact }: { contact?: Contact }) {
  const { refresh, openCall } = useAssistant();
  const navigate = useNavigate();
  const today = dayKey(useNow(60));
  const [form, setForm] = useState({
    name: contact?.name ?? '', phone: contact?.phone ?? '', company: contact?.company ?? '',
    relationship: contact?.relationship ?? 'other', notes: contact?.notes ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (field: keyof typeof form) => (event: { target: { value: string } }) => setForm({ ...form, [field]: event.target.value });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const result = await saveContact(contact?.id ?? null, form);
    await refresh();
    setBusy(false);
    setError(result.error ?? '');
    if (!result.id) return;
    toast.success('Contact saved');
    if (!contact) navigate(`/contacts/${result.id}`);
  };

  return (
    <div className="flex flex-col gap-6">
      <Link to="/contacts" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground lg:hidden">
        <ArrowLeft className="size-4" /> All contacts
      </Link>
      <Section title={contact ? contact.name : 'New contact'}
        aside={contact && <Button size="sm" disabled={contact.do_not_call} onClick={() => openCall({ contactId: contact.id })}><PhoneOutgoing /> Call</Button>}>
        <form onSubmit={handleSubmit} className="grid gap-4 px-4 py-5 sm:grid-cols-2 sm:px-5">
          <div className="space-y-2">
            <Label htmlFor="contact-name">Name</Label>
            <Input id="contact-name" required maxLength={120} value={form.name} onChange={set('name')} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="contact-phone">Mobile number</Label>
            <Input id="contact-phone" type="tel" required className="font-mono" value={form.phone} onChange={set('phone')} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="contact-company">Company</Label>
            <Input id="contact-company" maxLength={120} value={form.company} onChange={set('company')} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="contact-relationship">Relationship</Label>
            <NativeSelect id="contact-relationship" value={form.relationship} onChange={set('relationship')}>
              {RELATIONSHIPS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="contact-notes">Notes for yourself</Label>
            <Textarea id="contact-notes" rows={3} maxLength={2000} value={form.notes} onChange={set('notes')} />
          </div>
          {error && <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p>}
          <div className="sm:col-span-2"><Button type="submit" variant="outline" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button></div>
        </form>
      </Section>
      {contact && (
        <>
          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border bg-card px-4 py-3.5 text-sm sm:px-5">
            <span>
              <span className="block font-medium">Do not call</span>
              <span className="text-muted-foreground">No assistant or campaign will ring {contact.name}.</span>
            </span>
            <Switch checked={contact.do_not_call} onCheckedChange={async (on) => {
              if (!(await setDoNotCall(contact.id, on))) toast.error('Could not save. Please try again');
              await refresh();
            }} />
          </label>
          <ContactHistory contact={contact} today={today} />
        </>
      )}
    </div>
  );
}
