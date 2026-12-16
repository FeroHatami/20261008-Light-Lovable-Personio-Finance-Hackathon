# PLAN FIRST, DO NOT BUILD YET

Before writing any code, review this entire spec and do the following:
1. Ask me as many clarifying questions as you need. I will answer all of them. Group them by module and make them specific.
2. Flag anything that is unclear, contradictory, missing or risky, especially the Light API integration, the email inbox scanning, and anything that writes data back to Light.
3. Propose a phased build plan that follows the build order at the bottom of this spec. Each phase must be testable on its own.
4. Wait for my approval before building anything. When I approve, I will tell you to build one phase at a time. Do not build ahead.

Context: Light's API documentation is already connected to this project, and I have admin access to the Light account. Use the real Light API and real data from the start. Do not use mock data unless a specific endpoint is unavailable, and if so, tell me. Never write anything to Light unless it is a draft that I have approved.

---

# Build: Finance Process Intelligence Cockpit (Celonis-style) on top of Light

## Vision
A process-mining-style overview dashboard for a small finance team. It shows how money, invoices, orders and expenses actually flow through the business, where they get stuck, how long each step takes, and where each flow is likely to go next. Every insight leads to an action that is written back to Light (the accounting system, via its API) after one-click user approval.

Design: clean, data-dense, dark/light themes, Celonis-like visuals (node-and-edge process maps, thickness = volume, color = delay/risk). Use Lovable Cloud for auth, database, edge functions and AI.

## Core principle: AI never writes to Light without approval
Every AI-generated draft (email, invoice, PO, payment delay) goes into an Approval Queue. The user approves with one click, and the action is logged in an audit trail.

---

## 0. Process Overview Dashboard (home screen)
An interactive process map with three connected flows:
1. Order-to-Cash: Order → Fulfillment → Invoice → Reminder/Dunning → Payment → Cash
2. Procure-to-Pay: Low stock → Purchase Order → Vendor bill → Payment
3. Expense-to-Tax: Email/receipt → Expense detected → Deduction → Quarterly tax filing

Each step (node) shows: item count, € value, average time spent, and a bottleneck/risk color.
Each connection (edge) shows: volume, average transition time, and the most common routes taken (process variants).
Features:
- Click a node to drill into the underlying invoices/orders/bills.
- A "Predicted route" overlay shows where open items are likely to go and when (e.g. "Acme invoice #204: likely paid in 18 days").
- A KPI strip: cash position, 12-week outlook, overdue €, average days-to-pay, next tax deadline.
- Alerts panel: e.g. "You'll be short in week 6."
- A timeline filter (this week / quarter / custom).

## 1. Cash Flow Forecast & Payment Velocity Engine (foundation for everything)
- Pull all receivables and payables from Light.
- Compute real payment velocity per customer from history (e.g. "Acme pays 18 days late on average"), plus reliability score and variance.
- Forecast cash 4–12 weeks ahead using weighted collection probabilities (not just due dates).
- Week-by-week chart with a shortfall warning banner.
- Show the expected payment date per invoice, with a confidence range.

## 2. Predictive "What-If" Stress-Test Cockpit
Built on the module 1 forecast. Light only reports history; this models the future.
- Interactive sliders: delay all/selected collections by N days, immediate X% revenue drop, unexpected one-off expense (e.g. €20k), "top 3 customers pay 30 days late".
- Hiring/spend scenarios: "Can we afford 2 hires next month given current payment velocity?"
- Live side-by-side chart: baseline vs scenario, with the week the balance goes negative.
- AI action recommendations that go to the Approval Queue and are written back to Light, e.g. "Delay vendor bill #104 by 10 days and chase invoice #204 to avoid a cash dip in week 4."
- Save and compare named scenarios.

## 3. Collections Autopilot (AI Dunning, Chasing & Negotiation Agent)
- Daily "who to chase today" ranking by amount, days overdue and customer payment behavior.
- AI drafts context-aware reminder emails, with tone escalating from friendly nudge to firm notice.
- One-click approve and send. Automatically log the follow-up and track the cadence (next-touch dates).
- Negotiation tools Light lacks:
  - Dynamic early-payment discounts (e.g. "Pay within 48h for 2% off"), with a guardrail on minimum margin.
  - Structured installment plans.
  - A self-service customer portal link for dispute forms and for accepting discounts or plans.
- Feeds back into the forecast: promised payment dates and plans update the predictions.

## 4. Invoice Creation from Anything
- Input: pasted email, uploaded contract/PDF, or a quick note ("bill Acme 40 hours at €120").
- AI extracts customer, line items, quantities, rates, tax and due date, and creates a draft invoice in Light for review and sending.
- Flags missing or ambiguous fields instead of guessing.

## 5. Inventory, Orders & Automated Reordering
- Product catalog synced from Light's `products` list, plus real-time stock quantities stored in Lovable Cloud.
- Order-to-Invoice pipeline: when an order is marked fulfilled, auto-generate the sales invoice in Light and decrement stock.
- Automated reordering: when stock falls below a per-product safety level, draft a Purchase Order to the vendor in Light (via Approval Queue).
- Reorder suggestions are cash-aware (checks the forecast before recommending the order timing).

## 6. Email Tax & Expense Checker (quarterly deductions)
- Connect the company inbox and scan for receipts, invoices, flight bookings and other expense evidence.
- Detect deductible expenses (including flights and travel), categorize them, and match them against what's already booked in Light.
- Flag missing receipts and duplicates.
- Quarterly tax view: deductible total per category, estimated tax saved, and a ready-to-export summary for the accountant, with a deadline countdown.
- Appears as the Expense-to-Tax flow on the process map.

## 7. Ask Your Finances (chat)
- Plain-language chat answered from live Light data, e.g. "Who are my slowest payers?" or "How much did we invoice in Q3 vs Q2?"
- Answers include a small chart/table and a link to the source records.
- Can launch actions ("chase the top 3 overdue") that go to the Approval Queue.

---

## Cross-cutting
- Approval Queue and audit log (what the AI proposed, who approved, what was written to Light).
- Light integration layer: customers, invoices, bills, products, POs; read, plus write-back of drafts only.
- Roles: owner, finance, viewer.
- Build order: Light sync → module 1 (forecast) → process map dashboard → modules 3 and 2 → modules 4, 5, 6, 7.