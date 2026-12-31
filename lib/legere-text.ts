// Légère Wear's words in English, Bahasa Melayu and Bahasa Indonesia.
// Plain data: safe for the browser. Change the early-bird number in one place here.

export type LLang = 'en' | 'ms' | 'id'
export const LLANG_COOKIE = 'lw_lang'
export const LLANGS: LLang[] = ['en', 'ms', 'id']
export const asLLang = (v: unknown): LLang => (v === 'ms' || v === 'id' ? v : 'en')

import { EARLY_BIRD_PCT } from './legere-early'
export { EARLY_BIRD_PCT }

export const COUNTRIES = ['MY', 'ID', 'SG', 'BN', 'OTHER'] as const
export type Country = (typeof COUNTRIES)[number]

const en = {
  soon: 'House of REVA · Coming soon',
  hero_title: 'Move. Breathe. Grow.',
  hero_tag: "Some weights aren't on the bar.",
  hero_sub: 'Light luxury activewear for women, in sage, peach, gold beige and black, with modest pieces for full coverage. Our first collection is being made now.',
  hero_offer: `See it before everyone else. Join our private list for first access to the collection, with ${EARLY_BIRD_PCT}% off your first order as our thank-you.`,
  f_name: 'Your name',
  f_email: 'Email address',
  f_phone: 'WhatsApp (optional)',
  f_country: 'Country',
  countries: { MY: 'Malaysia', ID: 'Indonesia', SG: 'Singapore', BN: 'Brunei', OTHER: 'Other country' } as Record<Country, string>,
  f_consent: 'Email me about the launch and offers from Légère Wear. I can unsubscribe at any time.',
  f_join: 'Get early access',
  f_busy: 'Joining…',
  f_done_t: "You're on the list.",
  share_btn: 'Send to a friend',
  share_msg: `I just joined the Légère Wear waitlist: light activewear for women, with ${EARLY_BIRD_PCT}% off the first order. I thought of you 🤍`,
  f_done_d: `We'll email your ${EARLY_BIRD_PCT}% early-bird code when we open.`,
  err_email: 'Please enter a valid email address.',
  err_consent: 'Please tick the box so we can email you.',
  err_generic: 'Something went wrong. Please try again in a moment.',
  name_k: 'Our name',
  name_t: 'Légère: French for "light, soft, not heavy"',
  name_d: 'House of REVA is our home. REVA means "the one that flows": a house of light clothing that helps women feel alive and moving again.',
  name_q: 'Others sell muscle. We sell lightness. Light in body, light at heart.',
  spaces_k: 'One house, three spaces',
  spaces_t: 'Because women never arrive with just one weight to carry.',
  p1_t: 'Ruang Wear',
  p1_s: 'Confidence before movement',
  p1_d: 'Clothes that make you feel beautiful first, so you feel brave enough to move.',
  p2_t: 'Ruang Gerak',
  p2_s: 'Move the body to move the emotion',
  p2_d: 'For the stress that lives in the body: movement, sweat and endorphins.',
  p3_t: 'Ruang Ringan',
  p3_s: "Some weights aren't on the bar",
  p3_d: 'For the load that is not on the barbell: sit down, set it down, and talk.',
  promise_k: 'Our promise',
  promise: 'Every woman who leaves Légère Wear should feel 1% lighter than when she arrived, because of her clothes, her sweat or her story.',
  faq_t: 'Questions',
  faq: [
    ['When do you launch?', 'Our first collection is being made now. Everyone on the waitlist hears first, before we open to the public.'],
    ['How does the early-bird offer work?', `Join the waitlist and we will email you a code for ${EARLY_BIRD_PCT}% off your first order when the shop opens.`],
    ['Where do you deliver?', 'By courier to your home address in Malaysia and abroad, including Indonesia and Singapore. Shipping is a simple flat rate, shown before you pay.'],
    ['How can I pay?', 'In Malaysia: FPX online banking or DuitNow QR. Everywhere else: Visa or Mastercard. Prices are shown in your currency and your card is charged in ringgit (RM).'],
  ] as [string, string][],
  privacy: 'Privacy',
  privacy_t: 'Privacy',
  privacy_body: [
    'When you join the waitlist we keep your name, email address, country and, if you give it, your WhatsApp number.',
    'We also count how many people visit each day and where they come from, such as Instagram or Google. The count holds no names or contact details. If you join the waitlist, we keep where you came from with your sign-up.',
    'We use your details only to tell you about the Légère Wear launch and offers. We never sell or share them with other companies.',
    'You can unsubscribe at any time from any email, or ask us to delete your details by replying to one of our emails.',
  ],
  back: 'Back',
  rights: 'All rights reserved.',
}
export type LText = typeof en

