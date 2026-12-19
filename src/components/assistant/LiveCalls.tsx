import { Link } from 'react-router-dom';
import { useNow } from '@/hooks/use-now';
import { callerName, callStatusLabel, isLive } from '@/lib/labels';
import type { AssistantCall } from '@/types/assistant';

const BARS = [0, 0.35, 0.1, 0.5, 0.2, 0.6, 0.3];

/** Calls happening right now. Shows nothing when the line is quiet. */
export function LiveCalls({ calls }: { calls: AssistantCall[] }) {
  const now = useNow(1);
  const live = calls.filter((call) => isLive(call, now));
  if (live.length === 0) return null;

  return (
    <ul className="space-y-2" aria-label="Calls happening now">
      {live.map((call) => {
        const seconds = Math.max(0, Math.round((now.getTime() - new Date(call.started_at ?? call.created_at).getTime()) / 1000));
        return (
          <li key={call.id}>
            <Link to={`/assistant-calls/${call.id}`}
              className="flex items-center gap-4 rounded-lg border border-primary/40 bg-primary/[0.07] px-4 py-3 hover:bg-primary/[0.11] sm:px-5">
              <span className="flex h-7 items-center gap-[3px]" aria-hidden>
                {BARS.map((delay, index) => <span key={index} className="voice-bar" style={{ animationDelay: `${delay}s` }} />)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">
                  {callStatusLabel(call)}: {callerName(call)}
                </span>
                {call.goal && <span className="block truncate text-[13px] text-muted-foreground">{call.goal}</span>}
              </span>
              <span className="font-mono text-sm tabular-nums text-muted-foreground">
                {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
