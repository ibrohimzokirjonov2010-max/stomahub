import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Calendar, Check, ChevronLeft, ChevronRight, Clock, Plus, Users, X } from 'lucide-react'
import ShopLayout from '../components/market/ShopLayout'
import AppointmentForm from '../components/crm/AppointmentForm'
import VisitDetails, { bookDraftFromVisit, patientOfVisit } from '../components/crm/VisitDetails'
import PaymentForm from '../components/crm/PaymentForm'
import { savePatientPayment } from '../components/crm/syncPatientRecords'
import PersonAvatar from '../components/PersonAvatar'
import { useBemorlar } from '../bemorData'
import { chairNames, useClinicSettings } from '../clinicSettings'
import { tashkentToday } from '../tashkentDate'
import {
  MONTHS, WDS, alignWeek, clockRange, doctors, isoOf, labelRange, longDate, minutes, parts, setVisits, useVisits, shift, tones, weekDays, weekdayIndex,
} from '../uchrashuvData'
import { VISIT_STATUS_ORDER, normStatus, statusLockReason } from '../visitStatus'
import { slotIssue, tashkentMinutesNow } from '../clinicHours'

const START = 8 * 60
const HOURS = Array.from({ length: 11 }, (_, i) => 8 + i)
const SLOT_COUNT = 20

