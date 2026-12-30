<template>
  <div class="design-about">
    <h2>{{ t(designNameKey(design)) }}</h2>
    <p>{{ t(designAboutKey(design)) }}</p>
    <p v-if="occasion">{{ t('designs.about.occasion', { occasion }) }}</p>
    <p v-if="pkg" data-testid="design-about-price">
      {{ t('designs.designPrice', { price: priceText(pkg, locale), plan: packageName(pkg, locale) }) }}
      <router-link v-if="hasCategoryPage(category)" :to="{ name: 'packages', params: { lang }, query: { category: categorySlug(category) } }">{{ t(`designs.byCategory.${category}.compare`) }}</router-link>
    </p>
    <template v-if="similar.length">
      <h3>{{ t('designs.similar') }}</h3>
      <ul>
        <li v-for="other in similar" :key="other.id"><router-link :to="`/${lang}/invitations/${other.id}`">{{ t(designNameKey(other.id)) }}</router-link></li>
      </ul>
    </template>
  </div>
</template>

<script setup>
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { isPremiumDesign } from '@/animated'
import { cheapestPackage, loadPackages, packageName, priceText } from '@/composables/usePackagePrices'
import { usePageSchema } from '@/composables/usePageSchema'
import { BASE_URL } from '@/composables/useSeo'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'
import { stylesOf } from '@/config/designStyles'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'
import { categorySlug, designAboutKey, designNameKey, designSeoCopy, designSeoText, hasCategoryPage } from '@/utils/designSeo'
import { designOfferSchema } from '@/utils/pageSchemas'
import { similarDesigns } from '@/utils/similarDesigns'

/**
 * What a design is, for whom, what publishing with it costs and two like it.
 * Only on a design's own example: somebody's invitation never shows it.
 */
const props = defineProps({ design: { type: String, required: true } })

const { t, te, locale } = useI18n()
const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')

const categoryOf = (id) => DESIGN_PRESETS[id]?.category || 'WEDDING'
const known = (id) => ({ id, category: categoryOf(id), styles: stylesOf(id) })
const category = computed(() => categoryOf(props.design))
const occasion = computed(() => {
  const key = categoryLabelKey(category.value)
  return key ? t(key) : ''
})
// The cheapest package that has the design: the same one as on its card.
const pkg = computed(() => cheapestPackage(category.value, { premium: isPremiumDesign(props.design) }))
const similar = computed(() => similarDesigns(known(props.design), Object.keys(DESIGN_PRESETS).map(known), 2))

// The same price for search engines, however the page was reached (R30-06).
usePageSchema('offer', (url) => {
  const copy = designSeoCopy(route)
  return copy && designOfferSchema({ pkg: pkg.value, title: designSeoText(copy, 'title', { t, te }), url, baseUrl: BASE_URL, locale: locale.value })
})

watch(category, (value) => { loadPackages(value).catch(() => {}) }, { immediate: true })
</script>

<style scoped>
.design-about {font:400 16px/1.5 system-ui, sans-serif;color:#2f2b26}
h2 {margin:0 0 8px;padding-right:48px;font:600 20px/1.3 system-ui, sans-serif;color:inherit}
h3 {margin:14px 0 4px;font:600 16px/1.3 system-ui, sans-serif;color:inherit}
p {margin:0 0 8px}
ul {display:flex;flex-wrap:wrap;gap:0 20px;margin:0;padding:0;list-style:none}
a {display:inline-block;padding:10px 0;color:inherit;font-weight:600;text-decoration:underline;text-underline-offset:3px}
p a {padding:0}
a:focus-visible {outline:3px solid #c4956a;outline-offset:2px}
</style>
