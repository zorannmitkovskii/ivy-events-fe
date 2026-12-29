<template>
  <!-- What an invitation and a gallery cost together, so nobody has to add it up. -->
  <section v-if="category === 'WEDDING' && combinations" class="section combinations" aria-labelledby="combinations-title" data-testid="combinations">
    <div class="wrap">
      <h2 id="combinations-title">{{ $t('packages.combinations.title') }}</h2>
      <table>
        <thead>
          <tr><th scope="col">{{ $t('packages.combinations.what') }}</th><th scope="col">{{ $t('packages.combinations.total') }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="row in combinations.rows" :key="`${row.plan.id}-${row.gallery.id}`">
            <th scope="row">{{ combinationName(row, $t, locale) }}</th>
            <td>{{ money(row.total) }}</td>
          </tr>
        </tbody>
      </table>
      <p v-if="combinations.upsell" class="upsell" data-testid="combinations-upsell">{{ $t('packages.combinations.upsell', upsellValues(combinations, locale)) }}</p>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { usePackageCategory } from '@/composables/usePackageCategory'
import { loadPackages, packagesOf } from '@/composables/usePackagePrices'
import { DEFAULT_CURRENCY, formatMoney } from '@/utils/agencyFormat'
import { combinationName, upsellValues, weddingCombinations } from '@/utils/packagePrice'

const { locale } = useI18n()
const { category } = usePackageCategory()
const combinations = computed(() => weddingCombinations(packagesOf('WEDDING'), packagesOf('GALLERY')))
const money = (amount) => formatMoney(amount, DEFAULT_CURRENCY, locale.value)

// The cards above say when the prices could not be read; without them there is nothing to add up.
onMounted(() => ['WEDDING', 'GALLERY'].forEach((each) => loadPackages(each).catch(() => {})))
</script>

<style scoped>
.ivy-site .combinations {padding-top:0}
table {width:min(100%,720px);margin-top:20px;border:1px solid var(--line);border-radius:var(--radius);border-collapse:separate;border-spacing:0;overflow:hidden;background:var(--card);font-size:16px;text-align:left}
th, td {padding:12px 16px;border-bottom:1px solid var(--line)}
thead th {background:var(--mist-2);font-size:15px}
tbody th {font-weight:400}
tbody td {font-weight:600;white-space:nowrap}
th:last-child, td {text-align:right}
tbody th:last-child {text-align:left}
tbody tr:last-child > * {border-bottom:0}
.upsell {margin-top:16px;max-width:64ch;font-size:17px}
</style>
