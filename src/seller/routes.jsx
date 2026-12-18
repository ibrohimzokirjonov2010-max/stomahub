import { Route, Navigate, useParams } from 'react-router-dom'
import SellerGate from './SellerGate'
import SellerLayout from './SellerLayout'
import VerifyGate, { VerifyPanel } from './VerifyGate'
import { lazy } from 'react'

const BoshSahifa = lazy(() => import('./pages/BoshSahifa'))
const Mahsulotlar = lazy(() => import('./pages/Mahsulotlar'))
const MahsulotDetail = lazy(() => import('./pages/MahsulotDetail'))
const Buyurtmalar = lazy(() => import('./pages/Buyurtmalar'))
const BuyurtmaDetail = lazy(() => import('./pages/BuyurtmaDetail'))
const Mijozlar = lazy(() => import('./pages/Mijozlar'))
const MijozDetail = lazy(() => import('./pages/MijozDetail'))
const ChegirmaDetail = lazy(() => import('./pages/ChegirmaDetail'))
const Sharhlar = lazy(() => import('./pages/Sharhlar'))
const Chegirmalar = lazy(() => import('./pages/Chegirmalar'))
const Reklama = lazy(() => import('./pages/Reklama'))
const ReklamaDetail = lazy(() => import('./pages/ReklamaDetail'))
const Analitika = lazy(() => import('./pages/Analitika'))
const AnalitikaMahsulot = lazy(() => import('./pages/AnalitikaMahsulot'))
const AnalitikaHisobot = lazy(() => import('./pages/AnalitikaHisobot'))
const Hamyon = lazy(() => import('./pages/Hamyon'))
const Sozlamalar = lazy(() => import('./pages/Sozlamalar'))
const Marketing = lazy(() => import('./pages/marketing/Marketing'))
const Promokodlar = lazy(() => import('./pages/marketing/Promokodlar'))
const MarketingAksiyalar = lazy(() => import('./pages/marketing/Aksiyalar'))
const TelegramXabar = lazy(() => import('./pages/marketing/TelegramXabar'))

// /sotuvchi/marketing/{chegirmalar,reklama}/:id -> mavjud detal sahifalari (eski URL'lar ham ishlaydi)
function ToDetail({ base }) { const { id } = useParams(); return <Navigate to={`/sotuvchi/${base}/${id}`} replace /> }

// Usage inside <Routes>: {sellerRoutes}
// Unverified (registered) sellers: only Sozlamalar renders; every other section shows VerifyGate.
export const sellerRoutes = (
  <Route path="/sotuvchi" element={<SellerGate><SellerLayout /></SellerGate>}>
    <Route index element={<VerifyGate section="Bosh sahifa"><BoshSahifa /></VerifyGate>} />
    <Route path="mahsulotlar" element={<VerifyGate section="Mahsulotlar"><Mahsulotlar /></VerifyGate>} />
    <Route path="buyurtmalar/:id" element={<VerifyGate section="Buyurtmalar"><BuyurtmaDetail /></VerifyGate>} />
    <Route path="mahsulotlar/:id" element={<VerifyGate section="Mahsulot qo‘shish"><MahsulotDetail /></VerifyGate>} />
    <Route path="buyurtmalar" element={<VerifyGate section="Buyurtmalar"><Buyurtmalar /></VerifyGate>} />
    <Route path="mijozlar" element={<VerifyGate section="Mijozlar"><Mijozlar /></VerifyGate>} />
    <Route path="mijozlar/:id" element={<VerifyGate section="Mijozlar"><MijozDetail /></VerifyGate>} />
    <Route path="chegirmalar/:id" element={<VerifyGate section="Chegirmalar"><ChegirmaDetail /></VerifyGate>} />
    <Route path="sharhlar" element={<VerifyGate section="Sharhlar"><Sharhlar /></VerifyGate>} />
    <Route path="chegirmalar" element={<VerifyGate section="Chegirmalar"><Chegirmalar /></VerifyGate>} />
    <Route path="reklama" element={<VerifyGate section="Reklama"><Reklama /></VerifyGate>} />
    <Route path="reklama/:id" element={<VerifyGate section="Reklama"><ReklamaDetail /></VerifyGate>} />
    <Route path="marketing" element={<VerifyGate section="Marketing"><Marketing /></VerifyGate>} />
    <Route path="marketing/chegirmalar" element={<VerifyGate section="Chegirmalar"><Chegirmalar /></VerifyGate>} />
    <Route path="marketing/chegirmalar/:id" element={<ToDetail base="chegirmalar" />} />
    <Route path="marketing/reklama" element={<VerifyGate section="Reklama"><Reklama /></VerifyGate>} />
    <Route path="marketing/reklama/:id" element={<ToDetail base="reklama" />} />
    <Route path="marketing/promokodlar" element={<VerifyGate section="Promokodlar"><Promokodlar /></VerifyGate>} />
    <Route path="marketing/aksiyalar" element={<VerifyGate section="Aksiyalar"><MarketingAksiyalar /></VerifyGate>} />
    <Route path="marketing/telegram" element={<VerifyGate section="Telegram xabar"><TelegramXabar /></VerifyGate>} />
    <Route path="analitika" element={<VerifyGate section="Analitika"><Analitika /></VerifyGate>} />
    <Route path="analitika/mahsulot/:id" element={<VerifyGate section="Analitika"><AnalitikaMahsulot /></VerifyGate>} />
    <Route path="analitika/hisobot" element={<VerifyGate section="Analitika"><AnalitikaHisobot /></VerifyGate>} />
    <Route path="hamyon" element={<VerifyGate section="Hamyon va to‘lovlar"><Hamyon /></VerifyGate>} />
    <Route path="sozlamalar" element={<Sozlamalar />} />
    <Route path="tasdiqlash" element={<VerifyPanel />} />
  </Route>
)
