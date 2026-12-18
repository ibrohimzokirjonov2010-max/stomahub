import { useEffect, useState } from 'react'
import { RestrictedNotice, BlockNotice, useDoctorVerified } from '../restricted.jsx'
import { purchaseBlock } from '../lib/purchaseGuard'
import { useSession } from '../sessionStore'
import { goBuyNow } from '../checkoutUtils'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ChevronLeft, ChevronRight, Star, BadgeCheck, PackageOpen, CalendarDays, Barcode, Boxes, MapPinned, Truck, FileText,
  ShoppingCart, RefreshCw, MapPin, Package, ArrowRight, CircleCheck, MessageCircle, Phone,
} from 'lucide-react'
import { QtyStepper } from '../components/market/CartPanel'
import { useSellerContact } from '../lib/useSellerContact'
import { productQuestionText, sellerAskHref } from '../lib/sellerAsk'
import { openExternal } from '../ustaContact'
import { marketProducts, productById, similarTo, som } from '../marketData'
import { fetchProductReviews, useMarket } from '../buyerApi'
import { BirgaOlishadi, useTrackView } from '../personal/PersonalBlocks'
import { useCart } from '../cart'
import { SaleBadge, LikeButton, Rating, AddButton } from '../components/market/ProductCard'
import { ToothIcon } from '../components/icons'
import Lightbox from '../components/Lightbox'
import NaturalImg from '../components/NaturalImg'
import ReviewList from '../components/ReviewList'

export default function Product() {
  const { id } = useParams()
  const market = useMarket()
  const p = productById(id)
  if (!p) {
    return (
      <div className="grid min-h-[320px] place-items-center text-center">
        <div>
          <p className="text-[14px] font-semibold text-ink">{market.status === 'loading' || market.status === 'idle' ? 'Mahsulot yuklanmoqda…' : market.status === 'error' ? market.error : 'Mahsulot topilmadi yoki sotuvdan olingan'}</p>
          <Link to="/marketplace" className="mt-3 inline-flex text-[13px] font-semibold text-sea">Marketplace’ga qaytish</Link>
        </div>
      </div>
    )
  }
  return <ProductBody key={p.id} p={p} />
}

function productTabs(p) {
  const t = [{ key: 'tavsif', label: 'Tavsif' }]
  if (p.clinicalUse) t.push({ key: 'klinik', label: 'Klinik qo‘llanish', text: p.clinicalUse })
  if (p.techSpecs?.length) t.push({ key: 'texnik', label: 'Xususiyatlari', rows: p.techSpecs })
  if (p.certificate?.length) t.push({ key: 'sertifikat', label: 'Sertifikat', rows: p.certificate })
  const terms = [
    ...(p.minQty > 1 ? [['Minimal buyurtma', `${p.minQty} ${p.uom || 'dona'}`]] : []),
    ...(p.priceTiers || []).map((x) => [`${x.min_qty} ${p.uom || 'dona'} dan`, `${som(x.price)} / ${p.uom || 'dona'}`]),
  ]
  if (p.deliveryInfo || terms.length) t.push({ key: 'yetkazish', label: 'Yetkazib berish', text: p.deliveryInfo, rows: terms })
  if (p.reorder?.enabled) t.push({ key: 'qayta', label: 'Qayta buyurtma', text: `Sotuvchi bu mahsulotni har ${p.reorder.intervalDays} kunda qayta buyurtma qilishni tavsiya qiladi. Buyurtmalarim bo‘limidan bir bosishda qayta buyurtma bering.` })
  return t
}

function ProductTabBody({ t, p }) {
  if (!t) return null
  return (
    <div className="lg:col-span-3">
      {t.text && <p className="whitespace-pre-line text-[10px] leading-[1.6] text-ink-2">{t.text}</p>}
      {t.rows?.length > 0 && (
        <dl className={`${t.text ? 'mt-3' : ''} max-w-[560px]`}>
          {t.rows.map(([k, v, url], i) => (
            <div key={`${k}-${i}`} className="grid grid-cols-2 border-b border-line/70 py-[4px] text-[9.5px] last:border-0">
              <dt className="text-muted">{k}</dt>
              <dd className="text-ink">{url ? <a href={url} target="_blank" rel="noreferrer" className="text-sea hover:underline">{v}</a> : v}</dd>
            </div>
          ))}
        </dl>
      )}
      {t.key === 'qayta' && p.minQty > 1 && <p className="mt-2 text-[9.5px] text-muted">Minimal miqdor: {p.minQty} {p.uom || 'dona'}</p>}
    </div>
  )
}

