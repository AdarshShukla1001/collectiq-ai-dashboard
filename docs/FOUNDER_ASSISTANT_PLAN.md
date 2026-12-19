# Founder assistant: hackathon plan

*19 December 2026. Reuses the CollectIQ setup (Bolna, Supabase, Vercel, React).*

## The idea

**An assistant with its own phone number. It answers a founder's calls, makes calls for them, and ends the day with one short brief.**

Answering calls alone is already crowded. The part to show off is the loop:

1. Someone calls. The assistant answers and finds out what they need.
2. It suggests the next step, such as "Call Rahul and get a new delivery date".
3. The founder taps **Approve**.
4. The assistant makes that call and reports the answer.

Payment reminders stay as one thing it can do, instead of being the whole product.

## Problems founders have every day

| Problem | What I found | What the assistant does | In the demo? |
|---|---|---|---|
| Constant interruptions | Business owners named unscheduled communication (33%) and waiting for information (22%) as time wasters [1] | Answers, sorts by urgency, interrupts only when it matters | Yes |
| Missed calls nobody returns | 69% of missed business calls got no callback within 48 hours, across 16.7 million missed calls [2] | Answers every call and suggests the follow-up | Yes |
| Spam calls | About 6 in 10 Indians surveyed get 3 or more a day [3] | Ends them politely and gives them one line in the brief | Yes |
| Chasing vendors and people | Chasing outstanding items and contacting suppliers are common tasks handed to assistants [4] | Calls, asks the question, brings back the answer | Yes |
| Late payments | Indian small businesses wait 73 days on average to be paid [5] | Makes a polite reminder call and gets a date | Already built |
| Hiring and scheduling calls | One founder logged 34 to 60 recruiting calls a month [6] | Screens candidates and books times | Later |
| No context before a call | The same founder has assistants research each person before he speaks to them [7] | Shows who they are and what was said last time | If time allows |

**How strong this evidence is:** [2] and [4] come from companies selling related services. [1] is from 2016. [6] and [7] describe one founder. I found no survey of how Indian founders use their phones.

**Fix that before you pitch.** Ask five founders these questions, and put their answers on a slide:

1. Which calls did you miss or avoid this week?
2. Which call have you been putting off?
3. What would you never let an assistant say for you?

## Who else does this

| Product | Answers calls | Makes calls | Aimed at |
|---|---|---|---|
| Equal AI (India) | Yes, unknown numbers | Planned | Consumers; the company claims over 1 million monthly users [8] |
| hiRobin (India) | Yes | Yes | Consumers and working professionals [9] |
| Truecaller Assistant | Yes | Not found | Consumers |
| Jio Call Agent | Joins a call to transcribe and summarise | Not found | Jio customers; announced June 2026 [10] |

None of the pages I read described a product built for founders. That doesn't prove none exists, so don't claim to be "the first".

**Your line for the judges:** "Others screen your calls. Ours finishes the work the call created."

## The demo: one story, about three minutes

The founder is on stage, "in a meeting". Two teammates play the other people.

1. **A customer calls.** The assistant finds out who they are and that their order is late.
2. **The dashboard updates live.** A card appears: *Priya, customer, urgent. Order is 4 days late.* Suggested step: *Call Rahul at the supplier for a new date.*
3. **The founder taps Approve.** Rahul's phone rings in the room. The assistant gets a date from him.
4. **The brief appears.** "3 calls handled. Priya's order now arrives Monday. 1 spam call ended. **One thing needs you:** approve a call back to Priya."

Step 3 is the moment to rehearse most, because a phone ringing in the room is what people will remember.

## What you can reuse

| Already working | Needs changing |
|---|---|
| Placing a call through Bolna (`api/calls.ts`) | It only sends loan details. Add a version that takes a goal and questions. |
| Receiving results (`api/webhook/bolna.ts`) | **It only updates calls it already knows, so an inbound call would be lost without an error.** It also ignores "ringing" and "in progress". |
| Live screen updates (Supabase) | Only the `calls` table is live. Add the new tables. |
| Sign-in, transcript view, interface components | New navigation and name |
| Hindi, English and Hinglish voice settings | New prompts |

