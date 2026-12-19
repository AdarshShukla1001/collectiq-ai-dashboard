# Plan: founder call assistant

*19 December 2026. Phases 1 to 4 and caller recognition are built, and tested without real calls. Still open: the steps under "What you need to do", and the rest of phase 5.*

## Goal

An AI assistant that answers a founder's calls, makes calls for them, and turns every call into things they can act on: payments, drafts, tasks and meetings. One dashboard shows the whole day.

The existing loan collections feature stays and keeps working as it does now.

**How one call flows through the product**

1. A customer calls the assistant's number. It finds out who they are and what they need.
2. After the call, the app saves a summary, any payment mentioned, a suggested next step and a draft reply.
3. The founder opens **Today**, edits the draft, and approves the next step.
4. If the next step is a call, the assistant makes it and reports the answer.

## What works today

- **Payment calls:** upload a CSV, run or pause a campaign, and Bolna calls each person in Hindi, English or Hinglish.
- **Results:** transcript, summary, outcome, promised date and promised amount are saved after the call. Checked on 19 December with a real 50-second call.
- **Screens:** dashboard, campaigns, call detail, analytics and CSV upload, behind sign-in.

## What the founder will see

**Today** becomes the home screen. It has five parts:

| Part | What it shows | What the founder can do |
|---|---|---|
| Needs you | Urgent calls and suggestions waiting for a decision | Approve, edit, dismiss |
| Payments | Money to collect, money to pay, promised dates, overdue | Mark paid, ask the assistant to call |
| Drafts | Replies written from each call | Edit, copy, mark sent |
| Tasks and meetings | Follow-ups, and meeting times people asked for | Mark done, ask the assistant to call |
| Calls | Every call in and out, with a one-line summary | Open the transcript |

A short summary sits at the top, for example: "6 calls handled. ₹45,000 promised by Monday. 2 drafts ready. 1 thing needs you."

**Other screens**

- **Calls:** all assistant calls, plus a **New call** button that asks who to call, the goal, and up to three questions.
- **Contacts:** name, phone, company, relationship and past calls.
- **Collections:** the current Dashboard, Campaigns, Upload CSV and Analytics screens, grouped in the sidebar at their current addresses.

## Limits I chose on purpose

- **The assistant never pays anyone.** It records what is owed. The founder pays and marks it done.
- **Drafts are not sent automatically.** The first version has edit and copy only. Sending by email or WhatsApp comes later.
- **No call goes out without the founder's approval**, apart from campaigns they start themselves.
- **The assistant never agrees** to prices, contracts, hiring or equity on a call. It takes a message.

## How it will be built

### Bolna agents

| Agent | Job | Status |
|---|---|---|
| Collections | Payment reminder calls | Works today, unchanged |
| Front desk | Answers incoming calls | New |
| Errand | Calls someone with a goal and questions | New |

Both new agents say they are an AI assistant at the start, ask one question at a time, and never share the founder's location, schedule or other calls.

### Database

Add three tables. Leave `campaigns` and `calls` alone, because `calls` requires loan details on every row.

| Table | Main fields |
|---|---|
| `contacts` | name, phone (unique, with +91), company, relationship, notes |
| `assistant_calls` | bolna_call_id (unique), contact_id, direction, phone, goal, questions, status, caller_type, urgency, summary, answer, transcript, duration_seconds, started_at |
| `items` | call_id, contact_id, kind (payment, draft, task, meeting), title, body, direction (collect or pay), amount, due_at, status (open, approved, done, dismissed) |

- One `items` table feeds most of the Today screen, so a new kind of item later doesn't need a new table.
- `items` is unique on `call_id` and `kind`. Bolna sends several updates per call, and this stops duplicates. It also limits each call to one item of each kind, which is enough for the first version.
- Use the same signed-in-only access rule as today, and turn on live updates for `assistant_calls` and `items`.
- The linked Supabase project is marked **production**, so preview each migration with `--dry-run` first.

### What is extracted after each call

