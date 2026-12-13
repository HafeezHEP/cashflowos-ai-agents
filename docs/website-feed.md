# Website feed: sending sales, enquiries and visitors to the HEP dashboard

For whoever builds the owner's websites (the digital product store, the unit trust
agent site, later the physical store), including future Claude sessions. Every sale,
sign-up/enquiry and daily visitor count goes into the dashboard through **one** endpoint.

```
POST https://cashflowos-ai-agents-psi.vercel.app/api/ingest
Authorization: Bearer hep_live_XXXX
Content-Type: application/json
```

## 1. Get the keys

Each website has **two** keys. Both are shown **once** when made; the dashboard keeps
only their sha256 hash and last 4 characters.

| Key | Looks like | Can send | Where it lives |
|-----|-----------|----------|----------------|
| **Server key** | `hep_live_` + 43 chars | `sale`, `lead`, `visitors` | **Secret.** The website's server environment only, e.g. `HEP_API_KEY`. Never in a web page, never committed. |
| **Form key** | `hep_form_` + 32 chars | `lead` only (anything else gets 403 "This key can only send enquiries") | **Public.** Fine inside a web page's enquiry/sign-up form. |

1. In the dashboard open **Marketing → Websites & Sales Feed** (`/websites`).
2. Add the website (name, business, web address, kind) if it is not there yet.
3. Press **Create server key** (and **Create form key** if a web page sends enquiries itself). Copy each.

A lost or leaked key: press its **Replace** button. The old key stops working at once.
To stop a site sending anything: edit it and set Status to **Paused** (requests get 403).

## 2. Where to send from

| Event      | Key | Send from | Why |
|------------|-----|-----------|-----|
| `sale`     | server | **The website's server only**, after the payment provider confirms payment (webhook / success callback) | It records money and pings the owner on Telegram. |
| `visitors` | server | Server (a daily job) | One number per day. |
| `lead`     | form (browser) or server | The web page (CORS is open to any origin) or your server | Enquiry / sign-up forms. |

The form key is public by design: the worst anyone can do with it is send fake enquiries.
Those are limited to 120 a minute per key and 10 a minute per visitor IP; if it gets abused,
replace the form key. As an extra guard, sales from a browser (requests with an `Origin`
header) are refused even with the server key, so a server key pasted into a page by mistake
cannot record sales from there. Server-side code must not set an `Origin` header.

## 3. Events

Every body is a JSON object, **max 10 KB**, with an `event` field.

### `sale` → Cash In (status paid) + Telegram ping

| Field           | Required | Rules |
|-----------------|----------|-------|
| `order_id`      | yes | text/number, max 100 chars. **Idempotent**: the same `order_id` from the same website is saved once; a repeat returns `200 {"ok":true,"id":…, "duplicate":true}`. Retries are safe. |
| `amount`        | yes | a JSON **number** in RM, 0 to 1,000,000 (rounded to sen) |
| `product`       | yes | max 200 chars |
| `customer_name` | no  | max 120 chars |
| `email`         | no  | valid email, max 254 |
| `currency`      | no  | only `"MYR"` is accepted |
| `paid_at`       | no  | `YYYY-MM-DD` or an ISO time; stored as the Malaysian (UTC+8) day. Default: today. Not in the future. |

Stored as a `cash_in` row: title `"<site>: <product>"`, `status 'paid'`, `due_date` = paid day,
`meta.customer`, `meta.email`, `meta.business` (from the website), `meta.website_id`,
`meta.order_id`, `meta.product`, `meta.source = 'website'`.
Telegram: `💰 New sale — <site>: <product> RM x (<customer>)`.

### `lead` → Pipeline (status new)

