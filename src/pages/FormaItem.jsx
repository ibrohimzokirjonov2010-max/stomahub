import { useState } from 'react'
import { goBuyNow } from '../checkoutUtils'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Star, Heart, ShoppingCart, Truck, ShieldCheck, CreditCard, ChevronRight, Send, Phone, X } from 'lucide-react'
import { useCart } from '../cart'
import { getForma, allForma, similarIds, money, colorOf, sizesOf, cats, genders, fabrics } from '../formaData'
import { useMarket } from '../buyerApi'
import { sizeChartFor, sizeTypeOf, chartKey } from '../lib/formaSizes'
import LogoUpload from '../components/forma/LogoUpload'
import { pickVariant, sizeInStock, formaCartLine, formaQuestionText, cleanKashta, KASHTA_MAX } from '../lib/formaLive'
import { useSellerContact } from '../lib/useSellerContact'
import { telegramChatUrl, openExternal } from '../ustaContact'
import { payPromo } from '../payments/paymentService'
import { isTestProduct } from '../lib/testSeed'
import NotForSale from '../components/NotForSale'
import Lightbox from '../components/Lightbox'
import TryOn from '../components/forma/TryOn'
import PageLoading from '../components/PageLoading'

const perks = [
  ['Sifat kafolati', '30 kun ichida qaytarish'],
  ['Tez yetkazib berish', 'Toshkent 1 kun · Viloyatlar 2–3 kun'],
  ['Xavfsiz to‘lov', payPromo('Click, Payme, Uzcard', 'Naqd to‘lov (yetkazilganda)')],
]
const shipping = [
  ['Toshkent shahri', '1 kun'],
  ['Toshkent viloyati', '2–3 kun'],
  ['Boshqa viloyatlar', '2–3 kun'],
]

