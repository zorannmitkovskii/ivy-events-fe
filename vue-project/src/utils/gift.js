/**
 * Small pieces of the gift pages (TD-21).
 *
 * The buyer's link is remembered under the payment's reference, so the return
 * from the bank opens the gift and not a sign-in form.
 */
const ORDERS_KEY = 'gift:orders'
const KEEP_ORDERS = 5

function orders() {
  try {
    const stored = JSON.parse(localStorage.getItem(ORDERS_KEY) || '[]')
    return Array.isArray(stored) ? stored : []
  } catch {
    return []
  }
}

export function rememberGiftOrder(reference, token, lang = '') {
  if (!reference || !token) return
  try {
    const kept = orders().filter((order) => order.reference !== reference)
    localStorage.setItem(ORDERS_KEY, JSON.stringify([{ reference, token, lang }, ...kept].slice(0, KEEP_ORDERS)))
  } catch {
    // The mail has the link too.
  }
}

/** `{ token, lang }` of a gift payment started in this browser, or null. */
export function giftOrder(reference) {
  const found = orders().find((order) => order.reference === reference)
  return typeof found?.token === 'string' ? { token: found.token, lang: found.lang || '' } : null
}

/** "2027-06-28" → "28.06.2027" */
export function giftDay(iso) {
  const [year, month, day] = String(iso || '').slice(0, 10).split('-')
  return day ? `${day}.${month}.${year}` : ''
}

/** 4999 → "4.999 ден." */
export function giftMoney(amount, currency = 'MKD', lang = 'mk') {
  const number = Number(amount)
  if (amount == null || !Number.isFinite(number)) return ''
  const [whole, cents] = number.toFixed(2).split('.')
  const text = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (cents === '00' ? '' : `,${cents}`)
  if (currency !== 'MKD') return `${text} ${currency}`
  return `${text} ${lang === 'mk' ? 'ден.' : 'MKD'}`
}

/** Today in Skopje as an ISO date: the server counts days there. */
export function todayInSkopje(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Skopje', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

/**
 * The words on the card, in the language the buyer chose for it, which need
 * not be the page's (the page has only its own language loaded). The same as
 * on the PDF: GiftText.java.
 */
export const CARD_WORDS = {
  mk: {
    title: 'Подарок за', from: (name) => `Од ${name}`, code: 'Вашиот код', yours: 'Вашите имиња',
    pack: (name) => `Дигитална покана за свадба, пакет „${name}“`,
    until: (day) => `Кодот важи до ${day} и може да се искористи еднаш.`,
  },
  sq: {
    title: 'Dhuratë për', from: (name) => `Nga ${name}`, code: 'Kodi juaj', yours: 'Emrat tuaj',
    pack: (name) => `Ftesë digjitale për dasmë, paketa „${name}“`,
    until: (day) => `Kodi vlen deri më ${day} dhe mund të përdoret një herë.`,
  },
  en: {
    title: 'A gift for', from: (name) => `From ${name}`, code: 'Your code', yours: 'Your names',
    pack: (name) => `A digital wedding invitation, the “${name}” package`,
    until: (day) => `The code is valid until ${day} and can be used once.`,
  },
}
