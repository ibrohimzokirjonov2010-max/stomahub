// Kirishdan keyin qayerga yo‘naltirish. `next` (himoyalangan sahifadan kelgan) har doim ustun.
// Aks holda haqiqiy rol: tashkilotchi → /tashkilotchi, sotuvchi → /sotuvchi.
// Foydalanuvchi kirish sahifasida «Tashkilotchi»ni tanlagan, lekin hisobi hali tashkilotchi
// bo‘lmasa (rolni faqat ro‘yxatdan o‘tish orqali olish mumkin) — /tashkilotchi-bolish, /klinika emas.
export function authDestination({ next = '', role = 'customer', intent = 'customer' } = {}) {
  if (next) return next
  if (role === 'organizer') return '/tashkilotchi'
  if (role === 'seller') return '/sotuvchi'
  if (intent === 'organizer') return role === 'admin' ? '/tashkilotchi' : '/tashkilotchi-bolish'
  return '/klinika'
}
