<div align="center">

# 📞 CollectIQ

### An AI assistant for your business calls

It answers the phone, calls people for you, and tells you what needs a decision.<br/>
Built for founders and lenders, in **English**, **Hindi** and **Hinglish**.

<br/>

[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-7-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev)
[![Supabase](https://img.shields.io/badge/Supabase-Realtime-3ECF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)
[![Vercel](https://img.shields.io/badge/Vercel-Functions-000000?style=flat-square&logo=vercel&logoColor=white)](https://vercel.com/)
[![Bolna AI](https://img.shields.io/badge/Bolna_AI-Voice_agents-F97316?style=flat-square)](https://bolna.ai/)

<br/>

<a href="https://cdn.jsdelivr.net/gh/AdarshShukla1001/collectiq-ai-dashboard@main/docs/demo/collectiq-demo.mp4">
  <img src="docs/demo/preview.gif" width="880" alt="CollectIQ demo: a customer calls about a late order, the assistant suggests calling the supplier, and the answer comes back after one approval" />
</a>

### [▶ Watch the full demo](https://cdn.jsdelivr.net/gh/AdarshShukla1001/collectiq-ai-dashboard@main/docs/demo/collectiq-demo.mp4)

1 min 49 s, with voice and subtitles · [Subtitle file](docs/demo/collectiq-demo.srt)

<sub>Recorded in the real app with sample data. The people are made up and the voices are computer-made.</sub>

<br/>

[What it does](#what-it-does) · [Screens](#screens) · [Try it](#try-it-in-two-minutes) · [How it works](#how-it-works) · [Setup](#setup) · [API](#api-reference) · [Roadmap](#roadmap)

</div>

---

## What it does

| | |
|---|---|
| ☎️ **Answers your phone** | Finds out who is calling, what they want and how urgent it is, and ends spam calls politely |
| ✅ **Suggests the next step** | Turns each call into tasks, draft replies, payments and meetings. It calls someone only after you approve |
| 📣 **Runs campaigns** | Loan reminders, lead calls and feedback questions, with unanswered calls tried again |
| 🧾 **Tracks complaints** | Each one gets a deadline, and the customer can be called to check that it is solved |
| 🎯 **Sorts new leads** | Asks what they need and marks them hot, warm or cold |
| 💸 **Follows every loan** | Shows what is due, promised, disputed or paid, and flags broken promises |

## Screens

<table>
  <tr>
    <td width="50%"><img src="docs/demo/today.jpg" alt="Today screen with a summary, suggested calls and payments" /><br/><b>Today</b>: what happened and what needs you</td>
    <td width="50%"><img src="docs/demo/campaign.jpg" alt="A loan reminder campaign while it is running" /><br/><b>Campaigns</b>: each call, live</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/demo/leads.jpg" alt="Leads board with hot and cold leads" /><br/><b>Leads</b>: from new to won</td>
    <td width="50%"><img src="docs/demo/dashboard.jpg" alt="Dashboard with call volume and outcomes" /><br/><b>Dashboard</b>: calls, promises and outcomes</td>
  </tr>
</table>

## Try it in two minutes

No accounts, no keys, and no phone rings. You need Node.js 20 or newer.

```bash
git clone https://github.com/AdarshShukla1001/collectiq-ai-dashboard.git
cd collectiq-ai-dashboard
npm install
npm run dev
```

Open <http://localhost:3000>. Without any keys the app starts with sample data. Once it is connected to Supabase, choose **Look around with sample data** on the sign-in page instead.

---

## How it works

```mermaid
flowchart TD
    You([You]) -->|approve a call or<br/>start a campaign| App[React app]
    App --> API[Vercel functions]
    API -->|place the call| Bolna[Bolna voice agents]
    Bolna <-->|talk| Person([Customer, supplier<br/>or borrower])
    Bolna -->|transcript and result| Hook[Webhook]
    Hook --> DB[(Supabase)]
    DB -->|live updates| App
```

1. You approve a suggested call, start a campaign, or someone calls you.
2. A Bolna voice agent has the conversation.
3. When the call ends, Bolna sends the transcript and result to the webhook.
4. The result is saved in Supabase, and the open app updates by itself.

Three Bolna agents share one webhook, which tells them apart by `agent_id`:

| Agent | Environment variable | Job |
|---|---|---|
| Collections | `BOLNA_AGENT_ID` | Payment reminder campaigns |
| Founder Assistant - Errand | `BOLNA_ERRAND_AGENT_ID` | Calls someone with a goal and up to three questions |
| Founder Assistant - Front Desk | `BOLNA_FRONT_DESK_AGENT_ID` | Answers incoming calls |

In Bolna, each agent needs the webhook URL and the `x-webhook-secret` header. To let the front desk recognise callers, choose **Use your internal APIs** as its inbound data source, with the URL `https://<your-app>/api/inbound-context` and `INBOUND_CONTEXT_TOKEN` as the bearer token. The steps are in [Bolna and schedule setup](docs/BOLNA_SETUP.md).

### Built with

| Layer | Technology |
|---|---|
| App | React 19, TypeScript, Vite, Tailwind CSS, Recharts |
| Server | Vercel serverless functions |
| Database and live updates | Supabase (PostgreSQL and Realtime) |
| Voice calls | Bolna AI |
| Tests | Vitest and PGlite |

---

## Database schema

<details>
<summary><b>Show the main tables</b></summary>

Hosted on Supabase PostgreSQL. Uses foreign-key constraints, check constraints for state validation, and a materialized view for sub-millisecond KPI aggregation.

```mermaid
erDiagram
    campaigns {
        uuid        id              PK
        text        campaign_name
        text        status          "draft | running | paused | completed"
        integer     total_customers
        integer     completed_calls
        integer     ptp_count
        numeric     total_ptp_amount
        integer     connect_rate
        timestamptz created_at
    }

    calls {
        uuid        id              PK
        uuid        campaign_id     FK
        text        borrower_name
        text        phone_number
        text        loan_account
        numeric     overdue_amount
        date        due_date
        text        call_status     "queued | initiated | calling | completed | failed | no_answer | skipped"
        text        call_outcome    "ptp_confirmed | disputed | callback_requested | escalate | no_answer | failed"
        date        ptp_date
        numeric     ptp_amount
        text        transcript
        text        summary
        text        sentiment       "cooperative | frustrated | neutral"
        integer     duration_seconds
        text        bolna_call_id
        timestamptz created_at
    }

    campaigns ||--o{ calls : "contains"
```

The founder assistant has its own tables: `contacts`, `assistant_calls` (one row per call in or out) and `items` (payments, drafts, tasks and meetings, at most one of each kind per call). `matters` holds complaints and leads, `loans` holds each loan once however many campaigns it is in, and `call_campaigns` holds campaigns that put questions to people.

### Schema Notes

- **`campaigns`** — Batch-level collection runs. Metrics (`ptp_count`, `connect_rate`, etc.) are updated incrementally as calls complete.
- **`calls`** — Unified borrower + call record. Stores the full dialogue transcript, AI-generated summary, sentiment classification, and PTP commitment details alongside call metadata.
- **`campaign_metrics` View** — Aggregates per-campaign KPIs (connect rate, PTP conversion ratio, average duration, cash collection projection) for instant dashboard queries without expensive runtime joins.

The schema lives in `supabase/migrations`. Apply it with `npx supabase db push --remote` (preview with `--dry-run`). Only signed-in users can read or change campaign and call data.

</details>

---

## API reference

All endpoints are Vercel Serverless Functions. Server-side keys (`BOLNA_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) are never exposed to the client bundle.

---

### Loans and campaigns

All of these need a signed-in user and send JSON.

| Endpoint | Job |
|---|---|
| `POST /api/loans` | `{action: "upload", name, rows}` adds loans and makes a campaign. `{id, action: "paid" \| "due"}` changes one loan |
| `POST /api/campaigns` | `{kind: "loan" \| "people", id, action: "start" \| "pause"}`. `{action: "create", type, name, goal, questions, contact_ids}` makes a campaign that asks people questions |
| `POST /api/calls` | `{call_id}` places one loan call |
| `GET /api/cron/campaigns` | Retries unanswered calls and continues campaigns. Needs `CRON_SECRET` as a bearer token. See [Bolna and schedule setup](docs/BOLNA_SETUP.md) |

The server places the calls, three at a time, from 9 AM to 7 PM India time. Unanswered calls are tried up to three times, two hours apart. Paid loans, disputed loans and people marked **Do not call** are skipped.

### Complaints and leads

| Request to `POST /api/cases` | Job |
|---|---|
| `{action: "create", type, contact_id or name and phone, …}` | Adds a complaint or a lead |
| `{action: "import", type, rows}` | Adds up to 200 from a CSV file |
| `{id, action: "move", stage}` | Moves it to another stage |
| `{id, action: "edit", title, priority}` | Changes the title or how urgent it is |
| `{id, action: "check"}` | Calls the customer to ask whether the complaint is solved |

---

### Founder assistant endpoints

| Endpoint | Access | Job |
|---|---|---|
| `POST /api/assistant-calls` | Signed in | Makes a call. Takes `id` (a new UUID), `goal`, `questions`, and `contact_id` or `name` and `phone` |
| `POST /api/items` | Signed in | Takes `id` and `action`: `approve`, `keep`, `edit`, `dismiss`, `done`, `broken` or `reopen`. Approving twice places one call |
| `GET /api/inbound-context` | Bearer token | Tells Bolna who is calling, from `contact_number` |

---

### `POST /api/webhook/bolna` — Inbound Call Outcome Webhook

Called by the Bolna engine on call termination. Requires the shared secret in an `x-webhook-secret` header (401 without it), writes outcome data and transcript to Supabase, and triggers the Realtime broadcast.

**Request**
```json
{
  "id": "bolna-execution-uuid-12345",
  "status": "completed",
  "transcript": "Agent: Namaste Rajesh ji, aapka ₹45,000 ka loan outstanding hai...\nBorrower: Haan, main parso pay kar dunga.",
  "summary": "Borrower committed to pay ₹45,000 on 2026-05-22.",
  "conversation_duration": 45,
  "extracted_data": {
    "Collections": {
      "call_outcome": { "objective": "PTP_Confirmed", "status": "completed" },
      "ptp_date": { "subjective": "2026-05-22", "status": "completed" },
      "ptp_amount": { "subjective": "45000", "status": "completed" }
    }
  }
}
```

**Response `200 OK`**
```json
{
  "success": true
}
```

---

## Loan call outcomes

| Outcome | Meaning | What happens next |
|---|---|---|
| ✅ `ptp_confirmed` | They promised to pay on a date | The loan shows the promised date and amount |
| ⚠️ `disputed` | They say the loan or the amount is wrong | A complaint opens, and reminder calls stop until it is solved |
| 🔁 `callback_requested` | They asked for a call at another time | Shown on the call and the dashboard |
| 🔺 `escalate` | A person should take over | Shown on the call and the dashboard |
| 📵 `no_answer` | Nobody picked up | Tried up to three times, two hours apart |
| ❌ `failed` | The call could not be placed | The error is saved with the call |

---

## Setup

### Prerequisites

- Node.js 20+
- npm 10+
- A [Supabase](https://supabase.com) project
- A [Bolna AI](https://bolna.ai) account with an agent configured
- [Vercel CLI](https://vercel.com/docs/cli) (recommended for local API testing)

---

### 1. Clone and Install

```bash
git clone https://github.com/AdarshShukla1001/collectiq-ai-dashboard.git
cd collectiq-ai-dashboard
npm install
```

### 2. Initialize the Database

1. Run `npx supabase login`, then `npx supabase link --project-ref <your-project-ref>`
2. Preview with `npx supabase db push --remote --dry-run`, then run it without `--dry-run`
3. Create your sign-in user in the Supabase dashboard under **Authentication → Users**

This creates the tables, the `campaign_metrics` view and the access rules, and turns on live updates.

### 3. Configure Environment Variables

Copy `.env.local.example` to `.env.local` and fill it in:

```env
# ── Supabase (browser-safe, Vite-prefixed) ──────────────────────────────────
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI...

# ── Supabase (server-side only, used in Vercel Functions) ───────────────────
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI...

# ── Bolna AI (server-side only, never exposed to the browser bundle) ────────
BOLNA_API_KEY=bn-your-bolna-api-key
BOLNA_AGENT_ID=your-voice-agent-uuid
BOLNA_WEBHOOK_SECRET=your-shared-webhook-secret-token
BOLNA_ERRAND_AGENT_ID=your-errand-agent-uuid
BOLNA_FRONT_DESK_AGENT_ID=your-front-desk-agent-uuid
INBOUND_CONTEXT_TOKEN=a-long-random-value

# ── Scheduled campaign check ────────────────────────────────────────────────
CRON_SECRET=another-long-random-value
```

> [!WARNING]
> `BOLNA_API_KEY`, `BOLNA_AGENT_ID`, and `SUPABASE_SERVICE_ROLE_KEY` are **server-side only**. They must never carry the `VITE_` prefix and must never be imported in any client-side module.

### 4. Start the Development Server

```bash
# Runs the app and its API endpoints together
npm run dev

# Checks
npm test
npm run lint
```

Vite is configured to run on **port 3000** (`vite.config.ts`).

---

### Local Webhook Tunneling

To receive Bolna webhook callbacks on your local machine, expose your dev server via a secure tunnel:

```bash
# Install ngrok
npm install -g ngrok

# Expose port 3000
ngrok http 3000
# → https://a1b2-34-56-78.ngrok-free.app
```

Then set your webhook URL in the Bolna dashboard:
```
https://a1b2-34-56-78.ngrok-free.app/api/webhook/bolna
```

In the same **Webhook Configuration** card, turn on **Add headers** and add `x-webhook-secret` with the value of `BOLNA_WEBHOOK_SECRET` from your `.env.local`. Requests without it are rejected.

---

## CSV upload format

Columns are matched by name, so common alternatives work and the order does not matter.

**Template:**
```csv
name,phone,loan_account,overdue_amount,due_date,language,bucket
Rajesh Kumar,9876543210,LN2024001,45000,2026-11-15,hindi,31-60
Priya Sharma,9123456789,LN2024002,18500,2026-11-10,english,0-30
Amit Patel,9988776655,LN2024003,125000,2026-10-28,hindi,61-90
Sneha Gupta,9876512345,LN2024004,67000,2026-11-05,english,31-60
```

**Supported header aliases:**

| Field | Accepted Column Names |
|-------|-----------------------|
| Name | `name`, `borrower_name`, `customer_name`, `full_name` |
| Phone | `phone`, `phone_number`, `mobile`, `contact`, `mobile_number` |
| Loan Account | `loan_account`, `account_no`, `loan_id`, `account_id` |
| Overdue Amount | `overdue_amount`, `amount`, `outstanding`, `due_amount`, `pending_amount` |
| Due Date | `due_date`, `payment_date`, `date_due`, `expected_date` |

---

## Roadmap

| Feature | Description | Status |
|---------|-------------|--------|
| **Immutable Audit Ledger** | SHA-256 hash-chained consent log per NBFC regulatory guidelines. Exportable as certified PDFs for RBI audits with 7-year retention. | Planned |
| **WhatsApp PTP Confirmations** | Auto-sends a WhatsApp message with payment gateway link immediately after a successful PTP call. | Planned |
| **Role-Based Access Control** | Granular permissions for managers, supervisors, and auditors with Supabase Auth integration. | Planned |
| **Campaign Analytics Export** | One-click PDF/Excel export of campaign performance reports for management review. | Planned |

---

## Project structure

```
collectiq-ai-dashboard/
├── api/             # Vercel functions: calls, campaigns, cases, loans, webhook, cron
│   └── _lib/        # Shared server rules
├── src/
│   ├── pages/       # One file per screen
│   ├── components/  # Interface parts
│   ├── hooks/       # Live data and actions
│   └── lib/         # Supabase client, sample data, CSV reading
├── supabase/        # Database migrations and settings
├── tests/           # Vitest tests
└── docs/            # Plans, Bolna setup and the demo video
```

---

## Contributing

CollectIQ is proprietary software. External contributions are not accepted at this time. Internal contributors should follow the branching strategy and PR guidelines documented in the internal engineering wiki.

---

## License

**CollectIQ is Private Proprietary Software.**

All rights reserved. © 2026 CollectIQ. Unauthorized copying, distribution, modification, or reproduction of any part of this codebase — in whole or in part — is strictly prohibited without prior written consent from the authors.

---

<div align="center">

It makes the calls. You make the decisions.

**[⬆ Back to top](#-collectiq)**

</div>