const ms: LText = {
  soon: 'House of REVA · Akan datang',
  hero_title: 'Move. Breathe. Grow.',
  hero_tag: 'Kalau hari ini berat, letak di sini saja.',
  hero_sub: 'Pakaian sukan mewah yang ringan untuk wanita, dalam warna sage, pic, beige emas dan hitam, dengan pilihan sopan yang menutup aurat. Koleksi pertama kami sedang dihasilkan sekarang.',
  hero_offer: `Lihat dahulu sebelum orang lain. Sertai senarai khas kami untuk akses awal ke koleksi ini, bersama diskaun ${EARLY_BIRD_PCT}% bagi pesanan pertama sebagai tanda terima kasih.`,
  f_name: 'Nama anda',
  f_email: 'Alamat e-mel',
  f_phone: 'WhatsApp (pilihan)',
  f_country: 'Negara',
  countries: { MY: 'Malaysia', ID: 'Indonesia', SG: 'Singapura', BN: 'Brunei', OTHER: 'Negara lain' },
  f_consent: 'Hantar e-mel kepada saya tentang pelancaran dan tawaran Légère Wear. Saya boleh berhenti melanggan bila-bila masa.',
  f_join: 'Dapatkan akses awal',
  f_busy: 'Sedang mendaftar…',
  f_done_t: 'Anda sudah dalam senarai.',
  share_btn: 'Hantar kepada kawan',
  share_msg: `Saya baru sertai senarai menunggu Légère Wear: pakaian sukan wanita yang ringan, dengan diskaun ${EARLY_BIRD_PCT}% untuk pesanan pertama. Teringat awak 🤍`,
  f_done_d: `Kami akan e-mel kod diskaun awal ${EARLY_BIRD_PCT}% anda apabila kami buka.`,
  err_email: 'Sila masukkan alamat e-mel yang sah.',
  err_consent: 'Sila tandakan kotak supaya kami boleh e-mel anda.',
  err_generic: 'Ada masalah. Sila cuba semula sebentar lagi.',
  name_k: 'Nama kami',
  name_t: 'Légère: bahasa Perancis untuk "ringan, lembut, tidak berat"',
  name_d: 'House of REVA ialah rumah kami. REVA bermaksud "yang mengalir": rumah pakaian ringan yang membuat wanita kembali hidup dan bergerak.',
  name_q: 'Jenama lain menjual otot. Kami menjual ringan. Ringan badan, ringan hati.',
  spaces_k: 'Satu rumah, tiga ruang',
  spaces_t: 'Kerana wanita tidak pernah datang dengan hanya satu beban.',
  p1_t: 'Ruang Wear',
  p1_s: 'Yakin dahulu, baru bergerak',
  p1_d: 'Pakaian yang membuat anda rasa cantik dahulu, supaya anda berani bergerak.',
  p2_t: 'Ruang Gerak',
  p2_s: 'Gerakkan badan, ringankan emosi',
  p2_d: 'Untuk tekanan yang tersimpan dalam badan: bergerak, berpeluh, endorfin.',
  p3_t: 'Ruang Ringan',
  p3_s: "Some weights aren't on the bar",
  p3_d: 'Untuk beban yang bukan pada barbel: duduk, letakkan beban, dan bercerita.',
  promise_k: 'Janji kami',
  promise: 'Setiap wanita yang keluar dari Légère Wear patut rasa 1% lebih ringan daripada ketika dia masuk, kerana pakaiannya, peluhnya atau ceritanya.',
  faq_t: 'Soalan',
  faq: [
    ['Bila pelancarannya?', 'Koleksi pertama kami sedang dihasilkan sekarang. Semua dalam senarai menunggu akan tahu dahulu, sebelum kedai dibuka kepada umum.'],
    ['Bagaimana tawaran awal berfungsi?', `Sertai senarai menunggu dan kami akan e-mel kod diskaun ${EARLY_BIRD_PCT}% untuk pesanan pertama anda apabila kedai dibuka.`],
    ['Ke mana anda menghantar?', 'Melalui kurier ke alamat rumah anda di Malaysia dan luar negara, termasuk Indonesia dan Singapura. Caj penghantaran kadar tetap, ditunjukkan sebelum anda membayar.'],
    ['Bagaimana cara membayar?', 'Di Malaysia: FPX perbankan dalam talian atau DuitNow QR. Di negara lain: Visa atau Mastercard. Harga dipaparkan dalam mata wang anda dan kad anda dicaj dalam ringgit (RM).'],
  ],
  privacy: 'Privasi',
  privacy_t: 'Privasi',
  privacy_body: [
    'Apabila anda menyertai senarai menunggu, kami menyimpan nama, alamat e-mel, negara dan, jika diberi, nombor WhatsApp anda.',
    'Kami juga mengira jumlah pelawat setiap hari dan dari mana mereka datang, contohnya Instagram atau Google. Kiraan ini tidak mengandungi nama atau maklumat hubungan. Jika anda menyertai senarai menunggu, kami menyimpan dari mana anda datang bersama pendaftaran anda.',
    'Kami menggunakan butiran anda hanya untuk memberitahu anda tentang pelancaran dan tawaran Légère Wear. Kami tidak sekali-kali menjual atau berkongsinya dengan syarikat lain.',
    'Anda boleh berhenti melanggan bila-bila masa melalui mana-mana e-mel, atau minta kami memadam butiran anda dengan membalas salah satu e-mel kami.',
  ],
  back: 'Kembali',
  rights: 'Hak cipta terpelihara.',
}