function ProductBody({ p }) {
  const verified = useDoctorVerified()
  const uid = useSession()?.user?.id || ''
  const block = purchaseBlock(p, { uid, verified })
  const rxBlocked = block?.code === 'rx'
  const id = p.id
  const similarProducts = similarTo(p)
  useTrackView(p)
  const [reviews, setReviews] = useState([])
  useEffect(() => {
    let alive = true
    fetchProductReviews(p.id).then((rows) => alive && setReviews(rows)).catch(() => {})
    return () => { alive = false }
  }, [p.id])
  const [img, setImg] = useState(0)
  const [zoom, setZoom] = useState(false)
  const minQty = Math.max(1, p.minQty || 1)
  const [tab, setTab] = useState(0)
  const { add } = useCart()
  const navigate = useNavigate()
  const n = p.images.length
  // Miqdor tanlash (telefondagi kabi): minimal buyurtmadan ombordagi songacha.
  const maxQty = Math.max(minQty, Math.min(99, Number(p.stock) || 0))
  const [qty, setQty] = useState(minQty)
  const pickQty = (q) => setQty(Math.min(maxQty, Math.max(minQty, q)))
  // Sotuvchiga yozish — sotuvchining ochiq aloqasi (Telegram yoki telefon) bo‘lsa.
  const contact = useSellerContact(p.sellerId || null)
  const askHref = sellerAskHref(contact, productQuestionText({ name: p.name, url: typeof window !== 'undefined' ? window.location.href : '' }))
  const askSeller = () => { if (!askHref) return; if (askHref.startsWith('tel:')) window.location.href = askHref; else openExternal(askHref) }

  useEffect(() => { setImg(0); setTab(0); setQty(minQty) }, [id, minQty])

  const facts = [
    { icon: PackageOpen, label: 'Holati', value: 'Yangi (yopiq)' },
    { icon: Boxes, label: 'Miqdor', value: p.stock > 0 ? `Omborda ${p.stock}` : 'Tugagan', ok: p.stock > 0 },
    { icon: MapPinned, label: 'Sotuvchi', value: p.seller || '—' },
    { icon: Truck, label: 'To‘lov', value: 'Naqd, yetkazishda' },
  ]
  // Only tabs the seller actually filled are shown (no "ma’lumot qo‘shmagan" placeholders).
  const tabs = productTabs(p)

  return (
    <div className="pb-6 pt-2.5 lg:pl-1.5">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_278px] xl:gap-x-4">
      <div className="min-w-0">
      {/* Breadcrumb */}
      <nav className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
        <Link to="/marketplace" className="hover:text-sea">Marketplace</Link> <ChevronRight className="size-3" />
        {p.category && <><Link to={`/marketplace?cat=${encodeURIComponent(p.category)}`} className="hover:text-sea">{p.category}</Link> <ChevronRight className="size-3" /></>}
        <span className="font-medium text-ink">{p.name}</span>
      </nav>

      <div className="mt-2.5 grid gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] xl:gap-x-6">
        {/* Galereya */}
        <div>
          {/* Ramka rasmga moslashadi: katta rasm — kvadrat, kichik/keng rasm — asl o‘lchamida, markazda (cho‘zilmaydi) */}
          <div data-testid="product-gallery-frame" className="relative overflow-hidden rounded-xl bg-[#f3f6f8] [container-type:inline-size]">
            <button type="button" onClick={() => setZoom(true)} aria-label="Rasmni kattalashtirish" className="flex min-h-[300px] w-full cursor-zoom-in items-center justify-center p-4">
              <NaturalImg key={p.images[img]} src={p.images[img]} alt={p.name} className="rounded-md" boundW="100%" boundH="calc(100cqw - 2rem)" />
            </button>
            {n > 1 && <span className="pointer-events-none absolute bottom-2.5 right-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[11.5px] font-semibold text-white">{img + 1} / {n}</span>}
            {n > 1 && <GalleryArrow side="left" onClick={() => setImg((img - 1 + n) % n)} />}
            {n > 1 && <GalleryArrow side="right" onClick={() => setImg((img + 1) % n)} />}
          </div>
          <div className={`no-scrollbar mt-2.5 flex gap-2 overflow-x-auto ${n > 1 ? '' : 'hidden'}`}>
            {p.images.map((t, i) => (
              <button
                key={`${i}-${t}`}
                type="button"
                aria-label={`Rasm ${i + 1}`}
                onClick={() => setImg(i)}
                className={`aspect-[70/55] w-[calc((100%-2rem)/5)] shrink-0 overflow-hidden rounded-lg bg-white ${i === img ? 'ring-2 ring-sea' : 'ring-1 ring-line hover:ring-sea/50'}`}
              >
                <img src={t} alt={`${p.name} — rasm ${i + 1}`} className="size-full object-contain p-1" />
              </button>
            ))}
          </div>
        </div>

        {zoom && <Lightbox images={p.images} index={img} onIndex={setImg} onClose={() => setZoom(false)} alt={p.name} />}

        {/* Ma'lumot */}
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span className="text-[12.5px] text-ink-2">{p.brand}</span>
          </div>
          <h1 className="mt-1 text-[25px] font-extrabold leading-tight tracking-tight text-ink">{p.name}</h1>
          <p className="text-[15px] text-muted">{p.type}</p>
          <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-ink-2">
            {p.brand || p.category}
          </div>
          <p className="mt-2.5 text-[9.5px] leading-[1.6] text-ink-2">{p.short}</p>

          <div className="mt-3 grid grid-cols-2 gap-x-2 gap-y-3.5 rounded-xl bg-white p-3 shadow-card sm:grid-cols-3">
            {facts.map(({ icon: Icon, label, value, ok }) => (
              <div key={label} className="flex gap-2">
                <Icon className="mt-0.5 size-[17px] shrink-0 text-ink-2" strokeWidth={1.5} />
                <div className="leading-tight">
                  <p className="whitespace-nowrap text-[8.5px] text-muted">{label}</p>
                  <p className={`mt-1 whitespace-nowrap text-[10px] font-medium ${ok ? 'text-ok' : 'text-ink'}`}>{value}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {(Array.isArray(p.documents) ? p.documents : []).filter((d) => d?.url).map((d) => [d.name || 'Hujjat', d.size || '', d.url]).map(([t, s, url]) => (
              <div key={t} className="flex items-center gap-2.5 rounded-xl bg-white p-3 shadow-card">
                <FileText className="size-[22px] shrink-0 text-sale" strokeWidth={1.5} />
                <div className="flex-1 leading-tight">
                  <p className="whitespace-nowrap text-[10px] font-medium text-ink">{t}</p>
                  <p className="mt-0.5 text-[8.5px] text-muted">{s}</p>
                </div>
                <a href={url} target="_blank" rel="noreferrer" className="rounded-md bg-sea-50 px-2 py-1 text-[9px] font-semibold text-sea-600 hover:bg-sea-100">Yuklash</a>
              </div>
            ))}
          </div>
        </div>

      </div>
      </div>

        {/* Xarid bloki */}
        <aside className="h-fit rounded-xl bg-white p-3.5 shadow-card xl:mt-1">
          <div className="flex items-start justify-between">
            <div>
              <SaleBadge badge={p.badge} className="-ml-1 rounded-sm" />
              <p className="mt-1 text-[23px] font-extrabold leading-none tracking-tight text-ink">{som(p.price)}{p.uom && p.uom !== 'dona' && <span className="ml-1 text-[11px] font-medium text-muted">/ {p.uom}</span>}</p>
              {(minQty > 1 || p.priceTiers?.length > 0) && (
                <p className="mt-1 text-[10px] text-ink-2">
                  {minQty > 1 && <>Minimal buyurtma: <b>{minQty} {p.uom || 'dona'}</b></>}
                  {p.priceTiers?.map((t) => <span key={t.min_qty} className="ml-2 rounded bg-sea-50 px-1.5 py-0.5 text-sea-600">{t.min_qty}+ — {som(t.price)}</span>)}
                </p>
              )}
              {p.oldPrice > p.price && (
                <p className="mt-2 flex gap-3 text-[9.5px]">
                  <span className="text-muted line-through">{som(p.oldPrice)}</span>
                  <span className="font-medium text-sea">Tejaysiz: {som(p.oldPrice - p.price)}</span>
                </p>
              )}
            </div>
            <LikeButton productId={p.id} name={p.name} image={p.thumbs?.[0] || p.image} className="size-7 bg-[#f3f6fa]" />
          </div>

          <p className="mt-3 text-[10px] text-muted">{p.stock > 0 ? `${p.stock} ${p.uom || 'dona'} mavjud` : 'Tugagan'}</p>

          {rxBlocked ? <RestrictedNotice className="mt-2.5" /> : (block?.code === 'own' || block?.code === 'test') ? <BlockNotice className="mt-2.5" text={block.text} /> : <>
          {p.stock > 0 && (
            <div className="mt-2.5 flex items-center justify-between">
              <span className="text-[10.5px] text-ink-2">Miqdor</span>
              <QtyStepper size="lg" value={qty} onChange={pickQty} />
            </div>
          )}
          <button
            disabled={p.stock < 1} onClick={() => add({ ...p, image: p.thumbs[0] }, qty)}
            className="mt-2.5 flex h-[33px] w-full items-center justify-center gap-2.5 rounded-lg bg-sea text-[11.5px] font-semibold text-white transition hover:bg-sea-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ShoppingCart className="size-4" /> {p.stock < 1 ? 'Tugagan' : 'Savatga qo‘shish'}
          </button>
          <button disabled={p.stock < 1} onClick={() => goBuyNow(navigate, { ...p, image: p.thumbs[0] }, qty, 'market')} className="mt-2 h-[32px] w-full rounded-lg border border-sea-100 bg-sea-50 text-[11px] font-semibold text-sea-600 transition hover:bg-sea-100">
            Hozir xarid qilish
          </button>
          </>}
          {askHref && (
            <button type="button" onClick={askSeller} className="mt-2 flex h-[32px] w-full items-center justify-center gap-1.5 rounded-lg border border-sea/60 text-[11px] font-semibold text-sea transition hover:bg-sea-50">
              {askHref.startsWith('tel:') ? <><Phone className="size-3.5" /> Sotuvchiga qo‘ng‘iroq</> : <><MessageCircle className="size-3.5" /> Sotuvchiga yozish</>}
            </button>
          )}

          <Link to={p.sellerId ? `/dokon/${p.sellerId}` : '/marketplace'} className="mt-3 flex gap-3 rounded-lg border-t border-line pt-3 hover:bg-[#f6faf9]">
            <div className="grid size-[48px] shrink-0 place-items-center rounded-full bg-white shadow-card ring-1 ring-line">
              <div className="text-center leading-none text-sea">
                <ToothIcon className="mx-auto size-[18px]" strokeWidth={2} />
                <p className="mt-0.5 text-[7px] font-bold text-ink">StomaHub</p>
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 text-[10.5px] font-bold text-ink">
                {p.seller || 'Sotuvchi'} <BadgeCheck className="size-3.5 fill-[#1a73e8] text-white" />
              </p>
              <p className="mt-0.5 flex items-center gap-1 text-[9px] text-ink-2">
                <Package className="size-[10px]" /> {marketCount(p.sellerId)} ta mahsulot sotuvda
              </p>
              <p className="mt-1 text-[10px] font-semibold text-sea">Do‘konni ko‘rish →</p>
            </div>
          </Link>
        </aside>
      </div>

      {/* Tablar */}
      <div className="relative mt-4 flex gap-1 overflow-x-auto no-scrollbar">
        {tabs.map((t, i) => (
          <button
            key={t.key}
            onClick={() => setTab(i)}
            className={`relative shrink-0 rounded-t-lg px-3.5 pb-1.5 pt-1 text-[10.5px] transition ${
              i === tab ? 'bg-sea-50 font-semibold text-ink after:absolute after:inset-x-1.5 after:bottom-0 after:h-[2px] after:rounded-full after:bg-sea' : 'text-ink-2 hover:text-sea'
            } ${i === 0 ? 'ml-2' : 'sm:ml-5'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="grid gap-5 rounded-xl bg-white p-3.5 shadow-card lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.85fr)_240px]">
        {tabs[tab]?.key !== 'tavsif' ? (
          <ProductTabBody t={tabs[tab]} p={p} />
        ) : (
          <>
            <div>
              <p className="text-[10px] leading-[1.6] text-ink-2">{p.description}</p>
              <ul className="mt-2 space-y-1.5">
                {p.features.map((f) => (
                  <li key={f} className="flex items-center gap-2 text-[9.5px] text-ink">
                    <CircleCheck className="size-[13px] fill-[#3d8fe0] text-white" /> {f}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-1 text-[9.5px] font-bold text-ink">Asosiy xususiyatlar</p>
              <dl>
                {p.specs.map(([k, v]) => (
                  <div key={k} className="grid grid-cols-2 border-b border-line/70 py-[3px] text-[8.5px] last:border-0">
                    <dt className="text-muted">{k}</dt>
                    <dd className="text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <img src="/images/market/tooth.jpg" alt="" className="hidden h-[128px] w-full rounded-lg object-cover lg:block" />
          </>
        )}
      </div>

      <section id="product-reviews" className="mt-4 rounded-xl bg-white p-3.5 shadow-card">
        <h2 className="text-[14px] font-bold text-ink">Sharhlar{reviews.length ? ` (${reviews.length})` : ''}</h2>
        <div className="mt-1">
          <ReviewList
            reviews={reviews}
            emptyTitle="Hozircha sharhlar yo‘q"
            emptyText="Yetkazilgan buyurtmani baholagan xaridorlarning fikrlari shu yerda chiqadi."
            className="!border-0 !shadow-none !px-0"
          />
        </div>
      </section>

      <BirgaOlishadi product={p} desktop />

      {/* O'xshash mahsulotlar */}
      <div className="mb-2 mt-4 flex items-center justify-between">
        <h2 className="text-[13px] font-bold text-ink">O‘xshash mahsulotlar</h2>
        <Link to="/marketplace" className="flex items-center gap-1.5 text-[9px] font-medium text-sea hover:underline">
          Barchasini ko‘rish <ArrowRight className="size-3" />
        </Link>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {similarProducts.map((s) => (
          <div key={s.id} className="relative flex gap-2 rounded-xl bg-white p-2.5 shadow-card transition hover:shadow-md">
            <Link to={`/product/${s.id}`} aria-label={s.name} className="absolute inset-0 z-[1] rounded-xl" />
            <SaleBadge badge={s.badge} className="absolute left-2 top-2 z-10" />
            <img src={s.image} alt={s.name} className="h-[88px] w-[38%] shrink-0 object-contain" />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between">
                <p className="truncate text-[10px] font-bold text-ink">{s.name}</p>
                <LikeButton productId={s.id} name={s.name} image={s.image} className="relative z-[2] -mr-1 -mt-1" />
              </div>
              <p className="text-[9.5px] text-ink-2">{s.type}</p>
              <p className="text-[8.5px] text-muted">{s.brand}</p>
              
              <div className="mt-1 flex items-end justify-between">
                <div className="leading-tight">
                  {s.oldPrice && <p className="text-[8.5px] text-muted line-through">{som(s.oldPrice)}</p>}
                  <p className={`whitespace-nowrap text-[11.5px] font-bold ${s.oldPrice ? 'text-sale' : 'text-sea-600'}`}>{som(s.price)}</p>
                </div>
                <span className="relative z-[2]"><AddButton product={s} className="w-[34px]" /></span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function marketCount(sellerId) {
  return marketProducts.filter((x) => x.sellerId === sellerId).length
}

function GalleryArrow({ side, onClick }) {
  const Icon = side === 'left' ? ChevronLeft : ChevronRight
  return (
    <button
      onClick={onClick}
      aria-label={side === 'left' ? 'Oldingi' : 'Keyingi'}
      className={`absolute top-1/2 grid size-[26px] -translate-y-1/2 place-items-center rounded-full bg-white/95 text-ink shadow-md transition hover:bg-white ${side === 'left' ? 'left-2.5' : 'right-2.5'}`}
    >
      <Icon className="size-4" />
    </button>
  )
}

function Stars({ value }) {
  return (
    <span className="flex">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`size-[11px] ${i <= Math.round(value - 0.3) ? 'fill-star text-star' : 'fill-star/40 text-star/40'}`} />
      ))}
    </span>
  )
}
