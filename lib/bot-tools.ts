import 'server-only'
import type { Rec } from './records'
import { rm, todayISO, getFunnel } from './records'
import { isQuote, isOverdueInvoice } from './invoices'
import { matchAccount, saveWeeklyNumbers, fmtNum, type WeekEntry } from './social'

// 🔒 Don't edit — this keeps your robot safe.
// The Jarvis bot's HANDS. Instead of dumping your whole table into the prompt,
// Claude picks ONE of these small tools, the server runs it against your records,
// and the result comes back grounded. This IS the foundational agent loop:
//   Claude decides → the server runs the tool → Claude reads the result → answers.
// Cheaper (no full-table dumps), and money answers are always grounded in a real
// query, never guessed.
//
// Every tool here is READ-ONLY. None of them writes a row, sends a message, or
// moves money — Jarvis answers questions; it never acts. (Acting is the HITL
// engine's job, behind an approval.)
// ONE exception (Round 2): log_social_followers saves the owner's weekly follower
// counts (social_stat rows + the account's follower number) — the same write the
// /social form does, no money involved, and fixable on /social. It is async, so it
// runs through runBotToolAsync() below, not runBotTool().

// The tool schema handed to Claude. `escalate` is the human escape hatch: Claude
// calls it (instead of guessing) when the user is stuck, frustrated, or asks for
// something outside these read tools.
export const BOT_TOOLS = [
  {
    name: 'get_cash_summary',
    description:
      'Get cash in, cash out, net, and how much is still owed to the owner, for a time window. ' +
      'Use this for ANY money total question ("how much cash in this week?", "what\'s my net this month?", "who owes me?").',
    input_schema: {
      type: 'object' as const,
      properties: {
        period: {
          type: 'string',
          enum: ['week', 'month', 'all'],
          description: 'week = last 7 days, month = last 30 days, all = everything. Default all.',
        },
      },
    },
  },
  {
    name: 'list_overdue',
    description:
      'List everything past its due date and not yet done/paid — overdue invoices, tasks, follow-ups.',
    input_schema: { type: 'object' as const, properties: {} },
  },
  {
    name: 'get_funnel',
    description:
      'The whole-business funnel/pipeline: Views → Leads → Appointments → Closed → Nurture, with ' +
      'stage-to-stage conversion %, plus total open-pipeline RM value. Use for "how\'s my pipeline?", ' +
      '"pipeline value?", "how many leads / appointments?".',
    input_schema: { type: 'object' as const, properties: {} },
  },
  {
    name: 'list_leads',
    description:
      'List leads, optionally filtered by stage. Each lead has a deal value (RM), stage, and next step. ' +
      'Use for "show me open leads", "who\'s at appointment stage?", "what did we close?".',
    input_schema: {
      type: 'object' as const,
      properties: {
        stage: {
          type: 'string',
          enum: ['new', 'contacted', 'appointment', 'closed', 'nurture', 'open'],
          description: 'Optional. "open" = still in play (new/contacted/appointment). Omit for all.',
        },
      },
    },
  },
  {
    name: 'list_owed',
    description:
      'List unpaid money owed TO the owner (unpaid cash_in / invoices), each with how many days ' +
      'past due, plus the total outstanding. Use for "who owes me?", "total outstanding?".',
    input_schema: { type: 'object' as const, properties: {} },
  },
  {
    name: 'list_overdue_invoices',
    description:
      'Only the OVERDUE invoices (unpaid cash_in already past its due date), sorted most-late first, ' +
      'each flagged with how many days late. Use for "overdue invoices", "who\'s late paying me?".',
    input_schema: { type: 'object' as const, properties: {} },
  },
  {
    name: 'tasks_due',
    description:
      'Open tasks, optionally within a time window, sorted by deadline, with the owner from meta. ' +
      'Use for "what\'s due this week?", "what tasks are open?", "what\'s due today?".',
    input_schema: {
      type: 'object' as const,
      properties: {
        window: {
          type: 'string',
          enum: ['today', 'week', 'all'],
          description: 'today = due on/before today, week = next 7 days, all = every open task. Default week.',
        },
      },
    },
  },
  {
    name: 'content_status',
    description:
      'Content pipeline: what is posted, scheduled, or still a draft — with platform/format and ' +
      '(for posted) views. Use for "what\'s scheduled?", "what content is coming up?".',
    input_schema: { type: 'object' as const, properties: {} },
  },
  {
    name: 'who_to_followup',
    description:
      'People (customers + quiet leads) who have gone silent, ranked by how long since last contact, ' +
      'with their next step. Use for "who do I need to follow up with?", "who should I chase?".',
    input_schema: { type: 'object' as const, properties: {} },
  },
  {
    name: 'pending_vs_won',
    description:
      'Money split: RM already won (closed leads + paid cash_in) vs RM still pending (open pipeline + ' +
      'unpaid invoices), with counts. Use for "how much is pending vs won?", "what\'s in the pipeline value?".',
    input_schema: { type: 'object' as const, properties: {} },
  },
  {
    name: 'attention_today',
    description:
      'The daily triage in one call: overdue invoices + tasks due today + proposals waiting for a YES. ' +
      'Use for "what needs my attention today?", "what should I look at?".',
    input_schema: { type: 'object' as const, properties: {} },
  },
  {
    name: 'draft_followup',
    description:
      'Pull one person\'s context (last contact, company, deal, next step) so you can COMPOSE a short, ' +
      'friendly follow-up message for the OWNER to copy and send themselves. Use for "draft a follow-up ' +
      'for <name>", "write <name> a nudge". You draft the text in your reply — you NEVER send it, and you ' +
      'must never claim it was sent.',
    input_schema: {
      type: 'object' as const,
      properties: { name: { type: 'string', description: 'The person / customer / lead name to draft for.' } },
      required: ['name'],
    },
  },
  {
    name: 'search_records',
    description:
      'Find records whose title, notes, or details match a search word. Optionally filter to one ' +
      'category (cash_in, cash_out, lead, customer, content, task, doc, product, staff, invoice).',
    input_schema: {
      type: 'object' as const,
      properties: {
        query: { type: 'string', description: 'The word or name to look for.' },
        category: {
          type: 'string',
          enum: ['cash_in', 'cash_out', 'lead', 'customer', 'content', 'task', 'doc', 'product', 'staff', 'invoice', 'po', 'payroll'],
          description: 'Optional — restrict the search to one category.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'inventory_status',
    description:
      'Products and services you sell: price, stock left, re-order level, and which are LOW on stock. ' +
      'Optional name filter. Use for "stock left for X?", "what\'s low on stock?", "price of Y?", "what services do we sell?".',
    input_schema: {
      type: 'object' as const,
      properties: {
        name: { type: 'string', description: 'Optional product/service name (or part of it) to look up.' },
        low_only: { type: 'boolean', description: 'true = only items at or under their re-order level.' },
      },
    },
  },
  {
    name: 'list_invoices',
    description:
      'Quotes and invoices (the Invoices & Quotes tab): numbers, customer, total, due date, status. Filter by ' +
      'what=unpaid | overdue | quotes | paid | all, and optionally a customer. Use for "unpaid invoices?", ' +
      '"open quotes?", "what did we invoice Lai Holdings?".',
    input_schema: {
      type: 'object' as const,
      properties: {
        what: { type: 'string', enum: ['unpaid', 'overdue', 'quotes', 'paid', 'all'], description: 'Default unpaid.' },
        customer: { type: 'string', description: 'Optional customer/company name to filter.' },
      },
    },
  },
  {
    name: 'staff_overview',
    description:
      'The team (Staff / HR tab): names, roles, department, status (active, on leave, probation, resigned), leave ' +
      'days left, and total monthly payroll. Use for "who is on leave?", "how many staff?", "payroll this month?", "who handles X?".',
    input_schema: {
      type: 'object' as const,
      properties: { name: { type: 'string', description: 'Optional person name to look up.' } },
    },
  },
  {
    name: 'documents_expiring',
    description:
      'Business documents (licences, contracts, insurance) with expiry/renewal dates — expired ones and ones ' +
      'expiring within N days. Use for "which licences expire soon?", "anything to renew?", "when does the insurance expire?".',
    input_schema: {
      type: 'object' as const,
      properties: { days: { type: 'number', description: 'Look-ahead window in days. Default 60.' } },
    },
  },
  {
    name: 'list_purchase_orders',
    description:
      'Purchase orders to suppliers: number, supplier, item × qty, total, expected delivery, and whether it is received ' +
      'and/or paid. what=open (not finished) | late | to_pay | all. Use for "what are we waiting for from suppliers?", ' +
      '"any late deliveries?", "which POs do we still need to pay?".',
    input_schema: {
      type: 'object' as const,
      properties: {
        what: { type: 'string', enum: ['open', 'late', 'to_pay', 'all'], description: 'Default open.' },
        supplier: { type: 'string', description: 'Optional supplier name filter.' },
      },
    },
  },
  {
    name: 'payroll_summary',
    description:
      'Payroll for a month (YYYY-MM, default the latest month with payslips): payslip count, gross, net pay, ' +
      'EPF/SOCSO/EIS and total cost to company, plus each person\'s net pay and status. Use for "how much is payroll ' +
      'this month?", "has November payroll been paid?", "what is Aiman\'s net pay?".',
    input_schema: {
      type: 'object' as const,
      properties: { month: { type: 'string', description: 'Optional YYYY-MM.' } },
    },
  },
  {
    name: 'log_social_followers',
    description:
      'Save this week\'s social media numbers the owner typed, e.g. "IG 1250, TikTok 830" or "facebook unit trust 2100". ' +
      'One item per account: which account (platform word like IG/Instagram/FB/TikTok/YouTube/LinkedIn, or the handle, ' +
      'optionally with the business) and the follower count. It saves straight away (no approval needed — it is only ' +
      'stats) and returns what was saved; if an account is ambiguous or not found, ask the owner which one they mean.',
    input_schema: {
      type: 'object' as const,
      properties: {
        numbers: {
          type: 'array',
          description: 'One entry per account the owner gave a number for.',
          items: {
            type: 'object',
            properties: {
              account: { type: 'string', description: 'Platform word and/or handle, e.g. "IG", "tiktok", "@hep.digital", "unit trust facebook".' },
              followers: { type: 'number', description: 'Follower count now.' },
              posts: { type: 'number', description: 'Optional posts this week.' },
              reach: { type: 'number', description: 'Optional reach this week.' },
              engagement: { type: 'number', description: 'Optional likes + comments + shares this week.' },
            },
            required: ['account', 'followers'],
          },
        },
      },
      required: ['numbers'],
    },
  },
  {
    name: 'escalate',
    description:
      'Flag the human owner and stop. Use this — instead of guessing — when the user is frustrated, ' +
      'asks to talk to a human, wants something these read tools cannot do, or you have already tried ' +
      'twice and failed. Never invent an answer for a money question you cannot ground in a tool result.',
    input_schema: {
      type: 'object' as const,
      properties: { reason: { type: 'string', description: 'One short line on why you are escalating.' } },
      required: ['reason'],
    },
  },
]

const sum = (rows: Rec[]) => rows.reduce((s, r) => s + Number(r.amount || 0), 0)
const PAID = new Set(['paid', 'done', 'closed', 'reversed'])
// A lead that has left the open pipeline (won or dropped) — excluded from pipeline value.
const CLOSED_LOST = new Set(['closed', 'nurture', 'lost', 'reversed'])
// Whole days a due date is past today (>=0).
const daysLate = (due: string, today: string) =>
  Math.max(0, Math.floor((Date.parse(today) - Date.parse(due)) / 86_400_000))

// ------------------------------------------------------------
// runBotTool() — execute ONE tool against the already-fetched records. Returns a
// compact JSON string (the caller wraps it in <<<DATA…DATA>>> as untrusted data).
// `escalate` returns a sentinel the loop watches for. Never throws.
// ------------------------------------------------------------
export function runBotTool(name: string, input: any, rows: Rec[]): string {
  try {
    if (name === 'escalate') {
      return JSON.stringify({ escalated: true, reason: String(input?.reason || 'flagged') })
    }

    if (name === 'log_social_followers') {
      // Writes need the async runner (runBotToolAsync). Reaching here means the caller
      // still uses the sync path: say so honestly instead of pretending it saved.
      return JSON.stringify({
        saved: false,
        note: 'I cannot save social numbers from chat yet. Ask the owner to type them on the Social Accounts page (/social).',
      })
    }

    if (name === 'get_cash_summary') {
      const period: 'week' | 'month' | 'all' =
        input?.period === 'week' || input?.period === 'month' ? input.period : 'all'
      const days = period === 'week' ? 7 : period === 'month' ? 30 : Infinity
      const since = Date.now() - days * 86_400_000
      const inWindow = (r: Rec) =>
        !Number.isFinite(days) || new Date(r.created_at).getTime() >= since

      const cashIn = sum(rows.filter(r => r.category === 'cash_in' && inWindow(r)))
      const cashOut = sum(rows.filter(r => r.category === 'cash_out' && inWindow(r)))
      // "Who owes me" = cash_in still unpaid — outstanding regardless of the window.
      const owed = sum(rows.filter(r => r.category === 'cash_in' && !PAID.has((r.status || '').toLowerCase())))
      return JSON.stringify({
        period,
        cash_in: cashIn,
        cash_out: cashOut,
        net: cashIn - cashOut,
        owed_to_you: owed,
        display: {
          cash_in: rm(cashIn),
          cash_out: rm(cashOut),
          net: rm(cashIn - cashOut),
          owed_to_you: rm(owed),
        },
      })
    }

    if (name === 'list_overdue') {
      const today = todayISO()
      const overdue = rows
        .filter(r => r.due_date && r.due_date < today && !PAID.has((r.status || '').toLowerCase()))
        .map(r => ({
          title: r.title,
          category: r.category,
          amount: r.amount,
          due_date: r.due_date,
          status: r.status,
        }))
      return JSON.stringify({ count: overdue.length, overdue })
    }

    if (name === 'search_records') {
      const q = String(input?.query || '').toLowerCase().trim()
      const cat = input?.category
      const hits = rows
        .filter(r => (cat ? r.category === cat : true))
        .filter(r => {
          if (!q) return true
          const hay = `${r.title} ${r.notes || ''} ${JSON.stringify(r.meta || {})}`.toLowerCase()
          return hay.includes(q)
        })
        .slice(0, 25)
        .map(r => ({
          title: r.title,
          category: r.category,
          status: r.status,
          amount: r.amount,
          due_date: r.due_date,
          ...r.meta,
        }))
      return JSON.stringify({ count: hits.length, results: hits })
    }

    if (name === 'get_funnel') {
      const f = getFunnel(rows)
      const openLeads = rows.filter(r => r.category === 'lead' && !CLOSED_LOST.has((r.status || '').toLowerCase()))
      const pipelineValue = sum(openLeads)
      return JSON.stringify({
        funnel: {
          views: f.views, leads: f.leads, appointments: f.appointments,
          closed: f.closed, nurture: f.nurture,
        },
        conversion_pct: f.pct,
        open_pipeline_value: pipelineValue,
        display: { open_pipeline_value: rm(pipelineValue) },
      })
    }

    if (name === 'list_leads') {
      const stage = String(input?.stage || '').toLowerCase()
      const leads = rows.filter(r => r.category === 'lead')
      const pick =
        stage === 'open'
          ? leads.filter(r => ['new', 'contacted', 'appointment'].includes((r.status || '').toLowerCase()))
          : stage
            ? leads.filter(r => (r.status || '').toLowerCase() === stage)
            : leads
      const out = pick
        .sort((a, b) => Number(b.amount || 0) - Number(a.amount || 0))
        .map(r => ({
          name: r.meta?.customer || r.title,
          stage: r.status,
          value: r.amount,
          value_display: rm(r.amount),
          next: r.meta?.next || null,
          due_date: r.due_date,
        }))
      return JSON.stringify({ count: out.length, total_value: rm(sum(pick)), leads: out })
    }

    if (name === 'list_owed' || name === 'list_overdue_invoices') {
      const today = todayISO()
      const onlyOverdue = name === 'list_overdue_invoices'
      const unpaid = rows.filter(
        r => r.category === 'cash_in' && !PAID.has((r.status || '').toLowerCase()),
      )
      const picked = onlyOverdue ? unpaid.filter(r => r.due_date && r.due_date < today) : unpaid
      const out = picked
        .map(r => ({
          who: r.meta?.customer || r.title,
          title: r.title,
          amount: r.amount,
          amount_display: rm(r.amount),
          due_date: r.due_date,
          days_late: r.due_date && r.due_date < today ? daysLate(r.due_date, today) : 0,
        }))
        .sort((a, b) => b.days_late - a.days_late)
      return JSON.stringify({
        count: out.length,
        total_outstanding: rm(sum(picked)),
        [onlyOverdue ? 'overdue_invoices' : 'owed']: out,
      })
    }

    if (name === 'tasks_due') {
      const today = todayISO()
      const window: 'today' | 'week' | 'all' =
        input?.window === 'today' || input?.window === 'all' ? input.window : 'week'
      const weekAhead = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10)
      const openTasks = rows.filter(r => r.category === 'task' && !PAID.has((r.status || '').toLowerCase()))
      const picked = openTasks.filter(r => {
        if (window === 'all') return true
        if (!r.due_date) return false // undated tasks only show in the 'all' window
        if (window === 'today') return r.due_date <= today
        return r.due_date <= weekAhead
      })
      const out = picked
        .sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'))
        .map(r => ({ task: r.title, due_date: r.due_date, owner: r.meta?.owner || null, status: r.status }))
      return JSON.stringify({ window, count: out.length, tasks: out })
    }

    if (name === 'content_status') {
      const content = rows.filter(r => r.category === 'content')
      const byState = (s: string) =>
        content
          .filter(r => (r.status || '').toLowerCase() === s)
          .map(r => ({
            title: r.title,
            platform: r.meta?.platform || null,
            format: r.meta?.format || null,
            views: r.meta?.views ?? null,
            scheduled_for: r.due_date,
          }))
      return JSON.stringify({
        posted: byState('posted'),
        scheduled: byState('scheduled'),
        draft: byState('draft'),
      })
    }

    if (name === 'who_to_followup') {
      const today = Date.parse(todayISO())
      const people = rows.filter(
        r =>
          r.category === 'customer' ||
          (r.category === 'lead' && ['contacted', 'nurture'].includes((r.status || '').toLowerCase())),
      )
      const out = people
        .map(r => {
          // Accept either meta key — last_contact (new) or last_touch (V1/real data).
          const last = r.meta?.last_contact || r.meta?.last_touch || r.created_at?.slice(0, 10) || null
          const days = last ? Math.floor((today - Date.parse(last)) / 86_400_000) : 999
          return {
            name: r.meta?.customer || r.title,
            company: r.meta?.company || null,
            last_contact: last,
            days_since_contact: days,
            next: r.meta?.next || null,
          }
        })
        .sort((a, b) => b.days_since_contact - a.days_since_contact)
        .slice(0, 15)
      return JSON.stringify({ count: out.length, follow_up: out })
    }

    if (name === 'pending_vs_won') {
      const wonLeads = sum(rows.filter(r => r.category === 'lead' && (r.status || '').toLowerCase() === 'closed'))
      const paidIn = sum(rows.filter(r => r.category === 'cash_in' && PAID.has((r.status || '').toLowerCase())))
      const openPipe = sum(
        rows.filter(r => r.category === 'lead' && !CLOSED_LOST.has((r.status || '').toLowerCase())),
      )
      const unpaidIn = sum(rows.filter(r => r.category === 'cash_in' && !PAID.has((r.status || '').toLowerCase())))
      const won = wonLeads + paidIn
      const pending = openPipe + unpaidIn
      return JSON.stringify({
        won, pending,
        display: { won: rm(won), pending: rm(pending) },
        breakdown: {
          won: { closed_leads: rm(wonLeads), paid_invoices: rm(paidIn) },
          pending: { open_pipeline: rm(openPipe), unpaid_invoices: rm(unpaidIn) },
        },
      })
    }

    if (name === 'attention_today') {
      const today = todayISO()
      const overdueInv = rows
        .filter(r => r.category === 'cash_in' && !PAID.has((r.status || '').toLowerCase()) && r.due_date && r.due_date < today)
        .map(r => ({ what: r.title, who: r.meta?.customer || null, amount: rm(r.amount), days_late: daysLate(r.due_date!, today) }))
      const tasksToday = rows
        .filter(r => r.category === 'task' && !PAID.has((r.status || '').toLowerCase()) && r.due_date && r.due_date <= today)
        .map(r => ({ task: r.title, owner: r.meta?.owner || null, due_date: r.due_date }))
      return JSON.stringify({
        overdue_invoices: overdueInv,
        tasks_due_today: tasksToday,
        // waiting_approvals is filled by the caller (needs an async DB read); the
        // owner also sees them in the app + the morning brief.
        note: 'Proposals waiting for your YES are in the Approvals tab and your morning brief.',
        summary_counts: { overdue_invoices: overdueInv.length, tasks_due_today: tasksToday.length },
      })
    }

    if (name === 'draft_followup') {
      const q = String(input?.name || '').toLowerCase().trim()
      const person = rows.find(
        r =>
          (r.category === 'customer' || r.category === 'lead') &&
          (`${r.title} ${r.meta?.customer || ''} ${r.meta?.company || ''}`.toLowerCase().includes(q)),
      )
      if (!person) {
        return JSON.stringify({ found: false, note: `No customer or lead matching "${input?.name}". Ask the owner who they mean.` })
      }
      return JSON.stringify({
        found: true,
        name: person.meta?.customer || person.title,
        company: person.meta?.company || null,
        stage_or_status: person.status,
        deal_value: person.category === 'lead' ? rm(person.amount) : null,
        last_contact: person.meta?.last_contact || null,
        next_step: person.meta?.next || null,
        instruction:
          'Compose a SHORT, warm follow-up message (2-3 sentences) for the OWNER to copy and send. ' +
          'Do not include placeholders they must fill. NEVER say it has been sent — end your reply making clear ' +
          'it is a draft for them to send themselves.',
      })
    }

    if (name === 'inventory_status') {
      const q = String(input?.name || '').toLowerCase().trim()
      const items = rows.filter(r => r.category === 'product' && (!q || r.title.toLowerCase().includes(q)))
      const svc = (r: Rec) => String(r.meta?.kind || '').toLowerCase() === 'service'
      const tracked = (r: Rec) => !svc(r) && r.meta?.stock !== undefined && r.meta?.stock !== null && r.meta?.stock !== ''
      const low = (r: Rec) => tracked(r) && Number(r.meta.stock) <= Number(r.meta?.reorder ?? 0)
      const out = items
        .filter(r => (input?.low_only ? low(r) : true))
        .map(r => ({
          item: r.title, type: r.meta?.kind || null, code: r.meta?.sku || null, price: rm(r.amount),
          stock: tracked(r) ? Number(r.meta.stock) : null, reorder_at: tracked(r) ? Number(r.meta?.reorder ?? 0) : null,
          low_stock: low(r), status: r.status,
        }))
      return JSON.stringify({ count: out.length, low_stock_count: items.filter(low).length, items: out.slice(0, 30) })
    }

    if (name === 'list_invoices') {
      const today = todayISO()
      const what = ['overdue', 'quotes', 'paid', 'all'].includes(input?.what) ? input.what : 'unpaid'
      const cq = String(input?.customer || '').toLowerCase().trim()
      let list = rows.filter(r => r.category === 'invoice' && (!cq || r.title.toLowerCase().includes(cq)))
      if (what === 'quotes') list = list.filter(r => isQuote(r) && ['draft', 'sent'].includes(r.status))
      else if (what === 'overdue') list = list.filter(r => isOverdueInvoice(r, today))
      else if (what === 'paid') list = list.filter(r => !isQuote(r) && r.status === 'paid')
      else if (what === 'unpaid') list = list.filter(r => !isQuote(r) && !['paid', 'cancelled', 'draft'].includes(r.status))
      list.sort((a, b) => String(b.meta?.number || '').localeCompare(String(a.meta?.number || '')))
      return JSON.stringify({
        what, count: list.length, total: rm(sum(list)),
        items: list.slice(0, 25).map(r => ({
          number: r.meta?.number || null, kind: isQuote(r) ? 'quote' : 'invoice', customer: r.title,
          covers: r.meta?.items || null, total: rm(r.amount), due_date: r.due_date,
          status: isOverdueInvoice(r, today) ? 'overdue' : r.status,
        })),
      })
    }

    if (name === 'staff_overview') {
      const q = String(input?.name || '').toLowerCase().trim()
      const team = rows.filter(r => r.category === 'staff')
      const current = team.filter(r => r.status !== 'resigned')
      const pickList = q ? team.filter(r => r.title.toLowerCase().includes(q)) : current
      return JSON.stringify({
        team_size: current.length,
        on_leave: current.filter(r => r.status === 'on leave').map(r => r.title),
        monthly_payroll: rm(sum(current)),
        people: pickList.map(r => ({
          name: r.title, role: r.meta?.role || null, department: r.meta?.department || null, status: r.status,
          since: r.due_date, leave_days_left: r.meta?.leave_left ?? null, phone: r.meta?.phone || null, notes: r.notes,
        })),
      })
    }

    if (name === 'documents_expiring') {
      const today = todayISO()
      const days = Number.isFinite(Number(input?.days)) && Number(input.days) > 0 ? Number(input.days) : 60
      const docs = rows.filter(r => r.category === 'doc' && r.due_date)
      const left = (r: Rec) => Math.round((Date.parse(r.due_date!) - Date.parse(today)) / 86_400_000)
      const fmt = (r: Rec) => ({ document: r.title, type: r.meta?.type || null, ref: r.meta?.ref || null, expires: r.due_date, days_left: left(r), status: r.status, kept_by: r.meta?.holder || null })
      return JSON.stringify({
        window_days: days,
        expired: docs.filter(r => left(r) < 0).map(fmt),
        expiring_soon: docs.filter(r => left(r) >= 0 && left(r) <= days).sort((a, b) => left(a) - left(b)).map(fmt),
      })
    }

    if (name === 'list_purchase_orders') {
      const today = todayISO()
      const what = ['late', 'to_pay', 'all'].includes(input?.what) ? input.what : 'open'
      const sq = String(input?.supplier || '').toLowerCase().trim()
      let list = rows.filter(r => r.category === 'po' && (!sq || r.title.toLowerCase().includes(sq)))
      const live = (r: Rec) => !['draft', 'cancelled'].includes(r.status)
      if (what === 'open') list = list.filter(r => live(r) && r.status !== 'done')
      if (what === 'late') list = list.filter(r => live(r) && !r.meta?.received_on && !!r.due_date && r.due_date < today)
      if (what === 'to_pay') list = list.filter(r => live(r) && !r.meta?.paid_on)
      return JSON.stringify({
        what, count: list.length, total: rm(sum(list)),
        orders: list.slice(0, 25).map(r => ({
          number: r.meta?.number || null, supplier: r.title, item: r.meta?.product || null, qty: r.meta?.qty ?? null,
          total: rm(r.amount), expected: r.due_date, received: r.meta?.received_on || false, paid: r.meta?.paid_on || false, status: r.status,
        })),
      })
    }

    if (name === 'payroll_summary') {
      const slipsAll = rows.filter(r => r.category === 'payroll')
      const months = [...new Set(slipsAll.map(r => String(r.meta?.month || '')))].filter(Boolean).sort()
      const month = /^\d{4}-\d{2}$/.test(String(input?.month || '')) ? String(input.month) : months[months.length - 1]
      const slips = slipsAll.filter(r => r.meta?.month === month)
      const tot = (k: string) => rm(slips.reduce((a, r) => a + Number(r.meta?.[k] || 0), 0))
      return JSON.stringify({
        month: month || null, months_with_payslips: months, payslips: slips.length,
        gross: tot('gross'), net_pay: tot('net'), cost_to_company: tot('employer_cost'),
        all_paid: slips.length > 0 && slips.every(r => r.status === 'paid'),
        people: slips.map(r => ({ name: r.title, net: rm(r.amount), gross: rm(Number(r.meta?.gross || 0)), status: r.status })),
        note: 'EPF/SOCSO/EIS are estimates from standard rates.',
      })
    }

    return JSON.stringify({ error: `unknown tool "${name}"` })
  } catch (e: any) {
    // A tool must never crash the bot — degrade to a calm, grounded "couldn't run".
    console.error('[CFO] bot tool failed:', e)
    return JSON.stringify({ error: 'that lookup failed — try rephrasing' })
  }
}

// ------------------------------------------------------------
// runBotToolAsync() — same as runBotTool(), plus the tools that must WRITE or wait
// on the database (today: log_social_followers). Callers should prefer this one.
// Never throws.
// ------------------------------------------------------------
export const ASYNC_TOOL_NAMES = new Set(['log_social_followers'])

export async function runBotToolAsync(name: string, input: any, rows: Rec[]): Promise<string> {
  if (!ASYNC_TOOL_NAMES.has(name)) return runBotTool(name, input, rows)
  try {
    if (name === 'log_social_followers') {
      const items: any[] = Array.isArray(input?.numbers) ? input.numbers.slice(0, 30) : []
      if (!items.length) return JSON.stringify({ saved: [], note: 'No numbers given. Ask the owner for e.g. "IG 1250, TikTok 830".' })
      const accounts = rows.filter(r => r.category === 'social')
      const num = (v: unknown) => (v === undefined || v === null || v === '' ? null : Number(v))
      const entries = new Map<number, WeekEntry>()
      const unclear: { asked: string; status: string; candidates?: unknown }[] = []
      for (const it of items) {
        const asked = String(it?.account ?? '').slice(0, 80)
        const followers = Number(it?.followers)
        if (!Number.isFinite(followers) || followers < 0) { unclear.push({ asked, status: 'bad number' }); continue }
        const m = matchAccount(asked, accounts)
        if (m.status === 'ok') {
          entries.set(m.account.id, { id: m.account.id, followers, posts: num(it?.posts), reach: num(it?.reach), engagement: num(it?.engagement) })
        } else if (m.status === 'ambiguous') {
          unclear.push({ asked, status: 'ambiguous — ask which one', candidates: m.candidates })
        } else {
          unclear.push({ asked, status: 'no active account matches' })
        }
      }
      const res = entries.size ? await saveWeeklyNumbers([...entries.values()]) : null
      return JSON.stringify({
        week_of: res?.week ?? null,
        saved: (res?.saved ?? []).map(s => ({ account: `${s.platform} ${s.title}`, followers: fmtNum(s.followers) })),
        problems: res?.problems ?? [],
        not_saved: unclear,
        note: 'Tell the owner exactly what was saved. For anything in not_saved, ask which account they mean. They can also fix numbers on /social.',
      })
    }
    return JSON.stringify({ error: `unknown tool "${name}"` })
  } catch (e) {
    console.error('[CFO] async bot tool failed:', e)
    return JSON.stringify({ error: 'that update failed — nothing may have been saved; try again or use /social' })
  }
}
