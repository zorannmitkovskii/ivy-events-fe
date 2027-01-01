<template>
  <SitePage>
    <section class="page-hero">
      <div class="wrap hero">
        <div>
          <h1>{{ $t('qrGallery.title') }}</h1>
          <p class="lead">{{ $t('qrGallery.lead') }}</p>
          <p v-if="answer" class="answer" data-testid="gallery-answer">{{ $t('qrGallery.answer', answer) }}</p>
          <div class="row">
            <router-link class="btn btn-primary" :to="pickTo" data-track="qr-gallery-pick">{{ $t('qrGallery.pick') }}</router-link>
            <router-link class="btn btn-ghost" :to="tryTo" data-testid="gallery-demo-open">{{ $t('qrGallery.demo.open') }}</router-link>
          </div>
        </div>

        <!-- The card the couple prints for the tables, with a code that works:
             it opens the example below, as the button does. -->
        <figure class="sample">
          <div class="table-card">
            <strong>{{ $t('qrGallery.cardTitle') }}</strong>
            <img v-if="qr" :src="qr" :alt="$t('qrGallery.qrAlt')" width="180" height="180" data-testid="sample-qr" />
            <span v-else class="qr-space"></span>
            <small>{{ $t('qrGallery.cardLine') }}</small>
          </div>
          <figcaption><b>{{ $t('qrGallery.sample') }}.</b> {{ $t('qrGallery.sampleNote') }}</figcaption>
        </figure>
      </div>
    </section>

    <section class="steps" aria-labelledby="qr-steps">
      <div class="wrap">
        <h2 id="qr-steps" class="steps-title">{{ $t('qrGallery.stepsTitle') }}</h2>
        <div class="steps-grid">
          <div v-for="step in 3" :key="step" class="step">
            <h3>{{ $t(`qrGallery.steps[${step - 1}].title`) }}</h3>
            <p>{{ $t(`qrGallery.steps[${step - 1}].text`) }}</p>
          </div>
        </div>
      </div>
    </section>

    <GalleryGuestDemo :pick-to="pickTo">
      <p class="checked" data-testid="gallery-example"><b>{{ $t('seatingGuide.example.tag') }}.</b> {{ $t('qrGallery.example') }}</p>
      <p class="who-sees" data-testid="who-sees">
        {{ $t('qrGallery.whoSees') }}
        <router-link :to="{ name: 'faq', params: { lang }, hash: '#gallery-access' }">{{ $t('qrGallery.whoSeesLink') }}</router-link>
      </p>
    </GalleryGuestDemo>

    <section class="section" style="padding-top: 0" aria-labelledby="qr-compare">
      <div class="wrap">
        <h2 id="qr-compare">{{ $t('qrGallery.compareTitle') }}</h2>
        <div v-if="packages.length" class="galleries" data-testid="gallery-plans">
          <article v-for="pkg in packages" :key="pkg.id" class="gallery-plan">
            <h3>{{ packageName(pkg, locale) }}</h3>
            <p class="sum">{{ priceText(pkg, locale) }}</p>
            <dl>
              <div><dt>{{ $t('qrGallery.storage') }}</dt><dd>{{ limit(pkg, 'storage') }}</dd></div>
              <div><dt>{{ $t('qrGallery.upload') }}</dt><dd>{{ $t('qrGallery.uploadValue') }}</dd></div>
              <div><dt>{{ $t('qrGallery.access') }}</dt><dd>{{ $t('packages.gallery.fromPayment', { access: limit(pkg, 'access') }) }}</dd></div>
            </dl>
          </article>
        </div>
        <div v-if="ways" class="ways" data-testid="gallery-two-ways">
          <h3>{{ $t('qrGallery.ways.title') }}</h3>
          <p>{{ $t('qrGallery.ways.alone', wayValues) }}</p>
          <p>{{ $t('qrGallery.ways.included', wayValues) }}</p>
        </div>
        <p v-if="difference" class="difference" data-testid="gallery-difference">{{ $t('qrGallery.difference', difference) }}</p>
        <router-link class="btn btn-ghost" :to="`/${lang}/packages`">{{ $t('qrGallery.seePackages') }}</router-link>
      </div>
    </section>

    <GallerySizeEstimate :galleries="packages" :weddings="packagesOf('WEDDING')" />

    <section id="questions" class="section questions" style="padding-top: 0">
      <div class="wrap split">
        <div class="section-head" style="margin: 0"><h2>{{ $t('qrGallery.questionsTitle') }}</h2></div>
        <div>
          <details v-for="(item, i) in questions" :key="item.question" :open="i === 0">
            <summary>{{ item.question }}</summary>
            <p>{{ item.answer }}</p>
          </details>
        </div>
      </div>
    </section>

    <section class="section final">
      <div class="wrap">
        <div>
          <h2>{{ $t('qrGallery.finalTitle') }}</h2>
          <p>{{ $t('qrGallery.finalText') }}</p>
        </div>
        <router-link class="btn btn-primary" :to="pickTo">{{ $t('qrGallery.pick') }}</router-link>
      </div>
    </section>
  </SitePage>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import SitePage from '@/layouts/SitePage.vue'
