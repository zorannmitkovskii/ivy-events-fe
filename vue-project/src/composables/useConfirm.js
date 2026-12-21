import { reactive, readonly } from "vue";

/**
 * One "are you sure?" for the whole application, in place of the browser's own
 * box: it speaks the interface language, names what the button does and works
 * with a keyboard. `AppConfirm.vue` in App.vue draws it.
 *
 *   if (!(await confirmDialog(t("agenda.confirmDelete"), { danger: true }))) return;
 */
const state = reactive({ open: false, message: "", confirmLabel: "", danger: false });
let answer = null;

export function confirmDialog(message, { confirmLabel = "", danger = false } = {}) {
  // A second question replaces the first, which counts as "no".
  answer?.(false);
  Object.assign(state, { open: true, message, confirmLabel, danger });
  return new Promise((resolve) => {
    answer = resolve;
  });
}

export function settleConfirm(confirmed) {
  state.open = false;
  answer?.(confirmed);
  answer = null;
}

export const confirmState = readonly(state);
