import { parseAmount } from '../../api/_lib/extractions';
import { callTime } from '@/lib/today';
import type { AssistantCall } from '@/types/assistant';

/** The same question put to several people, so their answers can be compared. */
export interface Round {
  id: string;
  goal: string;
  questions: string[];
  /** One call per person: their latest. */
  calls: AssistantCall[];
}

const SAME_ROUND_MS = 10 * 60_000;

/**
 * Finds outgoing calls that asked different people the same thing within a few minutes.
 * Worked out from the calls themselves, so nothing extra is stored. Newest first.
 */
export function findRounds(calls: AssistantCall[]): Round[] {
  const open = new Map<string, AssistantCall[]>();
  const groups: AssistantCall[][] = [];
  const outgoing = calls
    .filter((call) => call.direction === 'outbound' && call.goal && call.phone)
    .sort((a, b) => callTime(a).localeCompare(callTime(b)));

  for (const call of outgoing) {
    const key = JSON.stringify([call.goal, call.questions]);
    const group = open.get(key);
    const last = group?.at(-1);
    if (group && last && Date.parse(callTime(call)) - Date.parse(callTime(last)) <= SAME_ROUND_MS) {
      group.push(call);
    } else {
      const started = [call];
      open.set(key, started);
      groups.push(started);
    }
  }

  return groups
    .map((group) => ({
      id: group[0].id,
      goal: group[0].goal!,
      questions: group[0].questions,
      calls: [...new Map(group.map((call) => [call.phone, call])).values()],
    }))
    .filter((round) => round.calls.length > 1)
    .reverse();
}

/** The price someone gave. Null when there was none, or several to choose between. */
export function heardPrice(call: AssistantCall): number | null {
  // "4 rupees 20 paise" would be read as 4.
  if (!call.answer || /\bpais[ae]\b/i.test(call.answer)) return null;
  return parseAmount(call.answer);
}

/** The call with the lowest price, when that is a fair thing to say. */
export function lowestPrice(round: Round): string | null {
  const prices = round.calls
    .map((call) => ({ id: call.id, price: heardPrice(call) }))
    .filter((entry): entry is { id: string; price: number } => entry.price !== null)
    .sort((a, b) => a.price - b.price);
  if (prices.length < 2 || prices[0].price === prices[1].price) return null;
  // So far apart that one is probably per piece and another for the whole order.
  if (prices.at(-1)!.price > prices[0].price * 5) return null;
  return prices[0].id;
}