| Field      | Required | Rules |
|------------|----------|-------|
| `name`     | yes | max 120 |
| `email`    | no  | valid email |
| `phone`    | no  | 6 to 30 chars of digits, spaces, `+ - ( ) .` |
| `message`  | no  | max 2000 (saved as the lead's notes) |
| `interest` | no  | max 200, e.g. "Free consultation" |

Stored as a `lead` row: `status 'new'`, `meta.source = 'Website: <site>'`, `meta.email`,
`meta.phone`, `meta.interest`, `meta.business`, `meta.website_id`. A one-line Telegram ping is sent.

### `visitors` → daily traffic

| Field   | Required | Rules |
|---------|----------|-------|
| `date`  | yes | `YYYY-MM-DD` (Malaysian day), within the last 400 days, not in the future |
| `count` | yes | whole number, 0 to 10,000,000 |

One `traffic` row per website per day. Sending the same day again **replaces** the number
(it never adds), so send the day's total, e.g. yesterday's count from your analytics once a day.

## 4. Responses

| Status | Body | Meaning |
|--------|------|---------|
| 200 | `{"ok":true,"id":123}` | saved (`"duplicate":true` for a repeated sale) |
| 400 | `{"ok":false,"error":"…"}` | a field is missing or invalid (the message says which) |
| 401 | `{"ok":false,"error":"Missing or invalid API key."}` | wrong / missing / replaced key |
| 403 | `{"ok":false,"error":"…"}` | website paused, the form key used for a sale/visitors, or a sale sent from a browser |
| 413 | | body over 10 KB |
| 429 | | over 120 requests a minute for this key (or 10 enquiries a minute from one IP); wait and retry |
| 500/503 | | dashboard problem; retry later (sales are safe to retry) |

`OPTIONS` (CORS preflight) answers 204 and allows `POST` from any origin with the
`Authorization` and `Content-Type` headers.

## 5. Examples

curl (test from a terminal):

```bash
curl -X POST https://cashflowos-ai-agents-psi.vercel.app/api/ingest \
  -H "Authorization: Bearer hep_live_XXXX" \
  -H "Content-Type: application/json" \
  -d '{"event":"sale","order_id":"ORD-1001","amount":49.90,"product":"Starter e-book","customer_name":"Aisyah","email":"aisyah@example.com","currency":"MYR"}'
```

Node (the website's server):

```js
async function sendToHEP(payload) {
  const res = await fetch('https://cashflowos-ai-agents-psi.vercel.app/api/ingest', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.HEP_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return res.json()
}

// In the payment-success webhook:
await sendToHEP({ event: 'sale', order_id: order.id, amount: order.totalRM, product: order.itemName,
  customer_name: order.name, email: order.email, currency: 'MYR', paid_at: order.paidAt })

// A daily job (e.g. 00:15 MYT) with yesterday's visitors:
await sendToHEP({ event: 'visitors', date: '2026-12-12', count: 342 })
```

Browser enquiry form (leads only, **form key** `hep_form_XXXX`): see the "How to connect your
website" panel on `/websites` for a copy-paste HTML + script snippet. It needs JavaScript (an
HTML form cannot send the `Authorization` header). The core of it:

```js
await fetch('https://cashflowos-ai-agents-psi.vercel.app/api/ingest', {
  method: 'POST',
  headers: { Authorization: 'Bearer hep_form_XXXX', 'Content-Type': 'application/json' },
  body: JSON.stringify({ event: 'lead', name, email, phone, message, interest: 'Free consultation' }),
})
```

Tips:
- Do not let a failed call break the customer's checkout: send in the background, log the
  error, and retry later. Sales are idempotent, so a retry never double-counts.
- Use the real order number as `order_id`, not something random per attempt.
- Amounts are numbers (`49.9`), not strings (`"49.90"`).

## 6. For dashboard developers

- Logic: `lib/websites.ts` (`handleIngest(key, body, deps, opts)`), route: `app/api/ingest/route.ts`,
  page: `app/websites/`, key button: `app/_actions/websites.ts`.
- Tests without a server: `node --env-file=.env scripts/test-ingest.mjs` (makes and deletes a temporary site).
- Sample data: `node --env-file=.env scripts/seed-round2-web.mjs`.
- Key hashes: `meta.key_hash`/`meta.key_hint` (server) and `meta.form_key_hash`/`meta.form_key_hint` (form).
  Lookup compares the request key's sha256 against both hashes of every website in constant time.
- `last_event_at` is written only if both key hashes are unchanged since read, so a stamp can never
  put back a key that was just replaced.
- The rate limits are in memory per server instance (a speed bump, not a guarantee).
- Optional, recommended once: a unique index makes duplicate-sale protection race-proof
  (the code already treats a unique violation as a duplicate):

```sql
create unique index if not exists records_website_order_uniq
  on records ((meta->>'website_id'), (meta->>'order_id'))
  where category = 'cash_in' and meta ? 'order_id' and meta ? 'website_id';
```
