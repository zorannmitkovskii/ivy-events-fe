<template>
  <section class="section prices" id="pricing" aria-labelledby="price-title">
    <div class="wrap">
      <div class="section-head">
        <h2 id="price-title">{{ $t('packages.title') }}</h2>
        <p>{{ $t('home.prices.lead') }}</p>
      </div>

      <ul>
        <li v-for="row in rows" :key="row.category">
          <router-link class="card-link" :to="packagesTo(row.category)">
            <span>{{ $t(categoryLabelKey(row.category)) }}</span>
            <b>{{ row.price ? $t(row.category === 'WEDDING' ? 'home.prices.from' : 'home.prices.publish', { price: row.price }) : $t('home.prices.see') }}</b>
          </router-link>
        </li>
      </ul>

      <p class="note">
        {{ $t('home.prices.gallery') }}
        <router-link :to="packagesTo('GALLERY')">{{ $t('packages.gallery.jump') }}</router-link>
      </p>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { HOME_EXAMPLES } from '@/config/homeExamples'
import { cheapestPackage, loadPackages, priceText } from '@/composables/usePackagePrices'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'
import { categorySlug } from '@/utils/designSeo'

const route = useRoute()
const { locale } = useI18n()
const lang = computed(() => route.params.lang || 'mk')

const rows = computed(() => HOME_EXAMPLES.map(({ category }) => ({
  category, price: priceText(cheapestPackage(category), locale.value),
})))
const packagesTo = (category) => ({
  name: 'packages', params: { lang: lang.value }, query: { category: categorySlug(category) }, hash: '#plans',
})

onMounted(() => HOME_EXAMPLES.forEach(({ category }) => loadPackages(category).catch(() => {})))
</script>

<style scoped>
.section-head {margin-bottom:28px}
ul {list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}
a.card-link {display:flex;flex-direction:column;gap:8px;height:100%;padding:18px;border:1px solid var(--line);border-radius:var(--radius);background:var(--card);font-size:16px;color:var(--ink-2)}
a.card-link:hover {border-color:var(--ivy)}
b {margin-top:auto;font-weight:600;font-size:18px;color:var(--ink)}
.note {margin-top:20px;font-size:16px;color:var(--ink-2)}
.note a {font-weight:600;color:var(--ivy);text-decoration:underline;text-underline-offset:3px}

@media (max-width:1020px) {
  ul {grid-template-columns:1fr;gap:0;border:1px solid var(--line);border-radius:var(--radius);overflow:hidden}
  li + li {border-top:1px solid var(--line)}
  a.card-link {flex-direction:row;align-items:center;justify-content:space-between;min-height:56px;padding:12px 16px;border:0;border-radius:0}
  b {margin:0;font-size:17px;text-align:right}
}
</style>
