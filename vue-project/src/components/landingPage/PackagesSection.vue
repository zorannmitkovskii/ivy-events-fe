<template>
  <section
    class="section packages"
    :aria-labelledby="props.hideHeading ? null : 'price-title'"
    :aria-label="props.hideHeading ? $t('packages.title') : null"
  >
    <div class="wrap">
      <div v-if="!props.hideHeading" class="section-head">
        <h2 id="price-title">{{ $t('packages.title') }}</h2>
        <p>{{ $t('packages.subtitle') }}</p>
      </div>

      <!-- Every event category has its own packages; the gallery is sold on its own. -->
      <div id="plans" ref="tabBar" class="pkg-tabs" role="group" :aria-label="$t('packages.pickOccasion')">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          :aria-pressed="category === tab.key"
          :data-category="tab.key"
          @click="choose(tab.key)"
        >{{ tab.label }}</button>
      </div>

      <p v-if="isGallery" class="gallery-note" data-testid="gallery-note">{{ $t('packages.gallery.alone') }}<small>{{ $t('qrGallery.whoSees') }}</small></p>

      <div v-if="loading" class="packages-loading" role="status"><span class="spinner"></span><span class="sr-only">{{ $t('packages.loading') }}</span></div>

      <div v-else-if="failed" class="packages-note packages-error" role="alert">
        <p>{{ $t('packages.loadError') }}</p>
        <button type="button" class="btn btn-ghost btn-sm" @click="fetchPackages">{{ $t('packages.retry') }}</button>
      </div>

      <p v-else-if="!packages.length" class="packages-note">{{ $t('packages.empty') }}</p>

      <div v-else class="plans" :class="`of-${packages.length}`">
        <article v-for="(pkg, i) in packages" :key="pkg.id" class="plan" :class="{ popular: isPopular(pkg) }" data-testid="plan">
          <h3>
            {{ packageName(pkg, locale) }}
            <span v-if="isPopular(pkg)" class="pop">{{ $t(isParty ? 'packages.recommended' : 'packages.popular') }}</span>
            <span v-if="pkg.packageType === 'INV_PREMIUM' && saving" class="pop save" data-testid="plan-saving">{{ $t('packages.save', { price: formatMoney(saving, pkg.currency, locale) }) }}</span>
          </h3>

          <div class="price">
            <s v-if="pkg.activeDiscount && pkg.discount" class="price-old">{{ number(pkg.price) }}</s>
            {{ number(amountOf(pkg)) }}
            <small>{{ (pkg.currency || 'MKD') === 'MKD' ? $t('packages.denar') : pkg.currency }}</small>
          </div>

          <p v-if="pkg.packageType === 'INV_PREMIUM' && parts" class="together" data-testid="plan-parts">
            <b>{{ $t('packages.together', { plan: packageName(parts.plan, locale), gallery: packageName(parts.gallery, locale) }) }}</b>
            {{ $t('packages.apart', { sum: `${number(amountOf(parts.plan))} + ${number(amountOf(parts.gallery))}`, apart: formatMoney(parts.apart, pkg.currency, locale) }) }}
          </p>

          <p class="desc">{{ whoFor(pkg) }}</p>

          <router-link class="btn" :class="isPopular(pkg) ? 'btn-primary' : 'btn-ghost'" :to="startTo" @click="remember(pkg)">
            {{ $t('packages.choosePlan', { plan: packageName(pkg, locale) }) }}
          </router-link>

          <p class="adds">{{ i === 0 ? $t('packages.youGet') : $t(isGallery ? 'packages.gallery.over' : 'packages.extra', { price: extraOver(i), plan: packageName(packages[i - 1], locale) }) }}</p>
          <ul>
            <PricingFeature v-for="text in cardLines(pkg, packages[i - 1])" :key="text">{{ text }}</PricingFeature>
          </ul>
          <p v-if="pkg.gallery" class="gallery-terms" data-testid="gallery-terms">{{ $t('packages.gallery.termsNote') }}</p>
          <p v-if="isGallery && i > 0 && allFrom(i)" class="all-from" data-testid="gallery-all-from">{{ allFrom(i) }}</p>
          <router-link class="see-all" :to="compareTo(i)" :aria-label="$t('packages.seeAllOf', { plan: packageName(pkg, locale) })" data-testid="see-all" @click="seeAll">{{ $t('packages.seeAll') }}</router-link>
        </article>
      </div>

      <!-- On a wedding's smaller packages the gallery is bought on top. -->
      <p v-if="galleryFrom" class="gallery-extra" data-testid="gallery-extra">
        {{ $t('packages.gallery.addToWedding', { price: galleryFrom }) }}
        <button type="button" @click="choose('GALLERY', '#plans')">{{ $t('packages.gallery.see') }}</button>
      </p>

      <!-- What people ask before they pay, right under the prices. -->
      <ul class="plan-terms" data-testid="plan-terms">
        <li v-for="term in isGallery ? ['once'] : ['once', 'freeToMake', 'noApp', 'upgrade']" :key="term">{{ $t(`packages.terms.${term}`) }}</li>
        <li>{{ $t('packages.notePayment') }}</li>
      </ul>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ALL_FEATURES, pairSlug, usePackageCategory } from '@/composables/usePackageCategory'
