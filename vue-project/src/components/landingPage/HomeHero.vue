<template>
  <section class="hero home-hero" id="top">
    <div class="wrap">
      <div class="hero-copy">
        <h1>{{ $t('home.hero.title') }}</h1>
        <p class="lead">{{ $t('home.hero.lead') }}</p>

        <div class="occasions" role="group" :aria-label="$t('home.hero.occasion')">
          <button
            v-for="item in HOME_EXAMPLES"
            :key="item.category"
            type="button"
            :aria-pressed="item === current"
            :data-track="`home-occasion-${item.category.toLowerCase()}`"
            @click="current = item"
          >{{ $t(`home.examples.${item.category}.occasion`) }}</button>
        </div>

        <div class="hero-cta">
          <router-link class="btn btn-primary" :to="categoryTo" data-testid="hero-choose">{{ $t('home.hero.choose') }}</router-link>
          <router-link class="btn btn-ghost" :to="exampleTo" data-testid="hero-example">{{ $t('home.hero.openExample') }}</router-link>
        </div>

        <!-- The line keeps its place while the price is read. -->
        <p class="price-line" data-testid="hero-price" aria-live="polite">
          {{ price ? $t('home.hero.price', { invitation, price }) : $t('home.hero.priceUnknown') }}
        </p>
      </div>

      <router-link class="example" :to="exampleTo" tabindex="-1" aria-hidden="true">
        <img :key="current.design" :src="`/thumbnails/${current.design}.webp`" alt="" width="560" height="840" fetchpriority="high" />
      </router-link>
    </div>
  </section>
</template>

<script setup>
import { computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { HOME_EXAMPLES } from '@/config/homeExamples'
import { cheapestPackage, loadPackages, priceText } from '@/composables/usePackagePrices'
import { categorySlug } from '@/utils/designSeo'

const route = useRoute()
const { t, locale } = useI18n()
const lang = computed(() => route.params.lang || 'mk')

const current = defineModel({ type: Object, default: () => HOME_EXAMPLES[0] })

const categoryTo = computed(() => ({
  name: 'designsCategory', params: { lang: lang.value, category: categorySlug(current.value.category) },
}))
const exampleTo = computed(() => `/${lang.value}/invitations/${current.value.design}`)

watch(current, (item) => loadPackages(item.category).catch(() => {}), { immediate: true })
const invitation = computed(() => t(`home.examples.${current.value.category}.invitation`))
const price = computed(() => priceText(cheapestPackage(current.value.category), locale.value))
</script>

<style scoped>
.ivy-site .home-hero {padding:clamp(28px,4vw,56px) 0 clamp(40px,5vw,72px)}
.hero-copy h1 {font-size:clamp(36px,4.6vw,62px)}
.occasions {display:flex;flex-wrap:wrap;gap:8px;margin-top:26px}
.occasions button {min-height:44px;padding:0 16px;border:1px solid var(--line);border-radius:999px;background:var(--card);font-size:16px;font-weight:500;color:var(--ink-2)}
.occasions button:hover {border-color:var(--ivy);color:var(--ink)}
.occasions button[aria-pressed='true'] {background:var(--mist);border-color:var(--ivy);color:var(--ink);font-weight:600}
.occasions button[aria-pressed='true']::before {content:'✓';margin-right:7px}
.ivy-site .home-hero .hero-cta {margin-top:24px}
.price-line {margin-top:18px;font-size:16px;color:var(--ink-2)}
.example {justify-self:center;display:block}
.example img {width:min(380px,100%);height:auto;aspect-ratio:2/3;object-fit:cover;border-radius:20px;box-shadow:var(--shadow)}

@media (max-width:760px) {
  .ivy-site .home-hero .wrap {gap:26px}
  .ivy-site .home-hero .hero-copy .lead {margin-top:14px;font-size:17px}
  .occasions {margin-top:20px}
  .occasions button {padding-inline:14px}
  .ivy-site .home-hero .hero-cta .btn {flex:1 1 150px}
  .example img {width:187px;height:280px}
}
</style>
