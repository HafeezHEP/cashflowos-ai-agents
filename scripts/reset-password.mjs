// Set a new dashboard password. Run it yourself in Terminal:
//   node --env-file=.env scripts/reset-password.mjs <username>
// You type the new password twice; it is never shown or saved anywhere except as a scrambled hash.
import crypto from 'node:crypto'
import readline from 'node:readline'
import { createClient } from '@supabase/supabase-js'

const username = String(process.argv[2] || '').trim().toLowerCase()
if (!username) { console.log('Add your username, e.g.: node --env-file=.env scripts/reset-password.mjs admin'); process.exit(1) }
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const { data: u } = await db.from('app_users').select('id').eq('username', username).maybeSingle()
if (!u) { console.log(`No user called "${username}".`); process.exit(1) }

function ask(q) {
  return new Promise(res => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    rl._writeToOutput = text => { if (text.includes(q)) rl.output.write(text) } // hide what you type
    rl.question(q, a => { rl.close(); process.stdout.write('\n'); res(a) })
  })
}
const p1 = await ask('New password (hidden as you type): ')
if (p1.length < 8) { console.log('Use at least 8 characters. Nothing changed.'); process.exit(1) }
const p2 = await ask('Type it again: ')
if (p1 !== p2) { console.log('They did not match. Nothing changed.'); process.exit(1) }
const salt = crypto.randomBytes(16)
const hash = crypto.scryptSync(p1, salt, 64)
const { error } = await db.from('app_users').update({
  password_hash: `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`,
  failed_logins: 0, locked_until: null, must_change_password: false,
}).eq('id', u.id)
console.log(error ? 'Could not save. Nothing changed.' : `✓ Password changed for "${username}". You can sign in now.`)
process.exit(0)
