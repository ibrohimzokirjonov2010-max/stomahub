import { useEffect, useState } from 'react'
import { Plus, Save, Trash2 } from 'lucide-react'
import { friendlyError } from '../../../lib/friendlyError'
import { setCommissionRulesCache } from '../../../lib/commission'
import { pctText, pickRate } from '../../../lib/commissionCore'
import { MARKET_CATEGORIES, FORMA_CATEGORY, JIHOZ_CATEGORY } from '../../../config/productCatalog'
import { deleteCommissionRule, listCommissionRules, saveCommissionRule } from '../../api'
import { Btn, card } from '../ui'

const CATEGORIES = [...MARKET_CATEGORIES, FORMA_CATEGORY, JIHOZ_CATEGORY]
const SCOPE = { product: 'Mahsulot sotuvi', seminar: 'Seminar ro‘yxati' }
const inputCls = 'w-full rounded-lg border border-[#E6EEF0] bg-[#F8FBFC] px-2 py-1.5 text-[13px] outline-none focus:border-[#0F766E]'
const toDate = (v) => (v ? String(v).slice(0, 10) : '')
// Sana Toshkent vaqti bilan kun boshidan (UTC+5)
const fromDate = (v) => (v ? `${v}T00:00:00+05:00` : null)

export function ruleError(r) {
  const pct = Number(String(r.pct ?? '').replace(',', '.'))
  if (!Number.isFinite(pct) || String(r.pct ?? '').trim() === '') return 'Foizni kiriting'
  if (pct < 0 || pct > 50) return 'Foiz 0 dan 50 gacha'
  if (r.starts && r.ends && r.ends <= r.starts) return 'Tugash sanasi boshlanishdan keyin bo‘lsin'
  return ''
}

const toForm = (r) => ({ ...r, pct: String(Math.round(Number(r.rate) * 10000) / 100), starts: toDate(r.starts_at), ends: toDate(r.ends_at) })

