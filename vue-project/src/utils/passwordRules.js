/** What a password must have, in the order the rules are listed on screen. */
const RULES = [
  ['length', (value) => value.length >= 8],
  ['uppercase', (value) => /[A-Z]/.test(value)],
  ['lowercase', (value) => /[a-z]/.test(value)],
  ['digit', (value) => /[0-9]/.test(value)],
  ['special', (value) => /[!@#$%^&*(),.?":{}|<>]/.test(value)],
]

export const PASSWORD_RULES = RULES.map(([key]) => key)

/** The rules this password breaks; empty when it is good. */
export function passwordProblems(password) {
  const value = password || ''
  return RULES.filter(([, holds]) => !holds(value)).map(([key]) => key)
}