export default function Uchrashuvlar() {
  const clinic = useClinicSettings()
  const patients = useBemorlar()
  const rows = useVisits()
  const setRows = setVisits
  const [anchor, setAnchor] = useState(() => alignWeek(tashkentToday()))
  const [focus, setFocus] = useState(tashkentToday)
  const [mode, setMode] = useState('hafta')
  const [doc, setDoc] = useState('all')
  const [room, setRoom] = useState('all')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(null)
  const [sideAll, setSideAll] = useState(false)
  const [menu, setMenu] = useState(null)
  const [picked, setPicked] = useState(null)
  const [payFor, setPayFor] = useState(null)

  const days = weekDays(anchor)
  const list = useMemo(() => rows.filter((r) => {
    const blob = `${r.name} ${r.service} ${r.room}`.toLowerCase()
    return (doc === 'all' || r.doctor === doc) && (room === 'all' || r.room === room) && (!q || blob.includes(q.trim().toLowerCase()))
  }), [rows, doc, room, q])

  const dayRows = list.filter((r) => r.date === focus).sort((a, b) => minutes(a.start) - minutes(b.start))
  const sideRows = (sideAll ? list.filter((r) => days.some((d) => d.iso === r.date)) : dayRows)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || minutes(a.start) - minutes(b.start))

  const livePicked = picked ? list.find((r) => r.id === picked.visit.id) || picked.visit : null

  const stats = {
        n: dayRows.length,
        neu: dayRows.filter((r) => r.isNew).length,
        done: dayRows.filter((r) => normStatus(r.status) === 'yakun').length,
        cancel: dayRows.filter((r) => r.status === 'bekor' || r.status === 'kelmadi').length,
        avg: dayRows.length ? Math.round(dayRows.reduce((s, r) => s + r.dur, 0) / dayRows.length) : 0,
        load: Math.min(100, Math.round(dayRows.reduce((s, r) => s + r.dur, 0) / 4.2)),
      }

  const jump = (iso) => {
    setAnchor(alignWeek(iso))
    setFocus(iso)
  }

  const openNew = (date, start) => {
    if (date) setFocus(date)
    setDraft({ date: date || focus, start: start || '10:30' })
    setOpen(true)
  }

  const openBook = (visit, patient, { reschedule, plan } = {}) => {
    const who = patient || patientOfVisit(visit, patients)
    setPicked(null)
    setDraft(bookDraftFromVisit(visit, who, { reschedule, plan }))
    setOpen(true)
  }

  const save = (visit) => {
    setFocus(visit.date)
    if (!weekDays(anchor).some((day) => day.iso === visit.date)) setAnchor(alignWeek(visit.date))
    setOpen(false)
    setDraft(null)
  }

  return (
    <ShopLayout active="uchrashuv" placeholder="Bemor, telefon, ID yoki xizmat bo‘yicha qidiring..." onQuery={setQ}>
      <div className="pb-4 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setAnchor(shift(anchor, -7))} className="grid size-8 place-items-center rounded-lg border border-line bg-white" aria-label="Oldingi hafta"><ChevronLeft className="size-4" /></button>
          <button onClick={() => setAnchor(shift(anchor, 7))} className="grid size-8 place-items-center rounded-lg border border-line bg-white" aria-label="Keyingi hafta"><ChevronRight className="size-4" /></button>
          <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-[12.5px] font-semibold"><Calendar className="size-3.5 text-sea" /> {labelRange(anchor)}</span>
          <div className="flex rounded-lg bg-white p-0.5 text-[12.5px] font-semibold shadow-card">
            {[['kun', 'Kun'], ['hafta', 'Hafta'], ['oy', 'Oy']].map(([k, label]) => (
              <button key={k} onClick={() => setMode(k)} className={`h-7 rounded-md px-3 ${mode === k ? 'bg-sea text-white' : 'text-ink-2'}`}>{label}</button>
            ))}
          </div>
          <select value={doc} onChange={(e) => setDoc(e.target.value)} className="h-8 rounded-lg border border-line bg-white px-2 text-[12.5px]">
            <option value="all">Barcha shifokorlar</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select value={room} onChange={(e) => setRoom(e.target.value)} className="h-8 rounded-lg border border-line bg-white px-2 text-[12.5px]">
            <option value="all">Barcha xonalar</option>
            {[...new Set([...chairNames(clinic), ...rows.map((r) => r.room).filter(Boolean)])].map((r) => <option key={r}>{r}</option>)}
          </select>
          <div className="ml-auto flex gap-2">
            <button onClick={() => jump(tashkentToday())} className="h-9 rounded-lg border border-line bg-white px-3 text-[12.5px] font-semibold">Bugun</button>
            <button onClick={() => openNew(focus, '10:30')} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-sea px-3 text-[12.5px] font-semibold text-white"><Plus className="size-4" /> Yangi uchrashuv</button>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Chip on={doc === 'all'} onClick={() => setDoc('all')}>Barchasi</Chip>
          {doctors.map((d) => (
            <Chip key={d.id} on={doc === d.id} onClick={() => setDoc(d.id)}>
              <b className="grid size-5 place-items-center rounded-full bg-sea-50 text-[9px] text-sea">{d.name.split(' ')[1]?.[0] || d.name[0]}</b>
              <span className="text-left leading-tight"><span className="block">{d.name}</span><span className="block text-[9px] font-normal text-muted">{d.role}</span></span>
            </Chip>
          ))}
          <span className="ml-auto hidden flex-wrap items-center gap-2 text-[10.5px] text-muted xl:flex">
            {VISIT_STATUS_ORDER.map((k) => <span key={k} className="inline-flex items-center gap-1"><i className="size-2 rounded-full" style={{ background: tones[k].dot }} />{tones[k].label}</span>)}
          </span>
        </div>

        <div className="uch-layout mt-3">
          <section className="min-w-0 rounded-2xl bg-white p-2 shadow-card">
            {mode === 'oy' ? (
              <Month anchor={anchor} rows={list} focus={focus} onPick={(iso) => { setFocus(iso); setMode('kun') }} />
            ) : (
              <Week days={mode === 'kun' ? days.filter((d) => d.iso === focus) : days} rows={list} focus={focus} onFocus={setFocus} clinic={clinic} onSlot={openNew} onVisit={(visit, el) => setPicked({ visit, anchor: el })} />
            )}
          </section>

          <aside className="rounded-2xl bg-white p-3 shadow-card">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[14px] font-bold">Bugungi uchrashuvlar</h2>
                <p className="text-[11px] text-muted">{longDate(focus)}</p>
              </div>
              <button onClick={() => setSideAll((v) => !v)} className="shrink-0 text-[12px] font-semibold text-sea">{sideAll ? 'Shu kun' : 'Barchasi'}</button>
            </div>
            <ul className="mt-2 space-y-2">
              {sideRows.map((r) => (
                <li key={r.id} className="flex items-start gap-2 text-[12px]">
                  <button type="button" onClick={(e) => setPicked({ visit: r, anchor: e.currentTarget })} className="flex min-w-0 flex-1 items-start gap-2 text-left">
                    <span className="w-10 shrink-0 pt-1 text-[10.5px] leading-tight text-muted">{r.start}<br />{clockRange(r.start, r.dur).slice(-5)}</span>
                    <PersonAvatar src={r.photo} name={r.name} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{r.name}</span>
                      <span className="block text-[11px] text-muted">{r.service}</span>
                      <span className="block text-[11px] text-muted">{r.room}</span>
                    </span>
                  </button>
                  <span className="relative shrink-0">
                    <span className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold" style={{ background: tones[normStatus(r.status)].bg, color: tones[normStatus(r.status)].text }}>{tones[normStatus(r.status)].label}</span>
                    <button type="button" aria-label="Holat" onClick={() => setMenu(menu === r.id ? null : r.id)} className="ml-1 text-muted">···</button>
                    {menu === r.id && (
                      <div className="absolute right-0 z-10 mt-1 w-36 rounded-lg bg-white py-1 shadow-card">
                        {/* "Yakunlangan" faqat "Tugatish" orqali — bajarilgan xizmatlar belgilanadi, tish kartasi shunda o‘zgaradi */}
                        {VISIT_STATUS_ORDER.filter((k) => k !== 'yakun').map((k) => {
                          const lock = statusLockReason(k, r.date, tashkentToday())
                          return <button key={k} type="button" disabled={Boolean(lock)} title={lock || undefined} onClick={() => { setRows((list) => list.map((it) => it.id === r.id ? { ...it, status: k } : it)); setMenu(null) }} className="block w-full px-2 py-1 text-left text-[11.5px] hover:bg-sea-50 disabled:cursor-not-allowed disabled:text-muted disabled:hover:bg-transparent">{tones[k].label}</button>
                        })}
                        {statusLockReason('yakun', r.date, tashkentToday())
                          ? <span className="block border-t border-line px-2 py-1 text-[10.5px] text-muted">{statusLockReason('yakun', r.date, tashkentToday())} — tugatib bo‘lmaydi</span>
                          : <button type="button" onClick={() => { setMenu(null); setPicked({ visit: r, anchor: null }) }} className="block w-full border-t border-line px-2 py-1 text-left text-[11.5px] font-semibold text-sea hover:bg-sea-50">Tugatish…</button>}
                      </div>
                    )}
                  </span>
                </li>
              ))}
              {sideRows.length === 0 && <li className="py-4 text-center text-[12px] text-muted">Uchrashuv yo‘q.</li>}
            </ul>

            <h3 className="mb-2 mt-4 text-[13px] font-bold">Statistika (bugun)</h3>
            <div className="grid grid-cols-4 gap-1 text-center">
              <Stat icon={Calendar} n={stats.n} label="Uchrashuv" />
              <Stat icon={Users} n={stats.neu} label="Yangi bemor" />
              <Stat icon={Check} n={stats.done} label="Yakunlangan" />
              <Stat icon={X} n={stats.cancel} label="Bekor qilingan" />
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 text-[12px]">
              <span className="inline-flex items-center gap-1 text-muted"><Clock className="size-3.5 text-sea" /> O‘rtacha qabul vaqti</span>
              <b>{stats.avg} daqiqa</b>
            </div>
            <div className="mt-2 flex items-center justify-between text-[12px]">
              <span className="text-muted">Klinika bandligi</span>
              <b className="text-sea">{stats.load}%</b>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sea-50"><div className="h-full rounded-full bg-sea" style={{ width: `${stats.load}%` }} /></div>
          </aside>
        </div>
      </div>
      {livePicked && !open && !payFor && (
        <VisitDetails
          visit={livePicked}
          anchor={picked.anchor}
          onClose={() => setPicked(null)}
          onPay={(_v, patient, plan) => setPayFor({ patient, planId: plan?.id || '' })}
          onBook={openBook}
        />
      )}
      {payFor && (
        <PaymentForm
          patients={patients}
          patient={payFor.patient}
          planId={payFor.planId}
          lockPatient
          onClose={() => setPayFor(null)}
          onSave={(row, opts) => { savePatientPayment(row, { ...opts, patient: payFor.patient }); setPayFor(null) }}
        />
      )}
      {open && <AppointmentForm initial={draft || {}} lockPatient={Boolean(draft?.lockPatient)} onClose={() => { setOpen(false); setDraft(null) }} onSaved={save} />}
    </ShopLayout>
  )
}