export default function FormaItem() {
  const { id } = useParams()
  const market = useMarket()
  const product = getForma(id)
  const products = allForma()
  const [shot, setShot] = useState(0)
  const [colorSel, setColor] = useState(product?.colors[0] || 'teal')
  const [sizeSel, setSize] = useState(sizesOf(product).includes('M') ? 'M' : sizesOf(product)[0])
  const [kashtaOn, setKashtaOn] = useState(false)
  const [kashtaText, setKashtaText] = useState('')
  const [logoFile, setLogoFile] = useState(null)
  const [note, setNote] = useState('')
  const contact = useSellerContact(product?.live ? product.sellerId : null)
  const [tab, setTab] = useState('about')
  const [saved, setSaved] = useState(false)
  const [zoom, setZoom] = useState(false)
  const [ship, setShip] = useState(false)
  const { add, items } = useCart()
  const navigate = useNavigate()

  if (!product && (market.status === 'loading' || market.status === 'idle')) return <PageLoading />
  if (!product) {
    return <div className="py-16 text-center text-[14px] text-muted">Mahsulot topilmadi. <Link to="/forma" className="text-sea">Formaga qaytish</Link></div>
  }

  const color = product.colors.includes(colorSel) ? colorSel : product.colors[0]
  const size = sizesOf(product).includes(sizeSel) ? sizeSel : (sizesOf(product).includes('M') ? 'M' : sizesOf(product)[0])
  const gallery = product.gallery?.length ? product.gallery : [product.image]
  const live = !!product.live
  const variant = live ? pickVariant(product, size, color) : null
  // Logo tikish: haqiqiy mahsulotda sotuvchi kashta narxini belgilagan bo‘lsa; egasiz katalog yozuvida — faqat ko‘rinish (kiyim uchun)
  const canLogo = live ? product.kashtaPrice > 0 : sizeTypeOf(product) === 'clothing'
  const logoFee = live ? product.kashtaPrice : 25000
  const kashta = live && kashtaOn ? cleanKashta(kashtaText) : ''
  const line = live ? formaCartLine(product, variant, kashta, kashtaOn && canLogo, logoFile) : null
  const soldOut = live && (!variant || Number(variant.stock) <= 0)
  const shownPrice = live ? (Number(variant?.price) || product.price) + (kashtaOn && canLogo ? product.kashtaPrice : 0) : product.price + (kashtaOn && canLogo ? logoFee : 0)
  const inCart = !!line && items.some((it) => it.id === line.id)
  // Faqat haqiqiy sotuvchi mahsuloti savatga tushadi (egasiz katalog yozuvi va sinov mahsulotini buyurtma qilib bo‘lmaydi)
  const blocked = !live || isTestProduct(product)
  const buyable = !blocked
  const flash = (t) => { setNote(t); setTimeout(() => setNote(''), 2500) }
  const ready = () => {
    if (soldOut || !line) { flash('Bu o‘lcham va rang hozir omborda yo‘q'); return false }
    return true
  }
  const put = () => { if (!inCart && buyable && ready()) add(line, 1) }
  const chartInfo = sizeChartFor(product)
  const oneSize = sizeTypeOf(product) === 'one'
  const label = (list, k) => list.find(([x]) => x === k)?.[1] || k || '—'
  const askUrl = contact?.telegram ? telegramChatUrl(contact.telegram, formaQuestionText({ p: product, size: oneSize ? '' : size, color: product.colors.length ? color : '', url: window.location.href })) : null
  const similar = similarIds.map((sid) => products.find((p) => p.id === sid)).filter((p) => p && p.id !== product.id)
  const story = product.story || `${product.brand} ${product.title.toLowerCase()}. ${product.about} Klinika va shifoxonada kiyish uchun mos.`

  return (
    <div className="pb-8 pt-3">
      <p className="mb-3 flex flex-wrap items-center gap-1 text-[11px] text-muted">
        <Link to="/marketplace" className="hover:text-sea">Do‘kon</Link><ChevronRight className="size-3" />
        <Link to="/forma" className="hover:text-sea">Forma</Link><ChevronRight className="size-3" />
        <span className="text-ink">{product.title}</span>
      </p>

      <div className="forma-buy">
        <div className="min-w-0">
          <div className="grid items-start gap-3" style={{ gridTemplateColumns: '76px minmax(220px, min(520px, 48%)) minmax(0, 1fr)' }}>
            <div className="flex flex-col gap-2">
              {gallery.map((src, i) => (
                <button key={src + i} onClick={() => setShot(i)} className={`overflow-hidden rounded-lg border ${shot === i ? 'border-sea' : 'border-transparent'}`} style={{ height: 68 }}>
                  <img src={src} alt="" className="size-full bg-[#f4f7fb] object-cover object-[50%_20%]" />
                </button>
              ))}
            </div>
            <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-[#f4f7fb] shadow-[0_1px_4px_rgb(11_31_58/0.07)]">
              <button type="button" onClick={() => setZoom(true)} aria-label="Rasmni kattalashtirish" className="block size-full cursor-zoom-in">
                <img src={gallery[shot] || product.image} alt={product.title} className="size-full object-cover object-[50%_20%]" />
              </button>
              {gallery.length > 1 && <span className="pointer-events-none absolute bottom-2.5 right-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[11.5px] font-semibold text-white">{shot + 1} / {gallery.length}</span>}
            </div>
            <div className="min-w-0">
              <h1 className="text-[22px] font-extrabold leading-tight text-ink">{product.title}</h1>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-ink-2">
                {Number(product.reviews) > 0 ? <><Star className="size-3.5 fill-star text-star" /> {product.rating} <span className="text-muted">({product.reviews} sharh)</span></> : 'Hali baho yo‘q'}
                {product.sold ? <span className="text-muted">{product.sold} ta sotilgan</span> : null}
              </p>
              <div className="mt-2 flex items-end gap-2">
                <p className="text-[26px] font-extrabold text-ink">{money(shownPrice)}</p>
                {product.oldPrice ? <p className="mb-1 text-[13px] text-muted line-through">{money(product.oldPrice)}</p> : null}
                {product.off ? <span className="mb-1 rounded-md bg-sale/10 px-1.5 py-0.5 text-[12px] font-bold text-sale">-{product.off}%</span> : null}
              </div>
              {product.colors.length > 0 && <>
              <p className="mt-3 text-[12px] text-ink-2">Rang: <b className="text-ink">{colorOf(color).name}</b></p>
              <div className="mt-1.5 flex gap-1.5">
                {product.colors.map((c) => (
                  <button key={c} aria-label={colorOf(c).name} onClick={() => setColor(c)} className={`size-6 rounded-full border ${color === c ? 'ring-2 ring-sea ring-offset-2' : 'border-line'}`} style={{ background: colorOf(c).hex }} />
                ))}
              </div></>}
              {oneSize ? <p className="mt-3 text-[12px] text-ink-2">O‘lcham: <b className="text-ink">Universal o‘lcham</b></p> : <>
              <div className="mt-3 flex items-center justify-between">
                <p className="text-[12px] text-ink-2">{chartInfo?.type === 'shoe' ? 'Oyoq kiyim o‘lchami' : 'O‘lcham'}: <b className="text-ink">{size}{chartInfo?.type === 'shoe' ? ' (EU)' : ''}</b></p>
                {chartInfo && <button onClick={() => setTab('size')} className="text-[11px] font-semibold text-sea">O‘lchamlar jadvali</button>}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {sizesOf(product).map((s) => {
                  const out = live && !sizeInStock(product, s, color)
                  return <button key={s} onClick={() => setSize(s)} className={`h-8 min-w-8 rounded-lg px-2 text-[11px] font-semibold ${size === s ? 'bg-sea text-white' : out ? 'bg-[#f3f6fa] text-muted line-through' : 'bg-[#f3f6fa] text-ink'}`}>{s}</button>
                })}
              </div></>}
              {canLogo && (
                <div className="mt-3 rounded-xl border border-line p-2.5">
                  <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-ink">
                    <input type="checkbox" checked={kashtaOn} onChange={(e) => setKashtaOn(e.target.checked)} style={{ accentColor: '#0b8a95' }} />
                    Logo tikish (ixtiyoriy) <span className="ml-auto font-semibold text-sea">+ {money(logoFee)}</span>
                  </label>
                  {kashtaOn && (
                    <div className="mt-2 space-y-2" data-testid="logo-block">
                      <LogoUpload value={logoFile} onChange={setLogoFile} local={blocked} />
                      <input value={kashtaText} onChange={(e) => setKashtaText(e.target.value.slice(0, KASHTA_MAX))} maxLength={KASHTA_MAX} placeholder="Izoh (ixtiyoriy): joylashuvi yoki yozuv, masalan chap ko‘krakda" aria-label="Logo bo‘yicha izoh" className="h-9 w-full rounded-lg bg-page px-3 text-[12px] outline-none" />
                      <p className="text-[10.5px] text-muted">Logoni hozir yoki buyurtmani rasmiylashtirishda yuklashingiz mumkin — u buyurtma bilan sotuvchiga yuboriladi.</p>
                    </div>
                  )}
                </div>
              )}
              {note && <p className="mt-2 text-[12px] font-semibold text-sale">{note}</p>}
              <TryOn garment={gallery[0]} title={product.title} className="mt-3" />
              {blocked ? <NotForSale className="mt-3" /> : <>
              <div className="mt-3 flex items-center gap-2">
                <button onClick={put} disabled={soldOut} className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-full text-[13px] font-semibold text-white disabled:bg-[#9fb4c0] ${inCart ? 'bg-[#1f8f4e]' : 'bg-sea hover:bg-sea-600'}`}>
                  <ShoppingCart className="size-4" /> {soldOut ? 'Omborda yo‘q' : inCart ? 'Savatda' : 'Savatga qo‘shish'}
                </button>
                <button aria-label="Saqlash" onClick={() => setSaved((v) => !v)} className="grid size-10 place-items-center rounded-full border border-line bg-white">
                  <Heart className={`size-4 ${saved ? 'fill-sale text-sale' : 'text-ink-2'}`} />
                </button>
              </div>
              <button disabled={soldOut} onClick={() => { if (ready()) goBuyNow(navigate, line, 1, 'forma') }} className="mt-2 h-10 w-full rounded-full border border-sea text-[13px] font-semibold text-sea hover:bg-sea-50">Hozir sotib olish</button>
              </>}
              <div className="mt-3 grid grid-cols-3 gap-2">
                {perks.map(([t, d], i) => {
                  const Icon = [ShieldCheck, Truck, CreditCard][i]
                  return (
                    <div key={t} className="rounded-xl bg-[#f6f9fc] p-2">
                      <Icon className="size-4 text-sea" />
                      <p className="mt-1 text-[10px] font-bold text-ink">{t}</p>
                      <p className="text-[9px] leading-snug text-muted">{d}</p>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
          {zoom && <Lightbox images={gallery} index={shot} onIndex={setShot} onClose={() => setZoom(false)} alt={product.title} />}

          <div className="mt-4 flex gap-1 border-b border-line">
            {[
              ['about', 'Tavsif'],
              ['specs', 'Xususiyatlar'],
              ...(chartInfo ? [['size', 'O‘lcham jadvali']] : []),
              ['reviews', `Sharhlar (${product.reviews})`],
            ].map(([k, label]) => (
              <button key={k} onClick={() => setTab(k)} className={`h-9 px-3 text-[12px] font-semibold ${tab === k ? 'border-b-2 border-sea text-sea' : 'text-ink-2'}`}>{label}</button>
            ))}
          </div>

          {tab === 'about' && (
            <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px_240px]">
              <div>
                <h3 className="text-[14px] font-bold">Mahsulot tavsifi</h3>
                <p className="mt-1 text-[12px] leading-relaxed text-ink-2">{story}</p>
                <h3 className="mt-3 text-[14px] font-bold">Afzalliklar</h3>
                <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
                  {(product.perks || [['Qulay kiyim', 'Nafas oluvchi mato'], ['Klinikada mos', 'Oson yuviladi']]).flat().map((line) => (
                    <p key={line} className="flex items-start gap-1.5 text-[11.5px] text-ink-2"><span className="mt-1 size-1.5 shrink-0 rounded-full bg-sea" />{line}</p>
                  ))}
                </div>
              </div>
              <div className="rounded-xl bg-white p-3 shadow-card">
                <h3 className="text-[13px] font-bold">Mato tarkibi</h3>
                <img src="/images/forma/fabric.jpg" alt="" className="mt-2 w-full rounded-lg object-cover" style={{ height: 90 }} />
                <div className="mt-2 grid grid-cols-2 gap-y-1 text-[11px]">
                  {(product.cloth || [['Stretch mato', 'Nafas oluvchi'], [product.brand, 'Oson yuviladi']]).flat().filter(Boolean).map((line) => <p key={line} className="text-ink-2">{line}</p>)}
                </div>
              </div>
              {chartInfo ? (
                <div className="rounded-xl bg-white p-3 shadow-card">
                  <h3 className="text-[13px] font-bold">{chartInfo.title}</h3>
                  <ChartTable info={chartInfo} small />
                </div>
              ) : <div className="rounded-xl bg-white p-3 text-[12px] text-ink-2 shadow-card"><h3 className="text-[13px] font-bold text-ink">O‘lcham</h3><p className="mt-1">Universal o‘lcham</p></div>}
            </div>
          )}
          {tab === 'specs' && (
            <div className="mt-3 grid max-w-[520px] grid-cols-2 gap-y-2 rounded-xl bg-white p-4 text-[12px] shadow-card">
              {[['Brend', product.brand], ['Toifa', label(cats, product.cat)], ['Mato', label(fabrics, product.fabric)], ['Jins', label(genders, product.gender)], ['Reyting', Number(product.reviews) > 0 ? product.rating : 'Hali baho yo‘q']].map(([k, v]) => (
                <div key={k}><p className="text-muted">{k}</p><p className="font-semibold text-ink">{v}</p></div>
              ))}
            </div>
          )}
          {tab === 'size' && (
            <div className="mt-3 max-w-[480px] rounded-xl bg-white p-4 shadow-card">
              {chartInfo ? <><h3 className="text-[14px] font-bold">{chartInfo.title}</h3><ChartTable info={chartInfo} current={size} />{chartInfo.note && <p className="mt-2 text-[11px] text-ink-2">{chartInfo.note}</p>}</> : <p className="text-[12px] text-ink-2">Bu mahsulot universal o‘lchamda.</p>}
            </div>
          )}
          {tab === 'reviews' && (
            <div className="mt-3 flex max-w-[640px] flex-col gap-2">
              <p className="rounded-xl bg-white p-3 text-[12px] text-muted shadow-card">Hali sharhlar yo‘q</p>
            </div>
          )}

          <h2 className="mb-2 mt-6 text-[16px] font-bold">O‘xshash mahsulotlar</h2>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
            {similar.map((p) => (
              <Link key={p.id} to={`/forma/${p.id}`} className="rounded-xl bg-white p-2 shadow-card hover:ring-1 hover:ring-sea">
                <img src={p.image} alt="" className="w-full rounded-lg object-cover object-top" style={{ height: 88 }} />
                <p className="mt-1 text-[8px] font-bold uppercase text-sea">{p.brand}</p>
                <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-ink">{p.title}</p>
                <p className="text-[12px] font-extrabold">{money(p.price)}</p>
                <p className="flex items-center gap-1 text-[10px] text-muted"><Star className="size-3 fill-star text-star" /> {p.rating}</p>
              </Link>
            ))}
          </div>
        </div>

        <aside className="flex flex-col gap-3">
          <div className="rounded-xl bg-white p-3 shadow-card">
            <p className="text-[10px] text-muted">Sotuvchi</p>
            <p className="text-[14px] font-extrabold text-ink">{live ? product.seller : product.brand}</p>
            <p className="text-[11px] text-muted">Tibbiy forma va aksessuarlar</p>
            <Link to={live ? `/dokon/${product.sellerId}` : `/forma?brand=${encodeURIComponent(product.brand)}`} className="mt-2 flex h-8 items-center justify-center rounded-lg border border-sea text-[11px] font-semibold text-sea">Barcha mahsulotlar →</Link>
          </div>
          <div className="rounded-xl bg-white p-3 shadow-card">
            <h3 className="text-[12px] font-bold">Yetkazib berish</h3>
            {shipping.map(([place, time]) => (
              <div key={place} className="mt-1.5 flex items-center justify-between text-[11px]"><span className="text-ink-2">{place}</span><span className="font-semibold text-ink">{time}</span></div>
            ))}
            <button onClick={() => setShip(true)} className="mt-2 text-[11px] font-semibold text-sea">Yetkazib berish haqida batafsil →</button>
          </div>
          {live && (askUrl || contact?.phone) ? (
            <div className="rounded-xl bg-white p-3 shadow-card">
              <h3 className="text-[12px] font-bold">Savollaringiz bormi?</h3>
              <p className="mt-1 text-[10px] text-muted">O‘lcham, rang yoki kashta haqida to‘g‘ridan-to‘g‘ri sotuvchidan so‘rang.</p>
              {askUrl
                ? <button onClick={() => openExternal(askUrl)} className="mt-2 flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-sea text-[11px] font-semibold text-white"><Send className="size-3.5" /> Telegram’da yozish</button>
                : <a href={`tel:${contact.phone}`} className="mt-2 flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-sea text-[11px] font-semibold text-white"><Phone className="size-3.5" /> Qo‘ng‘iroq qilish</a>}
            </div>
          ) : null}
        </aside>
      </div>

      {ship && <Note title="Yetkazib berish" done="Toshkent bo‘ylab 1 kun, viloyatlarga 2–3 kun. 500 000 so‘mdan yuqori buyurtmada yetkazish bepul." onClose={() => setShip(false)} plain />}
    </div>
  )
}

function Note({ title, done, onClose, plain }) {
  const [sent, setSent] = useState(!!plain)
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[400px] rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between"><h3 className="text-[16px] font-bold">{title}</h3><button onClick={onClose} aria-label="Yopish"><X className="size-4 text-muted" /></button></div>
        {sent ? <p className="py-4 text-[13px] leading-relaxed text-ink-2">{done}</p> : (
          <form onSubmit={(e) => { e.preventDefault(); setSent(true) }} className="flex flex-col gap-2">
            <textarea required placeholder="Savolingiz..." className="h-24 rounded-lg bg-page p-3 text-[12px] outline-none" />
            <button className="h-10 rounded-lg bg-sea text-[13px] font-semibold text-white">Yuborish</button>
          </form>
        )}
      </div>
    </div>
  )
}

function ChartTable({ info, current, small }) {
  return (
    <table className={`mt-2 w-full text-left ${small ? 'text-[10px]' : 'text-[12px]'}`}>
      <thead><tr className="text-muted">{info.head.map((h) => <th key={h} className="py-1 font-medium">{h}</th>)}</tr></thead>
      <tbody>{info.rows.map((r) => <tr key={r[0]} className={`border-t border-line ${current && chartKey(current) === r[0] ? 'bg-sea-50 font-semibold' : ''}`}>{r.map((c, i) => <td key={i} className={`py-1 ${i === 0 ? 'font-semibold' : ''}`}>{c}</td>)}</tr>)}</tbody>
    </table>
  )
}
