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

    <WeddingCombinations />

    <div class="wrap packages-gift"><GiftBand /></div>

    <PackageCompare />

    <PriceOverview />

    <p class="wrap for-agencies">
      {{ $t('forAgencies.pricesLine') }}
      <router-link :to="{ name: 'forAgencies', params: { lang } }" data-testid="to-agencies">{{ $t('forAgencies.pricesLink') }}</router-link>
    </p>

    <section class="section" style="padding-top: 0">
      <div class="wrap">
        <div class="split">
          <div class="section-head" style="margin: 0">
            <h2>{{ $t('packages.faq.title') }}</h2>
          </div>
          <div data-testid="payment-questions">
            <details v-for="(item, idx) in faqs" :key="item.question" :open="idx === 0">
              <summary>{{ item.question }}</summary>
              <p>
                {{ item.answer }}
                <router-link v-if="item.id" :to="{ name: 'faq', params: { lang }, hash: `#${item.id}` }">{{ $t('seo.faq.title') }}</router-link>
              </p>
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
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import SitePage from '@/layouts/SitePage.vue'
import PackagesSection from '@/components/landingPage/PackagesSection.vue'
import WeddingCombinations from '@/components/landingPage/WeddingCombinations.vue'
import PackageCompare from '@/components/landingPage/PackageCompare.vue'
import PriceOverview from '@/components/landingPage/PriceOverview.vue'
import GiftBand from '@/components/gift/GiftBand.vue'
import { useCreateInvitationLink } from '@/composables/useCreateInvitationLink'
import { trackStep } from '@/composables/useSiteAnalytics'
import { usePackageCategory } from '@/composables/usePackageCategory'
import { loadPackages, packagesOf } from '@/composables/usePackagePrices'
import { usePageSchema } from '@/composables/usePageSchema'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'
import { CATEGORY_PAGES, categorySlug } from '@/utils/designSeo.js'
import { offersSchema } from '@/utils/pageSchemas'
import { paymentQuestions, upgradeValues } from '@/utils/packagePrice'

const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')
const createTo = useCreateInvitationLink()
const { category } = usePackageCategory()
const isGallery = computed(() => category.value === 'GALLERY')

function toSection(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
}

const { t, te, tm, locale } = useI18n()

/** The table's offers for search engines, whole: only once every occasion's prices are read. */
const OCCASIONS = [...CATEGORY_PAGES, 'GALLERY']
const read = ref(false)
usePageSchema('offers', (url) => (read.value
  ? offersSchema({
    categories: OCCASIONS, packagesOf, locale: locale.value, url,
    t: (key) => (te(key) ? t(key) : null),
    labelOf: (each) => t(categoryLabelKey(each)),
    urlOf: (each) => `${url}?category=${categorySlug(each)}`,
  })
  : null))

/** What is asked about the prices being looked at: a gallery on its own has questions of its own. */
const faqs = computed(() => (isGallery.value
  ? tm('packages.galleryFaq')
  : paymentQuestions(tm('packages.faq'), category.value, upgradeValues(packagesOf(category.value), packagesOf('GALLERY'), category.value, locale.value))))
watch(category, (occasion) => trackStep('prices_opened', { occasion, packageType: null }), { immediate: true })
onMounted(() => Promise.all(OCCASIONS.map(loadPackages)).then(() => { read.value = true }, () => {}))
</script>

<style scoped>
/* The prices are what this page is for: they start on the first screen. */
.ivy-site .page-hero.compact {padding:clamp(20px,2.4vw,32px) 0 20px}
.ivy-site .page-hero.compact h1 {max-width:none;font-size:clamp(30px,3.4vw,44px)}
.ivy-site .page-hero.compact .lead {margin-top:8px;max-width:none}
.jump {display:inline-block;padding:10px 0;margin-left:8px;font-weight:600;color:var(--ivy);text-decoration:underline}
.for-agencies {margin-top:28px;margin-bottom:clamp(48px,6vw,80px);font-size:17px;color:var(--ink-2)}
.for-agencies a {display:inline-block;padding:10px 4px;font-weight:600;color:var(--ivy);text-decoration:underline}
</style>

<style scoped>
.packages-gift:not(:empty) {
  margin-bottom: clamp(48px, 6vw, 80px);
}
</style>
