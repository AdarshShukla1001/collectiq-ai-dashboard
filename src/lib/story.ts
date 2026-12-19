import { isLive } from '@/lib/labels';
import { callTime } from '@/lib/today';
import type { AssistantCall, Item } from '@/types/assistant';

export type StoryStep = { kind: 'call'; call: AssistantCall } | { kind: 'task'; task: Item; called: boolean };

/** One problem followed from the first call to its end: call, decision, call, and so on. */
export interface Story {
  id: string;
  steps: StoryStep[];
  calls: AssistantCall[];
  state: 'calling' | 'waiting' | 'yours' | 'closed';
  /** How many times the founder approved a call. */
  approvals: number;
  /** From the first call to the end of the last one. */
  minutes: number;
}

interface Data {
  calls: AssistantCall[];
  items: Item[];
}

/** Follows a call back to where it began, then forward through everything it led to. */
export function storyOf(call: AssistantCall, { calls, items }: Data, now: Date): Story {
  const seen = new Set<string>();
  let first = call;
  let source: Item | undefined;
  while (!seen.has(first.id)) {
    seen.add(first.id);
    source = items.find((item) => item.id === first.source_item_id);
    const parent = source && calls.find((candidate) => candidate.id === source!.call_id);
    if (!parent) break;
    first = parent;
  }

  const steps: StoryStep[] = [];
  const told = new Set<string>();
  const addTask = (task: Item) => {
    if (told.has(task.id)) return;
    told.add(task.id);
    const tries = calls.filter((next) => next.source_item_id === task.id).sort((a, b) => callTime(a).localeCompare(callTime(b)));
    steps.push({ kind: 'task', task, called: tries.length > 0 });
    tries.forEach(addCall);
  };
  const addCall = (next: AssistantCall) => {
    if (told.has(next.id)) return;
    told.add(next.id);
    steps.push({ kind: 'call', call: next });
    items.filter((item) => item.call_id === next.id && item.kind === 'task' && item.status !== 'dismissed').forEach(addTask);
  };
  if (source) addTask(source);
  else addCall(first);

  const followed = steps.flatMap((step) => (step.kind === 'call' ? [step.call] : []));
  const tasks = steps.flatMap((step) => (step.kind === 'task' ? [step.task] : []));
  const started = Math.min(...followed.map((next) => Date.parse(callTime(next))));
  const ended = Math.max(...followed.map((next) => Date.parse(callTime(next)) + (next.duration_seconds ?? 0) * 1000));

  return {
    id: first.id,
    steps,
    calls: followed,
    state: followed.some((next) => isLive(next, now)) ? 'calling'
      : tasks.some((task) => task.status === 'open') ? 'waiting'
      : tasks.some((task) => task.status === 'approved') ? 'yours'
      : 'closed',
    approvals: followed.filter((next) => next.source_item_id).length,
    minutes: Math.max(1, Math.round((ended - started) / 60_000)),
  };
}

/** The stories that one day's calls belong to and that took more than one call. */
export function storiesOf(dayCalls: AssistantCall[], data: Data, now: Date): Story[] {
  const stories = new Map<string, Story>();
  for (const call of dayCalls) {
    const story = storyOf(call, data, now);
    if (story.calls.length > 1) stories.set(story.id, story);
  }
  return [...stories.values()];
}
