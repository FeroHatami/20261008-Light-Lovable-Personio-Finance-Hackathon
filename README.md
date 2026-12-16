# Flow Cockpit

**A finance cockpit on top of the [Light](https://light.inc) ERP for small finance teams: it shows how cash really moves, which customers to chase, and what happens to your runway if they pay late. A person approves every write before it reaches Light.**

## At a glance

| | |
| --- | --- |
| **Event** | Light × Lovable × Personio Finance Hackathon, 2026-10-08 |
| **Stack** | TanStack Start (React 19, Vite, Nitro), Tailwind CSS v4, Recharts, Supabase Postgres (Lovable Cloud), Lovable AI Gateway, Light REST API (sandbox) |
| **Status** | Archived hackathon prototype. Builds, lints clean and passes its routing test. The real backends need credentials, so there is no public live link; a local demo with synthetic data is included (see below). |
| **Licence** | MIT |

## Demo

![Looping demo of Flow Cockpit: process map, collections, what-if, forecast, invoice from text, approval queue](docs/media/demo.gif)

> **This demo uses synthetic data.** It was recorded from the real app running locally against a mock backend
> (`demo/`) because the real Supabase, Light and AI Gateway credentials are not part of this repository. The
> customers, invoices and amounts are generated, and the AI answers are canned. The label "Live from Light" in the
> UI describes the real product, not this recording. See [demo/README.md](demo/README.md) to reproduce it.

## The problem

Small finance teams see what already happened (reports, balance sheets) but not what is about to happen. They cannot easily answer: *Who will actually pay late? Will we be short in week 6? What if our three biggest customers pay 30 days late?* And chasing overdue invoices, re-typing invoices from emails and answering ad-hoc questions eat time that should go to cash.

## The solution

Flow Cockpit reads live data from Light, computes forward-looking cash views on top of it, and lets AI draft the routine work. Nothing is written to Light until someone approves it in a queue.

| Part | Problem | How it is solved | Code | Tests |
| --- | --- | --- | --- | --- |
| **Overview / process map** | You cannot see where money gets stuck | Builds nodes, edges and variants for order-to-cash, procure-to-pay and expense-to-tax from Light invoices plus local orders, stock and expense checks | `src/lib/process.ts`, `src/components/ProcessMap.tsx`, `src/routes/index.tsx` | none |
| **Payment velocity and 12-week forecast** | Due dates are not payment dates | Per customer: average days late and spread from paid and overdue invoices; expected payment date and probability per open invoice; weekly inflow/outflow roll-up | `src/lib/analytics.ts`, `src/routes/forecast.tsx` | none |
| **What-if stress test** | No way to test "top customers pay late" or "two hires" | Scenario sliders (collection delay, revenue drop, one-off cost, late top customers, hires) re-run the forecast; saved scenarios compared side by side; AI proposes counter-measures | `src/lib/analytics.ts`, `src/routes/what-if.tsx`, `src/lib/ai.functions.ts` | none |
| **Collections** | Deciding whom to chase and writing reminders | Overdue invoices ranked by amount and lateness; AI drafts reminders at four tones (friendly nudge to final notice); customer portal link | `src/routes/collections.tsx`, `src/lib/ai.functions.ts` | none |
| **Customer portal** | Customers cannot respond without an account | Tokenised public page: accept early-payment discount, pick installments or dispute, via token-checked `SECURITY DEFINER` database functions | `src/routes/portal.$token.tsx`, `drizzle/migrations/0001_portal_public_rpc.sql` | none |
| **Invoice from anything** | Re-typing invoices from emails and PDFs | Paste text or upload a PDF; AI extracts a structured draft into the approval queue; the approved draft is created in Light | `src/routes/new-invoice.tsx`, `src/lib/pdf-text.ts`, `src/lib/app.functions.ts` | none |
| **Ask your finances** | Ad-hoc questions need an analyst | Natural-language Q&A answered only from the live Light snapshot | `src/routes/ask.tsx`, `src/lib/ai.functions.ts` | none |
| **Approval queue and audit log** | AI must not write unsupervised | Every draft (invoice, purchase order, reminder, recommendation) waits for a click; every decision is logged | `src/components/ApprovalQueue.tsx`, `src/lib/app.functions.ts` | none |
| **Inventory, orders, expense and tax checker** | Reordering, billing from orders, receipts and deductions | Stock and order tables in the app database; a fulfilled order queues a draft invoice; receipts are classified and matched against Light expenses | `src/routes/inventory.tsx`, `src/routes/expenses.tsx` | none |

The only automated test is a routing smoke test (`src/test/app-routing.test.tsx`).

## Screenshots

All screenshots show the same synthetic demo data.

| Overview and process map | Collections |
| --- | --- |
| ![Overview](docs/media/overview.png) | ![Collections with an AI-drafted reminder](docs/media/collections-work-it.png) |
| **What-if stress test** | **Forecast and payment velocity** |
| ![What-if](docs/media/what-if.png) | ![Forecast](docs/media/forecast.png) |
| **Invoice from anything** | **Approval queue** |
| ![Invoice from anything](docs/media/invoice-from-anything.png) | ![Approval queue](docs/media/approvals.png) |

## Architecture

```mermaid
flowchart LR
    U[Browser<br/>React 19 + TanStack Router] -->|server functions| S[TanStack Start server<br/>Nitro]
    S -->|REST, Basic auth<br/>key stays server-side| L[(Light ERP<br/>sandbox API)]
    S -->|JSON-schema prompts| A[Lovable AI Gateway]
    S -->|RLS as signed-in user| D[(Supabase Postgres<br/>Lovable Cloud)]
    P[Customer portal<br/>public page] -->|token-checked RPC| D
    S --> Q{{Approval queue}}
    Q -->|only after a click:<br/>draft invoice / draft PO| L
    D --- Q
```

**Key design decision:** Light is the system of record and is read live, while a separate app database holds only what Light does not (approvals, audit log, scenarios, portal links, stock, orders). The AI can only *propose*: its output lands in the approval queue, and approved items are created in Light as **drafts**. The Light key never reaches the browser, no destructive actions are exposed, and reminder emails are never sent.

## Run

Requirements: Node 20 or newer (checked with Node 26.7 and npm 11). A `bun.lock` is included, but Bun was not tested.

```sh
cp .env.example .env    # fill in the values, see the table below
npm install
npm run dev             # Vite prints the local URL
```

Environment variables (names only, descriptions in [.env.example](.env.example)):

`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_PROJECT_ID`, `LIGHT_API_KEY`, `LOVABLE_API_KEY`, `DEMO_PASSWORD`, `LOVABLE_DB_MIGRATION_URL` (migrations only).

Without the Supabase variables every page returns HTTP 500 with "Missing Supabase environment variable(s)".

**No keys? Run the demo instead.** `demo/` contains a local mock of Supabase, Light and the AI Gateway with synthetic data, so the whole UI works without credentials. The commands are in [demo/README.md](demo/README.md).

Database: apply `drizzle/migrations/0000_cockpit_core.sql` and `0001_portal_public_rpc.sql` to a Postgres with Supabase auth, then create the demo user used by "Continue as demo user".

Checks:

```sh
npm test            # passes (1 test)
npm run build       # passes
npx tsc --noEmit    # passes
npm run lint        # passes
```

## Deploy

The original deployment ran on Lovable (Lovable Cloud for the database and auth). The deployed URL was not recorded in this repository, so no live link is given. To deploy it yourself:

1. Create a Supabase project and apply the two migrations.
2. Set the environment variables above on your host (never commit them).
3. `npm run build`. The build passes and produces a Nitro server bundle (the Lovable Vite config defaults to a Cloudflare target). Deploy that output with your host's Nitro/TanStack Start instructions.

Only the build was run. Nothing was deployed to a hosting provider while archiving this project.

## Repository map

| Path | Content |
| --- | --- |
| `src/routes/` | Pages (file-based routing): overview, collections, what-if, forecast, new-invoice, ask, portal, plus inventory, expenses, invoices, approvals, audit, health, portal-links |
| `src/components/` | App shell, process map, approval queue, UI kit and shadcn components |
| `src/lib/` | Light client, snapshot loader, analytics, process model, AI helpers, server functions, auth and DB helpers |
| `src/integrations/supabase/` | Generated Supabase client, auth middleware and types |
| `drizzle/migrations/` | SQL schema, row-level-security policies and portal functions |
| `supabase/` | Supabase project config |
| `docs/` | Original feature list, pitch notes and the original build prompt (`docs/history/`), plus the README media (`docs/media/`) |
| `demo/` | Local mock backend, Playwright recording script and env for the synthetic-data demo |
| `AGENTS.md` | Notes for AI coding agents working on the project (generated by Lovable) |

## What is real and what is not

**Real**
- Light data is read live from the Light sandbox API: invoices, customers, vendors, products, purchase orders, expenses, vendor bills and bank accounts.
- Payment velocity, expected payment dates, the 12-week forecast, the process map and the scenarios are computed in the app from that data.
- Approved invoices and purchase orders are created in Light as drafts through the REST API.
- AI features (reminders, invoice extraction, Q&A, recommendations, receipt classification) call the Lovable AI Gateway.
- Row-level security protects the app tables; the portal only works through token-checked functions.

**Estimated or assumed**
- Opening cash is an editable assumption (default €150,000), because the sandbox ledger has no opening balance.
- Currency conversion uses a fixed table of rates in `src/lib/types.ts`, not live rates.
- Payment probabilities use fixed overdue thresholds, and payment speed is rough because the sandbox has few paid invoices.
- The tax deadline is a fixed rule (the 10th after quarter end); deductibility is an AI suggestion, not tax advice.
- Light's vendor-bill list returns about 100 of 104 records because of paging limits.

**Mocked, scripted or limited**
- "Use example" buttons fill in sample texts. The data behind the real app is Light sandbox data, not a real company.
- The demo GIF and screenshots come from `demo/`: synthetic data, canned AI answers, a mock Supabase. They show the UI and the calculations, not a live Light account.
- Reminder emails are drafted and logged only; nothing is sent to customers.
- Stock and orders live in the app database, not in Light.
- Demo access is one shared demo account (`demo@flowcockpit.app`), with the password held server-side.

**Not solved**
- No mailbox connection: receipts are pasted or uploaded ("Inbox connection isn't set up yet" in the app).
- Test coverage is a single routing test, with no tests for the analytics or the Light writes.
- No live deployment link. The demo media is synthetic (see above).

## What I would do next

- Unit tests for the analytics (velocity, forecast, scenarios) and for the approval-to-Light writes.
- Read the real opening balance from a bank feed instead of an assumption.
- Connect a mailbox for receipts and send approved reminders through a real email provider.
- Replace the fixed FX table with live rates.
- Make lint and tests part of CI.
- Record the demo again against a real Light sandbox account.

## Licence

MIT. See [LICENSE](LICENSE).
