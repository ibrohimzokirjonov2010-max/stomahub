import { LoginRedirector, RequireAuth } from './requireAuth'
import { lazy, Suspense } from 'react'
import FlashToast from './components/FlashToast'
import NotificationToaster from './components/NotificationToaster'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import { roleForPath, setIntendedRole, useSession } from './sessionStore'
import { useCatalogVersion } from './recordSync'
import './catalogBindings'
import { CartProvider } from './cart'
import NotFound from './pages/NotFound'
import { RxPrompt } from './restricted.jsx'
import DesktopToaster from './components/DesktopToaster'
import Home from './pages/Home'
import { Login, Register } from './pages/Auth'
import Shell from './organizer/Shell'
import OrganizerGate from './organizer/OrganizerGate'
import OrgVerifyGate, { OrgVerifyPage } from './organizer/OrgVerifyGate'
import { sellerRoutes } from './seller/routes'
import { LegacyCourseRedirect } from './author/redirects'
import IntakeDialog from './components/market/IntakeDialog'
import ShopLayout from './components/market/ShopLayout'
import { RouteTitle } from './routeTitle'
import Responsive from './components/mobile/Responsive'
import CrmGate from './components/CrmGate'
import MobileChrome from './components/mobile/MobileChrome'
import { adminRoutes } from './admin/routes'
import PageLoading from './components/PageLoading'
import { lazyNamed } from './lib/lazyNamed'
// Sahifalar alohida bo‘laklarda yuklanadi: birinchi ochilish tezroq bo‘ladi
const Namuna = lazy(() => import('./pages/Namuna'))
const Privacy = lazyNamed(() => import('./pages/Legal'), 'Privacy')
const Terms = lazyNamed(() => import('./pages/Legal'), 'Terms')
const Marketplace = lazy(() => import('./pages/Marketplace'))
const Product = lazy(() => import('./pages/Product'))
const SellerPage = lazy(() => import('./pages/SellerPage'))
const Savatcha = lazy(() => import('./pages/Savatcha'))
const Surplus = lazy(() => import('./pages/Surplus'))
const SurplusItem = lazy(() => import('./pages/SurplusItem'))
const SeminarsPage = lazy(() => import('./pages/SeminarsPage'))
const Seminar = lazy(() => import('./pages/Seminar'))
const SeminarReg = lazy(() => import('./pages/SeminarReg'))
const SeminarTicketRoute = lazyNamed(() => import('./pages/SeminarTicket'), 'SeminarTicketRoute')
const OrganizerRegister = lazy(() => import('./apply/OrganizerRegister'))
const SellerRegister = lazy(() => import('./apply/SellerRegister'))
const Dashboard = lazy(() => import('./organizer/pages/Dashboard'))
const Seminars = lazy(() => import('./organizer/pages/Seminars'))
const Participants = lazy(() => import('./organizer/pages/Participants'))
const Tickets = lazy(() => import('./organizer/pages/Tickets'))
const QrCheckin = lazy(() => import('./organizer/pages/Qr'))
const OrgPayments = lazy(() => import('./organizer/pages/Payments'))
const OrgCertificates = lazy(() => import('./organizer/pages/Certificates'))
const Promos = lazy(() => import('./organizer/pages/Promos'))
const Wizard = lazy(() => import('./organizer/pages/Wizard'))
const WalletPage = lazy(() => import('./organizer/pages/Wallet'))
const ConfirmHeld = lazy(() => import('./organizer/pages/Confirm'))
const SeminarDetail = lazy(() => import('./organizer/pages/Detail'))
const Marketing = lazyNamed(() => import('./organizer/pages/Extra'), 'Marketing')
const Speakers = lazyNamed(() => import('./organizer/pages/Extra'), 'Speakers')
const Reports = lazyNamed(() => import('./organizer/pages/Extra'), 'Reports')
const Ratings = lazyNamed(() => import('./organizer/pages/Extra'), 'Ratings')
const SettingsPage = lazyNamed(() => import('./organizer/pages/Extra'), 'SettingsPage')
const HelpPage = lazyNamed(() => import('./organizer/pages/Extra'), 'HelpPage')
const ChannelsRoute = lazy(() => import('./pages/Channels'))
const FormaCatalog = lazyNamed(() => import('./pages/CatalogRoutes'), 'FormaCatalog')
const MarketCatalog = lazyNamed(() => import('./pages/CatalogRoutes'), 'MarketCatalog')
const SeminarsCatalog = lazyNamed(() => import('./pages/CatalogRoutes'), 'SeminarsCatalog')
const BooksCatalog = lazyNamed(() => import('./pages/CatalogRoutes'), 'BooksCatalog')
const UstalarCatalog = lazyNamed(() => import('./pages/CatalogRoutes'), 'UstalarCatalog')
const JihozCatalog = lazyNamed(() => import('./pages/CatalogRoutes'), 'JihozCatalog')
const IshlarCatalog = lazyNamed(() => import('./pages/CatalogRoutes'), 'IshlarCatalog')
const SurplusCatalog = lazyNamed(() => import('./pages/CatalogRoutes'), 'SurplusCatalog')
const DoctorsCatalog = lazyNamed(() => import('./pages/CatalogRoutes'), 'DoctorsCatalog')
const ElonlarCatalog = lazyNamed(() => import('./pages/CatalogRoutes'), 'ElonlarCatalog')
const EducationRoute = lazy(() => import('./pages/Education'))
const CoursePlayer = lazy(() => import('./pages/CoursePlayer'))
const CourseDetailRoute = lazy(() => import('./pages/CourseDetail'))
const BooksRoute = lazy(() => import('./pages/Books'))
const Book = lazy(() => import('./pages/Book'))
const Reader = lazy(() => import('./pages/Reader'))
const FormaItem = lazy(() => import('./pages/FormaItem'))
const Jihozlar = lazy(() => import('./pages/Jihozlar'))
const JihozItem = lazy(() => import('./pages/JihozItem'))
const Ustalar = lazy(() => import('./pages/Ustalar'))
const Usta = lazy(() => import('./pages/Usta'))
const IshItem = lazy(() => import('./pages/IshItem'))
const Yangiliklar = lazy(() => import('./pages/Yangiliklar'))
const Yangilik = lazy(() => import('./pages/Yangilik'))
const Kategoriyalar = lazy(() => import('./pages/Kategoriyalar'))
const Brendlar = lazy(() => import('./pages/Brendlar'))
const Aksiyalar = lazy(() => import('./pages/Aksiyalar'))
const Aksiya = lazy(() => import('./pages/Aksiya'))
const Bemorlar = lazy(() => import('./pages/Bemorlar'))
const Bemor = lazy(() => import('./pages/Bemor'))
const Uchrashuvlar = lazy(() => import('./pages/Uchrashuvlar'))
const Hisobotlar = lazy(() => import('./pages/Hisobotlar'))
const Tolovlar = lazy(() => import('./pages/Tolovlar'))
const Ombor = lazy(() => import('./pages/Ombor'))
const Checkout = lazy(() => import('./pages/Checkout'))
const ShifokorTasdiq = lazy(() => import('./pages/ShifokorTasdiq'))
const Community = lazy(() => import('./pages/Community'))
const Sertifikatlar = lazy(() => import('./pages/Sertifikatlar'))
const Klinika = lazy(() => import('./pages/Klinika'))
const Xizmatlar = lazy(() => import('./pages/Xizmatlar'))
const Rejalar = lazy(() => import('./pages/Rejalar'))
const Reja = lazy(() => import('./pages/Reja'))
const OrderTracking = lazy(() => import('./pages/OrderTracking'))
const MobileMarketplace = lazy(() => import('./components/mobile/MobileMarketplace'))
const MobileProduct = lazy(() => import('./components/mobile/MobileProduct'))
const MobileSurplus = lazy(() => import('./components/mobile/MobileSurplus'))
const MobileSeminars = lazy(() => import('./components/mobile/MobileSeminars'))
const MobileForma = lazy(() => import('./components/mobile/MobileForma'))
const MobileFormaItem = lazy(() => import('./components/mobile/MobileFormaItem'))
const MobileJihozlar = lazy(() => import('./components/mobile/MobileJihozlar'))
const MobileJihozItem = lazy(() => import('./components/mobile/MobileJihozItem'))
const MobileKategoriyalar = lazy(() => import('./components/mobile/MobileKategoriyalar'))
const MobileBrendlar = lazy(() => import('./components/mobile/MobileBrendlar'))
const MobileBooks = lazy(() => import('./components/mobile/MobileBooks'))
const MobileBook = lazy(() => import('./components/mobile/MobileBook'))
const MobileReader = lazy(() => import('./components/mobile/MobileReader'))
const MobileSertifikatlar = lazy(() => import('./components/mobile/MobileSertifikatlar'))
const MobileCommunity = lazy(() => import('./components/mobile/MobileCommunity'))
const MobilePost = lazy(() => import('./components/mobile/MobilePost'))
const MobileMutaxassislar = lazy(() => import('./components/mobile/MobileMutaxassislar'))
const MobileMutaxassis = lazy(() => import('./components/mobile/MobileMutaxassis'))
const DesktopMutaxassis = lazyNamed(() => import('./components/mobile/MobileMutaxassis'), 'DesktopMutaxassis')
const MobileIsh = lazy(() => import('./components/mobile/MobileIsh'))
const MobileUstalar = lazy(() => import('./components/mobile/MobileUstalar'))
const MobileUsta = lazy(() => import('./components/mobile/MobileUsta'))
const MobileElonlar = lazy(() => import('./components/mobile/MobileElonlar'))
const MobileElon = lazy(() => import('./components/mobile/MobileElon'))
const Elon = lazy(() => import('./pages/Elon'))
const MobileBemorlar = lazy(() => import('./components/mobile/MobileBemorlar'))
const MobileBemorNew = lazy(() => import('./components/mobile/MobileBemorNew'))
const MobileBemor = lazy(() => import('./components/mobile/MobileBemor'))
const MobileUchrashuvlar = lazy(() => import('./components/mobile/MobileUchrashuvlar'))
const MobileUchrashuvNew = lazy(() => import('./components/mobile/MobileUchrashuvNew'))
const MobileTolovlar = lazy(() => import('./components/mobile/MobileTolovlar'))
const MobileTolovNew = lazy(() => import('./components/mobile/MobileTolovNew'))
const MobileOmbor = lazy(() => import('./components/mobile/MobileOmbor'))
const MobileOmborNew = lazy(() => import('./components/mobile/MobileOmborNew'))
const MobileSeminarV2 = lazy(() => import('./components/mobile/MobileSeminarV2'))
const MobileSeminarReg = lazy(() => import('./components/mobile/MobileSeminarReg'))
const MobileCart = lazy(() => import('./components/mobile/MobileCart'))
const MobileCheckout = lazy(() => import('./components/mobile/MobileCheckout'))
const MobileSurplusItem = lazy(() => import('./components/mobile/MobileSurplusItem'))
const MobileProfil = lazy(() => import('./components/mobile/MobileProfil'))
const Profil = lazy(() => import('./pages/Profil'))
const MobileManzillar = lazy(() => import('./components/mobile/MobileManzillar'))
const MobileTolovUsullari = lazy(() => import('./components/mobile/MobileTolovUsullari'))
const MobileSevimlilar = lazy(() => import('./components/mobile/MobileSevimlilar'))
const MobileBuyurtmalar = lazy(() => import('./components/mobile/MobileBuyurtmalar'))
const MobileKuzatish = lazy(() => import('./components/mobile/MobileKuzatish'))
const MobileSeminarlarim = lazy(() => import('./components/mobile/MobileSeminarlarim'))
const MobileKurslarim = lazy(() => import('./components/mobile/MobileKurslarim'))
// dev-only screenshot harness (fixtures / injected real payloads); never in the production bundle
const AdsShot = import.meta.env.DEV ? lazy(() => import('./dev/AdsShot')) : null
const ShotHarness = import.meta.env.DEV ? lazy(() => import('./admin/pages/ShotHarness')) : null
const SellerProfileShot = import.meta.env.DEV ? lazy(() => import('./dev/SellerProfileShot')) : null
const SellerTypeShot = import.meta.env.DEV ? lazy(() => import('./dev/SellerTypeShot')) : null
const ToastShot = import.meta.env.DEV ? lazy(() => import('./dev/ToastShot')) : null
const NotifyShot = import.meta.env.DEV ? lazy(() => import('./dev/NotifyShot')) : null
const EscrowShot = import.meta.env.DEV ? lazy(() => import('./dev/EscrowShot')) : null
const ReviewPhotosShot = import.meta.env.DEV ? lazy(() => import('./dev/ReviewPhotosShot')) : null
const FormaShot = import.meta.env.DEV ? lazy(() => import('./dev/FormaShot')) : null
const CartToastShot = import.meta.env.DEV ? lazy(() => import('./dev/CartToastShot')) : null
const DoneShot = import.meta.env.DEV ? lazy(() => import('./dev/DoneShot')) : null
const TeethShot = import.meta.env.DEV ? lazy(() => import('./dev/TeethShot')) : null
const DeliveryShot = import.meta.env.DEV ? lazy(() => import('./dev/DeliveryShot')) : null
const TestSeedShot = import.meta.env.DEV ? lazy(() => import('./dev/TestSeedShot')) : null
const VakansiyaShot = import.meta.env.DEV ? lazy(() => import('./dev/VakansiyaShot')) : null
const AksiyaShot = import.meta.env.DEV ? lazy(() => import('./dev/AksiyaShot')) : null
const OrdersShot = import.meta.env.DEV ? lazy(() => import('./dev/OrdersShot')) : null
const IconSheet = import.meta.env.DEV ? lazy(() => import('./dev/IconSheet')) : null
const CourseShot = import.meta.env.DEV ? lazy(() => import('./dev/CourseShot')) : null
const CourseDetailShot = import.meta.env.DEV ? lazy(() => import('./dev/CourseDetailShot')) : null
const QuizEditorShot = import.meta.env.DEV ? lazy(() => import('./dev/QuizEditorShot')) : null
const AuthorShot = import.meta.env.DEV ? lazy(() => import('./dev/AuthorShot')) : null
const AuthorShell = lazy(() => import('./author/AuthorShell'))
const AuthorDashboard = lazy(() => import('./author/pages/Dashboard'))
const AuthorCourses = lazy(() => import('./author/pages/Courses'))
const AuthorStudents = lazy(() => import('./author/pages/Students'))
const AuthorPayments = lazy(() => import('./author/pages/Payments'))
const AuthorWizard = lazy(() => import('./author/wizard/Wizard'))
const authorLoading = <div className="grid min-h-[50vh] place-items-center text-[13px] text-[#5B6F7E]" role="status">Yuklanmoqda…</div>
const authorPage = (node) => <Suspense fallback={authorLoading}>{node}</Suspense>

