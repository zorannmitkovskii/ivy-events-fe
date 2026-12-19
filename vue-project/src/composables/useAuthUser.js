import { computed } from "vue";
import { authStore } from "@/store/auth.store";
import { onboardingStore } from "@/store/onboarding.store";

export function useAuthUser() {
  const user = computed(() => authStore.user);
  // The open event lives in the onboarding store: the workspace, the event
  // switcher and the guests/budget pages all read it there. The user record
  // never carries an eventId, so reading only that sent null to the API and
  // left catering, announcements, contributions, approvals, post-event and
  // check-in refused ("eventId не е валиден идентификатор: null").
  // Null, not "demo": that placeholder was sent to the API as a real event id.
  const eventId = computed(() => onboardingStore.eventId || authStore.user?.eventId || null);
  return { user, eventId };
}
