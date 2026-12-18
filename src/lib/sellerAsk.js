import { telegramChatUrl } from '../ustaContact.js'

/** Mahsulot bo‘yicha sotuvchiga savol matni (Telegram’ga oldindan yoziladi). */
export function productQuestionText({ name, url, question = '' }) {
  return [question || `Assalomu alaykum! StomaHub’dagi "${name}" mahsulotingiz haqida savolim bor.`, url].filter(Boolean).join('\n')
}

/** Sotuvchining ochiq aloqasi bo‘yicha haqiqiy havola: Telegram (matn bilan) yoki tel:. Aloqa yo‘q bo‘lsa null. */
export function sellerAskHref(contact, text) {
  if (contact?.telegram) return telegramChatUrl(contact.telegram, text)
  if (contact?.phone) return `tel:${contact.phone}`
  return null
}
