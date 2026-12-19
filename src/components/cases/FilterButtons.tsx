import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** A row of filters, each with how many it would show. */
export function FilterButtons<T extends string>({ label, options, value, onChange }: {
  label: string; options: { value: T; label: string; count: number }[]; value: T; onChange: (next: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label={label}>
      {options.map((option) => (
        <Button key={option.value} size="sm" variant="ghost" aria-pressed={value === option.value}
          className={cn('text-muted-foreground', value === option.value && 'bg-secondary text-foreground')} onClick={() => onChange(option.value)}>
          {option.label} <span className="tabular-nums opacity-70">{option.count}</span>
        </Button>
      ))}
    </div>
  );
}
