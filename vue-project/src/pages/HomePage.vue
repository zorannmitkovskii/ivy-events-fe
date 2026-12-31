<template>
  <!--
    The landing page: what it is, an example for each occasion, the guest's and
    the organiser's side to try, three steps, prices, three questions.

    It renders its own shell rather than using `SitePage` because the nested
    `router-view` for the invitation preview belongs inside the `.ivy-site`
    scope (`assets/styles/ivy/site.css`).
  -->
  <div class="ivy-site">
    <a class="skip" href="#main">{{ $t('a11y.skipToContent') }}</a>
    <Header />
    <main id="main" class="home">
      <HomeHero v-model="example" />
      <HomeExamples />
      <GuestDemo :occasion="example.category" />
      <HowItWorks />
      <div class="section"><div class="wrap"><SaveTheDateBand /></div></div>
      <HomePrices />
      <HomepageFaq />
      <FinalCtaSection />
    </main>
    <Footer />
    <router-view />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SaveTheDateBand from '@/components/save-the-date/SaveTheDateBand.vue'
import Header from '@/components/header/Header.vue'
import Footer from '@/components/layout/Footer.vue'
import HomeHero from '@/components/landingPage/HomeHero.vue'
import HomeExamples from '@/components/landingPage/HomeExamples.vue'
import GuestDemo from '@/components/landingPage/GuestDemo.vue'
import HowItWorks from '@/components/landingPage/HowItWorks.vue'
import HomePrices from '@/components/landingPage/HomePrices.vue'
import HomepageFaq from '@/components/landingPage/HomepageFaq.vue'
import FinalCtaSection from '@/components/landingPage/FinalCtaSection.vue'
import { HOME_EXAMPLES } from '@/config/homeExamples'

import { categoryOfSlug, categorySlug } from '@/utils/designSeo'

const route = useRoute()
const router = useRouter()

/**
 * The occasion chosen at the top; the example to try below is for the same one.
 * It is in the address (?occasion=prom), so Back from its designs finds it.
 */
const example = computed({
  get: () => HOME_EXAMPLES.find((item) => item.category === categoryOfSlug(route.query.occasion)) ?? HOME_EXAMPLES[0],
  set: (item) => router.replace({
    params: route.params, query: { ...route.query, occasion: categorySlug(item.category) }, state: { keepPlace: true },
  }),
})
</script>

<style scoped>
.home :deep(.section) {padding-block:clamp(24px,4vw,56px)}
.home :deep(.examples) {padding-top:0}
.home :deep(.final) {padding-block:clamp(48px,5vw,72px)}
.home :deep(.section-head) {margin-bottom:clamp(24px,3vw,36px)}
</style>
