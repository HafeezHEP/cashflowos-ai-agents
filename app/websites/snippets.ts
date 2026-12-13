// Copy-paste examples for the "How to connect your website" panel.
// Kept in step with docs/website-feed.md. The key is always a placeholder.

export const INGEST_URL = 'https://cashflowos-ai-agents-psi.vercel.app/api/ingest'
const KEY = 'hep_live_XXXX'
const FORM_KEY = 'hep_form_XXXX'

export const CURL_SNIPPET = `curl -X POST ${INGEST_URL} \\
  -H "Authorization: Bearer ${KEY}" \\
  -H "Content-Type: application/json" \\
  -d '{"event":"sale","order_id":"ORD-1001","amount":49.90,"product":"Starter e-book","customer_name":"Aisyah","email":"aisyah@example.com","currency":"MYR"}'`

export const NODE_SNIPPET = `// On your website's SERVER (never in the browser), right after a payment succeeds.
// Put the key in an environment variable: HEP_API_KEY=${KEY}
async function sendToHEP(payload) {
  const res = await fetch('${INGEST_URL}', {
    method: 'POST',
    headers: {
      Authorization: \`Bearer \${process.env.HEP_API_KEY}\`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })
  return res.json() // { ok: true, id: 123 } or { ok: false, error: '…' }
}

// A sale (sending the same order_id again is safe: it is only saved once)
await sendToHEP({ event: 'sale', order_id: 'ORD-1001', amount: 49.9, product: 'Starter e-book',
  customer_name: 'Aisyah', email: 'aisyah@example.com', currency: 'MYR', paid_at: new Date().toISOString() })

// Yesterday's visitors (sending the same day again replaces the number)
await sendToHEP({ event: 'visitors', date: '2026-12-12', count: 342 })`

export const HTML_SNIPPET = `<!-- Enquiry / sign-up form. Uses the public FORM key (enquiries only).
     Never put the server key (hep_live_…) in a web page. -->
<form id="hep-lead">
  <input name="name" placeholder="Your name" required maxlength="120">
  <input name="email" type="email" placeholder="Email" maxlength="254">
  <input name="phone" placeholder="Phone" maxlength="30">
  <textarea name="message" placeholder="How can we help?" maxlength="2000"></textarea>
  <input type="hidden" name="interest" value="Free consultation">
  <button type="submit">Send</button>
  <p id="hep-lead-msg"></p>
</form>
<script>
document.getElementById('hep-lead').addEventListener('submit', async (e) => {
  e.preventDefault()
  const data = Object.fromEntries(new FormData(e.target))
  const msg = document.getElementById('hep-lead-msg')
  try {
    const res = await fetch('${INGEST_URL}', {
      method: 'POST',
      headers: { Authorization: 'Bearer ${FORM_KEY}', 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'lead', ...data }),
    })
    const out = await res.json()
    msg.textContent = out.ok ? 'Thank you! We will be in touch soon.' : 'Sorry, something went wrong. Please try again.'
    if (out.ok) e.target.reset()
  } catch { msg.textContent = 'Sorry, something went wrong. Please try again.' }
})
</script>`
