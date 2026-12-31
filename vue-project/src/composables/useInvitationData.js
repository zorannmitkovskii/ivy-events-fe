import { ref, computed } from "vue";
import { useRoute } from "vue-router";
import { invitationPageService } from "@/services/invitationPage.service";
import { onboardingStore } from "@/store/onboarding.store";

export function useInvitationData() {
  const route = useRoute();
  const lang = computed(() => route.params.lang || "mk");
  // ?new=1 is an event still being made (INV-104): never show the dashboard's
  // current event in its place. The event kept in this browser stands in for a
  // missing ?eventId only in the editor (?edit=true): a design opened from the
  // catalogue ("Open example") shows the design's own demo, not the person's
  // last event under its name.
  const eventId = route.query.eventId
    || (route.query.edit === "true" && route.query.new !== "1" ? onboardingStore.eventId : "");

  const loading = ref(!!eventId);
  const error = ref(null);
  const data = ref(null);

  function localized(i18nObj, fallback) {
    if (!i18nObj) return fallback || "";
    return i18nObj[lang.value] || i18nObj.en || fallback || "";
  }

  // The guest reads the invitation in the page's language, so its date and
  // time do too: "4 октомври 2026", 18:00 — not "October 4, 2026", 6:00 PM.
  const DATE_LOCALES = { mk: "mk-MK", sq: "sq-AL", en: "en-US" };
  const dateLocale = computed(() => DATE_LOCALES[lang.value] || DATE_LOCALES.en);

  function formatDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString(dateLocale.value, {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  }

  // The wedding day itself, with the weekday, as the hero and the envelope
  // show it: "вторник, 22 јуни 2027", "e martë, 22 qershor 2027" (TD-07 §11.1).
  function formatDateFull(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString(dateLocale.value, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  }

  function formatTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString(dateLocale.value, {
      hour: "numeric",
      minute: "2-digit",
      hour12: lang.value === "en",
    });
  }

  /** @param {(data: object) => Promise<boolean>} [leaves] true: this page is being replaced, show nothing */
  async function fetchData(leaves) {
    if (!eventId) {
      loading.value = false;
      return null;
    }
    loading.value = true;
    try {
      const { approval, space } = route.query;
      const result = approval
        ? await invitationPageService.getVersion(eventId, approval, space)
        : await invitationPageService.getByEventId(eventId);
      if (await leaves?.(result)) return null;
      data.value = result;
      return result;
    } catch (e) {
      console.error("Failed to fetch invitation data:", e);
      error.value = e;
      return null;
    } finally {
      loading.value = false;
    }
  }

  return {
    eventId,
    lang,
    loading,
    error,
    data,
    localized,
    formatDate,
    formatDateFull,
    formatTime,
    fetchData,
  };
}
