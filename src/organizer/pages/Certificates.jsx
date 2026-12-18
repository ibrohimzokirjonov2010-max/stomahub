import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Calendar, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Clock, Download,
  Filter, Mail, MapPin, MessageSquare, Pencil, QrCode, Search, Send, Shield, Users,
} from 'lucide-react'
import { certIssueBlock, downloadText, generateCerts, issueCert, newestSeminar, useHub } from '../../hubStore'
import { useOrg } from '../Shell'
import { Avatar, Modal, QrMark } from '../ui'
import { CertFrame, MiniCert } from './certArt'
import { CertDesignCanvas, layoutOf, printDesignCert } from './certLayout'
import { useCertBackground } from './WizardExtras'

// CME soat/ball — seminar formasidan (sertifikatda chop etiladi)
export function cmeLabel(sem) {
  const h = Number(sem?.form?.cmeHours) || 0
  const p = Number(sem?.form?.cmePoints) || 0
  return [h && `${h} soat`, p && `${p} CME ball`].filter(Boolean).join(' · ')
}

const TICKETS = ['Standart', 'VIP', 'Student', 'Guruh']
const TONE = {
  done: 'bg-[#e7f8ee] text-[#16a34a]',
  progress: 'bg-[#fff4e0] text-[#e0940b]',
  none: 'bg-[#fde8ee] text-[#e11d48]',
}
const STATE_LABEL = { done: 'Berilgan', progress: 'Jarayonda', none: 'Berilmagan' }
function decorate(list) {
  return list.map((c) => ({
    ...c,
    ticket: c.ticket || '—',
    phone: c.phone || '',
  }))
}

function pageWindow(page, pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  if (page <= 4) return [1, 2, 3, 4, 5, '…', pages]
  if (page >= pages - 3) return [1, '…', pages - 4, pages - 3, pages - 2, pages - 1, pages]
  return [1, '…', page - 1, page, page + 1, '…', pages]
}

function initials(name) {
  const [a = '', b = ''] = name.split(' ')
  return `${a[0] || ''}${b[0] || ''}`.toUpperCase()
}

