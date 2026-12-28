<template>
  <SitePage>
    <section class="page-hero">
      <div class="wrap">
        <h1>{{ heading.title }}</h1>
        <p class="lead">{{ heading.lead }}</p>
        <div class="row">
          <router-link class="btn btn-primary" :to="createTo">
            {{ t('header.actions.createInvitation') }}
          </router-link>
        </div>
      </div>
    </section>

    <section class="section" style="padding-top: 0">
      <div class="wrap">
        <div ref="categoryBar" class="filters" role="group" :aria-label="t('designs.filterLabel')">
          <!-- Links, not buttons: each category has its own address
               (/designs/wedding), and a search engine follows only links. -->
          <router-link
            v-for="option in filters"
            :key="option.value"
            :to="option.to"
            :aria-current="category === option.value ? 'page' : null"
          >{{ option.label }}</router-link>
        </div>

        <!-- How it looks, within one occasion. A choice on this page, not an
             address of its own for a search engine: hence buttons. -->
        <div v-if="styleOptions.length > 1" ref="styleBar" class="filters styles" role="group" :aria-label="t('designs.styleLabel')" data-testid="style-filter">
          <button
            v-for="option in styleOptions"
            :key="option.value"
            type="button"
            :aria-pressed="style === option.value"
            :data-style="option.value"
            :data-track="'design-style-' + (option.value || 'all')"
            @click="pickStyle(option.value)"
          >{{ option.label }}</button>
        </div>

        <div v-if="loading" class="empty">{{ t('designs.loading') }}</div>

        <p v-else-if="error" class="empty" role="alert">{{ error }}</p>

        <div v-else-if="shown.length" ref="grid" class="designs" :class="{ 'one-category': category !== ALL }">
          <article v-for="(design, i) in ten" :key="design.id" class="design">
            <div class="paper" :class="toneFor(design, i)">
              <!--
                A real thumbnail when the template has one, and the design's
                tinted card when it does not. The mockup fills every card with
                a fictional couple and date; inventing those against a real
                catalogue would put nine weddings that never happened on a page
                whose whole job is to show what is actually on offer.
              -->
              <!-- A thumbnail whose file is gone falls back to the tinted card
                   instead of a broken image with its alt text showing. -->
              <img
                v-if="thumbOf(design) && !brokenThumbs[thumbOf(design)]"
                :src="thumbOf(design)"
                :alt="nameOf(design)"
                loading="lazy"
                @error="brokenThumbs[thumbOf(design)] = true"
              />
              <template v-else>
                <small>{{ categoryLabel(design.eventCategory) }}</small>
                <strong>{{ nameOf(design) }}</strong>
                <span>{{ t('designs.interactiveInvitation') }}</span>
              </template>

              <PremiumBadge v-if="isPremiumDesign(designSlug(design.path))" class="on-picture" />
              <router-link class="btn btn-light btn-sm" :to="previewTo(design)">
                {{ t('eventCategories.openExample') }}
              </router-link>
            </div>

            <div>
              <div class="info">
                <h3 tabindex="-1">{{ nameOf(design) }}</h3>
                <span class="category">{{ categoryLabel(design.eventCategory) }}</span>
              </div>
              <p v-if="descriptionOf(design)" class="description">{{ descriptionOf(design) }}</p>
              <router-link
                v-if="canTake && presetOf(design)"
                class="btn btn-ghost btn-sm take"
                :to="takeDesignRoute(presetOf(design), lang)"
                data-testid="take-design"
                @click="takeDesign(presetOf(design))"
              >{{ t('editSection.demoEdit.cta') }}</router-link>
            </div>
          </article>
        </div>

        <p v-else class="empty">{{ t('designs.empty') }}</p>

        <div v-if="!loading && shown.length" class="more">
          <p role="status">{{ t('designs.shown', { shown: ten.length, total: shown.length }) }}</p>
          <button v-if="hasOther" type="button" class="btn btn-ghost" data-testid="show-other" data-track="designs-show-other" @click="showOtherTen">
            {{ t('designs.other') }}
          </button>
        </div>
      </div>
    </section>

    <section class="section final">
      <div class="wrap">
        <div>
          <h2>{{ t('designs.customTitle') }}</h2>
          <p>{{ t('designs.customBody') }}</p>
        </div>
        <router-link class="btn btn-gold" :to="{ name: 'contact', params: { lang } }">
          {{ t('designs.customCta') }}
        </router-link>
      </div>
    </section>
  </SitePage>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { publicImageUrl } from '@/utils/publicImage'
