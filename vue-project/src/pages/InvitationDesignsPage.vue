<template>
  <SitePage>
    <!-- An occasion's page is a list: its price in one line, then the designs. -->
    <section class="page-hero" :class="{ 'of-occasion': occasion }">
      <div class="wrap">
        <div>
          <h1>{{ heading.title }}</h1>
          <p v-if="!occasion" class="lead">{{ heading.lead }}</p>
          <p v-else class="offer" data-testid="category-offer">
            {{ offer }}
            <router-link :to="{ name: 'packages', params: { lang }, query: { category: categorySlug(category) } }">{{ t(`designs.byCategory.${category}.compare`) }}</router-link>
          </p>
        </div>
        <div class="row">
          <router-link class="btn" :class="[occasion ? 'btn-ghost' : 'btn-primary', { 'to-list': occasion && createTo.hash }]" :to="createTo" data-testid="hero-create" @click="passCategory">
            {{ t(createTo.hash ? 'home.hero.choose' : 'header.actions.createInvitation') }}
          </router-link>
        </div>
      </div>
    </section>

    <section id="designs" class="section list" style="padding-top: 0">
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

        <!-- Choices on this page, not addresses of their own for a search
             engine: hence buttons. -->
        <div v-if="groups.length" class="choices">
        <component :is="group.key === 'style' ? 'details' : 'div'" v-for="group in groups" :key="group.key" class="choice" :class="`choice-${group.key}`" :open="group.key === 'style' && stylesOpen" @toggle="keepOpen">
          <summary v-if="group.key === 'style'" data-testid="more-filters">
            {{ t('designs.moreFilters') }}<b v-if="chosen.style" data-testid="filters-chosen">1<span class="sr-only"> {{ t('designs.chosen', { name: t(`designs.styles.${chosen.style}`) }) }}</span></b>
          </summary>
          <span :id="`filter-${group.key}`" class="choice-name">{{ group.label }}</span>
          <div class="filters" role="group" :aria-labelledby="`filter-${group.key}`" :data-testid="`${group.key}-filter`">
            <button
              v-for="option in group.options"
              :key="option.value"
              type="button"
              :aria-pressed="chosen[group.key] === option.value"
              :[`data-${group.key}`]="option.value"
              :data-track="`design-${group.key}-${option.value || 'all'}`"
              @click="pick(group.key, option.value)"
            >{{ option.label }}</button>
          </div>
        </component>
        </div>

        <div v-if="loading" class="empty loading" role="status">{{ t('designs.loading') }}</div>

        <div v-else-if="error" class="empty" role="alert" data-testid="designs-error">
          <p>{{ error }}</p>
          <button type="button" class="btn btn-ghost" @click="load">{{ t('animated.retry') }}</button>
        </div>

        <!-- Answered, and there is none: not a filter to clear. -->
        <p v-else-if="!designs.length" class="empty" data-testid="designs-none">{{ t('designs.none') }}</p>

        <template v-else>
          <div class="list-head">
            <h2>{{ listTitle }} <span role="status" data-testid="design-count">{{ t('designs.count', { n: shown.length }, shown.length) }}</span></h2>
            <button v-if="saved.length || onlySaved" type="button" class="saved-only" :aria-pressed="onlySaved" data-testid="saved-only" @click="pick('saved', onlySaved ? '' : '1')">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="HEART" /></svg>{{ t('designs.saved') }}
            </button>
          </div>

          <div v-if="shown.length" ref="grid" class="designs" :class="{ 'one-category': category !== ALL }">
            <article v-for="(design, i) in listed" :key="design.id" class="design">
              <div class="paper" :class="toneFor(design, i)">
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
                <router-link class="btn btn-light btn-sm" :to="previewTo(design)" :data-opens="design.id" @click="noteOpened(design)">
                  {{ t('eventCategories.openExample') }}
                </router-link>
              </div>
              <button
                type="button"
                class="heart"
                :aria-pressed="isSaved(designSlug(design.path))"
                :aria-label="`${t(isSaved(designSlug(design.path)) ? 'designs.unsave' : 'designs.save')}: ${nameOf(design)}`"
                data-testid="save-design"
                @click="toggleSaved(designSlug(design.path))"
              ><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="HEART" /></svg></button>

              <div class="about">
                <div class="info">
                  <h3 tabindex="-1">{{ nameOf(design) }}</h3>
                  <span class="category">{{ categoryLabel(design.eventCategory) }}</span>
                </div>
                <p v-if="priceOf(design)" class="price" data-testid="design-price">{{ priceOf(design) }}</p>
                <p v-if="descriptionOf(design)" class="description">{{ descriptionOf(design) }}</p>
                <TakeDesignLink
                  v-if="canTake && presetOf(design)"
                  class="btn btn-ghost btn-sm take"
                  :design="presetOf(design)"
                  data-testid="take-design"
                >{{ t('editSection.demoEdit.cta') }}</TakeDesignLink>
              </div>
            </article>
          </div>

          <div v-else class="empty" data-testid="no-designs">
            <p>{{ onlySaved ? t('designs.emptySaved') : t('designs.emptyChoice') }}</p>
            <button type="button" class="btn btn-ghost" @click="clearChoice">{{ clearLabel }}</button>
          </div>

          <div v-if="shown.length > listed.length" class="more">
            <p role="status">{{ t('designs.shown', { shown: listed.length, total: shown.length }) }}</p>
            <button type="button" class="btn btn-ghost" data-testid="show-more" data-track="designs-show-more" @click="showMore">
              {{ t('designs.more', { n: Math.min(AT_ONCE, shown.length - listed.length) }) }}
            </button>
          </div>

          <p v-if="category === 'CORPORATE'" class="to-guide">
            <router-link :to="`/${lang}/invitations/corp-conference`">{{ t('designs.agendaExample') }}</router-link>
          </p>
          <p v-if="category === 'WEDDING'" class="to-guide">
            <router-link :to="{ name: 'seatingGuide', params: { lang } }" data-testid="to-guide">{{ t('seatingGuide.link') }}</router-link>
          </p>

          <!-- The list above opens a part at a time. Here every design has its
               link at once, for who knows its name and for search engines. -->
          <details v-if="hasCategoryPage(category)" class="by-name" data-testid="designs-by-name">
            <summary>{{ t('designs.byName') }}</summary>
            <ul>
              <li v-for="design in byName" :key="design.id"><router-link :to="previewTo(design)">{{ nameOf(design) }}</router-link></li>
            </ul>
          </details>
        </template>
      </div>
    </section>

    <section v-if="questions.length" class="section" style="padding-top: 0" data-testid="category-questions">
      <div class="wrap split">
        <div class="section-head" style="margin: 0"><h2>{{ t('designs.questionsTitle') }}</h2><p>{{ heading.lead }}</p></div>
        <div>
          <details v-for="(item, i) in questions" :key="item.question" :open="i === 0">
            <summary>{{ item.question }}</summary>
            <p>{{ item.answer }}</p>
          </details>
        </div>
      </div>
    </section>

    <section v-if="category === ALL || category === 'WEDDING'" class="section" style="padding-top: 0">
      <div class="wrap"><SaveTheDateBand /></div>
    </section>

    <section class="section final">
      <div class="wrap">
        <div>
          <h2>{{ t('designs.customTitle') }}</h2>
          <p>{{ t('designs.customBody') }}</p>
        </div>
        <router-link class="btn btn-ghost" :to="{ name: 'contact', params: { lang }, query: { topic: 'custom-design' } }">
          {{ t('designs.customCta') }}
        </router-link>
      </div>
    </section>
  </SitePage>
