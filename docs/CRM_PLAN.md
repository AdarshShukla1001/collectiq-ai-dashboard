# Plan: a CRM that runs on phone calls

*19 December 2026. Builds on [PLAN.md](PLAN.md). Phases 0 to 4 are built and tested with sample data. They are not live yet: see [BOLNA_SETUP.md](BOLNA_SETUP.md) for what is left to switch on.*

## The idea

**Most CRMs wait for someone to type in what happened. This one makes and answers the calls, then updates itself.**

Aim it at one customer: **a small lender**. Then every feature belongs to one story:

> A **lead** calls → takes a **loan** → gets payment **reminders** → raises a **complaint** → it is solved, and they stay a customer.

Loans and campaigns stay at the centre. Complaints and leads use the same engine.

## One engine, three kinds of case

Every feature follows the same five steps:

**Comes in → becomes a case → AI suggests the next step → you approve → AI calls and updates the case**

| | Loans | Complaints | Leads |
|---|---|---|---|
| **Comes in by** | CSV (built) | Incoming call, form, CSV, disputed loan call | Incoming call, form, CSV |
| **Stages** | Due → Promised → Paid, or Disputed | New → Working → Check with customer → Solved | New → Contacted → Qualified → Meeting → Won or Lost |
| **AI calls to** | Remind, and get a payment date | Get an answer, then tell the customer | Ask need, amount and timing |
| **Finished when** | You mark it paid | The customer says it is solved | Won or lost |

### What makes it more than three lists

- **A disputed loan call opens a complaint** and stops reminder calls for that loan until it is solved.
- **A complaint is solved only when the customer agrees.** The AI calls back to ask. If they say no, it reopens.
- **A second call about the same problem joins the open complaint** instead of creating another.
- **A won lead becomes a customer**, with every earlier call still on their page.

## Screens

| Screen | Change |
|---|---|
| **Today** | Add overdue complaints, new leads and broken promises |
| **Loans** | The current Collections screens, renamed |
| **Complaints** | New. List by stage, most urgent first |
| **Leads** | New. Board by stage |
| **Campaigns** | One place to call a group: payment reminders, lead follow-up or feedback |
| **Contact page** | One timeline of every call, loan, complaint and lead |

## Build order

Each phase ends with something you can show.

### Phase 0: make calling safe

- Read amounts such as `1,25,000` correctly, and block rows with errors.
- Never place the same loan call twice.
- Fix the two type errors that stop the build, and the failing test.
- Commit the current work.

*Done when:* the build and all tests pass, and starting a campaign from two tabs rings each person once.

### Phase 1: cases and the contact page

- Give `matters` a type, stage, priority and due date. It already links calls, tasks and people.
- Link each loan to a contact by phone number.
- Show promises, which are saved today but not displayed.

*Done when:* one person's page shows their loan calls and assistant calls together.

### Phase 2: complaints

- The front desk agent also records the category, severity and what the customer wants.
- Add a form and CSV import for complaints that did not come by phone.
- Set a due date from severity, such as 4 hours for urgent and 2 days for normal.
- Suggest the next call. After approval, take the answer back to the customer. *This loop is already built in the webhook.*
- Add the "Is it solved?" call.

*Done when:* a customer calls with a problem, you approve one step, and the complaint closes after they confirm.

### Phase 3: leads

- Import or capture leads, then run a campaign that asks three questions: need, amount and timing.
- Score each lead hot, warm or cold with a one-line reason.
- Hot leads suggest a meeting. Cold leads suggest a later call.

*Done when:* a CSV of leads becomes a sorted board without anyone typing notes.

### Phase 4: stronger campaigns

- Run campaigns on the server, so closing the tab does not stop them.
- Retry unanswered calls up to three times, within allowed hours.
- Keep a "do not call" list that every call checks.
- Mark campaigns complete, and show results by type.

*Done when:* you close the laptop and the campaign still finishes.

> **For a hackathon, do phases 0 to 2, then a small version of 3.** Complaints are the strongest demo because the phone rings twice: once to find the answer, and once to tell the customer.

## Features to add later

In order of value for the work involved:

1. **Transfer to a person** when a caller is angry or asks for one
2. **Feedback calls** after a complaint is solved or a loan is closed
3. **Answers from your documents**, so the front desk can handle common questions
4. **Complaint patterns**, such as "12 people reported the same payment problem this week"
5. **WhatsApp** for payment links and confirmations
6. **Team accounts**, so cases can be assigned. Needed before a second company uses it, because every signed-in user sees everything today

## Technical notes

**Database.** Only add; keep `campaigns` and `calls` working as they are.

| Change | Why |
|---|---|
| `matters`: add `type` (complaint, lead, general; loans have their own table), `stage`, `priority`, `due_at`, `source`, `details` (JSON) | One table runs every case. `details` holds fields only one type needs, such as complaint category |
| `loans`: `contact_id`, `loan_account` (unique), amount, due date, bucket, status | Today a loan exists only as a call row, so repeat calls cannot be grouped |
| `calls`: add `loan_id`, `contact_id` | Links collections calls to the loan and person |
| `contacts`: add `do_not_call` | Checked on the server before every call |
| `call_campaigns`: add `type` | The table already exists and is unused |

**Bolna.** No new agents. The front desk takes complaints and leads. The errand agent makes follow-up calls, because it already accepts a goal and three questions. Add these extractions, each with an "unclear" option: `case_type`, `complaint_category`, `severity`, `problem_solved`, `lead_need`, `lead_amount`, `lead_timing`.

**Server campaigns.** When one call ends, its webhook starts the next. A scheduled check restarts a campaign if a webhook never arrives. Each row is claimed in the database before dialling, so nobody is called twice.

## Limits to keep

- No call without your approval, apart from campaigns you start.
- The AI never promises refunds, waivers, loan approval or interest rates. It takes a message.
- It says it is an AI at the start of each call.
- Only call test phones until you have checked India's rules on automated calls, debt collection and marketing calls. Lead campaigns may need consent.

## Decide before phase 1

1. **Is a small lender the right customer?** This plan assumes yes. If not, the engine stays the same, but the lead questions and complaint categories change.
2. **Who solves complaints?** This plan assumes you alone. If a team does, move team accounts up to phase 2.
