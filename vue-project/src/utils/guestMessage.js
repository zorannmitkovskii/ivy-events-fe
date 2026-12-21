/**
 * Links that open the couple's own chat app with a message already written.
 *
 * Nothing is sent from here: Viber and WhatsApp open, and the couple picks the
 * person and presses send. That is why no phone number is needed.
 */

/** Viber drops everything past this from a forwarded text. */
export const VIBER_LIMIT = 200

const LANGUAGE_IN_PATH = /^\/(mk|sq|en)(?=\/|$)/

/** The invitation address with the guest's code, in the guest's language. */
export function personalInvitationUrl(invitationUrl, code, lang) {
  if (!invitationUrl || !code) return ''
  let url
  try {
    url = new URL(invitationUrl, window.location.origin)
  } catch {
    return ''
  }
  if (lang) {
    url.pathname = LANGUAGE_IN_PATH.test(url.pathname)
      ? url.pathname.replace(LANGUAGE_IN_PATH, `/${lang}`)
      : `/${lang}${url.pathname === '/' ? '' : url.pathname}`
  }
  url.searchParams.set('g', code)
  return url.toString()
}

export function entryPassUrl(code, lang) {
  return code ? `${window.location.origin}/${lang || 'mk'}/pass?c=${encodeURIComponent(code)}` : ''
}

/**
 * The number as WhatsApp wants it: digits with the country code.
 *
 * Empty when the country is not certain. WhatsApp then asks whom to send to,
 * which is better than opening a stranger's chat.
 */
export function internationalPhone(phone) {
  const raw = String(phone || '').trim()
  const digits = raw.replace(/\D/g, '')
  if (raw.startsWith('+')) return digits
  if (digits.startsWith('00')) return digits.slice(2)
  if (/^07\d{7}$/.test(digits)) return `389${digits.slice(1)}`
  return ''
}

export function messageWithLink(message, url) {
  return [String(message || '').trim(), url].filter(Boolean).join('\n')
}

export function whatsappHref(message, url, phone) {
  return `https://wa.me/${internationalPhone(phone)}?text=${encodeURIComponent(messageWithLink(message, url))}`
}

/** The words are shortened when they do not fit; the link never is. */
export function viberHref(message, url) {
  let text = messageWithLink(message, url)
  if (text.length > VIBER_LIMIT) {
    const room = VIBER_LIMIT - url.length - 2
    text = room > 0 ? `${String(message).trim().slice(0, room)}…\n${url}` : url
  }
  return `viber://forward?text=${encodeURIComponent(text)}`
}

export function mailHref(email, subject, message, url) {
  const query = `subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(messageWithLink(message, url))}`
  return `mailto:${encodeURIComponent(email)}?${query}`
}
