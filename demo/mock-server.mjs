// Local demo backend: a tiny in-memory stand-in for Supabase (auth + PostgREST subset), the Light sandbox API and
// the Lovable AI Gateway. ALL DATA IS SYNTHETIC and AI answers are canned. For recording the README demo only.
import http from "node:http";
import { randomUUID, randomBytes } from "node:crypto";

const PORT = Number(process.env.DEMO_MOCK_PORT ?? 54321);
const DEMO_EMAIL = "demo@flowcockpit.app";
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? "demo-password";
const USER = {
  id: "11111111-1111-4111-8111-111111111111",
  email: DEMO_EMAIL,
  aud: "authenticated",
  role: "authenticated",
  user_metadata: { display_name: "Demo judge" },
  app_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
};
// supabase-js decodes the access token, so it must be JWT-shaped. Unsigned and accepted only by this mock.
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const TOKEN = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER.id, role: "authenticated", aud: "authenticated", email: DEMO_EMAIL, exp: 4102444800 })}.demo-signature`;

// ---------- seeded RNG + date helpers ----------
let s = 42;
const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const day = 86400000;
const iso = (offset) => new Date(Date.now() + offset * day).toISOString().slice(0, 10);

// ---------- synthetic Light data (amounts in cents) ----------
const customers = [
  "Nordlicht Logistik",
  "AeroRoute Corporate Travel",
  "Brightwave Media",
  "Kestrel Robotics",
  "Harbor & Finch Legal",
  "Solstice Energy",
  "Pinecone Labs",
  "Meridian Foods",
  "Tidewater Marine",
  "Alder Health Group",
  "Copperline Studios",
  "Vantage Retail",
].map((name, i) => ({
  id: `cus_${i + 1}`,
  name,
  email: `ap@${name.toLowerCase().replace(/[^a-z]/g, "")}.example`,
}));
// reliability: avg days late per customer
const lateBy = [3, 38, 12, 55, 8, 70, 20, 5, 44, 15, 28, 62];
const invoices = [];
let n = 1000;
for (const [ci, c] of customers.entries()) {
  const count = 3 + Math.floor(rnd() * 4);
  for (let k = 0; k < count; k++) {
    const issued = -(10 + Math.floor(rnd() * 170));
    const terms = pick([14, 30, 30, 45]);
    const due = issued + terms;
    const amount = Math.round((900 + rnd() * 14000) / 10) * 10 * 100;
    const paysAt = due + lateBy[ci] + Math.round((rnd() - 0.5) * 10);
    let state,
      payments = [];
    if (paysAt < 0 && rnd() > 0.15) {
      state = "PAID";
      payments = [{ amount, paymentDate: iso(paysAt) }];
    } else if (paysAt < 0) {
      state = "PARTIALLY_PAID";
      payments = [{ amount: Math.round(amount * 0.5), paymentDate: iso(paysAt) }];
    } else if (issued > -3 && rnd() > 0.5) state = "DRAFT";
    else state = "OPEN";
    invoices.push({
      id: `inv_${n}`,
      invoiceNumber: state === "DRAFT" ? null : `INV-${n}`,
      customerId: c.id,
      description: pick([
        "Consulting services",
        "Platform subscription",
        "Implementation project",
        "Support retainer",
        "Hardware delivery",
      ]),
      amount,
      currency: "EUR",
      state,
      invoiceDate: iso(issued),
      dueDate: iso(due),
      createdAt: new Date(Date.now() + issued * day).toISOString(),
      openedAt: state === "DRAFT" ? null : new Date(Date.now() + (issued + 1) * day).toISOString(),
      _payments: payments,
    });
    n++;
  }
}
const vendors = [
  "CloudHost GmbH",
  "Office Supply Co",
  "Legal Counsel LLP",
  "Travel Desk",
  "Payroll Services",
].map((name, i) => ({ id: `ven_${i + 1}`, vendorId: `ven_${i + 1}`, name }));
const products = [
  ["Consulting hour", 12000],
  ["Platform seat", 4900],
  ["Implementation package", 450000],
  ["Support retainer", 90000],
].map(([name, p], i) => ({ id: `prd_${i + 1}`, name, pricings: [{ amount: p, currency: "EUR" }] }));
const purchaseOrders = vendors.slice(0, 3).map((v, i) => ({
  id: `po_${i + 1}`,
  state: i ? "OPEN" : "DRAFT",
  totalAmount: 250000 + i * 180000,
  purchaseOrderDate: iso(-20 - i * 9),
  vendorId: v.id,
}));
const expenses = Array.from({ length: 14 }, (_, i) => ({
  id: `exp_${i + 1}`,
  status: pick(["APPROVED", "APPROVED", "PENDING"]),
  performedDate: iso(-5 - i * 6),
  billingCurrency: "EUR",
  lineItems: [
    {
      description: pick([
        "Train ticket",
        "Client dinner",
        "Software license",
        "Hotel Berlin",
        "Taxi",
      ]),
      billingAmount: Math.round(2000 + rnd() * 40000),
    },
  ],
}));
const bills = Array.from({ length: 24 }, (_, i) => {
  const v = vendors[i % vendors.length];
  return {
    id: `bill_${i + 1}`,
    invoiceNumber: `B-${200 + i}`,
    vendor: { name: v.name },
    state: i % 4 === 0 ? "PAID" : "OPEN",
    amount: Math.round(80000 + rnd() * 600000),
    currency: "EUR",
    issuedDate: iso(-60 + i * 2),
    dueDate: iso(-30 + i * 3),
    createdAt: new Date(Date.now() + (-60 + i * 2) * day).toISOString(),
  };
});
const bankAccounts = [{ id: "bank_1", name: "Operating account", currency: "EUR" }];

// ---------- in-memory database (what the app's own Supabase tables would hold) ----------
const now = () => new Date().toISOString();
const db = {
  settings: [
    { user_id: USER.id, starting_cash: 180000, monthly_fixed_costs: 42000, updated_at: now() },
  ],
  stock: [
    ["prd_1", "Consulting hour", 40, 25, "ven_1", 60],
    ["prd_2", "Platform seat", 12, 20, "ven_1", 22],
    ["prd_3", "Implementation package", 3, 2, "ven_5", 2100],
  ].map(([product_id, product_name, quantity, safety_level, vendor_id, unit_cost]) => ({
    id: randomUUID(),
    user_id: USER.id,
    product_id,
    product_name,
    quantity,
    safety_level,
    vendor_id,
    unit_cost,
  })),
  orders: [
    {
      id: randomUUID(),
      user_id: USER.id,
      customer_id: "cus_4",
      customer_name: "Kestrel Robotics",
      product_id: "prd_2",
      product_name: "Platform seat",
      quantity: 8,
      unit_price: 49,
      currency: "EUR",
      status: "open",
      created_at: now(),
      fulfilled_at: null,
    },
  ],
  approvals: [
    {
      id: randomUUID(),
      user_id: USER.id,
      kind: "reminder_email",
      title: "Reminder to Solstice Energy",
      summary: "Firm notice, 70 days late on average",
      payload: {
        invoiceId: "inv_1000",
        customer: "Solstice Energy",
        tone: "firm notice",
        subject: "Overdue invoice",
        body: "Dear Solstice team, our records show an open invoice past its due date. Please see the invoice for payment details.\n\nAccounts Receivable",
      },
      source: "collections",
      status: "pending",
      result: null,
      created_at: now(),
      decided_at: null,
    },
    {
      id: randomUUID(),
      user_id: USER.id,
      kind: "draft_invoice",
      title: "Invoice AeroRoute Corporate Travel, March consulting",
      summary: "Drafted from an email",
      payload: {
        customerId: "cus_2",
        customer: "AeroRoute Corporate Travel",
        currency: "EUR",
        netTerms: 14,
        description: "March consulting",
        lines: [
          { description: "Consulting", quantity: 40, unitPrice: 120 },
          { description: "Setup fee", quantity: 1, unitPrice: 500 },
        ],
      },
      source: "invoice-from-anything",
      status: "pending",
      result: null,
      created_at: now(),
      decided_at: null,
    },
  ],
  audit_log: [
    {
      id: randomUUID(),
      user_id: USER.id,
      action: "approval.approved",
      detail: { title: "Draft PO CloudHost", result: { state: "DRAFT" } },
      created_at: now(),
    },
  ],
  follow_ups: [],
  scenarios: [],
  expense_checks: [],
  portal_links: [],
};
const defaults = {
  approvals: { status: "pending", payload: {}, result: null, decided_at: null },
  orders: { status: "open", currency: "EUR", fulfilled_at: null },
  portal_links: {
    discount_pct: 0,
    discount_hours: 48,
    installments: 0,
    response: null,
    response_note: null,
    responded_at: null,
  },
};

// ---------- PostgREST subset ----------
function filterRows(rows, params) {
  let out = rows;
  for (const [k, v] of params) {
    if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)) continue;
    const m = /^(eq|in|neq|gte|lte|is)\.(.*)$/.exec(v);
    if (!m) continue;
    const [, op, val] = m;
    out = out.filter((r) => {
      const x = String(r[k]);
      if (op === "eq") return x === val;
      if (op === "neq") return x !== val;
      if (op === "in")
        return val
          .replace(/^\(|\)$/g, "")
          .split(",")
          .map((q) => q.replace(/^"|"$/g, ""))
          .includes(x);
      if (op === "gte") return r[k] >= val;
      if (op === "lte") return r[k] <= val;
      if (op === "is") return String(r[k] ?? null) === val;
      return true;
    });
  }
  const order = params.get("order");
  if (order) {
    const [col, dir] = order.split(".");
    out = [...out].sort(
      (a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (dir === "desc" ? -1 : 1),
    );
  }
  const limit = params.get("limit");
  if (limit) out = out.slice(0, Number(limit));
  return out;
}
function rpc(fn, args) {
  const row = db.portal_links.find((r) => r.token === args._token);
  if (fn === "get_portal") return row ? [row] : [];
  if (fn === "respond_portal") {
    if (!row) return { error: "Link not found" };
    if (row.response) return { error: "A response was already submitted." };
    Object.assign(row, {
      response: args._response,
      response_note: args._note,
      responded_at: now(),
    });
    db.audit_log.push({
      id: randomUUID(),
      user_id: USER.id,
      action: `portal.${args._response}`,
      detail: { invoice_id: row.invoice_id, customer: row.customer },
      created_at: now(),
    });
    return true;
  }
  return { error: "unknown rpc" };
}

// ---------- AI gateway (canned) ----------
function aiAnswer(body) {
  const name = body.text?.format?.name;
  if (name === "email")
    return JSON.stringify({
      subject: "Friendly reminder: invoice overdue",
      body: "Hello,\n\nOur records show an invoice that is past its due date. Could you let us know when we can expect payment? Please see the invoice for payment details.\n\nThank you,\nAccounts Receivable",
    });
  if (name === "invoice")
    return JSON.stringify({
      customerName: "AeroRoute Corporate Travel",
      currency: "EUR",
      invoiceDate: iso(0),
      netTerms: 14,
      description: "March consulting",
      lines: [
        { description: "Consulting (40 hours)", quantity: 40, unitPrice: 120 },
        { description: "One-off setup fee", quantity: 1, unitPrice: 500 },
      ],
      missing: [],
    });
  if (name === "actions")
    return JSON.stringify({
      actions: [
        {
          title: "Chase the largest overdue invoices this week",
          reason:
            "The slowest payers hold most of the overdue balance; collecting them first closes the dip.",
          invoiceId: null,
        },
        {
          title: "Offer a 2% early-payment discount to the top open invoices",
          reason: "Pulls cash forward by roughly the average delay.",
          invoiceId: null,
        },
        {
          title: "Defer discretionary spend by two weeks",
          reason: "Keeps the balance positive through the low point.",
          invoiceId: null,
        },
      ],
    });
  if (name === "receipt")
    return JSON.stringify({
      vendor: "SAS Scandinavian Airlines",
      date: "2026-09-12",
      amount: 1890,
      currency: "DKK",
      category: "Travel – flights",
      deductible: true,
      reason: "Business travel for a client workshop is generally deductible; keep the receipt.",
    });
  return "**Demo answer (canned, not a live AI call).**\n\n- Open receivables are concentrated in a few slow-paying customers.\n- The cockpit's Collections page ranks them by amount and lateness.";
}
function sse(res, text) {
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  res.write(`data: ${JSON.stringify({ type: "response.output_text.delta", delta: text })}\n\n`);
  res.write(`data: ${JSON.stringify({ type: "response.output_text.done", text })}\n\n`);
  res.write("data: [DONE]\n\n");
  res.end();
}

// ---------- server ----------
const json = (res, code, body, h = {}) => {
  res.writeHead(code, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    ...h,
  });
  res.end(JSON.stringify(body));
};
const page = (arr, u) => {
  const lim = Number(u.searchParams.get("limit") ?? 100),
    off = Number(u.searchParams.get("offset") ?? 0);
  return { records: arr.slice(off, off + lim), hasMore: off + lim < arr.length };
};
const stripInternal = ({ _payments, ...r }) => r;

http
  .createServer(async (req, res) => {
    const u = new URL(req.url, "http://x");
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString();
    let body = {};
    try {
      body = raw ? JSON.parse(raw) : {};
    } catch {
      /* empty */
    }
    const p = u.pathname;
    if (req.method === "OPTIONS")
      return json(
        res,
        204,
        {},
        { "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" },
      );

    // Light
    if (p.startsWith("/light/")) {
      const path = p.slice(7);
      if (req.method === "POST")
        return json(res, 200, { id: `new_${randomBytes(4).toString("hex")}`, state: "DRAFT" });
      if (path === "invoice-receivables")
        return json(res, 200, page(invoices.map(stripInternal), u));
      let m = /^invoice-receivables\/(.+)\/payments$/.exec(path);
      if (m) return json(res, 200, invoices.find((i) => i.id === m[1])?._payments ?? []);
      if (path === "customers") return json(res, 200, page(customers, u));
      if (path === "vendors") return json(res, 200, page(vendors, u));
      if (path === "products") return json(res, 200, page(products, u));
      if (path === "purchase-orders") return json(res, 200, page(purchaseOrders, u));
      if (path === "expenses") return json(res, 200, page(expenses, u));
      if (path === "bff/invoice-payables") return json(res, 200, page(bills, u));
      if (path === "bank-accounts") return json(res, 200, bankAccounts);
      if (/^bank-accounts\/.+\/balance$/.test(path))
        return json(res, 200, { bankBalance: 24350000, currency: "EUR" });
      return json(res, 404, { message: "not found" });
    }
    // AI
    if (p === "/ai/v1/responses") return sse(res, aiAnswer(body));
    // Auth
    if (p === "/auth/v1/token") {
      if (body.email === DEMO_EMAIL && body.password === DEMO_PASSWORD)
        return json(res, 200, {
          access_token: TOKEN,
          refresh_token: "demo-refresh",
          token_type: "bearer",
          expires_in: 86400,
          expires_at: Math.floor(Date.now() / 1000) + 86400,
          user: USER,
        });
      return json(res, 400, {
        error: "invalid_grant",
        error_description: "Invalid login credentials",
      });
    }
    if (p === "/auth/v1/user")
      return (req.headers.authorization ?? "") === `Bearer ${TOKEN}`
        ? json(res, 200, USER)
        : json(res, 401, { message: "invalid JWT" });
    if (p === "/auth/v1/logout") return json(res, 204, {});
    // REST
    if (p.startsWith("/rest/v1/rpc/")) {
      const r = rpc(p.slice(13), body);
      return r?.error ? json(res, 400, { message: r.error }) : json(res, 200, r);
    }
    if (p.startsWith("/rest/v1/")) {
      const t = p.slice(9);
      const rows = db[t];
      if (!rows) return json(res, 404, { message: `no table ${t}` });
      const single = (req.headers.accept ?? "").includes("vnd.pgrst.object");
      const reply = (list, code = 200) =>
        single
          ? list.length === 1
            ? json(res, code, list[0])
            : json(res, 406, { message: "JSON object requested, multiple (or no) rows returned" })
          : json(res, code, list);
      if (req.method === "GET") return reply(filterRows(rows, u.searchParams));
      if (req.method === "POST") {
        const items = (Array.isArray(body) ? body : [body]).map((b) => {
          const r = {
            id: randomUUID(),
            user_id: USER.id,
            created_at: now(),
            ...(defaults[t] ?? {}),
            ...b,
          };
          if (t === "portal_links") r.token = randomBytes(18).toString("hex");
          return r;
        });
        const merge = (req.headers.prefer ?? "").includes("merge-duplicates");
        for (const r of items) {
          const ex = merge
            ? rows.find((x) =>
                t === "settings"
                  ? x.user_id === r.user_id
                  : x.user_id === r.user_id && x.product_id === r.product_id,
              )
            : null;
          if (ex) Object.assign(ex, r, { id: ex.id });
          else rows.push(r);
        }
        return (req.headers.prefer ?? "").includes("return=representation")
          ? reply(items, 201)
          : json(res, 201, null);
      }
      if (req.method === "PATCH") {
        const hit = filterRows(rows, u.searchParams);
        hit.forEach((r) => Object.assign(r, body));
        return (req.headers.prefer ?? "").includes("return=representation")
          ? reply(hit)
          : json(res, 204, null);
      }
      if (req.method === "DELETE") {
        filterRows(rows, u.searchParams).forEach((r) => rows.splice(rows.indexOf(r), 1));
        return json(res, 204, null);
      }
    }
    json(res, 404, { message: "not found", path: p });
  })
  .listen(PORT, "127.0.0.1", () => console.log(`demo mock listening on ${PORT}`));
