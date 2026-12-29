<template>
  <SitePage>
    <section class="page-hero compact">
      <div class="wrap">
        <h1>{{ $t('packages.heroTitle') }}</h1>
        <p class="lead">
          {{ $t('packages.heroLead') }}
          <a class="jump" href="#compare" @click.prevent="toSection('compare')">{{ $t('packages.compare.jump') }}</a>
        </p>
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
            <details v-for="item in priceFaqs" :key="item.id">
              <summary>{{ item.question }}</summary>
              <p>{{ item.answer }} <router-link :to="{ name: 'faq', params: { lang }, hash: `#${item.id}` }">{{ $t('seo.faq.title') }}</router-link></p>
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
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import SitePage from '@/layouts/SitePage.vue'
import PackagesSection from '@/components/landingPage/PackagesSection.vue'
import PackageCompare from '@/components/landingPage/PackageCompare.vue'
import PriceOverview from '@/components/landingPage/PriceOverview.vue'
import GiftBand from '@/components/gift/GiftBand.vue'
import { useCreateInvitationLink } from '@/composables/useCreateInvitationLink'
import { usePackageCategory } from '@/composables/usePackageCategory'
import { loadPackages, packagesOf } from '@/composables/usePackagePrices'
import { answeredQuestions, generalValues, PARTY_CATEGORIES } from '@/utils/packagePrice'

const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')
const createTo = useCreateInvitationLink()
const { category } = usePackageCategory()
const isGallery = computed(() => category.value === 'GALLERY')

function toSection(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
}

const faqs = [
  { qKey: 'packages.faq.upgradeQ', aKey: 'packages.faq.upgradeA' },
  { qKey: 'packages.faq.twoEventsQ', aKey: 'packages.faq.twoEventsA' },
  { qKey: 'packages.faq.printedQ', aKey: 'packages.faq.printedA' },
  { qKey: 'packages.faq.invoiceQ', aKey: 'packages.faq.invoiceA' },
]

/** The two sums of the largest package, from the same prices as the cards; each opens on the FAQ page too. */
const PRICE_FAQS = ['gallery-savings', 'package-upgrade']
const { tm, locale } = useI18n()
const priceFaqs = computed(() => {
  const values = generalValues(packagesOf, locale.value)
  return (tm('faqPagePrices') || []).filter(({ id }) => PRICE_FAQS.includes(id))
    .flatMap((item) => answeredQuestions([item], values).map((answered) => ({ ...answered, id: item.id })))
})
onMounted(() => ['GALLERY', ...PARTY_CATEGORIES].forEach((category) => loadPackages(category).catch(() => {})))
</script>

<style scoped>
/* The prices are what this page is for: they start on the first screen. */
.ivy-site .page-hero.compact {padding:clamp(20px,2.4vw,32px) 0 20px}
.ivy-site .page-hero.compact h1 {max-width:none;font-size:clamp(30px,3.4vw,44px)}
.ivy-site .page-hero.compact .lead {margin-top:8px;max-width:none}
.jump {display:inline-block;padding:10px 0;margin-left:8px;font-weight:600;color:var(--ivy);text-decoration:underline}
</style>

<style scoped>
.packages-gift:not(:empty) {
  margin-bottom: clamp(48px, 6vw, 80px);
}
</style>
