# Switching on complaints, leads and campaigns

Do these in order. The app will not load with a real account until step 1 is done.

## 1. Update the database

Preview the changes, then apply them.

```bash
npx supabase db push --remote --dry-run
```

```bash
npx supabase db push --remote
```

## 2. Deploy, with one new secret

Set `CRON_SECRET` in Vercel to a long random value, then deploy.

## 3. Check campaigns every 10 minutes

Each finished call starts the next one. This check handles what that cannot: retries after two hours, starting again at 9 AM, and calls whose result never arrived.

In Supabase, open **Integrations → Cron** and make a job that runs every 10 minutes (`*/10 * * * *`) and sends an HTTP `GET` request:

- **URL:** `https://<your-app>/api/cron/campaigns`
- **Header:** `Authorization: Bearer <CRON_SECRET>`

Vercel's free plan runs scheduled jobs only once a day, so it is too slow for this.

## 4. Add the questions Bolna answers after each call

Without these, complaints and leads from calls are not noticed. Disputed loans still open complaints.

Add to the **Assistant** category of both the front desk and errand agents. Where there are choices, use exactly these values.

| Name | Choices | What it answers |
|---|---|---|
| `case_type` | Complaint, Lead, Other, Unclear | Complaint: the caller reports a problem they want fixed. Lead: they want a loan or ask to be contacted about one. Asking politely about a loan they already have is Other |
| `complaint_category` | Payment, Loan_Terms, Service, Staff_Behaviour, Fraud, Other, Unclear | What the complaint is about |
| `severity` | Urgent, Normal, Low, Unclear | Urgent: money is missing, fraud, threats, or a deadline within a day. When in doubt, Normal |
| `problem_solved` | Yes, No, Unclear | Only when the assistant asked whether a problem is solved. Yes needs a clear yes, not just "okay" or "thank you" |
| `lead_need` | Text | What they need the loan for, in a few words |
| `lead_amount` | Text | How much they want, in their own words |
| `lead_timing` | Text | When they need it |
| `lead_score` | Hot, Warm, Cold, Unclear | Hot: a clear need, an amount, and within a month. Warm: a real need, but no amount or date. Cold: not now |
| `lead_score_reason` | Text | One short sentence on why |
| `do_not_call` | Yes, No, Unclear | Yes only when they ask not to be called again. "I'm busy now" is No |

Text answers should be `NA` when the call did not cover them.

Add to the **Collections** category of the loan agent: `do_not_call`, with the same choices and meaning.

## 5. Adjust what the agents say

- **Front desk:** when someone reports a problem, ask what happened, when, and what they want done. When someone wants a loan, ask what for, how much and when. If `{open_complaint}` is not empty, ask whether they are calling about it.
- **Both:** never promise a refund, waiver, approval or interest rate. If someone asks not to be called again, agree and end the call.

## 6. Try it on your own phone

1. Call the front desk and report a problem. It should appear under **Complaints**.
2. Approve the suggested call, with your own number as the person who can solve it.
3. Approve the call back to the customer and say it is solved. The complaint should move to **Solved**.
4. Upload a CSV with one loan and your number, and run the campaign.

Before calling customers, check India's rules on automated, debt collection and marketing calls. Lead campaigns may need people's consent first.
