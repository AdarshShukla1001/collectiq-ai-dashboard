import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isSampleData, showSampleData, supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** Shows the sign-in form until someone signs in. Sample data is not gated. */
export function AuthGate({ children }: { children: ReactNode }) {
  // undefined = still checking for a saved session
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    if (isSampleData) return;
    // Fires immediately with the saved session, then on every sign-in and sign-out.
    const { data } = supabase.auth.onAuthStateChange(
      (_event: string, next: Session | null) => setSession(next)
    );
    return () => data.subscription.unsubscribe();
  }, []);

  if (isSampleData || session) return <>{children}</>;
  if (session === undefined) return null;
  return <SignInForm />;
}

function SignInForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) {
      setError(signInError.message);
      setSubmitting(false);
    }
  };

  return (
    <main
      className="flex min-h-screen items-center justify-center p-6"
      style={{ backgroundColor: '#0A0B0D', color: '#E8EAF0', fontFamily: "'DM Sans', sans-serif" }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-4 rounded-lg p-6"
        style={{ backgroundColor: '#111318', border: '1px solid #242830' }}
      >
        <h1 className="text-[20px] font-bold">Sign in to CollectIQ</h1>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" required value={email}
            onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" autoComplete="current-password" required value={password}
            onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <p role="alert" className="text-[13px]" style={{ color: '#FF4757' }}>{error}</p>}
        <Button type="submit" disabled={submitting} className="w-full hover:opacity-90"
          style={{ backgroundColor: '#00E5A0', color: '#000' }}>
          {submitting ? 'Signing in…' : 'Sign in'}
        </Button>
        <Button type="button" variant="ghost" className="w-full" onClick={() => showSampleData(true)}>
          Look around with sample data
        </Button>
      </form>
    </main>
  );
}
