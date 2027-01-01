import { useRoute } from 'vue-router'
import { isAuthenticated } from '@/services/auth.service'
import { setChosenPackage } from '@/store/onboarding.store'
import { trackStep } from '@/composables/useSiteAnalytics'
import { packageQuery } from '@/utils/packageLink'

/**
 * A price button starts the work; it does not take the money: nobody can pay for
 * an invitation that does not exist yet. It remembers which package was chosen,
 * for which occasion, and sends the visitor to the step they are on: signing up,
 * or the in-app packages screen when they are signed in. The address names the
 * package too, so a copied link or a new tab opens with the same one (NEW-01).
 */
export function useChosenStart() {
  const route = useRoute()
  const startTo = ({ packageType }, category) => ({
    name: isAuthenticated() ? 'dashboard.packages' : 'signup', params: { lang: route?.params?.lang || 'mk' }, query: packageQuery(packageType, category),
  })
  function choosePackage({ packageType }, category) {
    setChosenPackage(packageType, category)
    trackStep('package_chosen', { occasion: category, packageType })
    // Nothing to sign in to: that step is behind them (WEB-01).
    if (isAuthenticated()) trackStep('signed_in', { occasion: category, packageType })
  }
  return { startTo, choosePackage }
}
