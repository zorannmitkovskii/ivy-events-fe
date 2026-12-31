<template>
  <!-- Every price without choosing an occasion first. The cards above show one
       occasion at a time; this is the page's whole answer to "how much". -->
  <section v-if="groups.length" id="prices" class="section overview" aria-labelledby="overview-title" data-testid="price-overview">
    <details class="wrap fold" :open="open" data-testid="overview-fold" @toggle="onToggle">
      <summary><h2 id="overview-title">{{ $t('priceOverview.title') }}</h2></summary>
      <p class="lead">{{ $t('priceOverview.lead') }}</p>

      <!-- A table on a wide screen; on a phone each package is a block of its own. -->
      <table>
        <thead>
          <tr>
            <th v-for="column in COLUMNS" :key="column" scope="col">{{ $t(`priceOverview.${column}`) }}</th>
          </tr>
        </thead>
        <tbody v-for="group in groups" :key="group.category">
          <tr v-for="row in group.rows" :key="row.id">
            <th scope="row">{{ group.name }}</th>
            <td :data-head="$t('priceOverview.plan')">{{ row.plan }}</td>
            <td :data-head="$t('priceOverview.price')"><b>{{ row.price }}</b></td>
            <td :data-head="$t('priceOverview.forWhom')">{{ row.forWhom }}</td>
            <td :data-head="$t('priceOverview.photos')">{{ row.photos }}</td>
          </tr>
        </tbody>
      </table>
      <router-link class="more" :to="{ name: 'qrGallery', params: { lang } }">{{ $t('qrGallery.faqLink') }}</router-link>
    </details>
  </section>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useFold } from '@/composables/useFold'
import { cheapestPackage, loadPackages, packageName, packagesOf, priceText } from '@/composables/usePackagePrices'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'
import { CATEGORY_PAGES } from '@/utils/designSeo'
import { forSale, galleryLimits, galleryStatus, whoForKeys } from '@/utils/packagePrice'

const COLUMNS = ['occasion', 'plan', 'price', 'forWhom', 'photos']
const CATEGORIES = [...CATEGORY_PAGES, 'GALLERY']

const { t, te, locale } = useI18n()
const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')
// Closed, the prices are still in the page for who searches it.
const { open, onToggle } = useFold('prices')

function photosOf(pkg) {
  const status = galleryStatus(pkg)
  if (status === 'has') {
    const { storage, access } = galleryLimits(pkg)
    return t('priceOverview.gallery.has', { storage: t(`packages.gallery.rows.${storage}`), access: t('packages.gallery.fromPayment', { access: t(`packages.gallery.rows.${access}`) }) })
  }
  const price = priceText(cheapestPackage('GALLERY'), locale.value)
  return status === 'extra' && !price ? t('priceOverview.gallery.extraNoPrice') : t(`priceOverview.gallery.${status}`, { price })
}
const groups = computed(() => CATEGORIES.map((category) => ({
  category,
  name: category === 'GALLERY' ? t('priceOverview.galleryAlone') : t(categoryLabelKey(category)),
  rows: forSale(packagesOf(category), category).map((pkg) => {
    const key = whoForKeys(pkg).find((each) => te(each))
    return { id: pkg.id, plan: packageName(pkg, locale.value), price: priceText(pkg, locale.value), forWhom: key ? t(key) : '', photos: photosOf(pkg) }
  }),
})).filter((group) => group.rows.length))

// A list that could not be read is left out; the cards above say so and offer a retry.
onMounted(() => { CATEGORIES.forEach((category) => loadPackages(category).catch(() => {})) })
</script>

<style scoped>
.ivy-site .overview {padding-block:0;scroll-margin-top:72px}
.fold p {padding:0}
.fold[open] {padding-bottom:36px}
/* The comparison above it has a line under it already. */
.compare-section + .overview .fold {border-top:0}
.lead {margin-top:10px;color:var(--ink-2)}
table {width:100%;margin-top:24px;border:1px solid var(--line);border-radius:var(--radius);border-collapse:separate;border-spacing:0;overflow:hidden;background:var(--card);font-size:16px;text-align:left}
th, td {padding:12px 16px;vertical-align:top;border-bottom:1px solid var(--line)}
thead th {background:var(--mist-2);font-size:15px}
tbody th {font-weight:600}
td b {white-space:nowrap}
tbody:last-child tr:last-child > * {border-bottom:0}
.more {display:inline-block;margin-top:16px;font-weight:600;color:var(--ivy);text-decoration:underline;text-underline-offset:3px}
@media (max-width:760px) {
  thead {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  table, tbody, tr, tbody th, td {display:block}
  tr {padding:12px 16px;border-bottom:1px solid var(--line)}
  tbody:last-child tr:last-child {border-bottom:0}
  tbody th, td {padding:3px 0;border:0}
  td {display:flex;justify-content:space-between;gap:16px;text-align:right}
  td::before {content:attr(data-head);flex:none;max-width:45%;color:var(--ink-2);text-align:left}
}
</style>