import { useChosenInSight } from '@/composables/useChosenInSight'
import { amountOf, cheapestPackage, loadPackages, packageName, packagesOf, priceText } from '@/composables/usePackagePrices'
import { highlightedFeatures } from '@/utils/packageFeatures'
import { formatMoney } from '@/utils/agencyFormat'
import { galleryLimits, partsOf, PARTY_CATEGORIES, whoForKeys } from '@/utils/packagePrice'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'
import { categorySlug } from '@/utils/designSeo'
import PricingFeature from '@/components/cards/PricingFeature.vue'
import { isAuthenticated } from '@/services/auth.service'
import { setChosenPackage } from '@/store/onboarding.store'
import { trackStep } from '@/composables/useSiteAnalytics'

const props = defineProps({
  // The packages page already says this in its own hero; repeating it right
  // underneath read as a layout bug.
  hideHeading: { type: Boolean, default: false },
})

const { t, te, locale } = useI18n()
const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')

const { open, category, choose, load } = usePackageCategory()
const isGallery = computed(() => category.value === 'GALLERY')
const packages = computed(() => packagesOf(category.value))
const galleryFrom = computed(() =>
  (category.value === 'WEDDING' && packages.value.length ? priceText(cheapestPackage('GALLERY'), locale.value) : ''))
const loading = ref(true)
const failed = ref(false)

/** Who a package is for; a company's event in its own words. */
function whoFor({ packageType }) {
  const key = whoForKeys({ packageType, packageCategory: category.value }).find((each) => te(each))
  return key ? t(key) : ''
}

/** The two galleries say the same four things in the same order, so only the numbers differ. */
function cardLines(pkg, below) {
  const limits = isGallery.value && galleryLimits(pkg)
  if (!limits) return highlightedFeatures(pkg, below, category.value, locale.value)
  const row = (key) => t(`packages.gallery.rows.${key}`)
  return [
    t('packages.gallery.card.storage', { storage: row(limits.storage) }), t('packages.gallery.card.access', { access: row(limits.access) }),
    t('packages.gallery.card.qr'), t('packages.gallery.card.zip'),
  ]
}

const isParty = computed(() => PARTY_CATEGORIES.includes(category.value))
/** What the package with a gallery costs less than buying the two apart. */
const parts = computed(() => partsOf(packages.value, packagesOf('GALLERY')))
const saving = computed(() => parts.value?.saving ?? 0)

const POPULAR_TYPES = ['INV_PRO', 'GALLERY_PREMIUM']
const isPopular = (pkg) => POPULAR_TYPES.includes(pkg.packageType)