export default function CommissionRules() {
  const [rows, setRows] = useState(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState('')

  const load = () => listCommissionRules()
    .then((list) => { setRows(list.map(toForm)); setCommissionRulesCache(list) })
    .catch((e) => { setRows([]); setMsg(/commission_rules/i.test(e?.message || '') ? '0087 migratsiyasi hali qo‘llanmagan — hozir hamma joyda 12%.' : friendlyError(e)) })
  useEffect(() => { load() }, [])

  const patch = (i, k, v) => setRows((list) => list.map((r, j) => (j === i ? { ...r, [k]: v, dirty: true } : r)))
  const add = () => setRows((list) => [...list, { scope: 'product', category: '', pct: '', starts: '', ends: '', priority: 10, active: true, note: '', dirty: true }])

  async function save(i) {
    const r = rows[i]
    const err = ruleError(r)
    if (err) { setMsg(err); return }
    setBusy(String(i)); setMsg('')
    try {
      await saveCommissionRule({
        id: r.id, scope: r.scope, category: r.category || null, rate: Number(String(r.pct).replace(',', '.')) / 100,
        priority: Number(r.priority) || 0, starts_at: fromDate(r.starts), ends_at: fromDate(r.ends), active: !!r.active, note: r.note || '',
      })
      await load()
      setMsg('Saqlandi. Yangi foiz faqat bundan keyingi buyurtma va ro‘yxatlarga qo‘llanadi.')
    } catch (e) { setMsg(friendlyError(e)) } finally { setBusy('') }
  }
  async function remove(i) {
    const r = rows[i]
    if (!r.id) { setRows((list) => list.filter((_, j) => j !== i)); return }
    if (!window.confirm('Bu qoidani o‘chirasizmi? Mavjud buyurtmalar o‘zgarmaydi.')) return
    setBusy(String(i))
    try { await deleteCommissionRule(r.id); await load() } catch (e) { setMsg(friendlyError(e)) } finally { setBusy('') }
  }

  if (!rows) return <p className="text-[#5C6E80]">Yuklanmoqda…</p>
  const saved = rows.filter((r) => r.id && !r.dirty)
  const now = {
    product: pickRate(saved, 'product'),
    jihoz: pickRate(saved, 'product', JIHOZ_CATEGORY),
    seminar: pickRate(saved, 'seminar'),
  }

  return (
    <section className={`${card} mt-4 space-y-3 p-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold">Komissiya qoidalari</h3>
          <p className="text-[12.5px] text-[#5C6E80]">Eng yuqori ustuvorlikdagi faol qoida qo‘llanadi; kategoriyali qoida umumiysidan ustun. Har bir buyurtma va to‘lov o‘z foizini saqlaydi.</p>
        </div>
        <Btn onClick={add}><Plus className="size-4" /> Qoida qo‘shish</Btn>
      </div>
      <div className="flex flex-wrap gap-2 text-[12.5px]">
        <span className="rounded-full bg-[#F0FDFA] px-3 py-1 text-[#0F766E]">Hozir mahsulot: <b>{pctText(now.product)}</b></span>
        <span className="rounded-full bg-[#F0FDFA] px-3 py-1 text-[#0F766E]">Stomatologik jihozlar: <b>{pctText(now.jihoz)}</b></span>
        <span className="rounded-full bg-[#F0FDFA] px-3 py-1 text-[#0F766E]">Seminar: <b>{pctText(now.seminar)}</b></span>
      </div>
      {msg && <p role="status" className="rounded-xl bg-[#eef8f6] px-3 py-2 text-[13px]">{msg}</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] text-[13px]">
          <thead><tr className="text-left text-[12px] text-[#5C6E80]">
            {['Turi', 'Kategoriya', 'Foiz', 'Boshlanish', 'Tugash', 'Ustuvorlik', 'Faol', 'Izoh', ''].map((h) => <th key={h} className="px-1.5 py-2 font-semibold">{h}</th>)}
          </tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id || `new-${i}`} className="border-t border-[#EEF3F4] align-top">
                <td className="px-1.5 py-2"><select aria-label="Turi" value={r.scope} onChange={(e) => patch(i, 'scope', e.target.value)} className={inputCls}>{Object.entries(SCOPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
                <td className="px-1.5 py-2"><select aria-label="Kategoriya" value={r.category || ''} disabled={r.scope === 'seminar'} onChange={(e) => patch(i, 'category', e.target.value)} className={inputCls}><option value="">Hammasi</option>{CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></td>
                <td className="w-[90px] px-1.5 py-2"><input aria-label="Foiz" inputMode="decimal" value={r.pct} onChange={(e) => patch(i, 'pct', e.target.value.replace(/[^0-9.,]/g, ''))} className={inputCls} /></td>
                <td className="px-1.5 py-2"><input aria-label="Boshlanish" type="date" value={r.starts} onChange={(e) => patch(i, 'starts', e.target.value)} className={inputCls} /></td>
                <td className="px-1.5 py-2"><input aria-label="Tugash" type="date" value={r.ends} onChange={(e) => patch(i, 'ends', e.target.value)} className={inputCls} /></td>
                <td className="w-[80px] px-1.5 py-2"><input aria-label="Ustuvorlik" inputMode="numeric" value={r.priority} onChange={(e) => patch(i, 'priority', e.target.value.replace(/[^0-9-]/g, ''))} className={inputCls} /></td>
                <td className="px-1.5 py-2"><input aria-label="Faol" type="checkbox" checked={!!r.active} onChange={(e) => patch(i, 'active', e.target.checked)} className="mt-2 size-4 accent-[#0F766E]" /></td>
                <td className="px-1.5 py-2"><input aria-label="Izoh" value={r.note || ''} onChange={(e) => patch(i, 'note', e.target.value)} className={inputCls} /></td>
                <td className="whitespace-nowrap px-1.5 py-2">
                  <Btn tone="primary" disabled={!r.dirty || busy === String(i)} onClick={() => save(i)}><Save className="size-4" /></Btn>
                  <Btn disabled={busy === String(i)} onClick={() => remove(i)} className="ml-1"><Trash2 className="size-4" /></Btn>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
