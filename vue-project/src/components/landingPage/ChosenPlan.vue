<template>
  <aside v-if="pkg" class="chosen-plan" data-testid="chosen-plan">
    <p><b>{{ $t(category === 'GALLERY' ? 'packages.chosen.galleryLine' : 'packages.chosen.line', { occasion, plan: packageName(pkg, locale), price: priceText(pkg, locale) }) }}</b></p>
    <p>
      {{ $t('packages.chosen.notNow') }}
      <router-link :to="{ name: 'packages', params: { lang }, query: { category: categorySlug(category) }, hash: '#plans' }">{{ $t('packages.chosen.change') }}</router-link>
    </p>
  </aside>
</template>

<script setup>
import { computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { onboardingStore, packageIsForAnother } from '@/store/onboarding.store'
import { loadPackages, packageName, packagesOf, priceText } from '@/composables/usePackagePrices'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'
import { categorySlug } from '@/utils/designSeo'

/** The package picked on the price list, kept in sight until it is time to pay. */
const route = useRoute()
const { t, locale } = useI18n()
const lang = computed(() => route.params.lang || 'mk')

// Another occasion has other packages: a wedding's price beside a birthday would
// be wrong. Unless the package was picked last: then it is what they came for.
const category = computed(() => {
  const { selectedPackageType, selectedPackageCategory, selectedCategory } = onboardingStore
  if (!selectedPackageType || (selectedCategory && selectedCategory !== selectedPackageCategory && !packageIsForAnother())) return ''
  return selectedPackageCategory
})
watch(category, (value) => { if (value) loadPackages(value).catch(() => {}) }, { immediate: true })

const pkg = computed(() => packagesOf(category.value).find((each) => each.packageType === onboardingStore.selectedPackageType))
const occasion = computed(() => (categoryLabelKey(category.value) ? t(categoryLabelKey(category.value)) : ''))
</script>

<style scoped>
.chosen-plan {margin-bottom:20px;padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:var(--mist-2);color:var(--ink);font-size:16px;line-height:1.45;text-align:left}
.chosen-plan p {margin:0}
.chosen-plan p + p {margin-top:4px;color:var(--ink-2)}
.chosen-plan b {font-weight:600}
.chosen-plan a {margin-left:6px;font-weight:600;color:var(--ivy);text-decoration:underline;text-underline-offset:3px}
</style>
