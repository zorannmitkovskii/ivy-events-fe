import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { hasPendingDraft, pendingDraftDesign } from "@/composables/useDraftSync";
import { useDesignName } from "@/composables/useDesignName";

/**
 * For sign-up and sign-in: whether an invitation made as a guest is waiting,
 * and the one line above the title that names its design ("" without one).
 */
export function useDraftHeading() {
  const { t } = useI18n();
  const nameOfDesign = useDesignName();
  const draftWaiting = hasPendingDraft();
  const designLine = computed(() => {
    const name = draftWaiting ? nameOfDesign(pendingDraftDesign()) : null;
    return name ? t("auth.draftNotice.design", { name }) : "";
  });
  return { draftWaiting, designLine };
}
