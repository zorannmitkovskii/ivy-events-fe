/**
 * What somebody already said on the sign-up form, kept for this tab: coming
 * back from Google, from "Change email" or from another page must not turn a
 * business into a personal account or empty the fields.
 *
 * Never the e-mail or the password.
 */
const KEY = 'ivy_signup_form'

export function rememberSignupForm(form) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(form))
  } catch {
    /* storage full or blocked: the form is typed again */
  }
}

export function rememberedSignupForm() {
  try {
    const form = JSON.parse(sessionStorage.getItem(KEY) || 'null')
    return form && typeof form === 'object' ? form : {}
  } catch {
    return {}
  }
}

export function forgetSignupForm() {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    /* nothing stored, then */
  }
}
