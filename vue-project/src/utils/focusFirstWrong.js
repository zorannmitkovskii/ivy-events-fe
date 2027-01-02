import { nextTick } from 'vue'

/** Puts the keyboard on the first field that says it is wrong, once it says so. */
export async function focusFirstWrong(form) {
  await nextTick()
  form?.querySelector('[aria-invalid="true"]')?.focus()
}
