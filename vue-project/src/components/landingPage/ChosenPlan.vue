<template>
  <aside v-if="pkg" class="chosen-plan" data-testid="chosen-plan">
    <p><b>{{ $t(category === 'GALLERY' ? 'packages.chosen.galleryLine' : 'packages.chosen.line', { occasion, plan: packageName(pkg, locale), price: priceText(pkg, locale) }) }}</b></p>
    <p>
      {{ $t('packages.chosen.notNow') }}
      <router-link :to="{ name: 'packages', params: { lang }, query: { category: categorySlug(category) }, hash: '#plans' }">{{ $t('packages.chosen.change') }}</router-link>
    </p>
  </aside>
  <aside v-else-if="gone" class="chosen-plan" role="status" data-testid="chosen-plan-gone">
    <p><b>{{ $t('packages.chosen.gone') }}</b></p>
    <p><router-link class="first" :to="{ name: 'packages', params: { lang }, query: asked?.category ? { category: categorySlug(asked.category) } : {}, hash: '#plans' }">{{ $t('packages.chosen.pick') }}</router-link></p>
  </aside>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { chosenPackageCategory, onboardingStore, setChosenPackage } from '@/store/onboarding.store'
import { loadPackages, packageName, packagesOf, priceText } from '@/composables/usePackagePrices'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'
import { categorySlug } from '@/utils/designSeo'
import { packageInAddress } from '@/utils/packageLink'

/** The package picked on the price list, kept in sight until it is time to pay. */
const route = useRoute()
const { t, locale } = useI18n()
const lang = computed(() => route.params.lang || 'mk')

const category = computed(chosenPackageCategory)
/** The address names a package that was never there, or is no longer sold (NEW-01). */
const asked = computed(() => packageInAddress(route.query))
const unsold = ref(false)
const gone = computed(() => !!asked.value && (!asked.value.category || unsold.value))
watch(category, async (value) => {
  if (!value) return
  const type = onboardingStore.selectedPackageType
  const list = await loadPackages(value).catch(() => null)
  if (!list || type !== asked.value?.packageType || list.some((each) => each.packageType === type)) return
  unsold.value = true
  setChosenPackage('', '')
}, { immediate: true })

const pkg = computed(() => packagesOf(category.value).find((each) => each.packageType === onboardingStore.selectedPackageType))
const occasion = computed(() => (categoryLabelKey(category.value) ? t(categoryLabelKey(category.value)) : ''))
</script>

<style scoped>
.chosen-plan {margin-bottom:20px;padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:var(--mist-2);color:var(--ink);font-size:16px;line-height:1.45;text-align:left}
.chosen-plan p {margin:0}
.chosen-plan p + p {margin-top:4px;color:var(--ink-2)}
.chosen-plan b {font-weight:600}
.chosen-plan a:not(.first) {margin-left:6px}
.chosen-plan a {font-weight:600;color:var(--ivy);text-decoration:underline;text-underline-offset:3px}
</style>
