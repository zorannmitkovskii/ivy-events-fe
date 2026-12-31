/**
 * Dates in Macedonian and Albanian even where the browser has no data for them.
 *
 * <p>Chrome ships no Intl data for `mk` or `sq`: `toLocaleDateString('mk')`
 * quietly answers in English ("September 18, 2027"), on the invitation the
 * guests read, in the sidebar and on the overview. Node and Firefox carry the
 * data, which is why tests never saw it.
 *
 * <p>`formatLocalDate` uses Intl whenever the runtime has the language, and
 * otherwise writes the date itself from the month and weekday names below.
 * `installLocaleDateFallback` routes the Date methods through it for those two
 * languages only, so every `toLocaleDateString(locale.value, …)` in the app is
 * covered without touching each call.
 */

const NAMES = {
  mk: {
    months: ['јануари', 'февруари', 'март', 'април', 'мај', 'јуни', 'јули', 'август', 'септември', 'октомври', 'ноември', 'декември'],
    monthsShort: ['јан.', 'фев.', 'мар.', 'апр.', 'мај', 'јун.', 'јул.', 'авг.', 'сеп.', 'окт.', 'ное.', 'дек.'],
    weekdays: ['недела', 'понеделник', 'вторник', 'среда', 'четврток', 'петок', 'сабота'],
    weekdaysShort: ['нед.', 'пон.', 'вто.', 'сре.', 'чет.', 'пет.', 'саб.'],
  },
  sq: {
    months: ['janar', 'shkurt', 'mars', 'prill', 'maj', 'qershor', 'korrik', 'gusht', 'shtator', 'tetor', 'nëntor', 'dhjetor'],
    monthsShort: ['jan', 'shk', 'mar', 'pri', 'maj', 'qer', 'korr', 'gush', 'sht', 'tet', 'nën', 'dhj'],
    weekdays: ['e diel', 'e hënë', 'e martë', 'e mërkurë', 'e enjte', 'e premte', 'e shtunë'],
    weekdaysShort: ['Die', 'Hën', 'Mar', 'Mër', 'Enj', 'Pre', 'Sht'],
  },
}

const supportCache = new Map()

/** The language part of a locale we write ourselves ("mk-MK" → "mk"), or null. */
export function fallbackLanguage(locale) {
  const first = Array.isArray(locale) ? locale[0] : locale
  if (typeof first !== 'string') return null
  const lang = first.toLowerCase().split(/[-_]/)[0]
  return NAMES[lang] ? lang : null
}

function runtimeSupports(lang) {
  if (!supportCache.has(lang)) {
    let ok = false
    try { ok = Intl.DateTimeFormat.supportedLocalesOf([lang]).length > 0 } catch { ok = false }
    supportCache.set(lang, ok)
  }
  return supportCache.get(lang)
}

/** True when this locale needs our own names because the runtime has none. */
export function needsFallback(locale) {
  const lang = fallbackLanguage(locale)
  return !!lang && !runtimeSupports(lang)
}

const pad = (n) => String(n).padStart(2, '0')

function partsOf(date, timeZone) {
  if (timeZone === 'UTC') {
    return {
      y: date.getUTCFullYear(), m: date.getUTCMonth(), d: date.getUTCDate(), wd: date.getUTCDay(),
      h: date.getUTCHours(), min: date.getUTCMinutes(), s: date.getUTCSeconds(),
    }
  }
  return {
    y: date.getFullYear(), m: date.getMonth(), d: date.getDate(), wd: date.getDay(),
    h: date.getHours(), min: date.getMinutes(), s: date.getSeconds(),
  }
}

