import { createContext, useContext } from 'react';
import type { AssistantData } from '@/lib/assistant';
import type { Item } from '@/types/assistant';

export interface CallRequest {
  contactId?: string | null;
  goal?: string;
  /** The complaint or lead this call is about. */
  matterId?: string;
  /** Set when approving this suggested step instead of starting a call from scratch. */
  item?: Item;
}

export interface AssistantState {
  /** Null until the first load finishes. */
  data: AssistantData | null;
  error: string | null;
  refresh: () => Promise<void>;
  /** Opens the form for a new call. */
  openCall: (request?: CallRequest) => void;
}

export const AssistantContext = createContext<AssistantState | null>(null);

export function useAssistant(): AssistantState {
  const state = useContext(AssistantContext);
  if (!state) throw new Error('useAssistant needs an AssistantProvider above it');
  return state;
}
