import { computed } from "vue";
import { useRoute } from "vue-router";
import { isAuthenticated } from "@/services/auth.service";

/**
 * Where "Make an invitation" leads on the public site.
 *
 * A visitor goes straight into making one: nothing there needs an account
 * until the invitation is saved (INV-104). Somebody signed in keeps the
 * address they always had, which sends them to their own workspace — the
 * creation flow would otherwise open on their previous event's details.
 */
export function useCreateInvitationLink() {
  const route = useRoute();
  return computed(() => ({
    name: isAuthenticated() ? "signup" : "EventCategoryPage",
    params: { lang: route.params?.lang || "mk" },
  }));
}