/*
  A price card starts the work; it does not take the money: nobody can pay for
  an invitation that does not exist yet. The card remembers which plan was
  chosen, for which occasion, and sends the visitor to the step they are on:
  signing up, or the in-app packages screen when they are signed in.
*/
const startTo = computed(() =>
  isAuthenticated()
    ? { name: 'dashboard.packages', params: { lang: lang.value } }
    : { name: 'signup', params: { lang: lang.value } },
)
/** The whole list is in the comparison: further down on the packages page, a page away from elsewhere.
    A phone shows two packages: the card's own, with its neighbour. */
function compareTo(i) {
  const last = packages.value.length - 1
  const two = last > 1 ? { pair: pairSlug(i === last ? packages.value.slice(-2) : packages.value.slice(0, 2)) } : {}
  return {
    name: 'packages', params: { lang: lang.value }, query: { category: categorySlug(category.value), view: ALL_FEATURES, ...two }, hash: '#compare',
  }
}
function seeAll() {
  // The address may already end in #compare, and then the router stays where it is.
  document.getElementById('compare')?.scrollIntoView?.({ behavior: 'smooth' })
}
function remember(pkg) {
  setChosenPackage(pkg.packageType, category.value)
  trackStep('package_chosen', { occasion: category.value, packageType: pkg.packageType })
}

const tabs = computed(() => [
  ...open.value.map((key) => ({
    key,
    label: open.value.length > 1 && categoryLabelKey(key) ? t(categoryLabelKey(key)) : t('packages.tabs.invitation'),
  })),
  { key: 'GALLERY', label: t('packages.tabs.gallery') },
])

const tabBar = ref(null)
useChosenInSight(tabBar, '[aria-pressed="true"]', [tabs, category])

const number = (amount) => new Intl.NumberFormat(locale.value === 'en' ? 'en-US' : 'de-DE', { maximumFractionDigits: 2 }).format(Number(amount) || 0)
const extraOver = (i) =>
  formatMoney(amountOf(packages.value[i]) - amountOf(packages.value[i - 1]), packages.value[i].currency, locale.value)

/** "Everything in Basic, with 5 GB instead of 3 GB and 24 months of access instead of 12". */
function allFrom(i) {
  const [before, now] = [packages.value[i - 1], packages.value[i]].map(galleryLimits)
  if (!before || !now) return ''
  const row = (key) => t(`packages.gallery.rows.${key}`)
  return t('packages.gallery.allFrom', {
    plan: packageName(packages.value[i - 1], locale.value),
    storage: row(now.storage), storageBefore: row(before.storage),
    now: row(now.access), before: row(before.access).match(/\d+/)?.[0] ?? row(before.access),
  })
}

async function fetchPackages() {
  const asked = category.value
  loading.value = !packagesOf(asked).length
  failed.value = false
  try {
    await loadPackages(asked)
  } catch {
    if (asked === category.value) failed.value = true
  } finally {
    if (asked === category.value) loading.value = false
  }
}
watch(category, fetchPackages)
onMounted(() => {
  load()
  loadPackages('GALLERY').catch(() => {})
  fetchPackages()
})
</script>

<style scoped>
/* `.plans`, `.plan` and everything inside a card are the design's, in
   `ivy/site.css`. */
.ivy-site .packages {padding-top:0}

/* The sticky header (72px) and 12px of air. */
.pkg-tabs {scroll-margin-top:84px;display:flex;flex-wrap:wrap;gap:8px;margin-bottom:24px}
.pkg-tabs button {min-height:48px;padding:0 18px;border:1px solid var(--line);border-radius:999px;background:var(--card);font-size:16px;font-weight:500;color:var(--ink-2)}
.pkg-tabs button:hover {border-color:var(--ivy);color:var(--ink)}
.pkg-tabs button[aria-pressed='true'] {border-color:var(--ivy);background:var(--mist);color:var(--ink);font-weight:600}
.pkg-tabs button[aria-pressed='true']::before {content:'✓';margin-right:7px}
.gallery-note {margin-bottom:20px;font-size:17px;font-weight:600}
.gallery-note small {display:block;margin-top:4px;font-size:16px;font-weight:400;color:var(--ink-2)}

