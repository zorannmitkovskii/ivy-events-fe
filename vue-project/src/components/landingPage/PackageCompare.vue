<template>
  <section v-if="packages.length > 1 && rows.length" class="section compare-section" id="compare" aria-labelledby="compare-title">
    <details class="wrap fold" :open="open" data-testid="compare-fold" @toggle="onToggle">
      <summary><h2 id="compare-title">{{ title }}</h2></summary>

      <!-- With every feature in the table, a list of the shared ones would say them twice. -->
      <template v-if="shared.length && !all">
        <p class="shared-title">{{ $t('packages.compare.shared') }}</p>
        <ul class="shared">
          <li v-for="row in shared" :key="row.key">{{ row.label }}{{ typeof row.cells[0] === 'string' ? `: ${row.cells[0]}` : '' }}</li>
        </ul>
      </template>

      <template v-if="different.length">
        <h3>{{ $t('packages.compare.whatExtra') }}</h3>
        <button type="button" class="btn btn-ghost btn-sm" :aria-pressed="all" data-testid="compare-all" @click="showAllFeatures(!all)">
          {{ $t(all ? 'packages.compare.onlyDifferences' : 'packages.compare.showAll') }}
        </button>

        <!-- Three packages beside the names do not fit a phone: two of them do, and which two is chosen here. -->
        <div v-if="pairs.length" class="pairs" role="group" :aria-label="$t('packages.compare.pickTwo')">
          <p>{{ $t('packages.compare.pickTwo') }}</p>
          <button v-for="(two, i) in pairs" :key="i" type="button" :aria-pressed="pairAt === i" :data-testid="`compare-pair-${i}`" @click="showPair(pairSlug(two))">{{ two.map((pkg) => packageName(pkg, locale)).join(' – ') }}</button>
        </div>

        <table class="compare" :class="`of-${columns.length}`">
          <thead>
            <tr>
              <th scope="col">{{ $t('packages.compare.feature') }}</th>
              <th v-for="pkg in columns" :key="pkg.id" scope="col">{{ packageName(pkg, locale) }}</th>
            </tr>
          </thead>
          <tbody v-for="section in sections" :key="section.key">
            <tr v-if="section.title" class="section-row">
              <th :colspan="columns.length + 1" scope="rowgroup">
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
    </details>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFold } from '@/composables/useFold'
import { useLinkedSection } from '@/composables/useLinkedSection'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { pairSlug, usePackageCategory } from '@/composables/usePackageCategory'
import { packageName, packagesOf } from '@/composables/usePackagePrices'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'
import { comparisonRows, isShared, isTableFinder, sectionsOf } from '@/utils/packageFeatures'
import { galleryLimits } from '@/utils/packagePrice'

const { t, locale } = useI18n()
const { category, allFeatures: all, showAllFeatures, pair, showPair } = usePackageCategory()
const packages = computed(() => packagesOf(category.value))
const { open, onToggle } = useFold('compare')

const PAIRS = [[0, 1], [1, 2], [0, 2]]
const phone = useMediaQuery('(max-width: 767px)')
const pairs = computed(() => (phone.value && packages.value.length > 2 ? PAIRS.map((two) => two.map((at) => packages.value[at])) : []))
/** The two named in the address; the first two when it names none these packages have. */
const pairAt = computed(() => Math.max(0, pairs.value.findIndex((two) => pairSlug(two) === pair.value)))
const columns = computed(() => pairs.value[pairAt.value] ?? packages.value)

const title = computed(() => (category.value === 'GALLERY'
  ? t('packages.compare.titleGallery')
  : t('packages.compare.titleFor', { occasion: t(categoryLabelKey(category.value)).toLocaleLowerCase(locale.value) })))

