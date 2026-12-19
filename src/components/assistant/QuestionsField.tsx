import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** Up to three questions for the assistant to ask. */
export function QuestionsField({ questions, onChange }: { questions: string[]; onChange: (next: string[]) => void }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium">Questions to ask (optional)</legend>
      {questions.map((question, index) => (
        <div key={index} className="flex gap-2">
          <Input aria-label={`Question ${index + 1}`} maxLength={200} value={question}
            placeholder={index === 0 ? 'Which day will it arrive?' : ''}
            onChange={(event) => onChange(questions.map((old, i) => (i === index ? event.target.value : old)))} />
          {questions.length > 1 && (
            <Button type="button" variant="ghost" size="icon" aria-label={`Remove question ${index + 1}`}
              onClick={() => onChange(questions.filter((_, i) => i !== index))}>
              <X />
            </Button>
          )}
        </div>
      ))}
      {questions.length < 3 && (
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange([...questions, ''])}>
          <Plus /> Add a question
        </Button>
      )}
    </fieldset>
  );
}