import { isPremiumDesign } from '@/animated'
import PremiumBadge from '@/components/ui/PremiumBadge.vue'
import { useTenDesigns } from '@/composables/useTenDesigns'
import { defaultThumbnail, inRankOrder, templateTraits } from '@/utils/templateCatalog'
import { stylesAmong, stylesOf } from '@/config/designStyles'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'
import { designSlug } from '@/utils/creationDraft'
import { mayTakeDesign, takeDesign, takeDesignRoute } from '@/utils/takeDesign'
import SitePage from '@/layouts/SitePage.vue'
import { invitationTemplateService } from '@/services/invitationTemplate.service'
import { getErrorMessage } from '@/services/apiError'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'
import { useCreateInvitationLink } from '@/composables/useCreateInvitationLink'
import { categoryOfSlug, categorySlug, hasCategoryPage } from '@/utils/designSeo'

/*
  The public catalogue — `pokani.html`.

  Distinct from `onboarding/EventInvitationsPage.vue`, which looks similar and
  is not the same screen: that one is step two of creating an event and its job
  is to set `invitationName` on the onboarding store. This one is a marketing
  page that anyone can reach from the header, and it links into the previews.
*/

const ALL = 'ALL'

/** The tint each category gets when a template has no thumbnail of its own. */
const CATEGORY_TONES = {
  WEDDING: 'tone-sage',
  BIRTHDAY: 'tone-rose',
  CORPORATE: 'tone-night',
  GRADUATION: 'tone-lav',
  PROM: 'tone-night',
  BABY_SHOWER: 'tone-sky',
  ANNIVERSARY: 'tone-sand',
  CONFERENCE: 'tone-night',
  DINNER: 'tone-sun',
}

const TONE_CYCLE = ['tone-sage', 'tone-sun', 'tone-rose', 'tone-sky', 'tone-lav', 'tone-sand']

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const lang = computed(() => route.params.lang || 'mk')
const createTo = useCreateInvitationLink()

const designs = ref([])

/* Arriving from a category card on the landing page opens the catalogue on
   that category, which is what the card promised. */
const category = ref(categoryFromRoute())

/* The category is the address: /designs/wedding. The older ?category=WEDDING
   (landing-page cards, links already shared) still opens the same list. */
function categoryFromRoute() {
  if (route.params.category) return categoryOfSlug(route.params.category)
  return route.query.category || ALL
}
watch(() => [route.params.category, route.query.category], () => { category.value = categoryFromRoute() })

/* A category with its own page says so in the heading — "Wedding invitations",
   not "A design for every occasion" over a list of wedding designs. */
const heading = computed(() =>
  hasCategoryPage(category.value)
    ? { title: t(`designs.byCategory.${category.value}.title`), lead: t(`designs.byCategory.${category.value}.lead`) }
    : { title: t('designs.title'), lead: t('designs.lead') })

function categoryTo(value) {
  if (value === ALL) return { name: 'designs', params: { lang: lang.value } }
  return hasCategoryPage(value)
    ? { name: 'designsCategory', params: { lang: lang.value, category: categorySlug(value) } }
    : { name: 'designs', params: { lang: lang.value }, query: { category: value } }
}
const loading = ref(true)
const error = ref('')
// Thumbnail addresses that failed to load. Keyed by address, not template, so
// a template that gets a new picture is tried again.
const brokenThumbs = ref({})

/** Only the categories that actually have a template behind them. */
const filters = computed(() => {
  const present = [...new Set(designs.value.map((d) => d.eventCategory).filter(Boolean))]
  return [
    { value: ALL, label: t('designs.all'), to: categoryTo(ALL) },
    ...present.map((value) => ({ value, label: categoryLabel(value), to: categoryTo(value) })),
  ]
})

/* A category in the URL that no template belongs to would filter the page down
   to nothing with no filter button showing as chosen — so it falls back. */
watch(
  [designs, category],
  () => {
    if (category.value !== ALL && !filters.value.some((f) => f.value === category.value)) {
      category.value = ALL
    }
  },
  { flush: 'post' },
)

const inCategory = computed(() =>
  category.value === ALL
    ? designs.value
    : designs.value.filter((d) => d.eventCategory === category.value),
)

/* The style is in the address (?style=flowers), so a filtered list can be
   shared and the browser's Back returns to it. */
const styleOptions = computed(() => {
  if (category.value === ALL) return []
  return [
    { value: '', label: t('designs.allStyles') },
    ...stylesAmong(inCategory.value.map((d) => designSlug(d.path)))
      .map((value) => ({ value, label: t(`designs.styles.${value}`) })),
  ]
})
const style = computed(() => {
  const wanted = String(route.query.style || '')
  return styleOptions.value.some((option) => option.value === wanted) ? wanted : ''
})
function pickStyle(value) {
  const query = { ...route.query }
  delete query.style
  // The list changes under the filter; the page stays where it is.
  router.replace({ params: route.params, query: value ? { ...query, style: value } : query })
}

const shown = computed(() =>
  style.value
    ? inCategory.value.filter((d) => stylesOf(designSlug(d.path)).includes(style.value))
    : inCategory.value,
)

/* Ten of them, not all 296: with too many nobody chooses. */
const { ten, hasOther, showOther } = useTenDesigns(shown, () => `${category.value}/${style.value}`)