const rows = computed(() => {
  if (category.value === 'GALLERY') {
    const limits = columns.value.map(galleryLimits)
    if (limits.includes(null)) return []
    const cells = (key) => limits.map((limit) => t(`packages.gallery.rows.${limit[key]}`))
    const both = () => limits.map(() => true)
    return [
      ['storage', cells('storage')], ['media', both()], ['qr', both()], ['noApp', both()],
      ['uploadAfter', cells('upload')], ['accessFromPayment', cells('access')], ['zip', both()],
    ].map(([key, values]) => ({ key, label: t(`packages.gallery.compareRows.${key}`), cells: values }))
  }
  // Read from all of them, so the same feature keeps its name whichever two are shown.
  const at = columns.value.map((pkg) => packages.value.indexOf(pkg))
  return comparisonRows(packages.value, locale.value).map((row) => ({ ...row, cells: at.map((i) => row.cells[i]) }))
})
useLinkedSection('compare', () => packages.value.length > 1 && rows.value.length > 0)

const shared = computed(() => rows.value.filter(isShared))
const different = computed(() => rows.value.filter((row) => new Set(row.cells).size > 1))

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
.compare-section {scroll-margin-top:88px}
/* It opens while the page is on its way to it: the browser would add the growth to the journey. */
.ivy-site .compare-section {padding-block:0;overflow-anchor:none}
.fold p {padding:0}
.fold[open] {padding-bottom:36px}
.shared-title {margin-top:24px;font-size:17px;font-weight:600}
.shared {display:flex;flex-wrap:wrap;gap:8px 24px;margin:12px 0 0;padding:0;list-style:none;font-size:16px;color:var(--ink-2)}
.shared li::before {content:'✓';margin-right:8px;color:var(--ivy);font-weight:600}
h3 {margin:36px 0 14px}
.compare {margin-top:18px;border:1px solid var(--line);border-radius:var(--radius);border-collapse:separate;border-spacing:0;background:var(--card);font-size:16px}
/* The names of the packages stay under the header while the rows go by. */
.compare thead th {position:sticky;top:72px;z-index:2;background:var(--card);border-bottom:1px solid var(--line)}
.compare thead th:first-child {border-top-left-radius:var(--radius)}
.compare thead th:last-child {border-top-right-radius:var(--radius)}
.pairs {display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}
.pairs p {flex-basis:100%;margin:0;font-size:16px;font-weight:600}
.pairs button {min-height:44px;padding:0 14px;border:1px solid var(--line);border-radius:999px;background:var(--card);font:inherit;font-size:15px;color:var(--ink-2)}
.pairs button[aria-pressed='true'] {border-color:var(--ivy);background:var(--mist);color:var(--ink);font-weight:600}
.pairs button:focus-visible {outline:3px solid var(--moss);outline-offset:2px}
.compare tbody th {font-weight:400;text-align:left}
.compare tbody tr:last-child > * {border-bottom:0}
.compare td {font-weight:600;color:var(--ivy)}
.compare td.no {color:var(--ink-3)}
.compare b {font-weight:600;color:var(--ink)}
.row-note {display:block;margin-top:2px;font-size:14px;color:var(--ink-2)}
.compare .section-row th {padding:0;background:var(--mist-2)}
.section-row button {display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:52px;padding:0 12px;border:0;background:none;font:inherit;font-weight:600;color:var(--ink);text-align:left;cursor:pointer}
.section-row button:focus-visible {outline:3px solid var(--moss);outline-offset:-3px}
.section-row small {font-weight:400;color:var(--ink-2)}
.section-row svg {width:20px;height:20px;flex:none;transition:transform .2s}
.section-row [aria-expanded='true'] svg {transform:rotate(180deg)}
.sr-only {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}

@media (max-width:767px) {
  /* The header is 64px here, with its line 65. */
  .compare thead th {top:65px}
  .compare {table-layout:fixed;width:100%;font-size:15px}
  .compare th,
  .compare td {padding:12px 8px;overflow-wrap:break-word}
  .compare thead th:not(:first-child) {width:28%;font-size:14px}
  .compare thead th:first-child {padding-right:2px;font-size:13px}
  .section-row button {padding:0 8px}
}
</style>