/** dateStyle / timeStyle → the plain fields they stand for. */
function expand(options) {
  const o = { ...options }
  if (o.dateStyle) {
    const style = o.dateStyle
    delete o.dateStyle
    if (style === 'full') Object.assign(o, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    else if (style === 'long') Object.assign(o, { day: 'numeric', month: 'long', year: 'numeric' })
    else if (style === 'medium') Object.assign(o, { day: 'numeric', month: 'short', year: 'numeric' })
    else Object.assign(o, { day: '2-digit', month: '2-digit', year: 'numeric' })
  }
  if (o.timeStyle) {
    const style = o.timeStyle
    delete o.timeStyle
    Object.assign(o, { hour: '2-digit', minute: '2-digit' })
    if (style !== 'short') o.second = '2-digit'
  }
  return o
}

function writeDate(p, o, names) {
  const hasWord = o.month === 'long' || o.month === 'short'
  let text = ''
  if (hasWord) {
    const month = o.month === 'long' ? names.months[p.m] : names.monthsShort[p.m]
    const bits = []
    if (o.day) bits.push(o.day === '2-digit' ? pad(p.d) : String(p.d))
    bits.push(month)
    if (o.year) bits.push(String(p.y))
    text = bits.join(' ')
  } else if (o.day || o.month || o.year) {
    const bits = []
    if (o.day) bits.push(pad(p.d))
    if (o.month) bits.push(pad(p.m + 1))
    if (o.year) bits.push(String(p.y))
    text = bits.join('.')
  }
  if (o.weekday) {
    const wd = o.weekday === 'long' ? names.weekdays[p.wd] : names.weekdaysShort[p.wd]
    text = text ? `${wd}, ${text}` : wd
  }
  return text
}

function writeTime(p, o) {
  let text = `${o.hour === 'numeric' ? p.h : pad(p.h)}:${pad(p.min)}`
  if (o.second) text += `:${pad(p.s)}`
  return text
}

/**
 * Writes a date for an `mk` / `sq` locale the way Intl would, from our own names.
 * `kind` is the Date method's default when no field is asked for.
 */
export function writeLocalDate(date, lang, options = {}, kind = 'date') {
  const names = NAMES[lang]
  const o = expand(options || {})
  const wantsDate = !!(o.weekday || o.day || o.month || o.year)
  const wantsTime = !!(o.hour || o.minute || o.second)
  if (!wantsDate && !wantsTime) {
    if (kind === 'date' || kind === 'both') Object.assign(o, { day: '2-digit', month: '2-digit', year: 'numeric' })
    if (kind === 'time' || kind === 'both') Object.assign(o, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  }
  const p = partsOf(date, o.timeZone)
  const datePart = writeDate(p, o, names)
  const timePart = (o.hour || o.minute) ? writeTime(p, o) : ''
  return [datePart, timePart].filter(Boolean).join(' ')
}

/**
 * The date in `locale`: Intl when the runtime has the language, our own names
 * for mk / sq when it does not. Returns '' for a missing or invalid date.
 */
export function formatLocalDate(value, locale, options) {
  if (value === null || value === undefined || value === '') return ''
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const lang = fallbackLanguage(locale)
  if (lang && !runtimeSupports(lang)) return writeLocalDate(date, lang, options, 'date')
  try {
    return new Intl.DateTimeFormat(locale, options).format(date)
  } catch {
    return date.toISOString().slice(0, 10)
  }
}

let installed = false

/**
 * Lets the Date methods answer in mk / sq on a runtime without that data.
 * Any other locale, and any runtime that has the data, goes to the original.
 */
export function installLocaleDateFallback() {
  if (installed) return
  installed = true
  const proto = Date.prototype
  const original = {
    date: proto.toLocaleDateString,
    time: proto.toLocaleTimeString,
    both: proto.toLocaleString,
  }
  const wrap = (kind) => function (locale, options) {
    const lang = fallbackLanguage(locale)
    if (lang && !runtimeSupports(lang) && !Number.isNaN(this.getTime())) {
      return writeLocalDate(this, lang, options, kind)
    }
    return original[kind].call(this, locale, options)
  }
  proto.toLocaleDateString = wrap('date')
  proto.toLocaleTimeString = wrap('time')
  proto.toLocaleString = wrap('both')
}

/** For tests: pretend the runtime has (or lacks) a language. */
export function __setRuntimeSupport(lang, supported) {
  if (supported === undefined) supportCache.delete(lang)
  else supportCache.set(lang, supported)
}

/**
 * The day an event is on, as a Date at its midnight here. "2027-06-12" is a day
 * and not a moment: read as one it is UTC midnight, still the 11th in America.
 */
export function eventDay(value) {
  const [, y, m, d] = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? '')) ?? []
  return y ? new Date(Number(y), Number(m) - 1, Number(d)) : new Date(value ?? NaN)
}
