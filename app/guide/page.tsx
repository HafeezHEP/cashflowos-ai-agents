import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

// The How-to Guide — the staff training page. Every signed-in person can read it.
export default async function Guide() {
  const user = await requireUser()
  if (user.portalCustomerId) redirect('/portal')
  return (
    <div className="guide">
      <h1 className="ph">How-to Guide</h1>
      <p className="cap">How High End Point&apos;s business OS works — read this first, {user.displayName || user.username}.</p>

      <h2>1. The big idea</h2>
      <p>
        Everything the business does is kept in one place: who might buy, who bought, what we sell, who works here,
        what we are owed and what we spent. Keep it up to date here and the Dashboard, the charts and the Telegram
        bot all stay right automatically.
      </p>

      <h2>2. The menu</h2>
      <dl className="guide-menu">
        <div><dt>Overview</dt><dd><b>Dashboard</b> — today&apos;s greeting, Cash In / Cash Out, the sales funnel and charts.</dd></div>
        <div><dt>Marketing</dt><dd><b>Leads</b> (people who might buy) · <b>Customers</b> (people who bought) · <b>Content</b> (posts, reels, ads and their views).</dd></div>
        <div><dt>Operations</dt><dd><b>Tasks</b> (to-dos with deadlines) · <b>Inventory</b> (products with stock, and services) · <b>Staff / HR</b> (team, leave, salary) · <b>Purchase Orders</b> (buying from suppliers) · <b>Documents</b> (licences, contracts, insurance and renewal dates).</dd></div>
        <div><dt>Finance</dt><dd><b>Cash In</b> (money received or owed to us) · <b>Cash Out</b> (expenses) · <b>Invoices &amp; Quotes</b> · <b>Payroll</b> (monthly payslips) · <b>Approvals</b> (things the bot wants a YES for).</dd></div>
        <div><dt>Robot</dt><dd><b>AI Employees</b> (what each AI helper does) · <b>Vault</b> (receipt and document photos).</dd></div>
      </dl>
      <p>Tap a group name (Marketing, Operations, Finance…) to open or close it. You only see the tabs the Admin has given you. If you need another tab, ask the Admin.</p>

      <h2>3. The daily flow</h2>
      <div className="flow">
        <span>Content</span><i>→</i><span>Lead</span><i>→</i><span>Appointment</span><i>→</i><span>Quote</span><i>→</i>
        <span>Invoice</span><i>→</i><span>Paid → Cash In</span><i>→</i><span>Customer</span>
      </div>
      <ol>
        <li><b>New enquiry?</b> Add it in <b>Leads</b> with where it came from. Move it along: new → contacted → appointment → closed.</li>
        <li><b>Customer wants a price?</b> In <b>Invoices &amp; Quotes</b>, add a Quote (number like <code>QT-2026-015</code>).</li>
        <li><b>They accept?</b> Press <b>Make invoice</b> on the quote. The invoice is created, due in 14 days.</li>
        <li><b>They pay?</b> Press <b>Mark paid</b> on the invoice. The money appears in <b>Cash In</b> automatically.</li>
        <li><b>Spent money?</b> Add it in <b>Cash Out</b>, or send the receipt photo to the Telegram bot.</li>
        <li><b>Sold stock?</b> Update the number in <b>Inventory</b>. Anything at its re-order level turns red.</li>
        <li><b>Buying stock?</b> In <b>Purchase Orders</b>, add a PO. When the goods arrive press <b>Received</b> (stock goes up in Inventory); when you pay the supplier press <b>Paid</b> (it lands in Cash Out).</li>
        <li><b>Month end?</b> In <b>Payroll</b>, press <b>Run payroll</b> — a draft payslip is made for everyone in Staff / HR with EPF, SOCSO and EIS worked out. Edit allowances or deductions, then press <b>Approve &amp; pay</b> (it lands in Cash Out). Tap a net pay to open the payslip.</li>
        <li><b>Licence or contract?</b> Add it in <b>Documents</b> with its expiry date — it warns you 60 days before.</li>
      </ol>

      <h2>4. Adding, changing, deleting</h2>
      <ul>
        <li>Use <b>Add …</b> at the top right of a tab. Use the pencil to edit a row and the bin to delete it.</li>
        <li>If you don&apos;t see these buttons, you have view-only access on that tab.</li>
        <li>Money amounts are in RM. Dates use the calendar picker.</li>
      </ul>

      <h2>5. Customer portal</h2>
      <p>
        Customers can have their own login (Admin tab → Customer portal logins). They only see their own quotes,
        invoices and balance, and can press <b>Accept quote</b>. When they accept, a task appears for the team to make
        the invoice (Invoices &amp; Quotes → <b>Make invoice</b>). They can&apos;t see anything else in the app.
      </p>

      <h2>6. Sample data</h2>
      <p>
        Rows with a small grey <span className="pill sample">Sample</span> tag are practice data so you can learn the app
        and see how a full year looks. Feel free to try editing them. When real data is in, the Admin removes all
        samples with one button (Admin tab → Sample data). Real rows are never touched.
      </p>

      <h2>7. The Telegram bot</h2>
      <p>Chat to the bot in plain English or Malay. Examples:</p>
      <ul>
        <li><i>&quot;How much cash in this month?&quot;</i> · <i>&quot;Who owes me?&quot;</i> · <i>&quot;What needs my attention today?&quot;</i></li>
        <li><i>&quot;Stock left for gift box?&quot;</i> · <i>&quot;What&apos;s low on stock?&quot;</i></li>
        <li><i>&quot;Any unpaid invoices?&quot;</i> · <i>&quot;Make a quote for Lai Holdings, 2 workshops, RM5,000&quot;</i></li>
        <li><i>&quot;Who is on leave?&quot;</i> · <i>&quot;Which licences expire soon?&quot;</i></li>
        <li><i>&quot;Any late deliveries?&quot;</i> · <i>&quot;How much was November payroll?&quot;</i></li>
        <li><i>&quot;Add task: call supplier Friday&quot;</i> · <i>&quot;Log RM45 Grab&quot;</i> · send a receipt photo</li>
      </ul>
      <p>
        <b>Safety:</b> small, undoable things (a task, a lead, a small expense) the bot just does and gives you an
        <code>/undo</code>. Anything touching money or records of truth (income, marking paid, a quote, changing stock)
        it only <i>proposes</i> — nothing happens until someone taps ✅ Approve. It never messages customers by itself.
      </p>

      <h2>8. Growing the OS</h2>
      <p>
        New tabs follow the same pattern as these: one list, an Add button, a few numbers on top, a Sample tag for
        practice rows, and an Admin switch for who can see it. New tabs start hidden from staff until the Admin
        grants access.
      </p>
    </div>
  )
}