const id: LText = {
  soon: 'House of REVA · Segera hadir',
  hero_title: 'Move. Breathe. Grow.',
  hero_tag: 'Kalau hari ini berat, taruh di sini aja.',
  hero_sub: 'Activewear light luxury untuk perempuan, dalam warna sage, peach, gold beige dan hitam, dengan pilihan modest yang menutup aurat. Koleksi pertama kami sedang diproduksi.',
  hero_offer: `Lihat lebih dulu sebelum yang lain. Gabung daftar khusus kami untuk akses awal ke koleksi ini, dengan diskon ${EARLY_BIRD_PCT}% pesanan pertama sebagai tanda terima kasih.`,
  f_name: 'Nama kamu',
  f_email: 'Alamat email',
  f_phone: 'WhatsApp (opsional)',
  f_country: 'Negara',
  countries: { MY: 'Malaysia', ID: 'Indonesia', SG: 'Singapura', BN: 'Brunei', OTHER: 'Negara lain' },
  f_consent: 'Kirimi saya email tentang peluncuran dan promo Légère Wear. Saya bisa berhenti berlangganan kapan saja.',
  f_join: 'Dapatkan akses awal',
  f_busy: 'Mendaftarkan…',
  f_done_t: 'Kamu sudah masuk daftar.',
  share_btn: 'Kirim ke teman',
  share_msg: `Aku baru gabung daftar tunggu Légère Wear: baju olahraga wanita yang ringan, dengan diskon ${EARLY_BIRD_PCT}% untuk pesanan pertama. Jadi ingat kamu 🤍`,
  f_done_d: `Kami akan mengirim kode diskon early-bird ${EARLY_BIRD_PCT}% kamu lewat email saat kami buka.`,
  err_email: 'Masukkan alamat email yang valid.',
  err_consent: 'Centang kotaknya agar kami bisa mengirim email.',
  err_generic: 'Terjadi kesalahan. Coba lagi sebentar lagi.',
  name_k: 'Nama kami',
  name_t: 'Légère: bahasa Prancis untuk "ringan, lembut, tidak berat"',
  name_d: 'House of REVA adalah rumah kami. REVA berarti "yang bergerak, yang mengalir": rumah pakaian ringan yang membuat perempuan kembali hidup dan mengalir.',
  name_q: 'Brand lain menjual otot. Kami menjual Ringan. Ringan badan, ringan hati.',
  spaces_k: 'Satu rumah, tiga ruang',
  spaces_t: 'Karena perempuan tidak datang dengan satu masalah.',
  p1_t: 'Ruang Wear',
  p1_s: 'Confidence before movement',
  p1_d: 'Baju yang bikin kamu merasa cantik dulu, baru berani bergerak.',
  p2_t: 'Ruang Gerak',
  p2_s: 'Move the body to move the emotion',
  p2_d: 'Untuk stres yang ada di tubuh: gerak, keringat, endorfin.',
  p3_t: 'Ruang Ringan',
  p3_s: "Some weights aren't on the bar",
  p3_d: 'Untuk beban yang bukan di barbel: duduk, taruh beban, cerita.',
  promise_k: 'Janji kami',
  promise: 'Setiap perempuan yang keluar dari pintu Légère Wear harus merasa 1% lebih ringan dari saat dia masuk. Entah karena bajunya, keringatnya, atau curhatnya.',
  faq_t: 'Pertanyaan',
  faq: [
    ['Kapan peluncurannya?', 'Koleksi pertama kami sedang diproduksi. Semua yang ada di daftar tunggu akan tahu lebih dulu, sebelum toko dibuka untuk umum.'],
    ['Bagaimana promo early-bird-nya?', `Gabung daftar tunggu dan kami akan mengirim kode diskon ${EARLY_BIRD_PCT}% untuk pesanan pertamamu saat toko dibuka.`],
    ['Ke mana saja pengirimannya?', 'Lewat kurir ke alamat rumahmu di Malaysia dan luar negeri, termasuk Indonesia dan Singapura. Ongkir tarif tetap, ditampilkan sebelum kamu membayar.'],
    ['Bagaimana cara bayarnya?', 'Di Malaysia: FPX atau DuitNow QR. Di negara lain: Visa atau Mastercard. Harga ditampilkan dalam mata uangmu dan kartu kamu ditagih dalam ringgit (RM).'],
  ],
  privacy: 'Privasi',
  privacy_t: 'Privasi',
  privacy_body: [
    'Saat kamu bergabung dengan daftar tunggu, kami menyimpan nama, alamat email, negara dan, jika diisi, nomor WhatsApp kamu.',
    'Kami juga menghitung jumlah pengunjung setiap hari dan dari mana mereka datang, misalnya Instagram atau Google. Hitungan ini tidak berisi nama atau kontak. Jika kamu bergabung dengan daftar tunggu, kami menyimpan dari mana kamu datang bersama pendaftaranmu.',
    'Data kamu hanya kami gunakan untuk mengabarkan peluncuran dan promo Légère Wear. Kami tidak pernah menjual atau membagikannya ke perusahaan lain.',
    'Kamu bisa berhenti berlangganan kapan saja dari email mana pun, atau minta kami menghapus datamu dengan membalas salah satu email kami.',
  ],
  back: 'Kembali',
  rights: 'Hak cipta dilindungi.',
}

import { LMORE, type LMore } from './legere-text-more'
import { LPLUS, type LPlus } from './legere-text-plus'
export type LAll = LText & LMore & LPlus
export const LTEXT: Record<LLang, LAll> = { en: { ...en, ...LMORE.en, ...LPLUS.en }, ms: { ...ms, ...LMORE.ms, ...LPLUS.ms }, id: { ...id, ...LMORE.id, ...LPLUS.id } }

/** Opens WhatsApp with a short message and the site link ready; she picks who gets it. */
export const shareHref = (lang: LLang) =>
  `https://wa.me/?text=${encodeURIComponent(`${LTEXT[lang].share_msg}\nhttps://www.legerewear.com/${lang}?utm_source=whatsapp`)}`
