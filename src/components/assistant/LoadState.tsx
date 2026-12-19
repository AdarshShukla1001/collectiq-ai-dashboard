import { RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAssistant } from '@/hooks/use-assistant';

/** Stands in for a screen until the data arrives, and says so when it does not. */
export function LoadState() {
  const { error, refresh } = useAssistant();
  if (!error) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading">
        <div className="skeleton-shimmer h-10 w-2/3 rounded" />
        <div className="skeleton-shimmer h-48 rounded-lg" />
        <div className="skeleton-shimmer h-48 rounded-lg" />
      </div>
    );
  }
  return (
    <div role="alert" className="rounded-lg border bg-card p-6">
      <p className="font-medium">Your calls could not be loaded</p>
      <p className="mt-1 text-sm text-muted-foreground">{error}</p>
      <Button variant="outline" className="mt-4" onClick={() => void refresh()}><RotateCw /> Try again</Button>
    </div>
  );
}
