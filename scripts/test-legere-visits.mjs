// node scripts/test-legere-visits.mjs
import assert from 'node:assert'
import { asFrom, fromOf } from '../lib/legere-visits.ts'
const own = 'www.legerewear.com'
assert.equal(fromOf('WhatsApp', 'https://l.instagram.com/', '', own), 'whatsapp') // a tagged link wins
assert.equal(fromOf('ig', '', '', own), 'instagram')
assert.equal(fromOf('fb', '', '', own), 'facebook')
assert.equal(fromOf('promo', 'https://l.instagram.com/', '', own), 'instagram') // unknown tag: look at the site
assert.equal(fromOf('newsletter7', '', '', own), 'other')
assert.equal(fromOf(null, 'https://l.instagram.com/x', '', own), 'instagram')
assert.equal(fromOf(null, 'https://www.google.com.my/', '', own), 'google')
assert.equal(fromOf(null, 'https://notinstagram.com/', '', own), 'other')
assert.equal(fromOf(null, `https://${own}/ms`, '', own), 'direct')
assert.equal(fromOf(null, '', 'Mozilla/5.0 (iPhone) Instagram 350.0', own), 'instagram')
assert.equal(fromOf(null, '', 'Mozilla/5.0', own), 'direct')
for (const [app, want] of [['com.whatsapp', 'whatsapp'], ['com.whatsapp.w4b', 'whatsapp'], ['com.instagram.android', 'instagram'], ['com.facebook.katana', 'facebook'], ['com.zhiliaoapp.musically', 'tiktok'], ['com.google.android.googlequicksearchbox', 'google'], ['com.google.android.gm', 'email']])
  assert.equal(fromOf(null, `android-app://${app}/`, '', own), want)
assert.equal(asFrom('<b>'), null)
console.log('ok')