function Week({ days, rows, focus, onFocus, onSlot, onVisit, clinic }) {
  const scroller = useRef(null)
  const hours = HOURS
  const today = tashkentToday()
  const nowMins = tashkentMinutesNow()

  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    const hour = Number.parseFloat(getComputedStyle(el).getPropertyValue('--uch-hour')) || 80
    const start = START
    const end = start + hours.length * 60
    let top = 0
    if (nowMins >= start && nowMins < end) {
      top = ((nowMins - start) / 60) * hour - Math.min(96, el.clientHeight / 3)
    }
    el.scrollTop = Math.max(0, top)
  }, [days.length, focus, hours.length, nowMins])

  return (
    <div className="min-w-0" data-testid="uch-week">
      <div ref={scroller} className="uch-scroll" data-testid="uch-scroll">
        <div style={{ minWidth: days.length > 1 ? 56 + days.length * (days.length > 5 ? 80 : 128) : 0 }}>
          <div className="uch-head grid" style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(0, 1fr))` }}>
            <div className="uch-time" />
            {days.map((d) => (
              <button key={d.iso} onClick={() => onFocus(d.iso)} className="pb-1 text-center">
                <span className="block text-[11px] text-muted">{d.wd}</span>
                <span className={`mx-auto mt-0.5 grid size-7 place-items-center rounded-full text-[12px] font-bold ${d.iso === focus ? 'bg-sea text-white' : 'text-ink'}`}>{d.d}</span>
              </button>
            ))}
          </div>
          <div className="grid" style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(0, 1fr))` }}>
          <div className="uch-time">
            {hours.map((h) => <div key={h} className="pr-2 text-right text-[11.5px] font-medium leading-none text-muted" style={{ height: 'var(--uch-hour)' }}>{String(h).padStart(2, '0')}:00</div>)}
          </div>
          {days.map((d) => (
            <div
              key={d.iso}
              className="relative border-l border-line"
              style={{
                height: `calc(${hours.length} * var(--uch-hour))`,
                backgroundImage: 'repeating-linear-gradient(to bottom, #e4e9f0 0 1px, transparent 1px calc(var(--uch-hour) / 2 - 1px), #eef2f6 calc(var(--uch-hour) / 2 - 1px) calc(var(--uch-hour) / 2), transparent calc(var(--uch-hour) / 2) var(--uch-hour))',
              }}
            >
              {Array.from({ length: SLOT_COUNT }, (_, i) => {
                const mins = START + i * 30
                const label = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`
                // Dam olish kuni, ish vaqtidan tashqari, tushlik va o‘tgan vaqtga yozib bo‘lmaydi (Sozlamalar)
                const issue = slotIssue(clinic, d.iso, label, { dur: 30, today, nowMin: nowMins })
                return (
                  <button
                    key={label}
                    type="button"
                    data-testid={`uch-slot-${d.iso}-${label}`}
                    aria-label={issue ? `${label}: ${issue}` : `Yangi uchrashuv: ${d.d} ${MONTHS[d.m - 1]}, ${label}`}
                    title={issue || undefined}
                    disabled={Boolean(issue)}
                    onClick={() => onSlot(d.iso, label)}
                    className={`uch-slot absolute left-0 right-0 z-0 ${issue ? 'cursor-not-allowed bg-[#f3f5f8]/70' : ''}`}
                    style={{ top: `calc(${i} * var(--uch-hour) / 2)`, height: 'calc(var(--uch-hour) / 2)' }}
                  >
                    {!issue && <span className="uch-slot-label">+ {label}</span>}
                  </button>
                )
              })}
              {d.iso === today && nowMins >= START && nowMins < START + hours.length * 60 && (
                <div className="uch-now" style={{ top: `calc(${(nowMins - START) / 60} * var(--uch-hour))` }} />
              )}
              {rows.filter((r) => r.date === d.iso).map((r) => {
                const st = normStatus(r.status)
                const tone = tones[st]
                const top = `calc(${(minutes(r.start) - START) / 60} * var(--uch-hour) + 2px)`
                const height = `max(calc(var(--uch-hour) / 2 - 4px), calc(${r.dur / 60} * var(--uch-hour) - 4px))`
                const tall = r.dur >= 45
                return (
                  <button
                    key={r.id}
                    type="button"
                    data-testid={`uch-visit-${r.id}`}
                    aria-label={`${r.name}, ${clockRange(r.start, r.dur)}, ${r.service}, ${tone.label}`}
                    title={[r.name, `${clockRange(r.start, r.dur)} · ${tone.label}`, r.service, [r.room, r.tooth && `${r.tooth}-tish`].filter(Boolean).join(' · ')].filter(Boolean).join('\n')}
                    onClick={(e) => { e.stopPropagation(); onVisit(r, e.currentTarget) }}
                    className={`uch-block ${tall ? 'uch-block-tall' : ''}`}
                    style={{ top, height, background: tone.bg, borderColor: tone.bd, borderLeftColor: tone.dot, color: tone.text }}
                  >
                    <span className="uch-block-top">
                      <PersonAvatar src={r.photo} name={r.name} size={tall && days.length === 1 ? 24 : 20} className="uch-block-avatar" />
                      <span className="uch-block-time">{clockRange(r.start, r.dur)}</span>
                    </span>
                    <span className="uch-block-name">{r.name}</span>
                    <span className="uch-block-service">{r.service}</span>
                  </button>
                )
              })}
            </div>
          ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function Month({ anchor, rows, focus, onPick }) {
  const { y, m } = parts(anchor)
  const lead = weekdayIndex(isoOf(y, m, 1))
  const count = new Date(y, m, 0).getDate()
  const cells = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)]
  return (
    <div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted">{WDS.map((w) => <span key={w}>{w}</span>)}</div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          const iso = d ? isoOf(y, m, d) : ''
          const n = d ? rows.filter((r) => r.date === iso).length : 0
          return (
            <button key={i} disabled={!d} onClick={() => onPick(iso)} className={`h-12 rounded-lg text-[12px] ${iso === focus ? 'bg-sea text-white' : 'bg-[#f7fafd]'}`}>
              {d || ''}
              {n > 0 && <span className="mt-0.5 block text-[10px]">{n} ta</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Chip({ on, onClick, children }) {
  return <button onClick={onClick} className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-semibold ${on ? 'bg-sea text-white' : 'bg-white text-ink shadow-card'}`}>{children}</button>
}

function Stat({ icon: Icon, n, label }) {
  return (
    <div className="rounded-lg bg-[#f7fafd] px-1 py-1.5">
      <Icon className="mx-auto size-3.5 text-sea" />
      <b className="block text-[13px]">{n}</b>
      <span className="block text-[9px] leading-tight text-muted">{label}</span>
    </div>
  )
}
