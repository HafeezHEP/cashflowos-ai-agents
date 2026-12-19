import { shopCtx } from '../ctx'

export const metadata = { title: 'Privacy & refund policy' }

const EN = [
  ['Who we are', 'HEP Digital is the online shop of High End Point (HEP), Malaysia. We sell digital products: e-books, templates and tools.'],
  ['What we collect', 'When you buy or send us a message we keep your name, email and phone number, what you bought and when. We use them only to deliver your purchase, send your receipt and download link, and answer you. We never sell or share them.'],
  ['Payments', 'Payments are handled by ToyyibPay (FPX online banking and cards). Your bank or card details go straight to ToyyibPay and your bank; we never see or store them.'],
  ['Visitor counting', 'We count how many people visit each day. This uses no cookies and no personal data.'],
  ['Delivery', 'Your download is available straight after payment, on screen and by email. The link works for 30 days and up to 20 downloads.'],
  ['Refunds', 'Because digital files are delivered instantly, all sales are final. If a file is faulty or not as described, contact us within 14 days and we will fix it or refund you in full.'],
  ['Your rights', 'You can ask us at any time what we hold about you, or ask us to delete it, by sending a message through the form on our home page.'],
]
const MS = [
  ['Siapa kami', 'HEP Digital ialah kedai dalam talian High End Point (HEP), Malaysia. Kami menjual produk digital: e-book, templat dan alat.'],
  ['Maklumat yang kami simpan', 'Apabila anda membeli atau menghantar mesej, kami menyimpan nama, e-mel dan nombor telefon anda, apa yang dibeli dan bila. Ia hanya digunakan untuk menghantar pembelian, resit dan pautan muat turun, serta menjawab anda. Kami tidak sekali-kali menjual atau berkongsinya.'],
  ['Pembayaran', 'Pembayaran dikendalikan oleh ToyyibPay (FPX dan kad). Butiran bank atau kad anda terus ke ToyyibPay dan bank anda; kami tidak melihat atau menyimpannya.'],
  ['Kiraan pelawat', 'Kami mengira bilangan pelawat setiap hari. Ia tidak menggunakan kuki atau data peribadi.'],
  ['Penghantaran', 'Muat turun anda tersedia sejurus selepas bayaran, di skrin dan melalui e-mel. Pautan sah selama 30 hari dan sehingga 20 kali muat turun.'],
  ['Bayaran balik', 'Fail digital dihantar serta-merta, jadi semua jualan adalah muktamad. Jika fail rosak atau tidak seperti yang diterangkan, hubungi kami dalam masa 14 hari dan kami akan membaikinya atau memulangkan wang anda sepenuhnya.'],
  ['Hak anda', 'Anda boleh bertanya pada bila-bila masa maklumat apa yang kami simpan tentang anda, atau meminta ia dipadam, melalui borang di halaman utama kami.'],
]

export default async function Policies() {
  const { lang, t } = await shopCtx()
  const list = lang === 'ms' ? MS : EN
  return (
    <section className="s-wrap s-sec s-sec-top s-narrow">
      <h1 className="s-page-h">{t.policies}</h1>
      {list.map(([h, p]) => (
        <div key={h} className="s-pol">
          <h2>{h}</h2>
          <p className="s-muted">{p}</p>
        </div>
      ))}
    </section>
  )
}
