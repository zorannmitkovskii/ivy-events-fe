import { onAccountChange } from "@/services/accountState";
import { computed, readonly, ref } from "vue";
import { vendorApplicationService } from "@/services/vendorDirectory.service";

/**
 * Where the vendor's application stands: its status, what it still needs and
 * whether the profile may be changed now. Shared, so the banner and the pages
 * it is about never disagree.
 *
 * <p>Fails open: if it cannot be read, nothing is drawn as locked and the
 * server still refuses what it refuses.
 */
const application = ref(null);

function unwrap(response) {
  return response?.data ?? response ?? null;
}

async function load() {
  try {
    application.value = unwrap(await vendorApplicationService.mine());
  } catch {
    application.value = null;
  }
  return application.value;
}

async function submit() {
  application.value = unwrap(await vendorApplicationService.submit());
}

async function restart() {
  application.value = unwrap(await vendorApplicationService.restart());
}

/** The view another call answered with, e.g. saving the trade's fields. */
function replace(view) {
  application.value = view;
}

function reset() {
  application.value = null;
}

const locked = computed(() => application.value?.editable === false);

export function useVendorApplication() {
  return { application: readonly(application), locked, load, submit, restart, replace, reset };
}

onAccountChange(reset);
