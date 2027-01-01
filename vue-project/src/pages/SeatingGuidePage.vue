<template>
  <SitePage>
    <article>
      <section class="page-hero">
        <div class="wrap">
          <Breadcrumb :current="$t('seatingGuide.title')" />
          <h1>{{ $t('seatingGuide.title') }}</h1>
          <p class="lead">{{ $t('seatingGuide.lead') }}</p>
          <p class="byline">{{ $t('seatingGuide.byline') }}</p>
          <p v-if="known" class="needs" data-testid="guide-needs">
            <b data-testid="guide-answer">{{ $t('seatingGuide.answer', values) }}</b>
            {{ $t('seatingGuide.needs', values) }}
          </p>
          <p class="row"><router-link class="btn btn-primary" :to="`/${lang}${tm('seatingGuide.links')[0].path}`" data-testid="guide-try">{{ tm('seatingGuide.links')[0].text }}</router-link></p>
        </div>
      </section>

      <section class="section guide" aria-labelledby="guide-example">
        <div class="wrap">
          <h2 id="guide-example">{{ $t('seatingGuide.example.title') }}</h2>
          <p><b class="tag">{{ $t('seatingGuide.example.tag') }}</b> {{ $t('seatingGuide.example.text') }}</p>
          <p class="row"><SeatingCsvButton class="btn btn-ghost" /></p>
          <table>
            <thead><tr><th v-for="head in tm('seatingGuide.example.head')" :key="head" scope="col">{{ head }}</th></tr></thead>
            <tbody><tr v-for="row in tm('seatingGuide.example.rows')" :key="row[0]"><td v-for="(cell, i) in row" :key="i">{{ cell }}</td></tr></tbody>
          </table>

          <ol class="guide-steps">
            <li v-for="step in tm('seatingGuide.steps')" :key="step.title" data-testid="guide-step">
              <h2>{{ step.title }}</h2>
              <p>{{ step.text }}</p>
            </li>
          </ol>

          <!-- The panel's own screen with these six guests; e2e/guide-example.spec.js plays it and takes the pictures (R30-17). -->
          <h2 id="guide-result">{{ $t('seatingGuide.result.title') }}</h2>
          <p>{{ $t('seatingGuide.result.text') }}</p>
          <table data-testid="guide-result">
            <thead><tr><th v-for="head in ['place', 'before', 'after']" :key="head" scope="col">{{ $t(`seatingGuide.result.${head}`) }}</th></tr></thead>
            <tbody><tr v-for="row in result" :key="row.place"><td>{{ row.place }}</td><td>{{ row.before }}</td><td>{{ row.after }}</td></tr></tbody>
          </table>
          <div class="pictures">
            <figure v-for="moment in ['before', 'after']" :key="moment">
              <img :src="`/guides/${lang}/seating-${moment}.webp`" :alt="$t(`seatingGuide.result.${moment}Alt`)" v-bind="EXAMPLE_IMAGE" loading="lazy" />
              <figcaption><b>{{ $t('seatingGuide.example.tag') }}.</b> {{ $t(`seatingGuide.result.${moment}Alt`) }}</figcaption>
            </figure>
          </div>

          <h2>{{ $t('seatingGuide.codes.title') }}</h2>
          <p>{{ $t('seatingGuide.codes.text') }}</p>

          <nav class="row" :aria-label="$t('seatingGuide.next')">
            <router-link v-for="link in tm('seatingGuide.links')" :key="link.path" class="btn btn-ghost" :to="`/${lang}${link.path}`">{{ link.text }}</router-link>
          </nav>
        </div>
      </section>
    </article>
  </SitePage>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import SitePage from '@/layouts/SitePage.vue'
import SeatingCsvButton from '@/components/landingPage/SeatingCsvButton.vue'
import Breadcrumb from '@/components/ui/Breadcrumb.vue'
import { loadPackages, packagesOf } from '@/composables/usePackagePrices'
import { exampleResult } from '@/utils/seatingExample'
import { EXAMPLE_IMAGE } from '@/config/guides'
import { generalValues } from '@/utils/packagePrice'

/** One test event from an empty Excel table to the door, with the panel's own button names. */
const { t, tm, locale } = useI18n()
const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')

const values = computed(() => generalValues(packagesOf, locale.value))
const known = computed(() => values.value.weddingPlanPrice && values.value.planPrice && values.value.companyPlanPrice)
const result = computed(() => {
  const rows = exampleResult(tm('seatingGuide.example.rows'), t('seating.unseated'))
  const sum = (key) => rows.reduce((all, row) => all + row[key], 0)
  return [...rows, { place: t('seatingGuide.result.all'), before: sum('before'), after: sum('after') }]
})
onMounted(() => ['WEDDING', 'BIRTHDAY', 'CORPORATE'].forEach((category) => loadPackages(category).catch(() => {})))
</script>

<style scoped>
.byline {margin-top:14px;font-size:15px;color:var(--ink-2)}
.needs {max-width:68ch;margin-top:20px;padding:16px 18px;border-left:4px solid var(--ivy);background:var(--mist);font-size:17px}
.needs b {display:block;margin-bottom:6px;font-size:18px}
.guide {padding-top:0}
.guide p {max-width:68ch;margin-top:12px}
.guide h2 {font-size:26px}
table {width:100%;max-width:640px;margin:20px 0 40px;border-collapse:collapse;font-size:16px}
th, td {padding:10px 12px 10px 0;border-bottom:1px solid var(--line);text-align:left;overflow-wrap:anywhere}
td:nth-child(2) {white-space:nowrap}
.guide-steps {margin:0 0 40px;padding:0;list-style:none;counter-reset:step}
.guide-steps li {position:relative;margin-bottom:32px;padding-left:56px;counter-increment:step}
.guide-steps li::before {content:counter(step);position:absolute;left:0;top:0;width:36px;height:36px;border-radius:50%;background:var(--ivy);color:var(--paper);font-weight:600;line-height:36px;text-align:center}
.row {gap:12px;margin-top:28px}
.tag {display:inline-block;margin-right:6px;padding:2px 10px;border-radius:999px;background:var(--mist);font-size:15px;font-weight:600;color:var(--ivy)}
#guide-example, #guide-result {scroll-margin-top:88px}
.pictures {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;margin:0 0 40px}
.pictures figure {margin:0}
.pictures img {width:100%;height:auto;border:1px solid var(--line);border-radius:14px}
figcaption {margin-top:10px;font-size:15px;color:var(--ink-2)}
@media (max-width:760px) {.pictures {grid-template-columns:minmax(0,1fr)}}
</style>
