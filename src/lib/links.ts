import { addDays, dayKey, formatDayTime } from '@/lib/dates';
import type { Item } from '@/types/assistant';

/** Opens a WhatsApp chat with the text typed in. The founder still presses send. */
export const whatsAppLink = (phone: string, text: string) =>
  `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;

const compact = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '');

/** Opens Google Calendar with a half-hour meeting filled in, or the whole day when no time was given. */
export function calendarLink(item: Item): string | null {
  if (!item.due_at) return null;
  const day = dayKey(item.due_at);
  const hasTime = formatDayTime(item.due_at, day) !== 'today';
  const start = new Date(item.due_at);
  const dates = hasTime
    ? `${compact(start)}/${compact(new Date(start.getTime() + 30 * 60_000))}`
    : `${day}/${addDays(day, 1)}`.replaceAll('-', '');
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: 'TEMPLATE', text: item.title, dates, details: item.body ?? '', ctz: 'Asia/Kolkata',
  })}`;
}
