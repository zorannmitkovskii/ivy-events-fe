<template>
  <SitePage>
    <section class="page-hero">
      <div class="wrap">
        <h1>{{ $t('packages.heroTitle') }}</h1>
        <p class="lead">{{ $t('packages.heroLead') }}</p>
        <div class="row">
          <router-link class="btn btn-ghost" :to="galleryTo">{{ $t('packages.gallery.jump') }}</router-link>
          <a class="btn btn-ghost" href="#compare" @click.prevent="toSection('compare')">{{ $t('packages.compare.jump') }}</a>
        </div>
      </div>
    </section>

    <PackagesSection hide-heading />

    <div class="wrap packages-gift"><GiftBand /></div>

    <PackageCompare />

    <PriceOverview />

    <section class="section" style="padding-top: 0">
      <div class="wrap">
        <div class="split">
          <div class="section-head" style="margin: 0">
            <h2>{{ $t('packages.faq.title') }}</h2>
          </div>
          <div>
            <details v-for="(item, idx) in faqs" :key="item.qKey" :open="idx === 0">
              <summary>{{ $t(item.qKey) }}</summary>
              <p>{{ $t(item.aKey) }}</p>
            </details>
          </div>
        </div>
      </div>
    </section>

    <section class="section final">
      <div class="wrap">
        <div>
          <h2>{{ $t(isGallery ? 'packages.gallery.finalTitle' : 'packages.finalTitle') }}</h2>
          <p>{{ $t(isGallery ? 'packages.gallery.finalBody' : 'packages.finalBody') }}</p>
        </div>
        <button v-if="isGallery" type="button" class="btn btn-primary" data-testid="pick-gallery" @click="toSection('plans')">
          {{ $t('packages.gallery.pick') }}
        </button>
        <router-link v-else class="btn btn-primary" :to="createTo">
          {{ $t('header.actions.createInvitation') }}
        </router-link>
      </div>
    </section>
  </SitePage>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import SitePage from '@/layouts/SitePage.vue'
import PackagesSection from '@/components/landingPage/PackagesSection.vue'
import PackageCompare from '@/components/landingPage/PackageCompare.vue'
import PriceOverview from '@/components/landingPage/PriceOverview.vue'
import GiftBand from '@/components/gift/GiftBand.vue'
import { useCreateInvitationLink } from '@/composables/useCreateInvitationLink'
import { usePackageCategory } from '@/composables/usePackageCategory'

const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')
const createTo = useCreateInvitationLink()
const { category } = usePackageCategory()
const isGallery = computed(() => category.value === 'GALLERY')

const galleryTo = computed(() => ({
  name: 'packages', params: { lang: lang.value }, query: { category: 'gallery' }, hash: '#plans',
}))
function toSection(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
}

const faqs = [
  { qKey: 'packages.faq.upgradeQ', aKey: 'packages.faq.upgradeA' },
  { qKey: 'packages.faq.twoEventsQ', aKey: 'packages.faq.twoEventsA' },
  { qKey: 'packages.faq.printedQ', aKey: 'packages.faq.printedA' },
  { qKey: 'packages.faq.invoiceQ', aKey: 'packages.faq.invoiceA' },
]
</script>

<style scoped>
.packages-gift:not(:empty) {
  margin-bottom: clamp(48px, 6vw, 80px);
}
</style>