</template>

<script setup>
import SaveTheDateBand from '@/components/save-the-date/SaveTheDateBand.vue'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { publicImageUrl } from '@/utils/publicImage'
import { isPremiumDesign } from '@/animated'
import PremiumBadge from '@/components/ui/PremiumBadge.vue'
import { drawOrder, visitSeed } from '@/composables/useTenDesigns'
import { cheapestPackage, loadPackages, packageName, packagesOf, priceText } from '@/composables/usePackagePrices'
import { answeredQuestions, filled, offerValues, withGalleryQuestion } from '@/utils/packagePrice'
import { useSavedDesigns } from '@/composables/useSavedDesigns'
import { defaultThumbnail, inRankOrder, templateTraits } from '@/utils/templateCatalog'
import { AUDIENCES, looksAmong, PURPOSES, stylesOf } from '@/config/designStyles'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'
import { designSlug, findResumableDraft } from '@/utils/creationDraft'
import { draftStore } from '@/store/invitationDraft.store'
import { onboardingStore, setSelectedCategory } from '@/store/onboarding.store'
import { mayTakeDesign } from '@/utils/takeDesign'
import TakeDesignLink from '@/components/invitations/shared/TakeDesignLink.vue'
import SitePage from '@/layouts/SitePage.vue'
import { invitationTemplateService } from '@/services/invitationTemplate.service'
import { getErrorMessage } from '@/services/apiError'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'
import { useChosenInSight } from '@/composables/useChosenInSight'
import { scrollToLinked, useCreateInvitationLink } from '@/composables/useCreateInvitationLink'
import { CATEGORY_PAGES, categoryOfSlug, categorySlug, hasCategoryPage } from '@/utils/designSeo'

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

