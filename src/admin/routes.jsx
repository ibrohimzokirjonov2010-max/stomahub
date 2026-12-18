import { Navigate, Route } from 'react-router-dom'
import AdminGate from './AdminGate'
import AdminLayout from './AdminLayout'
import { lazy } from 'react'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Foydalanuvchilar = lazy(() => import('./pages/Foydalanuvchilar'))
const Sotuvchilar = lazy(() => import('./pages/Sotuvchilar'))
const Tashkilotchilar = lazy(() => import('./pages/Tashkilotchilar'))
const Elonlar = lazy(() => import('./pages/Elonlar'))
const Buyurtmalar = lazy(() => import('./pages/Buyurtmalar'))
const Escrow = lazy(() => import('./pages/Escrow'))
const SotuvchigaTolov = lazy(() => import('./pages/SotuvchigaTolov'))
const Tasdiqlashlar = lazy(() => import('./pages/Tasdiqlashlar'))
const Moliya = lazy(() => import('./pages/Moliya'))
const Shikoyatlar = lazy(() => import('./pages/Shikoyatlar'))
const Hisobotlar = lazy(() => import('./pages/Hisobotlar'))
const Sozlamalar = lazy(() => import('./pages/Sozlamalar'))
const Mahsulotlar = lazy(() => import('./pages/Mahsulotlar'))
const Moderatsiya = lazy(() => import('./pages/Moderatsiya'))
const Qiziqishlar = lazy(() => import('./pages/Qiziqishlar'))
const KursModeratsiya = lazy(() => import('./pages/KursModeratsiya'))

export const adminRoutes = (
  <Route path="/admin" element={<AdminGate><AdminLayout /></AdminGate>}>
    <Route index element={<Dashboard />} />
    <Route path="foydalanuvchilar" element={<Foydalanuvchilar />} />
    <Route path="arizalar" element={<Navigate to="/admin/tasdiqlashlar?bolim=arizalar" replace />} />
    <Route path="sotuvchilar" element={<Sotuvchilar />} />
    <Route path="tashkilotchilar" element={<Tashkilotchilar />} />
    <Route path="elonlar" element={<Elonlar />} />
    <Route path="buyurtmalar" element={<Buyurtmalar />} />
    <Route path="escrow" element={<Escrow />} />
    <Route path="sotuvchiga-tolov" element={<SotuvchigaTolov />} />
    <Route path="tasdiqlashlar" element={<Tasdiqlashlar />} />
    <Route path="moliya" element={<Moliya />} />
    <Route path="shikoyatlar" element={<Shikoyatlar />} />
    <Route path="hisobotlar" element={<Hisobotlar />} />
    <Route path="sozlamalar" element={<Sozlamalar />} />
    <Route path="mahsulotlar" element={<Mahsulotlar />} />
    <Route path="moderatsiya" element={<Moderatsiya />} />
    <Route path="kurslar" element={<KursModeratsiya />} />
    <Route path="qiziqishlar" element={<Qiziqishlar />} />
  </Route>
)
