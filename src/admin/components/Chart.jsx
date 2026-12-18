import { useState } from 'react'
import { axisSom, niceScale } from '../format'

export const shortSom = (v) => (v >= 1e6 ? `${Math.round(v / 1e6).toLocaleString('ru-RU').replace(/\u00a0|,/g, ' ')} mln` : v >= 1e4 ? `${Math.round(v / 1e3).toLocaleString('ru-RU').replace(/\u00a0|,/g, ' ')} ming` : Math.round(v).toLocaleString('ru-RU').replace(/\u00a0|,/g, ' '))
const every = (n, max) => Math.max(1, Math.ceil(n / max))

export function BarChart({ labels, values, height = 220, color = '#0F766E', fmt = shortSom, axisFmt = axisSom, maxTicks = 16, tipDay = null, tipLabel = '', tipFmt }) {
  const [hover, setHover] = useState(-1)
  const W = 1000, H = 300
  // o‘q qadamlari chiroyli va har biri alohida yorliqqa ega ("2 mln" ikki marta chiqmaydi)
  const { top } = niceScale(Math.max(4, ...values.map((v) => Number(v) || 0)))
  const n = labels.length || 1
  const x = (i) => ((i + 0.5) / n) * W
  const y = (v) => H - (v / top) * H
  const step = every(n, maxTicks)
  const tipIdx = tipDay != null ? labels.findIndex((l) => Number(l) === Number(tipDay) || String(l).startsWith(String(tipDay))) : hover
  const tipValueFmt = tipFmt || ((v, i) => `${labels[i]}: ${fmt(v)}`)
  if (!values.length || values.every((v) => !Number(v))) {
    return <div className="grid place-items-center rounded-xl bg-[#F7FAFB] text-[13px] text-[#8A9AA8]" style={{ height }}>Ma’lumot yo‘q</div>
  }

  return (
    <div className="flex gap-2" style={{ height }}>
      <div className="flex w-16 shrink-0 flex-col justify-between pb-5 text-right text-[11px] text-[#5C6E80]">
        {[4, 3, 2, 1, 0].map((k) => <span key={k} className="whitespace-nowrap leading-none">{axisFmt((top * k) / 4)}</span>)}
      </div>
      <div className="relative min-w-0 flex-1">
        <div className="absolute inset-x-0 top-0 bottom-5">
          {[0, 1, 2, 3, 4].map((k) => <div key={k} className="absolute inset-x-0 border-t border-[#EEF3F4]" style={{ top: `${k * 25}%` }} />)}
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
            onMouseLeave={() => setHover(-1)}
          >
            {values.map((v, i) => {
              const bw = Math.min(22, (W / n) * 0.55)
              const active = tipIdx === i
              return (
                <rect
                  key={i}
                  x={x(i) - bw / 2}
                  y={y(v)}
                  width={bw}
                  height={Math.max(0, H - y(v))}
                  rx="3"
                  fill={color}
                  opacity={active ? 1 : tipIdx >= 0 ? 0.45 : 0.92}
                  className="cursor-pointer"
                  onMouseEnter={() => setHover(i)}
                >
                  <title>{tipValueFmt(v, i)}</title>
                </rect>
              )
            })}
          </svg>
          {tipIdx >= 0 && values[tipIdx] > 0 && (
            <div
              className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-[#10283F] px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-lg"
              style={{ left: `${(x(tipIdx) / W) * 100}%`, top: `${(y(values[tipIdx]) / H) * 100}%` }}
            >
              {tipLabel || tipValueFmt(values[tipIdx], tipIdx)}
            </div>
          )}
        </div>
        <div className="absolute inset-x-0 bottom-0 h-4 text-[11px] text-[#5C6E80]">
          {labels.map((l, i) => i % step === 0 && <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${(x(i) / W) * 100}%` }}>{l}</span>)}
        </div>
      </div>
    </div>
  )
}
