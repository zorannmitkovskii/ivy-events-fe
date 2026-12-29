<template>
  <SitePage>
    <section class="page-hero">
      <div class="wrap">
        <h1>{{ $t('packages.heroTitle') }}</h1>
        <p class="lead">{{ $t('packages.heroLead') }}</p>
      </div>
    </section>

    <PackagesSection />

    <section class="section" style="padding-top: 0">
      <div class="wrap"><GiftBand /></div>
    </section>
  </SitePage>
</template>

<script setup>
import SitePage from '@/layouts/SitePage.vue'
import PackagesSection from '@/components/landingPage/PackagesSection.vue'
import GiftBand from '@/components/gift/GiftBand.vue'
</script>