/* On a phone the filters slide sideways: the chosen one must be in sight. */
const categoryBar = ref(null)
const styleBar = ref(null)
function showChosen(bar) {
  const chosen = bar?.querySelector('[aria-current="page"], [aria-pressed="true"]')
  if (chosen) bar.scrollLeft = chosen.offsetLeft - bar.offsetLeft - (bar.clientWidth - chosen.offsetWidth) / 2
}
watch([filters, category, style], () => {
  showChosen(categoryBar.value)
  showChosen(styleBar.value)
}, { flush: 'post' })

const grid = ref(null)
async function showOtherTen() {
  showOther()
  await nextTick()
  // They took the place of the ten above the button: up to the first of them.
  grid.value?.scrollIntoView?.({ block: 'start' })
  grid.value?.querySelector('h3')?.focus({ preventScroll: true })
}

/** In the page's language for a design the code knows, else as the server has it. */
function nameOf(design) {
  const known = templateTraits(design.path)
  return known ? t(known.nameKey) : design.name
}
function descriptionOf(design) {
  const known = templateTraits(design.path)
  return known ? t(known.descriptionKey) : design.description
}

function categoryLabel(value) {
  const key = categoryLabelKey(value)
  return key ? t(key) : value
}

/**
 * The card's picture: the one an admin uploaded, else the design's own cover
 * (`public/thumbnails`), as on the onboarding catalogue.
 */
function thumbOf(design) {
  return publicImageUrl(design.thumbnailImage) || defaultThumbnail(design.path)
}

function toneFor(design, index) {
  return CATEGORY_TONES[design.eventCategory] || TONE_CYCLE[index % TONE_CYCLE.length]
}

/**
 * The template's own preview.
 *
 * `path` is stored as the whole route tail — `invitations/olive-grove` — not
 * as a bare slug, which is how the onboarding screen already resolves it. So
 * it is joined onto the language prefix rather than fed to a named route.
 */
function previewTo(design) {
  return `/${lang.value}/${design.path}`
}

/** From the card straight into the editor with the design, no example first. */
const canTake = mayTakeDesign()
function presetOf(design) {
  const id = designSlug(design.path)
  return Object.hasOwn(DESIGN_PRESETS, id) ? id : ''
}

onMounted(async () => {
  try {
    const response = await invitationTemplateService.listAllActive()
    designs.value = inRankOrder(response?.data ?? response ?? [])
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
/* The filters are links now (each category has an address); they keep the
   look `ivy/site.css` gives the buttons. */
.filters a {border:1px solid var(--line);background:var(--card);border-radius:999px;padding:9px 16px;font-size:15px;font-weight:500;color:var(--ink-2);text-decoration:none}
.filters a:hover {border-color:var(--ivy);color:var(--ink)}
.filters a[aria-current="page"] {background:var(--ivy);color:var(--on-ivy);border-color:var(--ivy)}

.take {margin-top:12px}

.filters:has(+ .styles) {margin-bottom:14px}
.styles button {padding:6px 13px;font-size:14px}

.description {font-size:15px;line-height:1.45;color:var(--ink-2);margin-top:4px}
.one-category .category {display:none}
.design h3:focus {outline:none}
.design h3:focus-visible {outline:2px solid var(--gold);outline-offset:3px}

.designs {scroll-margin-top:96px}
.more {display:flex;flex-direction:column;align-items:center;gap:12px;margin-top:36px;color:var(--ink-2)}
.more p {margin:0;font-size:15px}

/* Ten are two full rows on a wide screen. */
@media (min-width:1100px) {
  .designs {grid-template-columns:repeat(5,minmax(0,1fr)) !important;gap:32px 20px}
  .design .info h3 {font-size:17px}
  .description {font-size:14px}
  .take {width:100%;padding-inline:8px;font-size:13.5px;text-align:center}
}

/* Two in a row on a phone, and the filters on one line that slides. */
@media (max-width:760px) {
  .designs {grid-template-columns:repeat(2,minmax(0,1fr)) !important;gap:24px 14px}
  .filters {flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin-inline:calc(50% - 50vw);padding-inline:calc(50vw - 50%)}
  .filters::-webkit-scrollbar {display:none}
  .filters > * {flex:none}
  .design .info {display:block}
  .design .info h3 {font-size:16px;line-height:1.25;overflow-wrap:anywhere}
  .design .info span {font-size:13px}
  .description {font-size:13.5px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}
  .design .paper {padding:14px}
  .design .paper .btn {bottom:10px;padding-inline:12px;font-size:13px}
  .take {width:100%;padding-inline:8px;font-size:13px;line-height:1.25;white-space:normal;text-align:center}
}

/* `.page-hero`, `.filters`, `.designs`, `.design` and the seven tones are the
   design's, in `ivy/site.css`. The thumbnail is what the mockup has no version
   of — its cards are all drawn, ours can carry a real image. */
.design .paper .on-picture {
  position: absolute;
  top: 10px;
  left: 10px;
  z-index: 1;
}
.design .paper img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