.gallery-extra {margin-top:24px;font-size:17px}
.gallery-extra button {min-height:44px;padding:0 4px;border:0;background:none;font:inherit;font-weight:600;color:var(--ivy);text-decoration:underline;cursor:pointer}

.plans.of-2 {grid-template-columns:repeat(2,minmax(0,1fr));column-gap:20px;width:min(100%,920px);margin-inline:auto}
.all-from {margin-bottom:16px;font-size:16px;font-weight:600}
.plan.popular {border-color:var(--ivy)}
.plan h3 {display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin-top:0}
.ivy-site .plan .pop {background:var(--mist);color:var(--ivy);font-family:var(--ui);font-size:13px;letter-spacing:0}
.ivy-site .plan .desc {min-height:0;font-size:16px}
.together {margin:4px 0 8px;font-size:15px;color:var(--ink-2)}
.together b {display:block;color:var(--ink);font-weight:600}
.gallery-terms {margin-bottom:16px;font-size:15px;color:var(--ink-2)}
.adds {margin-top:20px;padding-top:18px;border-top:1px solid var(--line);font-size:16px;font-weight:600}
.ivy-site .plan ul {margin-top:14px;flex:none}
.see-all {display:inline-flex;align-items:center;min-height:44px;margin-top:auto;font-size:16px;font-weight:600;color:var(--ivy);text-decoration:underline;text-underline-offset:3px}
.ivy-site .plan .btn {margin-top:18px}
.ivy-site .plan .save {background:var(--gold-tint,var(--mist))}

.plan-terms {display:flex;flex-wrap:wrap;gap:8px 28px;margin:28px 0 0;padding:0;list-style:none;font-size:16px;color:var(--ink-2)}
.plan-terms li::before {content:'✓';margin-right:8px;color:var(--ivy);font-weight:600}

/* As tall as the screen, so what is under the cards does not jump when they come. */
.packages-loading {display:flex;justify-content:center;min-height:80vh;padding:48px 16px}
.spinner {width:32px;height:32px;border:3px solid var(--line);border-top-color:var(--ivy);border-radius:50%;animation:spin .7s linear infinite}
@keyframes spin {to {transform:rotate(360deg)}}
.packages-note {padding:24px 0;font-size:16px;color:var(--ink-2)}
.packages-note .btn {margin-top:14px}
.packages-error p {color:var(--error)}
.price-old {margin-right:10px;color:var(--ink-3);font-size:24px;text-decoration-thickness:1px}
.sr-only {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}

/* Side by side, the parts of the cards share their rows: the buttons stay level whatever the language. */
@media (min-width:1021px) {
  .ivy-site .plan {display:grid;grid-row:span 10;grid-template-rows:subgrid;row-gap:0}
  .plans {row-gap:0}
  .plan h3 {grid-row:1;align-self:start}
  .plan .price {grid-row:2}
  .plan .together {grid-row:3}
  .plan .desc {grid-row:4}
  .plan .btn {grid-row:5;align-self:start}
  .plan .adds {grid-row:6}
  .plan ul {grid-row:7}
  .plan .gallery-terms {grid-row:8}
  .plan .all-from {grid-row:9}
  .plan .see-all {grid-row:10;justify-self:start}
}
@media (max-width:767px) {
  .plans.of-2 {grid-template-columns:1fr}
}
@media (max-width:760px) {
  .pkg-tabs {flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin-inline:calc(50% - 50vw);padding:3px calc(50vw - 50%)}
  .pkg-tabs::-webkit-scrollbar {display:none}
  .pkg-tabs button {flex:none}
  .ivy-site .plan {padding:24px 20px}
  .plan-terms {flex-direction:column}
}
</style>