The `calls` table requires a loan account, amount and due date on every row. Add new tables and leave the old ones alone, so payment calls keep working.

## Fix these first

Only you can do the first three.

- [ ] **Get an Indian phone number.** Your Bolna account has none, so nobody can call the assistant. Use **Vobiz**: individuals can verify with PAN and Aadhaar, and Bolna says it takes about 5 minutes. Plivo needs a registered company and takes 1 to 2 days.
- [ ] **Add money to the Bolna wallet.** A number costs $5 a month and you need *more* than $5 in the wallet. Bolna reports your balance as 480, which I read as cents ($4.80). Check it in the dashboard. The smallest top-up is $10.
- [ ] **Verify the demo phones** with Bolna's one-time code. Trial accounts and shared numbers can only call verified phones.
- [ ] **Deploy to Vercel.** Results currently go to a temporary tunnel address, which stops working when the tunnel closes.
- [ ] **Send the webhook secret.** Your Bolna agent shows no webhook headers, but the app rejects results without `x-webhook-secret`. If it really is missing, call results aren't being saved. Make one test call to confirm.
- [ ] **Check calling hours.** The current agent only calls from 9:00 to 19:00. If the demo is in the evening, change this on the new agent.
- [ ] **Commit your current work.** There are uncommitted changes in the project.

## Build order

Build from the top. Each step leaves something you can show.

### Must have

**1. The assistant answers a call**
- Create a "Front desk" agent in Bolna and connect the new number. Set its phone provider to Vobiz; the current agent uses Plivo.
- *Done when:* you call the number and have a natural conversation in Hinglish.

**2. The call appears in the app**
- Add the new tables. Make the webhook create a row when it sees a new call.
- *Done when:* you hang up, and the summary, caller type and urgency appear without a refresh.

**3. The assistant makes a call**
- Create an "Errand" agent and `api/errands.ts`, which takes a contact, a goal and up to three questions.
- *Done when:* you type "Ask Rahul for the new delivery date", his phone rings, and his answer appears in the app.

**4. Approve a suggested step**
- Turn the suggestion from an inbound call into a card with **Approve**, **Edit** and **Dismiss**.
- *Done when:* one tap on the card starts the call in step 3.

**5. The daily brief**
- One screen: what needs you, what got done, what was filtered out.
- *Done when:* it reads well aloud in 20 seconds.

> **Stop here if time is short.** Steps 1 to 5 are the whole demo. Rehearse before adding anything.

### Nice to have, in this order

6. **It knows the caller.** Bolna asks your app who is calling before it answers, and gets their name and last conversation. Without this, the assistant has to ask each caller for their name.
7. **Put urgent calls through** to the founder's real phone.
8. **The assistant phones the founder** and reads the brief.
9. **Book meetings** through Cal.com, which Bolna supports directly.

### Leave out

WhatsApp, email, a mobile app, several users per company, billing, and cloning the founder's voice. Mention them as "what's next".

## Technical notes

### New tables

| Table | Main fields |
|---|---|
| `contacts` | name, phone (with +91), company, relationship, notes, is_vip |
| `assistant_calls` | contact_id, direction, status, bolna_call_id (unique), phone, goal, caller_type, urgency, result, summary, transcript, duration_seconds |
| `actions` | call_id, contact_id, title, goal, questions, status (suggested, approved, done, dismissed) |

Use the same signed-in-only access rule as the existing tables, and turn on live updates for `assistant_calls` and `actions`. The brief can be built from these rows, so it needs no table.

### Endpoints

| Endpoint | Job |
|---|---|
| `POST /api/errands` | Saves the call, then asks Bolna to place it |
| `POST /api/actions` | Approves, edits or dismisses a suggestion |
| `GET /api/inbound/context` | Tells Bolna who is calling (step 6). Protect it with a token. |
| `POST /api/webhook/bolna` | Saves results for both agents and the old collections agent, told apart by `agent_id` |

Bolna sends several updates for the same call. Match them on the call `id`, and never let a late update move a finished call backwards.

### What to extract after each call

