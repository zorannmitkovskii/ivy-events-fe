<template>
  <SitePage>
    <article>
      <section class="page-hero">
        <div class="wrap">
          <Breadcrumb :current="$t('seatingGuide.title')" />
          <h1>{{ $t('seatingGuide.title') }}</h1>
          <p class="lead">{{ $t('seatingGuide.lead') }}</p>
          <p class="byline">{{ $t('seatingGuide.byline') }}</p>
          <p v-if="known" class="needs" data-testid="guide-needs">{{ $t('seatingGuide.needs', values) }}</p>
        </div>
      </section>

      <section class="section guide" aria-labelledby="guide-example">
        <div class="wrap">
          <h2 id="guide-example">{{ $t('seatingGuide.example.title') }}</h2>
          <p>{{ $t('seatingGuide.example.text') }}</p>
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
import { generalValues } from '@/utils/packagePrice'

/** One test event from an empty Excel table to the door, with the panel's own button names. */
const { tm, locale } = useI18n()
const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')

const values = computed(() => generalValues(packagesOf, locale.value))
const known = computed(() => values.value.weddingPlanPrice && values.value.planPrice && values.value.companyPlanPrice)
onMounted(() => ['WEDDING', 'BIRTHDAY', 'CORPORATE'].forEach((category) => loadPackages(category).catch(() => {})))
</script>

<style scoped>
.byline {margin-top:14px;font-size:15px;color:var(--ink-2)}
.needs {max-width:68ch;margin-top:20px;padding:16px 18px;border-left:4px solid var(--ivy);background:var(--mist);font-size:17px}
.guide {padding-top:0}
.guide p {max-width:68ch;margin-top:12px}
.guide h2 {font-size:26px}
table {width:100%;max-width:640px;margin:20px 0 40px;border-collapse:collapse;font-size:16px}
th, td {padding:10px 12px 10px 0;border-bottom:1px solid var(--line);text-align:left;overflow-wrap:anywhere}
td:nth-child(2) {white-space:nowrap}
.guide-steps {margin:0 0 40px;padding:0;list-style:none;counter-reset:step}
.guide-steps li {position:relative;margin-bottom:32px;padding-left:56px;counter-increment:step}
.guide-steps li::before {content:counter(step);position:absolute;left:0;top:0;width:36px;height:36px;border-radius:50%;background:var(--ivy);color:var(--paper);font-weight:600;line-height:36px;text-align:center}
.row {margin-top:28px}
</style>
