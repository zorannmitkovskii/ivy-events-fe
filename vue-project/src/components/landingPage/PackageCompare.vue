<template>
  <section v-if="packages.length > 1 && rows.length" class="section compare-section" id="compare" aria-labelledby="compare-title">
    <div class="wrap">
      <h2 id="compare-title">{{ title }}</h2>

      <template v-if="shared.length">
        <p class="shared-title">{{ $t('packages.compare.shared') }}</p>
        <ul class="shared">
          <li v-for="row in shared" :key="row.key">{{ row.label }}{{ typeof row.cells[0] === 'string' ? `: ${row.cells[0]}` : '' }}</li>
        </ul>
      </template>

      <template v-if="different.length">
        <h3>{{ $t('packages.compare.whatExtra') }}</h3>
        <button type="button" class="btn btn-ghost btn-sm" :aria-pressed="all" data-testid="compare-all" @click="all = !all">
          {{ $t(all ? 'packages.compare.onlyDifferences' : 'packages.compare.showAll') }}
        </button>

        <!-- A table on a wide screen; on a phone the same rows, one feature
             after another, with nothing to slide sideways. -->
        <table class="compare">
          <thead>
            <tr>
              <th scope="col">{{ $t('packages.compare.feature') }}</th>
              <th v-for="pkg in packages" :key="pkg.id" scope="col">{{ packageName(pkg, locale) }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in all ? rows : different" :key="row.key">
              <th scope="row">{{ row.label }}</th>
              <td v-for="(cell, i) in row.cells" :key="i" :class="{ no: !cell }">
                <span class="plan-name" aria-hidden="true">{{ packageName(packages[i], locale) }}</span>
                <b v-if="typeof cell === 'string'">{{ cell }}</b>
                <template v-else>
                  <span aria-hidden="true">{{ cell ? '✓' : '—' }}</span>
                  <span class="sr-only">{{ $t(cell ? 'packages.compare.included' : 'packages.compare.notIncluded') }}</span>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </template>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { usePackageCategory } from '@/composables/usePackageCategory'
import { packageName, packagesOf } from '@/composables/usePackagePrices'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'
import { comparisonRows, isShared } from '@/utils/packageFeatures'

const { t, locale } = useI18n()
const { category } = usePackageCategory()
const packages = computed(() => packagesOf(category.value))
const all = ref(false)

const title = computed(() => (category.value === 'GALLERY'
  ? t('packages.compare.titleGallery')
  : t('packages.compare.titleFor', { occasion: t(categoryLabelKey(category.value)).toLocaleLowerCase(locale.value) })))

/*
  A wedding's packages say "everything from the previous one", so their texts
  cannot be laid side by side; what they have is written out here.
*/
const WEDDING_ROWS = [
  ['invitation', true, true, true],
  ['guestList', true, true, true],
  ['premiumDesigns', false, true, true],
  ['seating', false, true, true],
  ['printed', false, true, true],
  ['notifications', false, true, true],
  ['advancedTasks', false, false, true],
  ['prioritySupport', false, false, true],
]
/* The galleries' limits as the server keeps them (PackageType). */
const GALLERY_ROWS = [
  ['storage', 'gb3', 'gb3'],
  ['upload', 'days30', 'days30'],
  ['access', 'months12', 'months24'],
]
const rows = computed(() => {
  if (category.value === 'WEDDING') {
    return WEDDING_ROWS.map(([key, ...cells]) => ({ key, label: t(`packages.compare.${key}`), cells: cells.slice(0, packages.value.length) }))
  }
  if (category.value === 'GALLERY') {
    return GALLERY_ROWS.map(([key, ...cells]) => ({
      key, label: t(`packages.gallery.rows.${key}`), cells: cells.map((cell) => t(`packages.gallery.rows.${cell}`)),
    }))
  }
  return comparisonRows(packages.value, locale.value)
})
const shared = computed(() => rows.value.filter(isShared))
const different = computed(() => rows.value.filter((row) => !isShared(row)))
</script>

<style scoped>
.compare-section {scroll-margin-top:72px}
.ivy-site .compare-section {padding-top:0}
.shared-title {margin-top:24px;font-size:17px;font-weight:600}
.shared {display:flex;flex-wrap:wrap;gap:8px 24px;margin:12px 0 0;padding:0;list-style:none;font-size:16px;color:var(--ink-2)}
.shared li::before {content:'✓';margin-right:8px;color:var(--ivy);font-weight:600}
h3 {margin:36px 0 14px}
.compare {margin-top:18px;border:1px solid var(--line);border-radius:var(--radius);border-collapse:separate;border-spacing:0;overflow:hidden;background:var(--card);font-size:16px}
.compare tbody th {font-weight:400;text-align:left}
.compare tbody tr:last-child > * {border-bottom:0}
.compare td {font-weight:600;color:var(--ivy)}
.compare td.no {color:var(--ink-3)}
.compare b {font-weight:600;color:var(--ink)}
.plan-name {display:none}
.sr-only {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}

@media (max-width:767px) {
  .compare,
  .compare tbody {display:block}
  .compare thead {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  .compare tbody tr {display:block;padding:14px 16px;border-bottom:1px solid var(--line)}
  .compare tbody tr:last-child {border-bottom:0}
  .compare tbody th {display:block;padding:0 0 6px;border:0;font-weight:600}
  .compare td {display:flex;justify-content:space-between;padding:5px 0;border:0;text-align:left}
  .plan-name {display:inline;font-weight:400;color:var(--ink-2)}
}
</style>