// stomahub-auth-role har doim ochiq turgan kabinetni aks ettiradi (QA: /sotuvchi da 'organizer' qolib ketardi)
function CabinetRole() {
  const { pathname } = useLocation()
  const { status } = useSession()
  // faqat kirgan foydalanuvchi uchun: mehmon /marketplace ga kirsa rol kaliti qayta paydo bo‘lmasin (QA2 #10)
  useEffect(() => { if (status !== 'authed') return; const r = roleForPath(pathname); if (r) setIntendedRole(r) }, [pathname, status])
  return null
}

export default function App() {
  useCatalogVersion()
  return (
    <CartProvider>
      <BrowserRouter>
        <RouteTitle />
        <CabinetRole />
        <RxPrompt />
        <DesktopToaster />
        <MobileChrome />
        <IntakeDialog />
        <FlashToast />
        <NotificationToaster />
        <LoginRedirector />
        <Suspense fallback={<PageLoading className="min-h-[60vh]" />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/namuna/:token" element={<Namuna />} />
          <Route path="/kirish" element={<Login />} />
          <Route path="/royxat" element={<Register />} />
          <Route path="/maxfiylik" element={<Privacy />} />
          <Route path="/foydalanish-shartlari" element={<Terms />} />
          <Route path="/marketplace" element={<MarketCatalog />} />
          <Route
            path="/product/:id"
            element={
              <Responsive mobile={<MobileProduct />}>
                <ShopLayout active="market" placeholder="Material, brend yoki kategoriya bo‘yicha qidiring...">
                  <Product />
                </ShopLayout>
              </Responsive>
            }
          />
          <Route path="/dokon/:id" element={<Responsive mobile={<SellerPage />}><ShopLayout active="market" placeholder="Material, brend yoki kategoriya bo‘yicha qidiring..."><SellerPage /></ShopLayout></Responsive>} />
          <Route path="/ortiqcha" element={<SurplusCatalog />} />
          <Route path="/seminarlar" element={<SeminarsCatalog />} />
          <Route path="/sotuvchi-bolish" element={<SellerRegister />} />
          <Route path="/tashkilotchi-bolish" element={<OrganizerRegister />} />
          {sellerRoutes}
          {adminRoutes}
          {AdsShot && <Route path="/ads-shot/seller" element={<Suspense fallback={null}><AdsShot /></Suspense>} />}
          {SellerTypeShot && <Route path="/seller-type-shot/:sec/:id?/*" element={<Suspense fallback={null}><SellerTypeShot /></Suspense>} />}
          {SellerProfileShot && <Route path="/seller-profile-shot/:sec" element={<Suspense fallback={null}><SellerProfileShot /></Suspense>} />}
          {ShotHarness && <Route path="/admin-shot/:sec" element={<Suspense fallback={null}><ShotHarness /></Suspense>} />}
          {ToastShot && <Route path="/toast-shot/:mode" element={<Suspense fallback={null}><ToastShot /></Suspense>} />}
          {TeethShot && <Route path="/teeth-shot" element={<Suspense fallback={null}><TeethShot /></Suspense>} />}
          {NotifyShot && <Route path="/notify-shot/:mode" element={<Suspense fallback={null}><NotifyShot /></Suspense>} />}
          {EscrowShot && <Route path="/escrow-shot/:who" element={<Suspense fallback={null}><EscrowShot /></Suspense>} />}
          {FormaShot && <Route path="/forma-shot/:sec/:id?" element={<Suspense fallback={null}><FormaShot /></Suspense>} />}
          {CartToastShot && <Route path="/cart-toast-shot" element={<Suspense fallback={null}><CartToastShot /></Suspense>} />}
          {DoneShot && <Route path="/done-shot" element={<Suspense fallback={null}><DoneShot /></Suspense>} />}
          {DeliveryShot && <Route path="/delivery-shot/:sec/:id" element={<Suspense fallback={null}><DeliveryShot /></Suspense>} />}
          {TestSeedShot && <Route path="/test-seed-shot" element={<Suspense fallback={null}><TestSeedShot /></Suspense>} />}
          {VakansiyaShot && <Route path="/vakansiya-shot/:sec" element={<Suspense fallback={null}><VakansiyaShot /></Suspense>} />}
          {VakansiyaShot && <Route path="/vakansiya-shot/:sec/:id" element={<Suspense fallback={null}><VakansiyaShot /></Suspense>} />}
          {AksiyaShot && <Route path="/aksiya-shot/:sec" element={<Suspense fallback={null}><AksiyaShot /></Suspense>} />}
          {OrdersShot && <Route path="/orders-shot/:view" element={<Suspense fallback={null}><OrdersShot /></Suspense>} />}
          {AksiyaShot && <Route path="/aksiya-shot/:sec/:id" element={<Suspense fallback={null}><AksiyaShot /></Suspense>} />}
          {/* DEV: rasmiylashtirish (logo bloki) skrinshoti — RequireAuth’siz, faqat lokal */}
          {import.meta.env.DEV && <Route path="/dev/rasmiylashtirish" element={<MobileCheckout />} />}
          {IconSheet && <Route path="/icon-sheet" element={<Suspense fallback={null}><IconSheet /></Suspense>} />}
          {CourseShot && <Route path="/dev/kurs/:screen" element={<Suspense fallback={null}><CourseShot /></Suspense>} />}
          {CourseDetailShot && <Route path="/dev/kurs-sahifa/:state" element={<Suspense fallback={null}><CourseDetailShot /></Suspense>} />}
          {QuizEditorShot && <Route path="/dev/kurs-tahrir/:screen" element={<Suspense fallback={null}><QuizEditorShot /></Suspense>} />}
          {AuthorShot && <Route path="/dev/muallif/:screen" element={<Suspense fallback={null}><AuthorShot /></Suspense>} />}
          <Route path="/kurs-muallifi" element={authorPage(<AuthorShell />)}>
            <Route index element={authorPage(<AuthorDashboard />)} />
            <Route path="kurslar" element={authorPage(<AuthorCourses />)} />
            <Route path="kurslar/yangi" element={authorPage(<AuthorWizard />)} />
            <Route path="kurslar/:id/tahrir" element={authorPage(<AuthorWizard />)} />
            <Route path="oquvchilar" element={authorPage(<AuthorStudents />)} />
            <Route path="tolovlar" element={authorPage(<AuthorPayments />)} />
          </Route>
          {ReviewPhotosShot && <Route path="/review-photos-shot/:sec" element={<Suspense fallback={null}><ReviewPhotosShot /></Suspense>} />}
          <Route path="/tashkilotchi" element={<OrganizerGate><Shell /></OrganizerGate>}>
            <Route index element={<OrgVerifyGate section="Boshqaruv paneli"><Dashboard /></OrgVerifyGate>} />
            <Route path="seminarlar" element={<OrgVerifyGate section="Mening seminarlarim"><Seminars /></OrgVerifyGate>} />
            <Route path="kurslar" element={<Navigate to="/kurs-muallifi/kurslar" replace />} />
            <Route path="kurslar/yangi" element={<Navigate to="/kurs-muallifi/kurslar/yangi" replace />} />
            <Route path="kurslar/:id" element={<LegacyCourseRedirect />} />
            <Route path="seminarlar/yangi" element={<OrgVerifyGate section="Seminar qo‘shish"><Wizard /></OrgVerifyGate>} />
            <Route path="seminarlar/:id" element={<OrgVerifyGate section="Seminar"><SeminarDetail /></OrgVerifyGate>} />
            <Route path="seminarlar/:id/tasdiqlash" element={<OrgVerifyGate section="Seminar"><ConfirmHeld /></OrgVerifyGate>} />
            <Route path="ishtirokchilar" element={<OrgVerifyGate section="Ishtirokchilar"><Participants /></OrgVerifyGate>} />
            <Route path="chiptalar" element={<OrgVerifyGate section="Chiptalar"><Tickets /></OrgVerifyGate>} />
            <Route path="qr" element={<OrgVerifyGate section="QR Check-in"><QrCheckin /></OrgVerifyGate>} />
            <Route path="tolovlar" element={<OrgVerifyGate section="To‘lovlar"><OrgPayments /></OrgVerifyGate>} />
            <Route path="hamyon" element={<OrgVerifyGate section="Hamyon"><WalletPage /></OrgVerifyGate>} />
            <Route path="sertifikatlar" element={<OrgVerifyGate section="Sertifikatlar"><OrgCertificates /></OrgVerifyGate>} />
            <Route path="promo" element={<OrgVerifyGate section="Promo-kodlar"><Promos /></OrgVerifyGate>} />
            <Route path="marketing" element={<OrgVerifyGate section="Marketing"><Marketing /></OrgVerifyGate>} />
            <Route path="maruzachilar" element={<OrgVerifyGate section="Ma’ruzachilar"><Speakers /></OrgVerifyGate>} />
            <Route path="hisobotlar" element={<OrgVerifyGate section="Hisobotlar"><Reports /></OrgVerifyGate>} />
            <Route path="reyting" element={<OrgVerifyGate section="Reyting va sharhlar"><Ratings /></OrgVerifyGate>} />
            <Route path="sozlamalar" element={<SettingsPage />} />
            <Route path="tasdiqlash" element={<OrgVerifyPage />} />
            <Route path="yordam" element={<HelpPage />} />
          </Route>
          <Route path="/seminarlar/:id/royxat" element={<RequireAuth><Responsive mobile={<MobileSeminarReg />}><ShopLayout active="seminars" search="plain" placeholder="Mahsulot, kurs, mutaxassis yoki maqola qidiring..."><SeminarReg /></ShopLayout></Responsive></RequireAuth>} />
          <Route path="/seminarlar/:id/chipta" element={<SeminarTicketRoute />} />
          <Route path="/seminarlar/:id" element={<Responsive mobile={<MobileSeminarV2 />}><ShopLayout active="seminars" search="plain" placeholder="Stomatologga nima kerak?"><Seminar /></ShopLayout></Responsive>} />
          <Route path="/kanallar" element={<ChannelsRoute />} />
          <Route path="/talim" element={<EducationRoute />} />
          <Route path="/talim/:id/dars" element={<CoursePlayer />} />
          <Route path="/talim/:id" element={<CourseDetailRoute />} />
          <Route path="/kitoblar" element={<BooksCatalog />} />
          <Route path="/kitoblar/:id/oqish" element={<Responsive mobile={<MobileReader />}><Reader /></Responsive>} />
          <Route path="/kitoblar/:id" element={<Responsive mobile={<MobileBook />}><ShopLayout active="books" search="plain" placeholder="Mahsulot, kurs, kitob yoki maqola qidiring..."><Book /></ShopLayout></Responsive>} />
          <Route path="/forma" element={<FormaCatalog />} />
          <Route path="/forma/:id" element={<Responsive mobile={<MobileFormaItem />}><ShopLayout active="forma" search="plain" placeholder="Mahsulot, brend yoki kategoriya qidiring..."><FormaItem /></ShopLayout></Responsive>} />
          <Route path="/jihozlar" element={<JihozCatalog />} />
          <Route path="/jihozlar/:id" element={<Responsive mobile={<MobileJihozItem />}><ShopLayout active="jihozlar" search="plain" placeholder="Jihoz, material, brend yoki kategoriya qidiring..."><JihozItem /></ShopLayout></Responsive>} />
          <Route path="/ustalar" element={<UstalarCatalog />} />
          <Route path="/ustalar/:id" element={<Responsive mobile={<MobileUsta />}><ShopLayout active="ustalar" search="plain" placeholder="Usta, xizmat yoki brend bo‘yicha qidiring..."><Usta /></ShopLayout></Responsive>} />
          <Route path="/vakansiyalar" element={<Navigate to="/ishlar" replace />} />
          <Route path="/ishlar" element={<IshlarCatalog />} />
          <Route path="/ishlar/:id" element={<Responsive mobile={<MobileIsh />}><ShopLayout active="ishlar" search="plain" placeholder="Lavozim, klinika yoki shahar bo‘yicha qidiring..."><IshItem /></ShopLayout></Responsive>} />
          <Route path="/yangiliklar" element={<Yangiliklar />} />
          <Route path="/yangiliklar/:id" element={<ShopLayout active="yangiliklar" search="plain" placeholder="Stomatologiya sohasidagi yangiliklarni qidiring..."><Yangilik /></ShopLayout>} />
          <Route path="/kategoriyalar" element={<Responsive mobile={<MobileKategoriyalar />}><Kategoriyalar /></Responsive>} />
          <Route path="/brendlar" element={<Responsive mobile={<MobileBrendlar />}><Brendlar /></Responsive>} />
          <Route path="/aksiyalar" element={<Aksiyalar />} />
          <Route path="/aksiyalar/:id" element={<ShopLayout active="aksiya" placeholder="Mahsulot, brend yoki kategoriya qidiring..."><Aksiya /></ShopLayout>} />
          <Route path="/bemorlar" element={<CrmGate><Responsive mobile={<MobileBemorlar />}><Bemorlar /></Responsive></CrmGate>} />
          <Route path="/bemorlar/yangi" element={<CrmGate><Responsive mobile={<MobileBemorNew />}><Navigate to="/bemorlar" replace /></Responsive></CrmGate>} />
          <Route path="/bemorlar/:id" element={<CrmGate><Responsive mobile={<MobileBemor />}><ShopLayout active="bemorlar" placeholder="Bemor qidiring (ism, telefon, ID)..."><Bemor /></ShopLayout></Responsive></CrmGate>} />
          <Route path="/uchrashuvlar" element={<CrmGate><Responsive mobile={<MobileUchrashuvlar />}><Uchrashuvlar /></Responsive></CrmGate>} />
          <Route path="/uchrashuvlar/yangi" element={<CrmGate><Responsive mobile={<MobileUchrashuvNew />}><Navigate to="/uchrashuvlar" replace /></Responsive></CrmGate>} />
          <Route path="/tolovlar" element={<CrmGate><Responsive mobile={<MobileTolovlar />}><Tolovlar /></Responsive></CrmGate>} />
          <Route path="/tolovlar/yangi" element={<CrmGate><Responsive mobile={<MobileTolovNew />}><Navigate to="/tolovlar" replace /></Responsive></CrmGate>} />
          <Route path="/hisobotlar" element={<CrmGate><Hisobotlar /></CrmGate>} />
          <Route path="/ombor" element={<CrmGate><Responsive mobile={<MobileOmbor />}><Ombor /></Responsive></CrmGate>} />
          <Route path="/ombor/yangi" element={<CrmGate><Responsive mobile={<MobileOmborNew />}><Navigate to="/ombor" replace /></Responsive></CrmGate>} />
          <Route path="/savatcha" element={<Responsive mobile={<MobileCart />}><Savatcha /></Responsive>} />
          <Route path="/savat" element={<Navigate to="/savatcha" replace />} />
          <Route path="/buyurtma" element={<Responsive mobile={<MobileCart />}><Checkout /></Responsive>} />
          <Route path="/buyurtma/rasmiylashtirish" element={<RequireAuth><Responsive mobile={<MobileCheckout />}><Navigate to="/buyurtma" replace /></Responsive></RequireAuth>} />
          <Route path="/mutaxassislar" element={<DoctorsCatalog />} />
          <Route path="/mutaxassislar/:id" element={<Responsive mobile={<MobileMutaxassis />}><ShopLayout active="mutaxassislar" search="plain" placeholder="Mutaxassis, yo‘nalish yoki klinika qidiring..."><DesktopMutaxassis /></ShopLayout></Responsive>} />
          <Route path="/elonlar" element={<ElonlarCatalog />} />
          <Route path="/elonlar/:id" element={<Responsive mobile={<MobileElon />}><ShopLayout active="elonlar" search="plain" placeholder="E’lon, uskuna yoki shahar qidiring..."><Elon /></ShopLayout></Responsive>} />
          <Route path="/community" element={<Responsive mobile={<MobileCommunity />}><Community /></Responsive>} />
          <Route path="/community/:id" element={<Responsive mobile={<MobilePost />}><Navigate to="/community" replace /></Responsive>} />
          <Route path="/sertifikatlar" element={<Responsive mobile={<MobileSertifikatlar />}><Sertifikatlar /></Responsive>} />
          <Route path="/klinika" element={<CrmGate><Klinika /></CrmGate>} />
          <Route path="/profil" element={<RequireAuth><Responsive mobile={<MobileProfil />}><Profil /></Responsive></RequireAuth>} />
          <Route path="/sozlamalar" element={<RequireAuth><Responsive mobile={<MobileProfil />}><Profil section="settings" /></Responsive></RequireAuth>} />
          <Route path="/profil/shifokor" element={<RequireAuth><ShifokorTasdiq /></RequireAuth>} />
          <Route path="/profil/manzillar" element={<RequireAuth><Responsive mobile={<MobileManzillar />}><Profil section="addresses" /></Responsive></RequireAuth>} />
          <Route path="/profil/tolov-usullari" element={<RequireAuth><Responsive mobile={<MobileTolovUsullari />}><Profil section="payments" /></Responsive></RequireAuth>} />
          <Route path="/profil/sevimlilar" element={<RequireAuth><Responsive mobile={<MobileSevimlilar />}><Profil section="saved" /></Responsive></RequireAuth>} />
          <Route path="/profil/buyurtmalar" element={<RequireAuth><Responsive mobile={<MobileBuyurtmalar />}><Profil section="orders" /></Responsive></RequireAuth>} />
          <Route path="/profil/kurslar" element={<RequireAuth><Responsive mobile={<MobileKurslarim />}><Profil section="courses" /></Responsive></RequireAuth>} />
          <Route path="/profil/sertifikatlar" element={<RequireAuth><Responsive mobile={<MobileSertifikatlar />}><Sertifikatlar /></Responsive></RequireAuth>} />
          <Route path="/profil/seminarlar" element={<RequireAuth><Responsive mobile={<MobileSeminarlarim />}><Profil section="tickets" /></Responsive></RequireAuth>} />
          <Route path="/buyurtma/kuzatish/:id" element={<RequireAuth><Responsive mobile={<MobileKuzatish />}><ShopLayout active="market" placeholder="Material, brend yoki kategoriya bo‘yicha qidiring..."><OrderTracking /></ShopLayout></Responsive></RequireAuth>} />
          <Route path="/xizmatlar" element={<CrmGate><Xizmatlar /></CrmGate>} />
          <Route path="/davolash-rejalari" element={<CrmGate><Rejalar /></CrmGate>} />
          <Route path="/davolash-rejalari/:id" element={<CrmGate><Reja /></CrmGate>} />
          <Route
            path="/ortiqcha/:id"
            element={
              <Responsive mobile={<MobileSurplusItem />}>
                <ShopLayout active="surplus" search="plain" placeholder="Material, brend yoki kategoriya bo‘yicha qidiring...">
                  <SurplusItem />
                </ShopLayout>
              </Responsive>
            }
          />
          <Route path="/hamjamiyat" element={<Navigate to="/community" replace />} />
          <Route path="/hamjamiyat/*" element={<Navigate to="/community" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
    </CartProvider>
  )
}
