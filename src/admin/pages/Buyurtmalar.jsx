import { pctText, rateOf } from '../../lib/commissionCore'
import { friendlyError } from '../../lib/friendlyError'
import { useMemo, useState } from 'react'
import { Eye, ShoppingBag } from 'lucide-react'
import { listOrders, orderAction, orderDetail, useAdminList } from '../api'
import ConfirmReason from '../components/ConfirmReason'
import { dmyhm, maskPhone, num, ORDER_STATUS, payLabel, som, fullPhone } from '../format'
import Modal from '../components/Modal'
import { PayBadge } from '../components/dashboard/StatusBadge'
import {
  Btn, DataTable, Empty, FilterTabs, KpiStrip, MigrateBanner, MobileCards,
  PageHeader, Pagination, RowActions, SearchRow, StatusDot, TableCard, card, SafeImg,
} from '../components/ui'

export default function Buyurtmalar() {
  const [tab, setTab] = useState('all')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [detail, setDetail] = useState(null)
  const [msg, setMsg] = useState('')
  const [act, setAct] = useState(null) // { action, status?, title, text, label, danger, needReason }
  const [note, setNote] = useState('')
  const NEXT = { yangi: 'tasdiqlandi', tasdiqlandi: 'tayyorlanmoqda', tayyorlanmoqda: 'yetkazilmoqda', yetkazilmoqda: 'yetkazildi' }
  const closed = (d) => ['yetkazildi', 'bekor_qilindi'].includes(d?.status)
  const buyerName = (d) => d?.customer_name || d?.contact_person || 'Xaridor'
  const sellerName = (d) => d?.seller?.shop_name || d?.seller?.name || 'Sotuvchi'
  async function runAction(reason = '') {
    const next = await orderAction(detail.id, act.action, act.status || '', act.action === 'note' ? note : reason)
    setDetail(next); setNote(next?.admin_note || ''); setMsg('Saqlandi.'); reload()
  }

  const { loading, error, needsMigration, rows, total, counts, extra, reload } = useAdminList(
    () => listOrders({ tab, q, page, pageSize }),
    [tab, q, page, pageSize],
  )
  const isUnknown = (c) => !c || /^(noma.?lum|unknown|—|-)$/i.test(String(c).trim())
  const knownRegions = (extra.regions || []).filter((r) => !isUnknown(r.city))
  const unknownRegion = (extra.regions || []).filter((r) => isUnknown(r.city)).reduce((a, r) => a + (Number(r.count) || 0), 0)
  const tabs = useMemo(() => [
    { id: 'all', label: 'Barchasi', count: counts.all },
    { id: 'kutilmoqda', label: 'Kutilmoqda', count: counts.kutilmoqda },
    ...(counts.kechikkan != null ? [{ id: 'kechikkan', label: 'Kechikkan (48 soatdan ko‘p)', count: counts.kechikkan }] : []),
    { id: 'yuborilgan', label: 'Yuborilgan', count: counts.yuborilgan },
    { id: 'yetkazilgan', label: 'Yetkazilgan', count: counts.yetkazilgan },
    { id: 'bekor', label: 'Bekor qilingan', count: counts.bekor },
  ], [counts])

  async function open(id) {
    try { const d = await orderDetail(id); setDetail(d); setNote(d?.admin_note || ''); setMsg('') }
    catch (e) { setMsg(friendlyError(e)) }
  }

  const kpis = [
    { label: 'Jami buyurtmalar', value: num(counts.all), sub: 'Barcha davr' },
    { label: 'Kutilmoqda', value: num(counts.kutilmoqda), sub: 'Yangi buyurtmalar' },
    { label: 'Yuborilgan', value: num(counts.yuborilgan), sub: 'Yo‘lda' },
    { label: 'Yetkazilgan', value: num(counts.yetkazilgan), sub: 'Muvaffaqiyatli' },
  ]

  return (
    <div>
      <PageHeader title="Buyurtmalar" subtitle="Platformadagi barcha buyurtmalar va ularning holati" />
      <MigrateBanner show={needsMigration} />
      {msg && <p role="status" className="mt-3 rounded-xl bg-[#eef8f6] px-3 py-2 text-[13px]">{msg}</p>}
      <KpiStrip items={kpis} />
      <FilterTabs tabs={tabs} value={tab} onChange={(v) => { setTab(v); setPage(1) }} />
      <SearchRow value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder="Buyurtma kodi, xaridor yoki sotuvchi..." onFilter={() => {}} />
      {loading && <p className="mt-6 text-[#5C6E80]">Yuklanmoqda…</p>}
      {error && !needsMigration && <p role="alert" className="mt-6 text-[#b42318]">{error}</p>}

      <div className="mt-4 grid gap-4 min-[1800px]:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          <MobileCards rows={rows} render={(r) => (
            <button type="button" className="flex w-full gap-3 text-left" onClick={() => open(r.id)}>
              <SafeImg src={r.first_item?.image_url} className="size-14 shrink-0 rounded-lg object-cover"
                fallback={<span className="grid size-14 shrink-0 place-items-center rounded-lg bg-[#F0FDFA]"><ShoppingBag className="size-5 text-[#0F766E]" /></span>} />
              <div className="min-w-0 flex-1">
                <div className="font-semibold">#{r.code}</div>
                <div className="text-[12px] text-[#5C6E80]">{r.shop_name} · {som(r.subtotal)}</div>
              </div>
              <span className="flex flex-col items-end gap-1">
                <StatusDot tone={ORDER_STATUS[r.status]?.tone || 'gray'}>{ORDER_STATUS[r.status]?.label || r.status}</StatusDot>
                {r.stale && <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#92400E]">Kechikkan</span>}
              </span>
            </button>
          )} />

          <TableCard className="hidden lg:block">
            <DataTable stickyLast head={['#', 'Buyurtma', 'Xaridor', 'Mahsulot', 'Sotuvchi', 'Summa', 'Holat', 'Amallar']}>
              {rows.map((r, i) => (
                <tr key={r.id} className="border-t border-[#EEF3F4] [&>td]:whitespace-nowrap">
                  <td className="px-3 py-3 text-[#8A9AA8]">{(page - 1) * pageSize + i + 1}</td>
                  <td className="px-3 py-3">
                    <div className="font-semibold text-[#0F766E]">#{r.code}</div>
                    <div className="text-[11.5px] text-[#8A9AA8]">{dmyhm(r.created_at)}</div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="max-w-[140px] truncate font-semibold" title={r.customer_name || ''}>{r.customer_name || '—'}</div>
                    <div className="whitespace-nowrap text-[11.5px] text-[#8A9AA8]">{maskPhone(r.customer_phone)}</div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <SafeImg src={r.first_item?.image_url} className="size-9 shrink-0 rounded-lg object-cover"
                        fallback={<span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#F0FDFA]"><ShoppingBag className="size-4 text-[#0F766E]/70" /></span>} />
                      <span className="block max-w-[110px] truncate" title={r.first_item?.name || ''}>{r.first_item?.name || '—'}</span>
                      {r.items_count > 1 && <span className="text-[11.5px] text-[#8A9AA8]">+{r.items_count - 1}</span>}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="max-w-[140px] truncate" title={r.shop_name || ''}>{r.shop_name}</div>
                    <div className="max-w-[140px] truncate text-[11.5px] text-[#8A9AA8]">{r.city || '—'}</div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 font-bold text-[#0F766E]">{som(r.subtotal)}</td>
                  <td className="px-3 py-3">
                    <StatusDot tone={ORDER_STATUS[r.status]?.tone || 'gray'}>{ORDER_STATUS[r.status]?.label || r.status}</StatusDot>
                    {r.stale && <span className="mt-1 block w-fit rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#92400E]" title="Holati 48 soatdan beri o‘zgarmagan (yangi / tasdiqlangan / tayyorlanmoqda)">Kechikkan</span>}
                  </td>
                  <td className="px-3 py-3"><Btn className="!px-2.5" aria-label={`#${r.code} buyurtmani ko‘rish`} title="Ko‘rish" onClick={() => open(r.id)}><Eye className="size-4" /></Btn></td>
                </tr>
              ))}
              {!loading && !rows.length && <tr><td colSpan={8}><Empty /></td></tr>}
            </DataTable>
          </TableCard>
          <Pagination page={page} pageSize={pageSize} total={total} onPage={setPage} onPageSize={(n) => { setPageSize(n); setPage(1) }} />
        </div>

        <aside className={`${card} hidden h-fit min-w-0 p-4 lg:block`}>
          <h3 className="text-[14px] font-bold">Viloyat bo‘yicha buyurtmalar</h3>
          <ul className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2 xl:grid-cols-3 min-[1800px]:grid-cols-1">
            {knownRegions.map((r) => (
              <li key={r.city} className="flex items-center justify-between text-[13px]">
                <span className="text-[#3D4E5F]">{r.city}</span>
                <span className="font-bold text-[#0F766E]">{num(r.count)}</span>
              </li>
            ))}
            {!knownRegions.length && <Empty text="Viloyat ma’lumoti yo‘q — buyurtma manzillarida viloyat ko‘rsatilmagan" />}
            {knownRegions.length > 0 && unknownRegion > 0 && (
              <li className="flex items-center justify-between text-[12.5px] text-[#8A9AA8]"><span>Noma’lum</span><span>{num(unknownRegion)}</span></li>
            )}
          </ul>
        </aside>
      </div>

      <Modal open={!!detail} onClose={() => setDetail(null)} title={`Buyurtma #${detail?.code || ''}`} sheet
        headerIcon={<ShoppingBag className="size-5" />} width="max-w-[680px]"
        footer={<Btn onClick={() => setDetail(null)}>Yopish</Btn>}
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusDot tone={ORDER_STATUS[detail.status]?.tone || 'gray'}>{ORDER_STATUS[detail.status]?.label}</StatusDot>
              <PayBadge method={detail.payment_method} />
              <span className="text-[12.5px] text-[#5C6E80]">{dmyhm(detail.created_at)}</span>
            </div>
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[#CCFBF1] bg-[#CCFBF1] sm:grid-cols-4">
              {[
                { label: 'Jami', value: som(detail.subtotal) },
                { label: `Komissiya (${pctText(rateOf(detail))})`, value: som(detail.commission) },
                { label: 'Sotuvchiga', value: som(detail.payout) },
                { label: 'To‘lov', value: payLabel(detail.payment_method) },
              ].map((x) => (
                <div key={x.label} className="bg-[#F0FDFA] p-3">
                  <div className="text-[11px] text-[#5C6E80]">{x.label}</div>
                  <div className="mt-0.5 text-[13.5px] font-extrabold">{x.value}</div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3 text-[13px]">
              <div><div className="text-[#8A9AA8]">Xaridor</div><div className="font-semibold">{buyerName(detail)}</div><a href={`tel:${String(detail.customer_phone || '').replace(/[^\d+]/g, '')}`} className="text-[#0F766E] underline">{fullPhone(detail.customer_phone)}</a></div>
              <div><div className="text-[#8A9AA8]">Sotuvchi</div><div className="font-semibold">{sellerName(detail)}</div><div>{detail.seller?.city} · {maskPhone(detail.seller?.phone)}</div></div>
              <div className="col-span-2"><div className="text-[#8A9AA8]">Manzil</div><div className="font-semibold">{detail.address || '—'}</div></div>
            </div>
            <ul className="space-y-2">
              {(detail.items || []).map((it) => (
                <li key={it.id} className="flex items-center gap-3 rounded-xl border border-[#E6EEF0] p-2.5">
                  {it.image_url ? <img src={it.image_url} alt="" className="size-12 rounded-lg object-cover" /> : <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-[#F0FDFA]"><ShoppingBag className="size-5 text-[#0F766E]/70" /></span>}
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{it.name || it.product_name || 'Mahsulot'}</div>
                    <div className="text-[12px] text-[#5C6E80]">{it.qty} × {som(it.price)}</div>
                  </div>
                  <div className="font-bold text-[#0F766E]">{som(it.total)}</div>
                </li>
              ))}
            </ul>
            <div className="rounded-xl border border-[#E6EEF0] p-3">
              <div className="text-[12.5px] font-semibold text-[#12263a]">Admin amallari</div>
              {detail.payment_status === 'refunded' && <p className="mt-1 text-[12.5px] text-[#5C6E80]">To‘lov xaridorga qaytarilgan.</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                {NEXT[detail.status] && (
                  <Btn tone="primary" onClick={() => setAct({ action: 'status', status: NEXT[detail.status], title: 'Holatni o‘zgartirish', label: 'O‘zgartirish', needReason: false,
                    text: `Buyurtma holati “${ORDER_STATUS[NEXT[detail.status]]?.label}” ga o‘tkaziladi.` })}>
                    “{ORDER_STATUS[NEXT[detail.status]]?.label}” qilish
                  </Btn>
                )}
                {!closed(detail) && detail.payment_status !== 'released' && (
                  <Btn onClick={() => setAct({ action: 'cancel', title: 'Buyurtmani bekor qilish', label: 'Bekor qilish', danger: true, needReason: true,
                    text: `#${detail.code} bekor qilinadi. Sabab xaridor va sotuvchiga ko‘rinadi.` })}>Bekor qilish</Btn>
                )}
                {!['refunded', 'released'].includes(detail.payment_status) && (
                  <Btn onClick={() => setAct({ action: 'refund', title: 'Pul qaytarildi deb belgilash', label: 'Belgilash', danger: true, needReason: true,
                    text: 'Pul xaridorga haqiqatda qaytarilganini tasdiqlang. Buyurtma bekor qilinadi (yetkazilgan bo‘lsa, holat saqlanadi).' })}>Pul qaytarildi</Btn>
                )}
              </div>
              <label className="mt-3 block text-[12.5px] font-semibold text-[#12263a]">Nizo / admin izohi
                <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nizo tafsilotlari, kelishuvlar, qo‘ng‘iroqlar…"
                  className="mt-1 w-full rounded-xl border border-[#e6ebf2] px-3 py-2 text-[13.5px] font-normal" />
              </label>
              <div className="mt-2 flex justify-end">
                <Btn onClick={() => setAct({ action: 'note', title: 'Izohni saqlash', label: 'Saqlash', needReason: false, text: 'Nizo izohi saqlanadi (faqat adminlarga ko‘rinadi).' })}>Izohni saqlash</Btn>
              </div>
            </div>
          </div>
        )}
      </Modal>
      <ConfirmReason open={!!act && !!detail} title={act?.title} text={act?.text} confirmLabel={act?.label} danger={!!act?.danger}
        needReason={!!act?.needReason} reasonLabel="Sabab / izoh" onClose={() => setAct(null)} onConfirm={runAction} />
    </div>
  )
}