| Field | Values |
|---|---|
| Caller type | customer, investor, candidate, vendor, sales or spam, personal, unclear |
| Urgency | urgent, today, can wait, unclear |
| Payment | direction, amount, due date, or none |
| Next step | one sentence, or none |
| Draft reply | a short message in the caller's language, or none |
| Meeting | requested date and time, or none |
| Answer (errand calls) | what the person said to the founder's questions |

Bolna extracts all of this after the call, so the first version needs no second AI service. `api/_lib/extractions.ts` already reads dates and amounts safely, and can be reused.

### Server endpoints

| Endpoint | Job |
|---|---|
| `POST /api/assistant-calls` | New. Saves the call, then asks Bolna to place it |
| `POST /api/items` | New. Approve, edit, dismiss or complete. Approving twice must not place two calls |
| `GET /api/inbound-context` | New, phase 5. Tells Bolna who is calling. Protected by its own token |
| `POST /api/webhook/bolna` | Change. Choose the collections or assistant path by `agent_id` |

**Two webhook changes matter most:**

- Today it only updates calls the app already knows, so an incoming call would be lost without an error. The assistant path must create the row.
- Bolna can report a rejected call as `completed`. Check that the duration is above zero before counting it as a conversation. The collections path has this gap too.

## Build order

Each phase ends with something usable.

### Phase 1: the assistant makes calls

Tables, Errand agent, **New call** form, webhook path, Calls screen. It comes first because it doesn't need a phone number of your own.

*Done when:* you type "Ask Rahul for the new delivery date", his phone rings, and his answer appears in the app. A collections test call still saves its result.

### Phase 2: Today dashboard

Payments, drafts, tasks and meetings from each call, plus approve, edit and dismiss. The payments part also includes promises from collections campaigns, labelled so the two aren't confused.

*Done when:* one call that mentions a payment and a follow-up fills the right parts without a refresh, and approving the follow-up starts one call.

### Phase 3: the assistant answers calls

Front desk agent on your new number, with incoming calls saved by the webhook.

*Done when:* you call the number, hang up, and see the caller, urgency, summary and next step on Today.

### Phase 4: daily summary

The short summary at the top of Today, with a date picker for earlier days. It is worked out from saved rows, so its numbers always match the screen.

*Done when:* the totals match a hand count for one day.

### Phase 5: extras, in this order

1. Recognise callers from Contacts before answering
2. Transfer urgent calls to the founder's phone
3. Send drafts by email or WhatsApp
4. Book meetings in a calendar
5. The assistant phones the founder with the daily summary

## What you need to do

| Task | Needed for | Notes |
|---|---|---|
| Verify the phones you will test with | Phase 1 | Calls from Bolna's shared numbers only reach verified phones |
| Add money to the Bolna wallet | Phase 1 | The balance is 480, which looks like $4.80. Check it in Bolna |
| Deploy to Vercel | Before daily use | Results come through a temporary tunnel to your laptop. If it stops, results stop arriving |
| Get an Indian number | Phase 3 | Your account has none. **Vobiz** accepts individuals with PAN and Aadhaar; Plivo needs a private limited company |

Before calling real customers, check India's current rules for automated calls. Test calls to people who agreed are the safe place to start.

## Clean up along the way

- Remove `api/webhook.ts`. It accepts requests from anyone and only logs them.
- Stop logging borrower details and full call results in `api/calls.ts` and `api/webhook/bolna.ts`.
- Move the repeated environment-loading code in the three API files into one shared file.
- Fix the 20 existing lint errors.

## Questions for you

None of these block phase 1.

1. Should the product keep the name CollectIQ?
2. Is this for one founder, or will several companies use it? Today every signed-in user sees all data, so several companies would need separate accounts first.
3. Which matters more for drafts: email or WhatsApp?

## References

- [Execution payload](https://www.bolna.ai/docs/post-call/execution-payload)
- [Extraction results](https://www.bolna.ai/docs/prompting/extraction-output)
- [Incoming calls](https://www.bolna.ai/docs/inbound/receiving-calls)
- [Recognising callers](https://www.bolna.ai/docs/customizations/identify-incoming-callers)
- [Buying a number](https://www.bolna.ai/docs/buying-phone-numbers) and [India verification](https://www.bolna.ai/docs/compliance-application/introduction)
