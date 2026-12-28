import { shopCtx } from '../ctx'
import { COMPANY } from '@/lib/legere'

export const metadata = { title: 'Privacy & refund policy' }

const EN = [
  ['Who we are', `HEP Digital is the online shop of ${COMPANY.name}, SSM ${COMPANY.ssm}, Malaysia. We sell digital products: printable kits, templates, planners and guides.`],
  ['What we collect', 'When you buy or send us a message we keep your name, email and phone number, what you bought and when. We use them only to deliver your purchase, send your receipt and download link, and answer you. We never sell or share them.'],
  ['Email updates', 'Only if you tick the box when you buy or download, we may also email you new worksheets, teaching tips and news about new products. You can stop these at any time by sending us a message through the form on our home page, and we will remove you from the list.'],
  ['Payments', 'Payments are handled by our payment gateways, CHIP (chip-in.asia) and ToyyibPay: FPX online banking, DuitNow QR and cards. Your bank and card details go straight to the gateway and your bank; we never see or store them.'],
  ['Visitor counting', 'We count how many people visit each day. This uses no cookies and no personal data.'],
  ['Ads measurement', 'We use the Meta (Facebook) Pixel to see which of our Facebook and Instagram posts and ads bring visitors and sales. It records the pages you view, when you start a checkout and when you buy (the product and price), and Meta may set a cookie for this. We do not send Meta your name, email or phone number. You can limit this in your Facebook ad settings or by blocking cookies in your browser.'],
  ['Delivery', 'Your download is available straight after payment, on screen and by email. The link works for 30 days and up to 20 downloads.'],
  ['Refunds', 'Because digital files are delivered instantly, all sales are final. If a file is faulty or not as described, contact us within 14 days and we will fix it or refund you in full.'],
  ['Your rights', 'You can ask us at any time what we hold about you, or ask us to delete it, by sending a message through the form on our home page.'],
]
const MS = [
  ['Siapa kami', `HEP Digital ialah kedai dalam talian ${COMPANY.name}, SSM ${COMPANY.ssm}, Malaysia. Kami menjual produk digital: kit boleh cetak, templat, perancang dan panduan.`],
  ['Maklumat yang kami simpan', 'Apabila anda membeli atau menghantar mesej, kami menyimpan nama, e-mel dan nombor telefon anda, apa yang dibeli dan bila. Ia hanya digunakan untuk menghantar pembelian, resit dan pautan muat turun, serta menjawab anda. Kami tidak sekali-kali menjual atau berkongsinya.'],
  ['E-mel berita', 'Hanya jika anda menanda kotak semasa membeli atau memuat turun, kami mungkin juga menghantar lembaran kerja baharu, tip mengajar dan berita produk baharu melalui e-mel. Anda boleh berhenti bila-bila masa dengan menghantar mesej melalui borang di halaman utama kami, dan kami akan keluarkan anda dari senarai.'],
  ['Pembayaran', 'Pembayaran dikendalikan oleh gerbang pembayaran kami, CHIP (chip-in.asia) dan ToyyibPay: FPX, DuitNow QR dan kad. Butiran bank dan kad anda terus ke gerbang pembayaran dan bank anda; kami tidak melihat atau menyimpannya.'],
  ['Kiraan pelawat', 'Kami mengira bilangan pelawat setiap hari. Ia tidak menggunakan kuki atau data peribadi.'],
  ['Pengukuran iklan', 'Kami menggunakan Meta (Facebook) Pixel untuk melihat hantaran dan iklan Facebook dan Instagram yang membawa pelawat dan jualan. Ia merekod halaman yang anda lihat, bila anda mula membuat bayaran dan bila anda membeli (produk dan harga), dan Meta mungkin menetapkan kuki untuk tujuan ini. Kami tidak menghantar nama, e-mel atau nombor telefon anda kepada Meta. Anda boleh menghadkannya melalui tetapan iklan Facebook anda atau dengan menyekat kuki dalam pelayar.'],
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
