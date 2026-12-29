/**
 * The couple's own questions on the reply form, kept in the invitation's
 * `rsvpConfig.customQuestions` as `{ id, text, options }`. No options means the
 * guest answers in their own words. The limits are the server's (GuestQuestions).
 */
export const MAX_QUESTIONS = 10
export const MAX_OPTIONS = 10
export const MAX_QUESTION_LENGTH = 200
export const MAX_ANSWER_LENGTH = 500

export function newQuestion() {
  return { id: `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, text: '', options: [] }
}

/** One option per line, as typed. */
export function optionsFrom(lines) {
  return [...new Set(String(lines || '').split('\n').map((line) => line.trim()).filter(Boolean))].slice(0, MAX_OPTIONS)
}

/** The questions a guest is asked: one that is still being written is not. */
export function askedQuestions(list) {
  return (Array.isArray(list) ? list : [])
    .map((each) => ({
      id: each?.id,
      text: String(each?.text || '').trim(),
      options: (Array.isArray(each?.options) ? each.options : []).filter(Boolean),
    }))
    .filter((question) => question.id && question.text)
    .slice(0, MAX_QUESTIONS)
}

/** `{ [question id]: answer }` as the list the server takes. */
export function answersOf(questions, given) {
  return questions
    .map(({ id }) => ({ id, answer: String(given[id] || '').trim() }))
    .filter((each) => each.answer)
}