const { t, tm, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const lang = computed(() => route.params.lang || 'mk')
const createTo = useCreateInvitationLink()

const designs = ref(kept.list)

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
const occasion = computed(() => hasCategoryPage(category.value))
const heading = computed(() =>
  occasion.value
    ? { title: t(`designs.byCategory.${category.value}.title`), lead: t(`designs.byCategory.${category.value}.lead`) }
    : { title: t('designs.title'), lead: t('designs.lead') })

/* What the occasion costs and its questions, as soon as the prices are read. */
const sums = computed(() => offerValues(packagesOf(category.value), category.value, locale.value))
const offer = computed(() => (hasCategoryPage(category.value) ? filled(tm('designs.offer'), sums.value) : null))
const questions = computed(() => {
  if (!occasion.value) return []
  const own = answeredQuestions(tm(`designs.byCategory.${category.value}.questions`), sums.value)
  // On a wedding's smaller packages the gallery is added: what the two cost together.
  const both = category.value === 'WEDDING'
    && withGalleryQuestion(tm('priceOverview.withGallery'), packagesOf('WEDDING'), packagesOf('GALLERY'), locale.value)
  return both ? [...own, both] : own
})
watch(category, (value) => {
  if (hasCategoryPage(value)) loadPackages(value).catch(() => {})
  if (value === 'WEDDING') loadPackages('GALLERY').catch(() => {})
}, { immediate: true })

function categoryTo(value) {
  if (value === ALL) return { name: 'designs', params: { lang: lang.value } }
  return hasCategoryPage(value)
    ? { name: 'designsCategory', params: { lang: lang.value, category: categorySlug(value) } }
    : { name: 'designs', params: { lang: lang.value }, query: { category: value } }
}
const loading = ref(!kept.list.length)
const error = ref('')
// Thumbnail addresses that failed to load. Keyed by address, not template, so
// a template that gets a new picture is tried again.
const brokenThumbs = ref({})

/** Only the categories that actually have a template behind them. */
const filters = computed(() => {
  const there = new Set(designs.value.map((d) => d.eventCategory).filter(Boolean))
  // Our own order, the menu's; a category without a page follows.
  const present = [...CATEGORY_PAGES.filter((c) => there.has(c)), ...[...there].filter((c) => !hasCategoryPage(c))]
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
    // Before the list is here nothing is known to be missing (ST-02).
    if (designs.value.length && category.value !== ALL && !filters.value.some((f) => f.value === category.value)) {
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

/*
  What the list is narrowed by is in the address (?for=kids&style=animals), so
  it can be shared and the browser's Back returns to it. A value the occasion
  does not have is ignored. The older ?style= values that are not a look mean
  the audience, the purpose or the package they are now.
*/
const slugsHere = computed(() => inCategory.value.map((d) => designSlug(d.path)))
const has = (wanted, options) => (options.includes(wanted) ? wanted : '')
const options = computed(() => {
  if (category.value === ALL) return { for: [], purpose: [], package: [], style: [] }
  const present = (list) => list.filter((style) => slugsHere.value.some((id) => stylesOf(id).includes(style)))
  return {
    for: category.value === 'BIRTHDAY' ? present(AUDIENCES) : [],
    purpose: category.value === 'CORPORATE' ? present(PURPOSES) : [],
    package: slugsHere.value.some(isPremiumDesign) ? ['basic', 'premium'] : [],
    // Only the looks this audience has: children's have no "Travel".
    style: looksAmong(slugsHere.value.filter((id) => !audience.value || stylesOf(id).includes(audience.value))),
  }
})
const audience = computed(() =>
  (category.value === 'BIRTHDAY' ? has(String(route.query.for || route.query.style || ''), AUDIENCES) : ''))
const chosen = computed(() => {
  const { style = '', purpose = style, package: pack = style } = route.query
  return {
    for: audience.value,
    purpose: has(String(purpose), options.value.purpose),
    package: has(String(pack), options.value.package),
    style: has(String(style), options.value.style),
  }
})
const onlySaved = computed(() => route.query.saved === '1')

const LABELS = { for: 'designs.styles', purpose: 'designs.purposes', package: 'designs.packages', style: 'designs.styles' }
const groups = computed(() => ['for', 'purpose', 'package', 'style']
  .filter((key) => options.value[key].length > 1)
  .map((key) => ({
    key,
    label: t(`designs.groups.${key}`),
    options: [
      { value: '', label: t(key === 'style' ? 'designs.allStyles' : 'designs.all') },
      ...options.value[key].map((value) => ({ value, label: t(`${LABELS[key]}.${value}`) })),
    ],
  })))

/** A new choice starts from the first designs again; the others stay. */
function pick(key, value) {
  const next = { ...chosen.value, saved: onlySaved.value ? '1' : '', [key]: value }
  // A theme belongs to its audience: another audience starts with all of them.
  if (key === 'for') next.style = ''
  replaceQuery(next)
}
function replaceQuery(query) {
  const rest = { ...route.query }
  for (const key of ['for', 'purpose', 'package', 'style', 'saved', 'n']) delete rest[key]
  const set = Object.fromEntries(Object.entries(query).filter(([, value]) => value))
  return router.replace({ params: route.params, query: { ...rest, ...set } })
}

/** Left open for an example, the styles are open on the way back: the list keeps its place. */
const stylesOpen = ref(kept.stylesOpen)
function keepOpen(event) {
  stylesOpen.value = kept.stylesOpen = event.target.open
}

const { saved, isSaved, toggleSaved } = useSavedDesigns()

const shown = computed(() => {
  const { for: who, purpose, package: pack, style } = chosen.value
  return inCategory.value.filter((d) => {
    const id = designSlug(d.path)
    const styles = stylesOf(id)
    return [who, purpose, style].every((wanted) => !wanted || styles.includes(wanted))
      && (!pack || isPremiumDesign(id) === (pack === 'premium'))
      && (!onlySaved.value || isSaved(id))
  })
})

const clearLabel = computed(() => (chosen.value.for
  ? t(`designs.showAll.${chosen.value.for}`)
  : t('designs.showAll.any')))
/** Back to all of the audience, or to all of the occasion. */
function clearChoice() {
  const narrowed = chosen.value.style || onlySaved.value
  replaceQuery(narrowed && chosen.value.for ? { for: chosen.value.for } : {})
}

/*
  A part at a time, in an order drawn once per visit; how many are open is in
  the address, so Back from an example finds the same list, as long as before.
*/
const AT_ONCE = 12
const ordered = computed(() => (shown.value.length > AT_ONCE ? drawOrder(shown.value, visitSeed()) : shown.value))
const parts = computed(() => Math.max(1, Math.floor(Number(route.query.n)) || 1))
const listed = computed(() => ordered.value.slice(0, parts.value * AT_ONCE))

const listTitle = computed(() => (category.value === ALL ? t('designs.allDesigns') : categoryLabel(category.value)))

const byName = computed(() => [...inCategory.value].sort((a, b) => nameOf(a).localeCompare(nameOf(b), locale.value)))

/*
  Which example was opened is kept with this step of the browser's history: Back
  puts the keyboard on the same card again (UI-06). The place is the router's.
*/
function noteOpened(design) {
  window.history.replaceState({ ...window.history.state, opened: String(design.id) }, '')
}
const openedBefore = window.history.state?.opened
const stopLooking = watch(() => listed.value.length, async (there) => {
  if (!there) return
  await nextTick()
  stopLooking()
  if (openedBefore) grid.value?.querySelector(`[data-opens="${CSS.escape(openedBefore)}"]`)?.focus({ preventScroll: true })
}, { immediate: true, flush: 'post' })

const categoryBar = ref(null)
useChosenInSight(categoryBar, '[aria-current="page"]', [filters, category])

const grid = ref(null)
async function showMore() {
  const before = listed.value.length
  await router.replace({ params: route.params, query: { ...route.query, n: parts.value + 1 } })
  await nextTick()
  // The keyboard goes on with the first new design; the page stays put.
  grid.value?.querySelectorAll('h3')[before]?.focus({ preventScroll: true })
}

/* What publishing with a design costs: the cheapest package that has it. */
watch(designs, (list) => {
  for (const each of new Set(list.map((d) => d.eventCategory).filter(Boolean))) loadPackages(each).catch(() => {})
}, { immediate: true })
function priceOf(design) {
  const pkg = cheapestPackage(design.eventCategory, { premium: isPremiumDesign(designSlug(design.path)) })
  return pkg ? t('designs.price', { price: priceText(pkg, locale.value), plan: packageName(pkg, locale.value) }) : ''
}

/* The occasion looked at goes along into making the invitation. An unfinished
   one keeps its own. */
function passCategory() {
  scrollToLinked(createTo.value)
  if (category.value !== ALL && !findResumableDraft(onboardingStore, draftStore)) setSelectedCategory(category.value)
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

async function load() {
  error.value = ''
  loading.value = !designs.value.length
  try {
    const response = await invitationTemplateService.listAllActive()
    designs.value = inRankOrder(response?.data ?? response ?? [])
    kept.list = designs.value
  } catch (failure) {
    if (!designs.value.length) error.value = getErrorMessage(failure)
  } finally {
    loading.value = false
  }
}
onMounted(load)
</script>

<script>
/** The list of the last visit to this page: Back draws it at once, at its old place. */
const kept = { list: [], stylesOpen: false }
/** For tests. */
export const forgetCatalogue = () => { Object.assign(kept, { list: [], stylesOpen: false }) }

const HEART = 'M12 20.5s-7.5-4.6-9.3-9.2C1.4 7.9 3.4 4.5 6.9 4.5c2.2 0 3.9 1.2 5.1 3 1.2-1.8 2.9-3 5.1-3 3.5 0 5.5 3.4 4.2 6.8-1.8 4.6-9.3 9.2-9.3 9.2Z'
</script>

<style scoped>
/* Room for the line before the price is read, so the list does not jump. */
.offer {margin-top:10px;min-height:1.5em;font-size:16px;line-height:1.5;color:var(--ink-2)}
.ivy-site .page-hero.of-occasion {padding:clamp(24px,3vw,36px) 0 20px}
.of-occasion .wrap {display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:16px 32px}
.ivy-site .page-hero.of-occasion h1 {max-width:none;font-size:clamp(34px,3.6vw,48px)}
.ivy-site .page-hero.of-occasion .row {margin-top:0}
.offer a {font-weight:600;color:var(--ivy);text-decoration:underline;text-underline-offset:3px;white-space:nowrap}
.by-name {margin-top:36px}
.by-name ul {columns:4 200px;column-gap:24px;margin:0;padding:0 0 22px;list-style:none;font-size:16px}
.by-name a {display:inline-block;padding:6px 0;color:var(--ink-2)}
.filters a {border:1px solid var(--line);background:var(--card);border-radius:999px;color:var(--ink-2);font-weight:500;text-decoration:none}
.filters a:hover {border-color:var(--ivy);color:var(--ink)}
.ivy-site .filters > * {display:inline-flex;align-items:center;min-height:44px;padding:0 16px;font-size:16px}
.list {scroll-margin-top:72px}
.ivy-site .list .filters {margin-bottom:18px}

.choice {display:grid;grid-template-columns:90px minmax(0,1fr);gap:12px;align-items:start;margin-bottom:12px}
.choice > .choice-name {padding-top:10px;font-size:15px;font-weight:600;color:var(--ink-2)}
.ivy-site .choice-style {display:block;border:0;padding:0}
.ivy-site .choice-style summary {display:inline-flex;align-items:center;gap:8px;min-height:44px;width:auto;padding:0 16px;border:1px solid var(--line);border-radius:999px;background:var(--card);font-family:var(--ui);font-size:15px;font-weight:600;cursor:pointer}
.choice-style summary::after {margin:0 !important}
.choice-style summary b {display:grid;place-items:center;min-width:22px;height:22px;border-radius:999px;background:var(--ivy);color: var(--on-ivy);font-size:13px}
.choice-style .choice-name {display:none}
.ivy-site .choice-style .filters {margin-top:12px}
.to-guide {margin:28px 0 0;text-align:center}
.to-guide a {display:inline-flex;align-items:center;min-height:44px;text-decoration:underline;text-underline-offset:3px}
.ivy-site .choice .filters {margin:0}
.ivy-site .choice .filters > * {padding-inline:14px;font-size:15px}

.list-head {display:flex;justify-content:space-between;align-items:center;gap:16px;margin:28px 0 20px;min-height:48px}
.list-head h2 {font-size:clamp(24px,2.4vw,32px)}
.list-head h2 span {margin-left:8px;font-family:var(--ui);font-size:16px;letter-spacing:0;color:var(--ink-2);white-space:nowrap}
.saved-only {flex:none;display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border:1px solid var(--line);border-radius:999px;background:var(--card);font-size:15px;font-weight:500}
.saved-only svg,
.heart svg {width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8}
.saved-only[aria-pressed='true'] {border-color:var(--ivy);background:var(--mist);font-weight:600}
.saved-only[aria-pressed='true'] svg,
.heart[aria-pressed='true'] svg {fill:currentColor}

.ivy-site .designs {grid-template-columns:repeat(4,minmax(0,1fr));gap:32px 20px}
.about {display:flex;flex-direction:column;flex:1}
.ivy-site .design .info h3 {font-size:18px;line-height:1.25}
.price {margin-top:4px;font-size:15px;font-weight:600;color:var(--ink)}
.description {font-size:15px;line-height:1.45;color:var(--ink-2);margin-top:4px;margin-bottom:12px}
.about :deep(.take) {width:100%;margin-top:auto;padding-inline:8px;text-align:center}
.one-category .category {display:none}
.design h3:focus {outline:none}
.design h3:focus-visible {outline:2px solid var(--gold);outline-offset:3px}
.heart {position:absolute;top:8px;right:8px;z-index:2;display:grid;place-items:center;width:44px;height:44px;border:0;border-radius:50%;background:rgba(255,255,255,.94);color:#1e3d30;box-shadow:0 2px 10px rgba(20,32,25,.18)}

.empty .btn {margin-top:16px}
/* What follows the list stays below the screen until the designs are here. */
.loading {min-height:100vh}
.more {display:flex;flex-direction:column;align-items:center;gap:12px;margin-top:36px;color:var(--ink-2)}
.more p {margin:0;font-size:16px}

@media (max-width:1100px) {
  .ivy-site .designs {grid-template-columns:repeat(3,minmax(0,1fr))}
}
/* Two in a row on a phone, and the filters on one line that slides. */
@media (max-width:760px) {
  .offer {min-height:4.5em}
  .ivy-site .page-hero {padding:24px 0 16px}
  .ivy-site .page-hero h1, .ivy-site .page-hero.of-occasion h1 {font-size:28px;line-height:1.15}
  .ivy-site .page-hero .lead {margin-top:10px;font-size:16px;line-height:1.5}
  .ivy-site .page-hero .row {margin-top:16px}
  /* The list it leads to starts right under it. */
  .to-list {display:none}
  .ivy-site .list .filters {margin-bottom:8px}
  .list-head {margin:10px 0 12px}
  .ivy-site .designs {grid-template-columns:repeat(2,minmax(0,1fr));gap:24px 14px}
  .choice {grid-template-columns:minmax(0,1fr);gap:0;margin-bottom:8px}
  .choice > .choice-name {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  .filters {flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin-inline:calc(50% - 50vw) !important;padding-inline:calc(50vw - 50%);padding-block:3px}
  .filters::-webkit-scrollbar {display:none}
  .filters > * {flex:none}
  .design .info {display:block}
  .ivy-site .design .info h3 {font-size:16px;overflow-wrap:anywhere}
  .description {display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}
  .design .paper {padding:14px}
  .design .paper .btn {bottom:10px;padding-inline:12px;font-size:14px}
  .about :deep(.take) {line-height:1.25;white-space:normal;font-size:14px}
}
@media (max-width:359px) {
  .ivy-site .designs {grid-template-columns:minmax(0,1fr)}
}

.design .paper .on-picture {position:absolute;top:14px;left:10px;z-index:1}
.design .paper img {position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
</style>