export default function Certificates() {
  const { query, notify } = useOrg()
  const hub = useHub()
  const rows = useMemo(() => decorate(hub.certs), [hub.certs])
  const [tab, setTab] = useState('all')
  const [q, setQ] = useState('')
  const [state, setState] = useState('all')
  const [ticket, setTicket] = useState('all')
  const [page, setPage] = useState(1)
  const [per, setPer] = useState(10)
  const [selected, setSelected] = useState(() => hub.certs[0]?.id)
  const [checked, setChecked] = useState(() => new Set())
  const [preview, setPreview] = useState(true)
  const [tpl, setTpl] = useState(false)
  const [qr, setQr] = useState(null)
  const [note, setNote] = useState(false)

  const mobile = useMemo(() => hub.certs.map((c) => ({
    id: c.id,
    name: c.name,
    phone: c.phone || '',
    state: c.state === 'done' ? 'done' : 'wait',
    date: c.state === 'done' ? (c.date || '') : '',
  })), [hub.certs])
  const [mTab, setMTab] = useState('all')

  useEffect(() => { setPage(1) }, [q, tab, state, ticket, query, per])

  const filtered = useMemo(() => {
    const s = `${query} ${q}`.trim().toLowerCase()
    return rows.filter((c) => {
      if (tab !== 'all' && c.state !== tab) return false
      if (state !== 'all' && c.state !== state) return false
      if (ticket !== 'all' && c.ticket !== ticket) return false
      if (s && !`${c.name} ${c.phone} ${c.code} ${c.clinic}`.toLowerCase().includes(s)) return false
      return true
    })
  }, [rows, query, q, tab, state, ticket])

  const step = per === 10 ? 10 : per
  const take = per === 10 ? 8 : per
  const pages = Math.max(1, Math.ceil(filtered.length / step) || 1)
  const safe = Math.min(page, pages)
  const start = (safe - 1) * step
  const slice = filtered.slice(start, start + take)
  const from = filtered.length ? start + 1 : 0
  const to = Math.min(start + slice.length, filtered.length)
  const counts = useMemo(() => ({
    all: rows.length,
    done: rows.filter((r) => r.state === 'done').length,
    progress: rows.filter((r) => r.state === 'progress').length,
    none: rows.filter((r) => r.state === 'none').length,
  }), [rows])

  const cert = rows.find((c) => c.id === selected) || slice[0] || rows[0]
  const certSem = cert ? hub.seminars.find((x) => x.id === cert.seminarId || x.id === cert.seminar_id || x.title === cert.seminar) : null
  const certBg = useCertBackground(certSem?.certDesign)
  const certCme = cmeLabel(certSem)
  // Sertifikatdagi sana — seminar sanasi (berilgan sana jadvalda alohida «Berilgan sana» ustunida)
  const certDate = certSem?.date || cert?.date || ''

  const issue = (c) => {
    const blocked = certIssueBlock(c.id)
    if (blocked) { notify(blocked); return }
    issueCert(c.id)
    setSelected(c.id)
    notify('Sertifikat berildi. Avtomatik yuborish ulanmagan — yuklab olib ishtirokchiga ulashing')
  }

  const toggle = (id) => {
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const allOn = slice.length > 0 && slice.every((c) => checked.has(c.id))
  const toggleAll = () => {
    setChecked((prev) => {
      const next = new Set(prev)
      if (allOn) slice.forEach((c) => next.delete(c.id))
      else slice.forEach((c) => next.add(c.id))
      return next
    })
  }

  const mCounts = useMemo(() => ({
    all: mobile.length,
    done: mobile.filter((r) => r.state === 'done').length,
    wait: mobile.filter((r) => r.state === 'wait').length,
  }), [mobile])
  const mRows = mobile.filter((r) => {
    if (mTab === 'done' && r.state !== 'done') return false
    if (mTab === 'wait' && r.state !== 'wait') return false
    return true
  })

  const sendMobile = (id) => {
    const blocked = certIssueBlock(id)
    if (blocked) { notify(blocked); return }
    const code = issueCert(id)
    notify(`Sertifikat berildi · ${code}. Avtomatik yuborish ulanmagan — yuklab olib ishtirokchiga ulashing`)
  }

  return (
    <>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Great+Vibes&family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,500&display=swap" />
      <div className="hidden lg:block">
        <Desktop
          counts={counts}
          tab={tab}
          setTab={setTab}
          q={q}
          setQ={setQ}
          state={state}
          setState={setState}
          ticket={ticket}
          setTicket={setTicket}
          slice={slice}
          from={from}
          to={to}
          total={filtered.length}
          page={safe}
          pages={pages}
          per={per}
          setPer={setPer}
          setPage={setPage}
          selected={cert?.id}
          setSelected={setSelected}
          checked={checked}
          toggle={toggle}
          allOn={allOn}
          toggleAll={toggleAll}
          cert={cert}
          cme={certCme}
          certDate={certDate}
          preview={preview}
          setPreview={setPreview}
          onGenerate={() => { const n = generateCerts(); notify(n ? `${n} ta ishtirokchi uchun sertifikat yaratildi` : 'Yangi sertifikat yo‘q: kirishi tasdiqlangan barcha ishtirokchilarda sertifikat bor') }}
          onTpl={() => setTpl(true)}
          onNote={() => setNote(true)}
          design={certSem?.certDesign && certBg ? { ...certSem.certDesign, bg: certBg } : null}
          onDownload={() => { if (cert && certSem?.certDesign && certBg) { printDesignCert(certSem.certDesign, { name: cert.name, course: cert.seminar || cert.course || 'Seminar', date: certDate, cme: certCme || '' }, certBg); notify('Sertifikat tayyorlandi'); return } if (cert) downloadText(`${cert.code || 'sertifikat'}.txt`, `${cert.name}\n${cert.seminar || cert.course || 'Seminar'}\n${cert.code || 'berilmagan'}\nSeminar sanasi: ${certDate || '—'}${cert.date ? `\nBerilgan sana: ${cert.date}` : ''}${certCme ? `\n${certCme}` : ''}`); notify('Sertifikat yuklab olindi') }}
          onMail={() => notify('Email orqali yuborish hali ulanmagan — sertifikatni yuklab olib yuboring')}
          onQr={() => setQr(cert)}
          onResend={() => notify('Avtomatik yuborish ulanmagan — sertifikatni yuklab olib qayta yuboring')}
          onIssue={issue}
          onReset={() => { setQ(''); setState('all'); setTicket('all'); setTab('all') }}
          seminar={newestSeminar(hub.seminars)}
        />
      </div>

      <div className="cert-mobile lg:hidden">
        <Mobile
          rows={mRows}
          counts={mCounts}
          tab={mTab}
          setTab={setMTab}
          onSendAll={() => {
            const made = generateCerts()
            const all = mobile.filter((r) => r.state === 'wait')
            const blocked = all.map((r) => certIssueBlock(r.id)).find(Boolean)
            const waiting = all.filter((r) => !certIssueBlock(r.id))
            if (!waiting.length && blocked) { notify(blocked); return }
            waiting.forEach((r) => issueCert(r.id))
            if (!made && !waiting.length) { notify('Berilmagan sertifikat yo‘q. Sertifikat faqat kirishi tasdiqlangan ishtirokchilarga yaratiladi'); return }
            notify(`${waiting.length} ta sertifikat berildi${made ? `, ${made} ta yangi yaratildi — ularni ham berish uchun yana bosing` : ''}. Avtomatik yuborish ulanmagan`)
          }}
          onSend={sendMobile}
          onQr={(row) => setQr({ name: row.name, code: `STH-2026-${String(row.id).padStart(4, '0')}` })}
          onTpl={() => setTpl(true)}
          onOpen={(row) => {
            setSelected(row.id)
            setQr(row.state === 'done' ? { name: row.name, code: `STH-2026-${String(row.id).padStart(4, '0')}` } : null)
            if (row.state !== 'done') notify(row.name)
          }}
        />
      </div>

      <Modal open={tpl} title="Sertifikat shablonini sozlash" sub="Barcha ishtirokchilarga shu shablon asosida sertifikat beriladi." onClose={() => setTpl(false)} width={520}>
        <div className="flex justify-center rounded-2xl bg-[#e7f6f3] p-4">
          <CertFrame width={220} name="Ism familiya" course={hub.seminars[0]?.title || 'Seminar nomi'} date={hub.seminars[0]?.date || '—'} cme={cmeLabel(hub.seminars[0])} org={hub.settings?.orgName} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 text-[12.5px]">
          <div className="rounded-xl border border-[#e6f1ef] px-3 py-2">
            <p className="text-[#8aa0a4]">Kredit soati</p>
            <p className="text-[18px] font-bold">{hub.seminars[0]?.form?.cmeHours || '—'}</p>
          </div>
          <div className="rounded-xl border border-[#e6f1ef] px-3 py-2">
            <p className="text-[#8aa0a4]">QR tekshirish</p>
            <p className="font-semibold text-[var(--color-org-teal)]">Yoqilgan</p>
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <button type="button" onClick={() => { setTpl(false); notify('Shablon saqlandi') }} className="h-10 rounded-xl bg-[var(--color-org-teal)] px-4 text-[13px] font-semibold text-white">Saqlash</button>
        </div>
      </Modal>

      <Modal open={!!qr} title="Sertifikat QR kodi" onClose={() => setQr(null)}>
        <div className="grid place-items-center">
          <QrMark size={160} seed={qr?.id || 3} />
          <p className="mt-2 text-[13px] font-semibold">{qr?.name}</p>
          <p className="text-[12.5px] text-[#6e868c]">{qr?.code || 'Hali berilmagan'}</p>
        </div>
      </Modal>

      <Modal open={note} title="Izoh" onClose={() => setNote(false)} width={420}>
        <textarea className="h-24 w-full resize-none rounded-xl border border-[#e3eeec] px-3 py-2 text-[13px] outline-none focus:border-[var(--color-org-teal)]" placeholder="Sertifikat bo‘yicha izoh..." />
        <div className="mt-3 flex justify-end">
          <button type="button" onClick={() => { setNote(false); notify('Izoh saqlandi') }} className="h-10 rounded-xl bg-[var(--color-org-teal)] px-4 text-[13px] font-semibold text-white">Saqlash</button>
        </div>
      </Modal>
    </>
  )
}

function Desktop(p) {
  const tabs = [
    { id: 'all', label: `Barcha ishtirokchilar (${p.counts.all})` },
    { id: 'done', label: `Sertifikat berilgan (${p.counts.done})` },
    { id: 'progress', label: `Jarayonda (${p.counts.progress})` },
    { id: 'none', label: `Berilmagan (${p.counts.none})` },
  ]
  return (
    <div>
      <div className="mb-2.5 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[22px] font-bold leading-tight tracking-tight text-[#143044]">Sertifikatlar</h1>
          <p className="mt-0.5 text-[13px] text-[#8aa0a4]">Seminar ishtirokchilari uchun elektron sertifikatlarni boshqaring</p>
        </div>
        <nav className="flex shrink-0 items-center gap-1 pt-1 text-[12px] text-[#9aafb4]">
          <Link to="/tashkilotchi" className="hover:text-[var(--color-org-teal)]">Boshqaruv paneli</Link>
          <span>›</span>
          <Link to="/tashkilotchi/seminarlar" className="hover:text-[var(--color-org-teal)]">Mening seminarlarim</Link>
          <span>›</span>
          <Link to="/tashkilotchi/seminarlar" className="hover:text-[var(--color-org-teal)]">Seminarlar</Link>
          <span>›</span>
          <span className="text-[#6e868c]">Sertifikatlar</span>
        </nav>
      </div>

      {p.seminar ? (
        <div className="mb-2.5 flex items-center gap-3 rounded-2xl border border-[#e6f1ef] bg-white px-3 py-2 shadow-[0_1px_2px_rgb(16_40_40/0.03)]">
          <img src={p.seminar.image || '/images/seminars/teeth.jpg'} alt="" className="h-[52px] w-[72px] rounded-xl object-cover" />
          <div className="min-w-0">
            <p className="text-[15px] font-bold leading-tight text-[#143044]">{p.seminar.title}</p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[#6e868c]">
              <span className="inline-flex items-center gap-1"><Calendar className="size-3.5 text-[#12a394]" /> {p.seminar.date || 'Sana yo‘q'}{p.seminar.startTime ? `, ${p.seminar.startTime}` : ''}</span>
              <span className="inline-flex items-center gap-1"><MapPin className="size-3.5 text-[#12a394]" /> {p.seminar.place || p.seminar.city || 'Manzil yo‘q'}</span>
            </p>
          </div>
        </div>
      ) : (
        <p className="mb-2.5 rounded-2xl border border-dashed border-[#d5ebe6] bg-white px-4 py-6 text-center text-[13px] text-[#7e9398]">Hali seminar yo‘q. Sertifikatlar seminar yaratilgach shu yerda chiqadi.</p>
      )}

      <section className="mb-2.5 grid grid-cols-4 gap-2.5">
        <Kpi icon={Users} label="Jami ishtirokchilar" value={String(p.counts.all)} />
        <Kpi icon={CircleCheck} label="Sertifikat berilgan" value={String(p.counts.done)} ring={p.counts.all ? Math.round((p.counts.done / p.counts.all) * 100) : 0} color="#12a99a" />
        <Kpi icon={Clock} label="Jarayonda" value={String(p.counts.progress)} ring={p.counts.all ? Math.round((p.counts.progress / p.counts.all) * 100) : 0} color="#f0a31a" />
        <Kpi icon={Shield} label="Berilmagan" value={String(p.counts.none)} ring={p.counts.all ? Math.round((p.counts.none / p.counts.all) * 100) : 0} color="#f05d6a" />
      </section>

      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-0.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => p.setTab(t.id)}
              className={t.id === p.tab
                ? 'h-9 shrink-0 rounded-full bg-[var(--color-org-teal)] px-3.5 text-[12.5px] font-semibold text-white'
                : 'h-9 shrink-0 rounded-full px-3 text-[12.5px] font-medium text-[#8aa0a4] hover:text-[#3e5a62]'}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" onClick={p.onGenerate} className="h-9 rounded-xl bg-[var(--color-org-teal)] px-3 text-[12.5px] font-semibold text-white">Kelganlarga yaratish</button>
          <button type="button" onClick={p.onTpl} className="h-9 rounded-xl border border-[#b7e4dc] bg-white px-3 text-[12.5px] font-semibold text-[var(--color-org-teal)] hover:bg-[#f4fbfa]">
            Sertifikat shablonini sozlash
          </button>
          <button type="button" aria-label="Izoh" onClick={p.onNote} className="grid size-9 place-items-center rounded-xl border border-[#e4eeec] bg-white text-[#5e787e] hover:bg-[#f7fbfb]">
            <MessageSquare className="size-4" />
          </button>
          <button type="button" aria-label={p.preview ? 'Yig‘ish' : 'Ochish'} onClick={() => p.setPreview((v) => !v)} className="grid size-9 place-items-center rounded-xl border border-[#e4eeec] bg-white text-[#5e787e] hover:bg-[#f7fbfb]">
            <ChevronDown className={`size-4 transition ${p.preview ? '' : '-rotate-90'}`} />
          </button>
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-[#e6f1ef] bg-white shadow-[0_1px_2px_rgb(16_40_40/0.04)]">
        <div className={p.preview ? 'grid grid-cols-[minmax(0,1fr)_292px]' : ''}>
          <div className="min-w-0">
            <div className="flex items-center gap-2 p-2.5">
              <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-[#e4eeec] bg-white px-3">
                <Search className="size-4 shrink-0 text-[#8aa4a8]" />
                <input value={p.q} onChange={(e) => p.setQ(e.target.value)} placeholder="Ishtirokchi nomi, telefon yoki sertifikat raqami qidirish..." className="min-w-0 flex-1 bg-transparent text-[12.5px] outline-none placeholder:text-[#9aafb4]" />
              </label>
              <MiniDrop
                value={p.state}
                onChange={p.setState}
                className="w-[148px]"
                options={[
                  { value: 'all', label: 'Barcha holatlar' },
                  { value: 'done', label: 'Berilgan' },
                  { value: 'progress', label: 'Jarayonda' },
                  { value: 'none', label: 'Berilmagan' },
                ]}
              />
              <MiniDrop
                value={p.ticket}
                onChange={p.setTicket}
                className="w-[168px]"
                options={[
                  { value: 'all', label: 'Barcha chipta turlari' },
                  ...TICKETS.map((t) => ({ value: t, label: t })),
                ]}
              />
              <button type="button" onClick={p.onReset} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[#e4eeec] bg-white px-3 text-[12.5px] font-medium text-[#3e5a62] hover:bg-[#f7fbfb]">
                <Filter className="size-4 text-[var(--color-org-teal)]" /> Filtrlar
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left">
                <thead>
                  <tr className="border-y border-[#eef3f2] text-[12px] font-medium text-[#93a6ab]">
                    <th className="w-9 py-2 pl-3 font-medium"><Box checked={p.allOn} onChange={p.toggleAll} label="Barchasini tanlash" /></th>
                    <th className="w-8 px-1 py-2 font-medium">#</th>
                    <th className="px-2 py-2 font-medium">Ishtirokchi</th>
                    <th className="px-2 py-2 font-medium">Seminar</th>
                    <th className="px-2 py-2 font-medium">Holat</th>
                    <th className="px-2 py-2 font-medium">Sertifikat raqami</th>
                    <th className="px-2 py-2 font-medium">Berilgan sana</th>
                    <th className="px-2 py-2 pr-3 font-medium">Amallar</th>
                  </tr>
                </thead>
                <tbody>
                  {p.slice.map((c, i) => (
                    <tr key={c.id} onClick={() => p.setSelected(c.id)} className="cursor-pointer border-b border-[#f3f6f6] hover:bg-[#f8fcfb]">
                      <td className="py-1.5 pl-3" onClick={(e) => e.stopPropagation()}><Box checked={p.checked.has(c.id)} onChange={() => p.toggle(c.id)} label={c.name} /></td>
                      <td className="px-1 text-[12.5px] text-[#8aa0a4]">{p.from + i}</td>
                      <td className="px-2 py-1.5">
                        <span className="flex min-w-0 items-center gap-2">
                          <Avatar src={c.avatar} name={c.name} size={32} />
                          <span className="min-w-0">
                            <span className="block truncate text-[13px] font-semibold leading-tight text-[#143044]">{c.name}</span>
                            <span className="block truncate text-[11px] text-[#9aa8ae]">{c.clinic}</span>
                          </span>
                        </span>
                      </td>
                      <td className="px-2 text-[12.5px] text-[#143044]">{c.seminar}</td>
                      <td className="px-2">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${TONE[c.state]}`}>
                          <span className="size-1.5 rounded-full bg-current" />
                          {STATE_LABEL[c.state]}
                        </span>
                      </td>
                      <td className="px-2 text-[12.5px] text-[#3e5a62]">{c.code || '—'}</td>
                      <td className="px-2 text-[12.5px] text-[#3e5a62]">{c.date || '—'}</td>
                      <td className="px-2 pr-3" onClick={(e) => e.stopPropagation()}>
                        <span className="inline-flex items-center gap-0.5 text-[var(--color-org-teal)]">
                          {c.state === 'done' ? (
                            <button type="button" aria-label="Yuklab olish" onClick={p.onDownload} className="grid size-7 place-items-center rounded-lg hover:bg-[#f3fbfa]"><Download className="size-4" /></button>
                          ) : (
                            <button type="button" aria-label="Yuborish" onClick={() => p.onIssue(c)} className="grid size-7 place-items-center rounded-lg hover:bg-[#f3fbfa]"><Send className="size-4" /></button>
                          )}
                          <button type="button" aria-label="Ko‘rish" onClick={() => p.setSelected(c.id)} className="grid size-7 place-items-center rounded-lg text-[#7e9398] hover:bg-[#f3fbfa]">
                            <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.4"><rect x="2.2" y="2.2" width="11.6" height="11.6" rx="2" /></svg>
                          </button>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {p.total === 0 && <p className="py-8 text-center text-[13px] text-[#7e9398]">Sertifikat topilmadi</p>}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-[#f0f5f4] px-3 py-2.5">
              <div className="flex items-center gap-2 text-[12.5px] text-[#7e9398]">
                <PerSelect value={p.per} onChange={p.setPer} />
                <span>dan {p.from}–{p.to} gacha, jami {p.total} ta</span>
              </div>
              <div className="flex items-center gap-0.5">
                <button type="button" aria-label="Oldingi" disabled={p.page <= 1} onClick={() => p.setPage(p.page - 1)} className="grid size-8 place-items-center rounded-lg text-[#5e787e] disabled:opacity-40"><ChevronLeft className="size-4" /></button>
                {pageWindow(p.page, p.pages).map((n, i) => n === '…'
                  ? <span key={`e${i}`} className="px-1 text-[12px] text-[#9aafb4]">…</span>
                  : (
                    <button key={n} type="button" onClick={() => p.setPage(n)} className={`grid h-8 min-w-8 place-items-center rounded-lg px-1.5 text-[12.5px] font-semibold ${n === p.page ? 'bg-[var(--color-org-teal)] text-white' : 'text-[#5c7278] hover:bg-[#f4fbfa]'}`}>{n}</button>
                  ))}
                <button type="button" aria-label="Keyingi" disabled={p.page >= p.pages} onClick={() => p.setPage(p.page + 1)} className="grid size-8 place-items-center rounded-lg text-[#5e787e] disabled:opacity-40"><ChevronRight className="size-4" /></button>
              </div>
            </div>
          </div>

          {p.preview && p.cert && (
            <aside className="border-l border-[#eef3f2] px-3 pb-3 pt-3">
              {p.design
                ? <div className="w-[268px]"><CertDesignCanvas src={p.design.bg} ratio={p.design.ratio} layout={layoutOf(p.design)} values={{ name: p.cert.name, course: p.cert.seminar || p.cert.course || 'Seminar', date: p.certDate || '—', cme: p.cme || '' }} /></div>
                : <CertFrame width={268} name={p.cert.name} course={p.cert.seminar || p.cert.course || 'Seminar'} date={p.certDate || '—'} cme={p.cme || ''} />}
              <button type="button" onClick={p.onDownload} className="mt-2.5 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--color-org-teal)] text-[13px] font-semibold text-white shadow-[0_6px_14px_rgb(14_128_120/0.22)] hover:bg-[#0c756e]">
                <Download className="size-4" /> Sertifikatni yuklab olish
              </button>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                <Act icon={Mail} label="Email yuborish" onClick={p.onMail} />
                <Act icon={QrCode} label="QR kod yaratish" onClick={p.onQr} />
                <Act icon={Send} label="Qayta yuborish" onClick={p.onResend} />
              </div>
            </aside>
          )}
        </div>
      </section>
    </div>
  )
}

function Kpi({ icon: Icon, label, value, ring, color }) {
  return (
    <article className="flex items-center gap-2.5 rounded-2xl border border-[#e6f1ef] bg-white px-3 py-2.5 shadow-[0_1px_2px_rgb(16_40_40/0.03)]">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#e7f6f3] text-[#12a394]">
        <Icon className="size-[18px]" strokeWidth={1.8} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12px] leading-tight text-[#8aa0a6]">{label}</p>
        <p className="mt-0.5 text-[22px] font-bold leading-none tracking-tight text-[#143044]">{value}</p>
      </div>
      {ring != null && <Ring value={ring} color={color} />}
    </article>
  )
}

function Ring({ value, color }) {
  const size = 52
  const stroke = 5
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const dash = (value / 100) * c
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e7eeed" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${dash} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x="50%" y="52%" textAnchor="middle" dominantBaseline="middle" fill={color} fontSize="11" fontWeight="700" fontFamily="Inter, sans-serif">{value}%</text>
    </svg>
  )
}

function Box({ checked, onChange, label }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} onClick={onChange} className={`grid size-4 place-items-center rounded-[4px] border ${checked ? 'border-[var(--color-org-teal)] bg-[var(--color-org-teal)] text-white' : 'border-[#c9d6d3] bg-white'}`}>
      {checked && <svg viewBox="0 0 12 12" className="size-2.5"><path d="M2 6.2 4.6 8.8 10 3.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>}
    </button>
  )
}

function Act({ icon: Icon, label, onClick }) {
  return (
    <button type="button" onClick={onClick} className="flex h-10 items-center justify-center gap-1 rounded-xl border border-[#b7e4dc] bg-white px-1 text-[10.5px] font-semibold leading-tight text-[var(--color-org-teal)] hover:bg-[#f4fbfa]">
      <Icon className="size-3.5 shrink-0" />
      <span className="truncate">{label}</span>
    </button>
  )
}

function MiniDrop({ value, onChange, options, className }) {
  const [open, setOpen] = useState(false)
  const current = options.find((o) => o.value === value) || options[0]
  return (
    <div className={`relative shrink-0 ${className || ''}`}>
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex h-10 w-full items-center justify-between gap-1 rounded-xl border border-[#e4eeec] bg-white px-2.5 text-[12.5px] text-[#3e5a62]">
        <span className="truncate">{current?.label}</span>
        <ChevronDown className="size-3.5 shrink-0 text-[#8aa4a8]" />
      </button>
      {open && (
        <ul className="absolute left-0 z-30 mt-1 max-h-60 w-full min-w-[160px] overflow-auto rounded-xl border border-[#e6eeec] bg-white py-1 shadow-lg">
          {options.map((o) => (
            <li key={o.value}>
              <button type="button" className={`block w-full px-3 py-1.5 text-left text-[12.5px] hover:bg-[#f4fbfa] ${o.value === value ? 'font-semibold text-[var(--color-org-teal)]' : ''}`} onClick={() => { onChange(o.value); setOpen(false) }}>{o.label}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function PerSelect({ value, onChange }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex h-8 w-[64px] items-center justify-between rounded-lg border border-[#e4eeec] bg-white px-2 text-[12.5px] text-[#3e5a62]">
        {value}
        <ChevronDown className="size-3.5 text-[#8aa4a8]" />
      </button>
      {open && (
        <ul className="absolute bottom-9 left-0 z-30 w-[72px] overflow-hidden rounded-lg border border-[#e6eeec] bg-white py-1 shadow-lg">
          {[10, 20, 50].map((n) => (
            <li key={n}>
              <button type="button" className="block w-full px-2 py-1 text-left text-[12.5px] hover:bg-[#f4fbfa]" onClick={() => { onChange(n); setOpen(false) }}>{n}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const M_TABS = [
  { id: 'umumiy', label: 'Umumiy', to: '/tashkilotchi/seminarlar' },
  { id: 'people', label: 'Ishtirokchilar', to: '/tashkilotchi/ishtirokchilar' },
  { id: 'tickets', label: 'Chiptalar', to: '/tashkilotchi/chiptalar' },
  { id: 'pay', label: 'To‘lovlar', to: '/tashkilotchi/tolovlar' },
  { id: 'cert', label: 'Sertifikatlar' },
]

function Mobile(p) {
  const hub = useHub()
  const sem = hub.seminars[0]
  const chips = [
    { id: 'all', label: `Barchasi (${p.counts.all})` },
    { id: 'done', label: `Berilgan (${p.counts.done})` },
    { id: 'wait', label: `Kutilmoqda (${p.counts.wait})` },
  ]
  return (
    <div className="text-[#143044]">
      {sem ? (
        <div className="flex items-center gap-2.5">
          <img src={sem.image || '/images/seminars/teeth.jpg'} alt="" className="h-[60px] w-[72px] shrink-0 rounded-xl object-cover" />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold leading-none text-[#6a5acd]">{sem.topic || 'Seminar'}</p>
            <p className="mt-0.5 text-[15px] font-bold leading-tight">{sem.title}</p>
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#7d8f96]"><Calendar className="size-3 shrink-0 text-[#12a394]" /> {sem.date || 'Sana yo‘q'}{sem.startTime ? `, ${sem.startTime}` : ''}</p>
            <p className="flex items-center gap-1 text-[11px] text-[#7d8f96]"><MapPin className="size-3 shrink-0 text-[#12a394]" /> {sem.place || sem.city || 'Manzil yo‘q'}</p>
          </div>
        </div>
      ) : <p className="rounded-2xl bg-[#f4fbfa] px-4 py-6 text-center text-[13px] text-[#7e9398]">Hali seminar yo‘q. Sertifikatlar seminar yaratilgach shu yerda chiqadi.</p>}

      <div className="mx-3.5 mt-2 flex gap-2.5 overflow-x-auto border-b border-[#eef2f2] text-[12px]">
        {M_TABS.map((t) => t.to ? (
          <Link key={t.id} to={t.to} className="shrink-0 border-b-2 border-transparent pb-2 font-medium text-[#8b9aa0]">{t.label}</Link>
        ) : (
          <span key={t.id} className="shrink-0 border-b-2 border-[var(--color-org-teal)] pb-2 font-semibold text-[var(--color-org-teal)]">{t.label}</span>
        ))}
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 px-3.5">
        <h2 className="text-[18px] font-bold leading-none">Sertifikatlar</h2>
        <button type="button" onClick={p.onSendAll} className="inline-flex h-8 items-center gap-1 rounded-xl bg-[var(--color-org-teal)] px-2.5 text-[12px] font-semibold text-white">
          <Send className="size-3.5" /> Hammaga berish
        </button>
      </div>
      <p className="mt-0.5 px-3.5 text-[12px] text-[#8aa0a4]">Kirishi tasdiqlangan ishtirokchilarga sertifikat berish</p>

      <div className="mx-3.5 mt-2 grid grid-cols-[92px_minmax(0,1fr)] items-start gap-2 rounded-2xl bg-[#e7f6f3] p-2">
        <CertFrame width={92} qr name="Ism familiya" course={sem?.title || 'Seminar nomi'} date={sem?.date || '—'} cme={cmeLabel(sem)} />
        <div className="min-w-0">
          <p className="text-[13px] font-bold leading-tight">Sertifikat shabloni</p>
          <p className="mt-0.5 text-[11px] leading-snug text-[#5e787e]">Barcha ishtirokchilarga shu shablon asosida sertifikat beriladi.</p>
          <div className="mt-1.5 grid grid-cols-2 gap-1">
            <div className="rounded-xl bg-white px-2 py-1.5">
              <p className="flex items-center gap-1 text-[10px] text-[#8aa0a4]"><Clock className="size-3 text-[var(--color-org-teal)]" /> Kredit soati</p>
              <p className="text-[16px] font-bold leading-tight">{sem?.form?.cmeHours || '—'}</p>
            </div>
            <button type="button" onClick={p.onTpl} className="flex items-center justify-between rounded-xl bg-white px-2 py-1.5 text-left">
              <span>
                <QrCode className="size-3.5 text-[var(--color-org-teal)]" />
                <span className="mt-0.5 block text-[10.5px] font-semibold leading-tight text-[#143044]">QR tekshirish</span>
              </span>
              <ChevronRight className="size-3.5 text-[#9aa8ae]" />
            </button>
          </div>
          <button type="button" onClick={p.onTpl} className="mt-1.5 flex h-7 w-full items-center justify-center gap-1 rounded-lg border border-[#b7e4dc] bg-white text-[11.5px] font-semibold text-[var(--color-org-teal)]">
            <Pencil className="size-3.5" /> Shablonni tahrirlash
          </button>
        </div>
      </div>

      <div className="mt-2 flex items-center gap-1.5 px-3.5">
        {chips.map((c) => (
          <button key={c.id} type="button" onClick={() => p.setTab(c.id)} className={`h-8 shrink-0 rounded-full px-3 text-[12px] font-semibold ${p.tab === c.id ? 'bg-[var(--color-org-teal)] text-white' : 'bg-[#f2f4f5] text-[#6e8086]'}`}>
            {c.label}
          </button>
        ))}
        <button type="button" aria-label="Filtr" onClick={() => p.setTab('all')} className="ml-auto grid size-8 place-items-center rounded-full bg-[#f2f4f5] text-[#5e787e]">
          <Filter className="size-4" />
        </button>
      </div>
      <div className="mx-3.5 mt-2 overflow-hidden rounded-xl border border-[#eef2f2]">
        <div className="grid grid-cols-[16px_minmax(0,1.45fr)_42px_74px_58px] items-center gap-1 bg-[#f6f7fb] px-2 py-1.5 text-[11px] font-medium text-[#8b9aa3]">
          <span>#</span>
          <span>Ishtirokchi</span>
          <span>Sertifikat</span>
          <span>Holat</span>
          <span className="text-right">Amal</span>
        </div>
        {p.rows.map((r, i) => (
          <div key={r.id} className="grid grid-cols-[16px_minmax(0,1.45fr)_42px_74px_58px] items-center gap-1 border-t border-[#f2f5f6] px-2 py-1">
            <span className="text-[11px] text-[#9aa8ae]">{i + 1}</span>
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#d9f3ef] text-[10px] font-bold text-[var(--color-org-teal)]">{initials(r.name)}</span>
              <span className="min-w-0">
                <span className="block truncate text-[12.5px] font-semibold leading-tight">{r.name}</span>
                <span className="block truncate text-[10.5px] text-[#9aa8ae]">{r.phone}</span>
              </span>
            </span>
            <span>{r.state === 'done' ? <MiniCert name={r.name} /> : null}</span>
            <span>
              {r.state === 'done' ? (
                <>
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-[#1aaa6a]"><span className="size-1.5 rounded-full bg-[#1aaa6a]" /> Berildi</span>
                  <span className="block pl-2.5 text-[10px] text-[#9aa8ae]">{r.date}</span>
                </>
              ) : (
                <span className="flex items-center gap-1 text-[11px] font-medium text-[#98a4aa]"><span className="size-1.5 rounded-full bg-[#c5cdd1]" /> Kutilmoqda</span>
              )}
            </span>
            <span className="flex items-center justify-end gap-0.5">
              {r.state === 'done' ? (
                <button type="button" aria-label="QR" onClick={() => p.onQr(r)} className="grid size-7 place-items-center rounded-lg border border-[#b7e4dc] text-[var(--color-org-teal)]"><QrCode className="size-3.5" /></button>
              ) : (
                <button type="button" aria-label="Yuborish" onClick={() => p.onSend(r.id)} className="grid size-7 place-items-center rounded-lg border border-[#b7e4dc] text-[var(--color-org-teal)]"><Send className="size-3.5" /></button>
              )}
              <button type="button" aria-label="Ochish" onClick={() => p.onOpen(r)} className="grid size-6 place-items-center text-[#b0bec4]"><ChevronRight className="size-4" /></button>
            </span>
          </div>
        ))}
        {p.rows.length === 0 && <p className="py-8 text-center text-[13px] text-[#8aa0a4]">Sertifikat topilmadi</p>}
      </div>

    </div>
  )
}

