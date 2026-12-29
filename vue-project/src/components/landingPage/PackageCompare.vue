<template>
  <section v-if="packages.length > 1 && rows.length" class="section compare-section" id="compare" aria-labelledby="compare-title">
    <div class="wrap">
      <h2 id="compare-title">{{ title }}</h2>

      <!-- With every feature in the table, a list of the shared ones would say them twice. -->
      <template v-if="shared.length && !all">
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
          <tbody v-for="section in sections" :key="section.key">
            <tr v-if="section.title" class="section-row">
              <th :colspan="packages.length + 1" scope="rowgroup">
                <button type="button" :aria-expanded="isOpen(section.key)" :data-testid="`compare-${section.key}`" @click="toggle(section.key)">
                  <span>{{ section.title }} <small>({{ section.rows.length }})</small></span>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
                </button>
              </th>
            </tr>
            <tr v-for="row in section.rows" v-show="!section.title || isOpen(section.key)" :key="row.key">
              <th scope="row">
                {{ row.label }}
                <small v-if="isTableFinder(row)" class="row-note">{{ $t('packages.compare.tableFinderNote') }}</small>
              </th>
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
      <p v-if="packages.some(galleryLimits)" class="gallery-terms">{{ $t('packages.gallery.termsNote') }}</p>
    </div>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { allFeatures, usePackageCategory } from '@/composables/usePackageCategory'
import { packageName, packagesOf } from '@/composables/usePackagePrices'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'
import { comparisonRows, isShared, isTableFinder, sectionsOf } from '@/utils/packageFeatures'
import { galleryLimits } from '@/utils/packagePrice'

const { t, locale } = useI18n()
const { category } = usePackageCategory()
const packages = computed(() => packagesOf(category.value))
const all = allFeatures
onBeforeUnmount(() => { all.value = false })

const title = computed(() => (category.value === 'GALLERY'
  ? t('packages.compare.titleGallery')
  : t('packages.compare.titleFor', { occasion: t(categoryLabelKey(category.value)).toLocaleLowerCase(locale.value) })))

const rows = computed(() => {
  if (category.value === 'GALLERY') {
    const limits = packages.value.map(galleryLimits)
    if (limits.includes(null)) return []
    const cells = (key) => limits.map((limit) => t(`packages.gallery.rows.${limit[key]}`))
    const both = () => limits.map(() => true)
    return [
      ['storage', cells('storage')], ['media', both()], ['qr', both()], ['noApp', both()],
      ['uploadAfter', cells('upload')], ['accessFromPayment', cells('access')], ['zip', both()],
    ].map(([key, values]) => ({ key, label: t(`packages.gallery.compareRows.${key}`), cells: values }))
  }
  return comparisonRows(packages.value, locale.value)
})
const shared = computed(() => rows.value.filter(isShared))
const different = computed(() => rows.value.filter((row) => !isShared(row)))

/** A wedding has some 45 features, so they come in parts that open one by one; the other lists are short. */
const sections = computed(() => {
  const shown = all.value ? rows.value : different.value
  if (category.value !== 'WEDDING') return [{ key: 'all', rows: shown }]
  return sectionsOf(shown).map((section) => ({ ...section, title: t(`packages.compare.sections.${section.key}`) }))
})
/** Which parts the visitor opened or closed; until then the first one is open. */
const touched = ref({})
const isOpen = (key) => touched.value[key] ?? key === sections.value[0]?.key
function toggle(key) {
  touched.value = { ...touched.value, [key]: !isOpen(key) }
}
</script>

<style scoped>
.gallery-terms {margin-top:16px;font-size:16px;color:var(--ink-2)}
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
.row-note {display:block;margin-top:2px;font-size:14px;color:var(--ink-2)}
.compare .section-row th {padding:0;background:var(--mist-2)}
.section-row button {display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:52px;padding:0 12px;border:0;background:none;font:inherit;font-weight:600;color:var(--ink);text-align:left;cursor:pointer}
.section-row button:focus-visible {outline:3px solid var(--moss);outline-offset:-3px}
.section-row small {font-weight:400;color:var(--ink-2)}
.section-row svg {width:20px;height:20px;flex:none;transition:transform .2s}
.section-row [aria-expanded='true'] svg {transform:rotate(180deg)}
.sr-only {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}

@media (max-width:767px) {
  .compare,
  .compare tbody {display:block}
  .compare thead {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  .compare tbody tr {display:block;padding:14px 16px;border-bottom:1px solid var(--line)}
  .compare tbody tr:last-child {border-bottom:0}
  .compare .section-row {padding:0}
  .section-row button {padding:0 16px}
  .compare tbody th {display:block;padding:0 0 6px;border:0;font-weight:600}
  .compare td {display:flex;justify-content:space-between;padding:5px 0;border:0;text-align:left}
  .plan-name {display:inline;font-weight:400;color:var(--ink-2)}
}
</style>