import GalleryGuestDemo from '@/components/landingPage/GalleryGuestDemo.vue'
import GallerySizeEstimate from '@/components/landingPage/GallerySizeEstimate.vue'
import { loadPackages, packageName, packagesOf, priceText } from '@/composables/usePackagePrices'
import { forSale, galleryAnswer, galleryDifference, galleryLimits, galleryTwoWays, withGalleryQuestion } from '@/utils/packagePrice'

/**
 * The guests' photo gallery on a page of its own, for somebody who searches for
 * it. The packages page keeps its gallery tab: there it is chosen and paid.
 */
const { t, tm, locale } = useI18n()
const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')

const packages = computed(() => forSale(packagesOf('GALLERY'), 'GALLERY'))
const difference = computed(() => galleryDifference(packagesOf('GALLERY'), locale.value))
function limit(pkg, key) {
  const limits = galleryLimits(pkg)
  return limits ? t(`packages.gallery.rows.${limits[key]}`) : ''
}
/** Said by the title, from the same catalogue as the prices below (WEB-03). */
const answer = computed(() => galleryAnswer(packagesOf('GALLERY'), locale.value, (key) => t(`packages.gallery.rows.${key}`)))
/** The same gallery on its own and in a wedding's package (WEB-04). */
const ways = computed(() => galleryTwoWays(packagesOf('WEDDING'), packagesOf('GALLERY')))
const wayValues = computed(() => ({
  gallery: packageName(ways.value.alone, locale.value), galleryPrice: priceText(ways.value.alone, locale.value),
  plan: packageName(ways.value.included, locale.value), planPrice: priceText(ways.value.included, locale.value),
  storage: t(`packages.gallery.rows.${ways.value.storage}`), access: t(`packages.gallery.rows.${ways.value.access}`),
}))
const questions = computed(() => [
  ...(tm('qrGallery.questions') || []),
  withGalleryQuestion(tm('priceOverview.withGallery'), packagesOf('WEDDING'), packagesOf('GALLERY'), locale.value),
].filter(Boolean))
const pickTo = computed(() => ({
  name: 'packages', params: { lang: lang.value }, query: { category: 'gallery' }, hash: '#plans',
}))
const TRY = '#try'
const tryTo = computed(() => ({ name: 'qrGallery', params: { lang: lang.value }, hash: TRY }))

const qr = ref('')
async function drawCode() {
  try {
    const { default: QRCode } = await import('qrcode')
    qr.value = await QRCode.toDataURL(`https://ivyevents.mk/${lang.value}/qr-galerija${TRY}`, { width: 360, margin: 1, color: { dark: '#1e3d30' } })
  } catch {
    qr.value = ''
  }
}
watch(lang, drawCode)
onMounted(() => {
  drawCode()
  loadPackages('GALLERY').catch(() => {})
  loadPackages('WEDDING').catch(() => {})
})
</script>

<style scoped>
.who-sees {margin-top:10px;font-size:16px}
.who-sees a {font-weight:600;color:var(--ivy);text-decoration:underline;text-underline-offset:3px}
.answer {max-width:56ch;margin-top:16px;padding:14px 18px;border-left:4px solid var(--ivy);background:var(--mist);font-size:18px}
.checked {margin-top:14px;font-size:16px}
.ways {margin-top:28px;max-width:68ch}
.ways p {margin-top:8px}
.hero {display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,.7fr);gap:clamp(32px,6vw,88px);align-items:center}
.sample {margin:0;justify-self:center;max-width:290px}
.table-card {display:flex;flex-direction:column;align-items:center;gap:16px;padding:28px 24px;border-radius:14px;background:#fff;color:#1e3d30;text-align:center;box-shadow:0 14px 40px rgba(20,32,25,.16)}
.table-card strong {font-family:var(--display);font-weight:400;font-size:26px;line-height:1.15}
.table-card small {font-size:14px;line-height:1.4}
.qr-space {width:180px;height:180px}
figcaption {margin-top:14px;font-size:14px;color:var(--ink-2);text-align:center}
.steps-title {padding-top:clamp(36px,5vw,56px)}
.galleries {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin-top:28px}
.gallery-plan {padding:26px;border:1px solid var(--line);border-radius:var(--radius);background:var(--card)}
.sum {margin-top:6px;font-family:var(--display);font-size:32px}
dl {margin:18px 0 0}
dl div {display:flex;justify-content:space-between;gap:16px;padding:10px 0;border-top:1px solid var(--line)}
dt {color:var(--ink-2)}
dd {margin:0;font-weight:600;text-align:right}
.difference {margin:20px 0;max-width:60ch;color:var(--ink-2)}
.questions {scroll-margin-top:72px}
@media (max-width:760px) {
  .hero, .galleries {grid-template-columns:minmax(0,1fr)}
}
</style>
