import { useEffect, useState } from 'react';
import { Square, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { SummaryPart } from '@/lib/today';
import { cn } from '@/lib/utils';

/** The day in a few sentences, with a button that reads them aloud. */
export function Brief({ parts }: { parts: SummaryPart[] }) {
  const [speaking, setSpeaking] = useState(false);
  const canSpeak = 'speechSynthesis' in window;

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  const toggle = () => {
    window.speechSynthesis.cancel();
    if (speaking) return setSpeaking(false);
    const speech = new SpeechSynthesisUtterance(parts.map((part) => part.text).join(' ').replace(/₹([\d,]+)/g, '$1 rupees'));
    speech.lang = 'en-IN';
    speech.onend = () => setSpeaking(false);
    speech.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(speech);
  };

  return (
    <div className="flex items-start justify-between gap-4">
      <p aria-live="polite" className="max-w-[44ch] text-balance text-[22px] font-medium leading-snug tracking-tight sm:text-[28px]">
        {parts.map((part, index) => (
          <span key={index} className={cn(part.important && 'text-primary')}>
            {index > 0 && ' '}{part.text}
          </span>
        ))}
      </p>
      {canSpeak && (
        <Button variant="outline" size="icon-lg" className="rounded-full" onClick={toggle}
          aria-label={speaking ? 'Stop reading' : 'Read the summary aloud'} title={speaking ? 'Stop reading' : 'Read aloud'}>
          {speaking ? <Square /> : <Volume2 />}
        </Button>
      )}
    </div>
  );
}
