// The founder and their calls are in India, whatever the browser's own time zone is.
const TIME_ZONE = 'Asia/Kolkata';

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE });

/** The calendar day in India, as YYYY-MM-DD. */
export function dayKey(date: Date | string): string {
  return dayFormat.format(new Date(date));
}

/** Moves a YYYY-MM-DD day forwards or backwards. */
export function addDays(day: string, count: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export function formatTime(date: string): string {
  return new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: TIME_ZONE }).format(new Date(date));
}

/** "today", "tomorrow", a weekday within the coming week, or "28 Dec". */
export function formatDay(day: string, today: string): string {
  if (day === today) return 'today';
  if (day === addDays(today, 1)) return 'tomorrow';
  if (day === addDays(today, -1)) return 'yesterday';
  const date = new Date(`${day}T12:00:00Z`);
  return day > today && day < addDays(today, 7)
    ? new Intl.DateTimeFormat('en-IN', { weekday: 'long', timeZone: 'UTC' }).format(date)
    : new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(date);
}

/** A day with its time, leaving the time out at midnight, which means none was given. */
export function formatDayTime(date: string, today: string): string {
  const day = formatDay(dayKey(date), today);
  const midnight = new Date(date).getTime() === new Date(`${dayKey(date)}T00:00:00+05:30`).getTime();
  return midnight ? day : `${day}, ${formatTime(date)}`;
}
