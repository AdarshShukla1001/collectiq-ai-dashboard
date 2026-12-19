import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { BarChart3, IndianRupee, LayoutDashboard, LogOut, Megaphone, Menu, MessageSquareWarning, Phone, Sun, Target, Upload, Users, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useAssistant } from '@/hooks/use-assistant';
import { isSampleData, isSupabaseConfigured, showSampleData, supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

interface NavItem {
  to: string;
  icon: LucideIcon;
  label: string;
}

const ASSISTANT: NavItem[] = [
  { to: '/today', icon: Sun, label: 'Today' },
  { to: '/complaints', icon: MessageSquareWarning, label: 'Complaints' },
  { to: '/leads', icon: Target, label: 'Leads' },
  { to: '/campaigns', icon: Megaphone, label: 'Campaigns' },
  { to: '/assistant-calls', icon: Phone, label: 'Calls' },
  { to: '/contacts', icon: Users, label: 'Contacts' },
];

const LOANS: NavItem[] = [
  { to: '/loans', icon: IndianRupee, label: 'All loans' },
  { to: '/upload', icon: Upload, label: 'Upload loans' },
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/analytics', icon: BarChart3, label: 'Analytics' },
];

function Logo() {
  return (
    <span className="flex items-center gap-3">
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Phone className="size-4" aria-hidden />
      </span>
      <span className="text-lg font-bold tracking-tight">CollectIQ</span>
    </span>
  );
}

function NavLinks({ items }: { items: NavItem[] }) {
  const { data } = useAssistant();
  const waiting = data?.items.filter((item) => item.kind === 'task' && item.status === 'open').length ?? 0;
  return (
    <ul className="space-y-1">
      {items.map(({ to, icon: Icon, label }) => (
        <li key={to}>
          <NavLink to={to}
            className={({ isActive }) =>
              cn('flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
                isActive && 'bg-accent text-foreground [&>svg]:text-primary')
            }>
            <Icon className="size-4" aria-hidden />
            {label}
            {to === '/today' && waiting > 0 && (
              <span className="ml-auto rounded-full bg-primary px-1.5 text-xs font-semibold leading-5 text-primary-foreground" aria-label={`${waiting} waiting for you`}>
                {waiting}
              </span>
            )}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

function Nav() {
  return (
    <>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4" aria-label="Main">
        <NavLinks items={ASSISTANT} />
        <div>
          <p className="px-3 pb-2 text-[13px] text-muted-foreground">Loans</p>
          <NavLinks items={LOANS} />
        </div>
      </nav>
      {!isSampleData && (
        <div className="space-y-1 border-t p-3">
          <Button variant="ghost" size="sm" className="w-full justify-start text-muted-foreground" onClick={() => showSampleData(true)}>
            <Sun /> Show sample data
          </Button>
          <Button variant="ghost" size="sm" className="w-full justify-start text-muted-foreground" onClick={() => void supabase.auth.signOut()}>
            <LogOut /> Sign out
          </Button>
        </div>
      )}
    </>
  );
}

/** Navigation: a sidebar on wide screens, a top bar with a menu on phones. */
export function Sidebar() {
  const { pathname } = useLocation();
  // Remembers where the menu was opened, so moving to another screen closes it.
  const [openAt, setOpenAt] = useState<string | null>(null);

  return (
    <>
      <aside className="hidden w-[220px] shrink-0 flex-col border-r bg-card md:flex">
        <div className="flex h-16 items-center border-b px-5"><Logo /></div>
        <Nav />
      </aside>

      <header className="flex h-14 shrink-0 items-center justify-between border-b bg-card px-4 md:hidden">
        <Logo />
        <Sheet open={openAt === pathname} onOpenChange={(open) => setOpenAt(open ? pathname : null)}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Open menu"><Menu /></Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-[260px] gap-0 bg-card p-0">
            <SheetHeader className="h-14 justify-center border-b px-5 py-0">
              <SheetTitle asChild><div><Logo /></div></SheetTitle>
              <SheetDescription className="sr-only">Move between screens</SheetDescription>
            </SheetHeader>
            <Nav />
          </SheetContent>
        </Sheet>
      </header>
    </>
  );
}

/** Makes sure nobody mistakes the made-up calls for real ones. */
export function SampleDataBanner() {
  if (!isSampleData) return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b bg-info/15 px-4 py-2 text-center text-[13px]">
      <span>Sample data. These people and calls are made up, and no phone will ring.</span>
      {isSupabaseConfigured && (
        <button type="button" className="font-medium underline underline-offset-4" onClick={() => showSampleData(false)}>Use my account</button>
      )}
    </div>
  );
}
