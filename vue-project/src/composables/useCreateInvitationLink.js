import { computed } from "vue";
import { useRoute } from "vue-router";
import { isAuthenticated } from "@/services/auth.service";
import { categoryOfSlug, categorySlug, hasCategoryPage } from "@/utils/designSeo";

/** The occasion the address already names (a list of designs, a price tab), or "". */
function occasionOf(route) {
  const slug = route.name === "designsCategory" ? route.params?.category : route.name === "packages" ? route.query?.category : "";
  const category = categoryOfSlug(slug);
  return hasCategoryPage(category) ? category : "";
}

/**
 * Where "Make an invitation" leads on the public site.
 *
 * A visitor goes straight into making one: nothing there needs an account
 * until the invitation is saved (INV-104). Where the occasion is already
 * picked it is not asked again: the next thing is a design, so it leads to
 * that occasion's designs, narrowed as they were (IVY-R30-04). Somebody signed
 * in keeps the address they always had, which sends them to their own
 * workspace — the creation flow would otherwise open on their previous event's
 * details.
 */
export function useCreateInvitationLink() {
  const route = useRoute();
  return computed(() => {
    const lang = route.params?.lang || "mk";
    if (isAuthenticated()) return { name: "signup", params: { lang } };
    const occasion = occasionOf(route);
    if (!occasion) return { name: "EventCategoryPage", params: { lang } };
    return {
      name: "designsCategory",
      params: { lang, category: categorySlug(occasion) },
      query: route.name === "designsCategory" ? route.query : {},
      hash: "#designs",
    };
  });
}

/** The address may already end in the section's name, and then the router stays where it is. */
export function scrollToLinked(to) {
  if (to?.hash) document.getElementById(to.hash.slice(1))?.scrollIntoView?.({ behavior: "smooth" });
}
