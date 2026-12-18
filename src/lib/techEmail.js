// Telefon va Telegram orqali kirganda server ichki email ochadi (p998…@phone.stomahub.uz,
// tg123…@telegram.stomahub.uz). Bu manzillar foydalanuvchiga ko‘rsatilmaydi va formalarga tushmaydi.
export const isTechnicalEmail = (email) => /@(phone|telegram)\.stomahub\.uz$/i.test(String(email || '').trim())

export const publicEmail = (email) => (isTechnicalEmail(email) ? '' : String(email || '').trim())
