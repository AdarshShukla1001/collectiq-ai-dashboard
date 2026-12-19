export type Relationship = 'customer' | 'investor' | 'candidate' | 'vendor' | 'personal' | 'other';

export interface Contact {
  id: string;
  name: string;
  phone: string;
  company: string | null;
  relationship: Relationship;
  notes: string | null;
  created_at: string;
}

export type AssistantCallStatus = 'queued' | 'ringing' | 'in_progress' | 'completed' | 'no_answer' | 'failed';
export type CallerType = 'customer' | 'investor' | 'candidate' | 'vendor' | 'sales_spam' | 'personal' | 'unclear';
export type Urgency = 'urgent' | 'today' | 'can_wait' | 'unclear';
export type CallResult = 'done' | 'partly' | 'refused' | 'call_back_later' | 'unclear';

export interface AssistantCall {
  id: string;
  bolna_call_id: string | null;
  contact_id: string | null;
  source_item_id: string | null;
  direction: 'inbound' | 'outbound';
  phone: string | null;
  caller_name: string | null;
  goal: string | null;
  questions: string[];
  status: AssistantCallStatus;
  caller_type: CallerType | null;
  urgency: Urgency | null;
  result: CallResult | null;
  summary: string | null;
  answer: string | null;
  transcript: string | null;
  duration_seconds: number | null;
  error_message: string | null;
  started_at: string | null;
  created_at: string;
  matter_id: string | null;
  campaign_id: string | null;
}

export type ItemKind = 'payment' | 'draft' | 'task' | 'meeting' | 'promise';
/** `broken` is only used for a promise that was not kept. */
export type ItemStatus = 'open' | 'approved' | 'done' | 'dismissed' | 'broken';

export interface Item {
  id: string;
  call_id: string | null;
  contact_id: string | null;
  kind: ItemKind;
  title: string;
  body: string | null;
  direction: 'collect' | 'pay' | null;
  amount: number | null;
  due_at: string | null;
  status: ItemStatus;
  created_at: string;
  updated_at: string;
  matter_id: string | null;
}

/** One thing in progress with one person. Its status is worked out in lib/matters. */
export interface Matter {
  id: string;
  contact_id: string | null;
  title: string;
  closed_at: string | null;
  created_at: string;
}

export type CampaignStatus = 'draft' | 'running' | 'paused' | 'completed';

/** The same goal and questions, put to a group of people one call at a time. */
export interface CallCampaign {
  id: string;
  name: string;
  goal: string;
  questions: string[];
  status: CampaignStatus;
  created_at: string;
}

export interface CampaignContact {
  campaign_id: string;
  contact_id: string;
}

/** A payment promised on a collections campaign call. Shown on Today, but managed in Collections. */
export interface CollectionsPromise {
  id: string;
  borrower_name: string;
  ptp_amount: number | null;
  ptp_date: string | null;
  started_at: string | null;
}
