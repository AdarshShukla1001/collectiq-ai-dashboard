import { cn, parseTranscript } from '@/lib/utils';

/** What was said, line by line, with the assistant on the left. */
export function Transcript({ text, name }: { text: string | null; name: string }) {
  const lines = parseTranscript(text ?? '');
  if (lines.length === 0) return <p className="text-sm text-muted-foreground">Nothing was said on this call.</p>;
  return (
    <ol className="space-y-4">
      {lines.map((line, index) => {
        const assistant = line.speaker === 'Agent';
        return (
          <li key={index} className={cn('max-w-[85%]', !assistant && 'ml-auto')}>
            <p className={cn('mb-1 text-[13px] text-muted-foreground', !assistant && 'text-right')}>{assistant ? 'Assistant' : name}</p>
            <p className={cn('rounded-lg px-3.5 py-2.5 text-sm leading-relaxed', assistant ? 'bg-secondary' : 'bg-info/15')}>{line.text}</p>
          </li>
        );
      })}
    </ol>
  );
}
