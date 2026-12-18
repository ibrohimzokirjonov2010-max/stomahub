import { useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { computeStats, periodStats, popularProducts, useSellerData, PERIODS } from '../api'
import { useMobile } from '../../useMobile'
import { Greeting, StatCards, RecentOrders, LowStock, RecentReviews, SalesActivity, InfoCards } from '../components/bosh-sahifa/Desktop'
import { Welcome, PeriodBar, MobileStats, MobileQuick, MobileOrders, Popular } from '../components/bosh-sahifa/Mobile'

export { LOW_STOCK_LIMIT } from '../api'
import { LOW_STOCK_LIMIT } from '../api'

export default function BoshSahifa() {
  const { shop, openQuick, openOrder } = useOutletContext()
  const data = useSellerData()
  const mobile = useMobile()
  const [period, setPeriod] = useState('30')
  const stats = useMemo(() => computeStats(data), [data])
  const lowStock = useMemo(() => data.products.filter((p) => p.status !== 'archived' && p.stock <= LOW_STOCK_LIMIT).sort((a, b) => a.stock - b.stock).slice(0, 5), [data.products])

  // Ma’lumot kelguncha bo‘sh «Yuklanmoqda…» o‘rniga sahifa skeleti (qobiq va menyu darhol ko‘rinadi)
  if (data.loading) return <DashSkeleton mobile={mobile} />

  const banner = data.error ? <div className="mb-4 rounded-xl border border-[#CCFBF1] bg-[#F0FDFA] px-4 py-3 text-[13.5px] font-medium text-[#115E59]">{data.error}</div> : null

  if (mobile) {
    return (
      <div>
        {banner}
        <Welcome shop={shop} />
        <PeriodBar period={period} setPeriod={setPeriod} />
        <MobileStats s={periodStats(data.orders, period)} period={PERIODS.find((x) => x[0] === period)?.[1]} />
        <MobileQuick openQuick={openQuick} />
        <MobileOrders orders={data.orders.slice(0, 4)} onOpen={openOrder} />
        <Popular products={popularProducts(data.orders, data.products)} />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[1400px]">
      {banner}
      <Greeting shop={shop} openQuick={openQuick} />
      <div className="mt-6"><StatCards stats={stats} /></div>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[1.65fr_1fr] [&>*]:min-w-0">
        <RecentOrders orders={data.orders.slice(0, 5)} onOpen={openOrder} />
        <LowStock products={lowStock} />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-[1.05fr_0.6fr_0.78fr] [&>*]:min-w-0">
        <RecentReviews reviews={data.reviews.slice(0, 3)} products={data.products} />
        <SalesActivity stats={stats} />
        <InfoCards />
      </div>
    </div>
  )
}

const Sk = ({ className = '' }) => <div className={`animate-pulse rounded-2xl bg-[#E8EFF1] ${className}`} />
function DashSkeleton({ mobile }) {
  if (mobile) return (
    <div aria-busy="true" aria-label="Yuklanmoqda">
      <Sk className="h-[112px]" /><Sk className="mt-4 h-10" />
      <div className="mt-4 grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((i) => <Sk key={i} className="h-[84px]" />)}</div>
      <Sk className="mt-4 h-[96px]" /><Sk className="mt-4 h-[220px]" />
    </div>
  )
  return (
    <div aria-busy="true" aria-label="Yuklanmoqda" className="mx-auto max-w-[1400px]">
      <Sk className="h-[88px]" />
      <div className="mt-6 grid grid-cols-4 gap-4">{[0, 1, 2, 3].map((i) => <Sk key={i} className="h-[112px]" />)}</div>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[1.65fr_1fr] [&>*]:min-w-0"><Sk className="h-[320px]" /><Sk className="h-[320px]" /></div>
    </div>
  )
}