- **Inbound:** caller type (customer, investor, candidate, vendor, sales or spam, personal, unclear), urgency (urgent, today, can wait, unclear), what they want, suggested next step.
- **Outbound:** result (done, partly, refused, call back later, unclear), the answer, any date agreed, next step.

Keep "unclear" in every list so the assistant doesn't guess.

### Rules for both prompts

- Say at the start that it is the founder's AI assistant.
- One question at a time, in short sentences.
- Never agree to prices, payments, contracts, hiring or equity. Say "I'll check and get back to you."
- Never share the founder's location, schedule details or other people's calls.
- If unsure, take a message.

## What it costs

- Calls: $0.04 to $0.06 a minute, including calls within India on Bolna numbers.
- Number: $5 a month.
- Example: 30 test calls of 2 minutes cost at most about $3.60. With the number, a $10 top-up covers it.

## If something breaks on stage

| Problem | Backup |
|---|---|
| Phone network fails | Use Bolna's **Web Call** to talk to the agent in the browser |
| Venue Wi-Fi fails | Use a phone hotspot |
| The assistant mishears | Rehearse with the same two people and phones, close to the microphone |
| Everything fails | Play a screen recording of a good run, and say it is a recording |

Load a few sample calls so the brief looks full, and tell the judges they are samples.

## Regulation, in short

Fine for a demo if you only call teammates who agreed, and tell them about the AI and the recording.

Before real customers use it, look into this properly. Rules TRAI issued in September 2026 treat AI-placed calls as automated calls that must be declared to the phone company first [11]. If a judge asks, that answer is enough.

## Sources

I read these pages directly unless marked otherwise.

1. [The Alternative Board survey, 2016](https://www.agilitypr.com/pr-news/pr-news-trends/time-management-new-survey-reveals-biz-owners-spending-time-theyd-rather-spend/)
2. [Quo, missed-call callbacks, 2026](https://www.quo.com/blog/small-business-callback-statistics/) (sells phone systems)
3. [LocalCircles survey, reported by Business Today, 2024](https://www.businesstoday.in/amp/technology/top-story/story/kya-aapko-loan-chahiye-6-in-10-indians-get-3-or-more-pesky-calls-each-day-reveals-survey-418013-2024-02-19) (search summary only)
4. [Time etc, founder tasks](https://www.timeetc.com/resources/how-to-use-a-virtual-assistant/15-ways-real-founders-use-their-virtual-assistant-to-finally-feel-on-top-of-things) (sells assistant services)
5. [Recordent report, 2026](https://mediabrief.com/recordent-report-highlights-working-capital-stress-for-indian-smes-as-average-overdue-receivables-cross-%E2%82%B93-83-crore/) (search summary only; the page blocked me)
6. [First Round, a CEO's first two years](https://review.firstround.com/an-exact-breakdown-of-how-one-ceo-spent-his-first-two-years-of-company-building/)
7. [First Round, working with assistants](https://review.firstround.com/a-tactical-guide-to-working-with-eas-how-to-make-delegation-your-superpower/)
8. [TIGI on Equal AI, June 2026](https://tigi.global/articles/equal-ai-raises-30m-series-b-led-by-prosus-keshav-reddy-s-ai-call-assistant-has-1-million-monthly-users-in-8-months) (company figures)
9. [hiRobin](https://www.hirobin.ai) and its [comparison with Equal AI](https://www.hirobin.ai/blog/equal-ai-vs-hirobin-call-assistant) (company claims)
10. [91mobiles on Jio Call Agent](https://www.91mobiles.com/hub/jio-call-agent-ai-myjio-app-announced/) (search summary only)
11. [TRAI press release 119/2026](https://www.trai.gov.in/sites/default/files/2026-09/PR_No119of2026.pdf)

Bolna facts come from its documentation: [buying numbers](https://www.bolna.ai/docs/buying-phone-numbers), [call pricing](https://www.bolna.ai/docs/pricing/call-pricing), [inbound calls](https://www.bolna.ai/docs/agent-setup/inbound-tab), [call results](https://www.bolna.ai/docs/post-call/execution-payload).
