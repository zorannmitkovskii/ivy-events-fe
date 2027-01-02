<template>
  <SitePage>
  <div class="directory-page">
    <section class="page-hero">
      <div class="wrap">
        <!-- "Find a professional" is said once there is somebody to find (R30-15). -->
        <h1>{{ t(heading) }}</h1>
        <p v-if="status !== 'loading'" class="lead">{{ t(lead) }}</p>
      </div>
    </section>

  <div class="directory">
    <!-- No filters over an empty base: there is nothing to narrow, and a
         visitor must not think they searched wrongly. -->
    <form v-if="showFilters" class="filters" data-testid="directory-filters" @submit.prevent="search">
      <select v-model="filters.type" :aria-label="t('directory.category')">
        <option value="">{{ t('directory.allCategories') }}</option>
        <option v-for="type in TYPES" :key="type" :value="type">
          {{ t(`vendorType.${type}`, readable(type)) }}
        </option>
      </select>

      <select v-model="filters.city" :aria-label="t('directory.city')">
        <option value="">{{ t('directory.allCities') }}</option>
        <option v-for="city in cities" :key="city" :value="city">{{ city }}</option>
      </select>

      <input
        v-if="hasResults || filters.q"
        v-model="filters.q"
        class="search"
        type="search"
        :placeholder="t('directory.searchPlaceholder')"
        :aria-label="t('directory.searchPlaceholder')"
      />

      <label class="wish"><span>{{ t('directory.date') }}</span>
        <input v-model="filters.date" type="date" :min="today" data-testid="directory-date" /></label>
      <label class="wish"><span>{{ t('directory.budget') }}</span>
        <input v-model="filters.budget" type="number" min="1" step="any" inputmode="decimal" data-testid="directory-budget" /></label>
      <select v-if="filters.budget" v-model="filters.currency" class="short" :aria-label="t('directory.currency')">
        <option value="MKD">{{ t('directory.MKD') }}</option>
        <option value="EUR">EUR</option>
      </select>
      <select v-if="filters.budget" v-model="filters.unit" :aria-label="t('directory.unitLabel')" data-testid="directory-unit">
        <option v-for="unit in UNITS" :key="unit" :value="unit">{{ t(`directory.unit.${unit}`) }}</option>
      </select>

      <button class="btn btn-primary" type="submit">{{ t('directory.search') }}</button>
      <p v-if="filters.budget" class="wish-note">{{ t('directory.budgetNote') }}</p>
      <p v-if="filters.date" class="wish-note">{{ t('directory.dateNote') }}</p>
    </form>

    <!-- The shared tags vendors picked. Only the ones somebody carries: a chip
         that leads to an empty list is a dead end dressed as a filter. -->
    <ul v-if="showFilters && tagChips.length && (hasResults || filters.tag)" class="tag-filter" :aria-label="t('tags.filter')">
      <li v-for="tag in tagChips" :key="tag.slug">
        <button
          type="button"
          :class="{ active: filters.tag === tag.slug }"
          :aria-pressed="filters.tag === tag.slug"
          @click="toggleTag(tag.slug)"
        >#{{ tag.name }}</button>
      </li>
    </ul>

    <p v-if="status === 'loading'" class="state" role="status">{{ t('directory.loading') }}</p>
    <div v-else-if="status === 'error'" class="state" role="alert" data-testid="directory-error">
      <p>{{ t('directory.loadError') }}</p>
      <button type="button" class="btn btn-ghost" @click="load">{{ t('directory.retry') }}</button>
    </div>
    <div v-else-if="status === 'empty'" class="state" data-testid="directory-empty">
      <template v-if="has.directory && has.intake">
        <h2>{{ t('directory.stepsTitle') }}</h2>
        <ol class="how-to">
          <li v-for="step in ['step1', 'step2', 'step3']" :key="step">{{ t(`directory.${step}`) }}</li>
        </ol>
      </template>
      <!-- Somebody signed in came from their own work and goes back to it; only
           a visitor is asked whether they are a vendor (VS-06). -->
      <template v-if="home">
        <router-link class="btn btn-primary" :to="home" data-testid="directory-back">{{ t(homeLabel) }}</router-link>
        <router-link v-if="ownContact" class="btn btn-ghost" :to="ownContact" data-testid="directory-own-contact">{{ t('directory.ownContact') }}</router-link>
        <p v-else-if="isFiltered()" class="kept">{{ t('directory.kept') }}</p>
      </template>
      <router-link v-else-if="has.intake" class="btn btn-primary" :to="{ name: 'BecomeVendor' }">{{ t('directory.openProfile') }}</router-link>
    </div>
    <div v-else-if="status === 'no-match'" class="state" data-testid="directory-no-match">
      <p>{{ t('directory.noResults') }}</p>
      <!-- One thing less, and only where that helps (VD-69). -->
      <ul v-if="without.length" class="without" data-testid="directory-without">
        <li v-for="one in without" :key="one.key">
          <button type="button" class="btn btn-primary" @click="drop(one.key)">{{ t('directory.without', { what: one.label, count: one.count }) }}</button>
        </li>
      </ul>
      <button type="button" class="btn btn-ghost" @click="clearFilters">{{ t('directory.clearFilters') }}</button>
      <router-link v-if="ownContact" class="btn btn-ghost" :to="ownContact">{{ t('directory.ownContact') }}</router-link>
    </div>
    <template v-else>
      <!-- Paid places, on the first page only, and said so on every badge (TD-13). -->
      <section v-if="featured.length" class="featured" aria-labelledby="featured-title" data-testid="featured-row">
        <h2 id="featured-title">{{ t('directory.featured') }}</h2>
        <ul class="cards">
          <li v-for="vendor in featured" :key="vendor.id"><VendorDirectoryCard :vendor="vendor" :event-id="planner ? String(eventId) : ''" featured /></li>
        </ul>
      </section>

      <ul v-if="results.length" class="cards" data-testid="directory-results">
        <li v-for="vendor in results" :key="vendor.id"><VendorDirectoryCard :vendor="vendor" :event-id="planner ? String(eventId) : ''" :date="route.query.date || ''" /></li>
      </ul>
    </template>

    <nav v-if="status === 'ready' && totalPages > 1" class="pager" :aria-label="t('directory.pages')">
      <button class="link-btn" :disabled="page === 0" @click="goTo(page - 1)">
        {{ t('directory.previous') }}
      </button>
      <span>{{ t('directory.pageOf', { n: page + 1, total: totalPages }) }}</span>
      <button class="link-btn" :disabled="page + 1 >= totalPages" @click="goTo(page + 1)">
        {{ t('directory.next') }}
      </button>
    </nav>

    <aside v-if="isVendor" class="join">
      <router-link class="join-link" :to="{ name: 'vendor.home' }" data-testid="directory-my-profile">{{ t('vendorJoin.continue') }}</router-link>
    </aside>
    <aside v-else-if="status !== 'empty' && has.intake" class="join">
      <div>
        <h2>{{ t('vendorJoin.directoryTitle') }}</h2>
        <p>{{ t('vendorJoin.directoryText') }}</p>
      </div>
      <router-link class="join-link" :to="{ name: 'BecomeVendor' }">{{ t('vendorJoin.become') }}</router-link>
    </aside>
  </div>
  </div>
  </SitePage>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import SitePage from '@/layouts/SitePage.vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { hasRole, isAuthenticated } from '@/services/auth.service'
import { lastVendorSearch, rememberVendorScroll, rememberVendorSearch, vendorSearchEvent } from '@/composables/useVendorSearch'
import { homeForCurrentUser } from '@/router/landing'
import { vendorDirectoryService } from '@/services/vendorDirectory.service'
import { tagsService } from '@/services/tags.service'
import VendorDirectoryCard from '@/components/vendor/VendorDirectoryCard.vue'
import { setDescription, setNoindex } from '@/composables/useDocumentSeo'
import { useVendorTypes } from '@/composables/usePublicCatalog'
import { usePublicContent } from '@/composables/usePublicContent'

/** Every trade the backend lists, so a vendor in any of them can be filtered for. */
const { codes: TYPES, load: loadVendorTypes } = useVendorTypes()
loadVendorTypes()

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()

/** The event they came from ("Find vendors" on its page), in this tab. */
const eventId = computed(() => (isAuthenticated() ? vendorSearchEvent(route.query) : null))
const planner = computed(() => Boolean(eventId.value) && !['VENDOR', 'VENDOR_MEMBER', 'ADMIN'].some(hasRole))
const isVendor = isAuthenticated() && (hasRole('VENDOR') || hasRole('VENDOR_MEMBER'))
const quotes = (query) => ({ name: 'dashboard.quotes', params: { lang: locale.value }, query: { eventId: eventId.value, ...query } })
const home = computed(() => {
  if (!isAuthenticated()) return null
  return planner.value ? quotes() : homeForCurrentUser(locale.value)
})
const homeLabel = computed(() => (planner.value || String(home.value).includes('/dashboard/events/') ? 'directory.backToEvent' : 'directory.backToPanel'))
/** Whoever they already have goes straight to the event, without a profile. */
const ownContact = computed(() => (planner.value ? quotes({ add: 'contact' }) : null))

const { has, loadSurfaces } = usePublicContent()
const results = ref([])
const featured = ref([])
const cities = ref([])
/** loading · ready · empty (nobody has a public profile yet) · no-match (the filters fit nobody) · error */
const status = ref('loading')
/** Whether there is anybody to filter; null until the first answer. */
const baseHasVendors = ref(null)
const page = ref(0)
const totalPages = ref(1)
const tags = ref([])

const showFilters = computed(() => baseHasVendors.value === true)
const hasResults = computed(() => results.value.length > 0 || featured.value.length > 0)
const tagChips = computed(() => tags.value.filter((tag) => tag.vendorCount > 0))

/** /vendors/photography is the directory of that trade; a choice in the filter goes before it. */
const typeFromAddress = () => String(route.query.type || route.params.category || '').toUpperCase().replace(/-/g, '_')

const UNITS = ['PACKAGE', 'PERSON', 'HOUR']
const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Skopje' })

const fromAddress = () => ({
  q: route.query.q || '',
  type: typeFromAddress(),
  city: route.query.city || '',
  tag: route.query.tag || '',
  budget: route.query.budget || '',
  unit: UNITS.includes(route.query.unit) ? route.query.unit : 'PACKAGE',
  currency: route.query.currency === 'EUR' ? 'EUR' : 'MKD',
  // A day from an old link is no longer one to search for.
  date: route.query.date >= today ? route.query.date : '',
})
const filters = reactive(fromAddress())

onMounted(async () => {
  // Back in the directory without filters: the ones from before, in this tab.
  const { filters: last, scroll } = lastVendorSearch()
  if (!Object.keys(route.query).some((key) => key !== 'event') && !route.params.category && Object.keys(last).length) {
    router.replace({ query: { ...last, ...route.query } })
  }
  rememberVendorSearch(route.query)
  loadSurfaces()
  loadCities()
  loadTags()
  await load()
  // Back from a profile: the same place on the list, once there is a list.
  if (scroll > 0 && status.value === 'ready') {
    await nextTick()
    window.scrollTo({ top: scroll, behavior: 'instant' })
  }
})

onBeforeUnmount(() => rememberVendorScroll(window.scrollY))

// A filter change is a new URL, so a filtered list can be linked to and
// shared. The pagination and filters stay in the query string rather than in
// component state alone.
watch(() => [route.query, route.params.category], () => {
  Object.assign(filters, fromAddress())
  page.value = Number(route.query.page || 0)
  rememberVendorSearch(route.query)
  load()
})

const heading = computed(() => ({
  loading: 'directory.neutral', empty: 'directory.vendorsHeading',
}[status.value] || 'directory.heading'))

const lead = computed(() => {
  if (status.value !== 'empty') return 'directory.lead'
  if (!has.directory) return 'directory.closedLead'
  return has.intake ? 'directory.vendorsLead' : 'directory.emptyLead'
})

/** An empty directory, or a trade nobody is in, is not a search result; with the first profile it is again. */
watch([status, () => route.fullPath, locale, lead], ([now]) => {
  if (now === 'loading' || now === 'error') return
  setNoindex(now === 'empty' || (now === 'no-match' && !!route.params.category))
  // Nobody to compare yet: the same words as the first HTML (prerender-pages.mjs).
  if (now === 'empty') setDescription(t(lead.value))
}, { flush: 'post' })

async function loadCities() {
  try {
    const response = await vendorDirectoryService.cities()
    cities.value = response?.data ?? response ?? []
  } catch {
    cities.value = []
  }
}

async function loadTags() {
  try {
    const response = await tagsService.catalog(locale.value)
    const list = response?.data ?? response
    tags.value = Array.isArray(list) ? list : []
  } catch {
    tags.value = []
  }
}

/** Only the newest answer counts: a slow one for the filters before must not take its place (ST-02). */
let asked = 0

async function load() {
  const turn = ++asked
  status.value = 'loading'
  without.value = []
  try {
    const wanted = { ...filters }
    const { type, city, q, tag } = filters
    const [response, onTop] = await Promise.all([
      vendorDirectoryService.search({ ...wanted, page: page.value }),
      // A paid place says nothing about the budget or the day, so it is not put over them.
      page.value === 0 && (type || city) && !filters.budget && !filters.date ? loadFeatured({ type, city, q, tag }) : [],
    ])
    if (turn !== asked) return
    const body = response?.data ?? response
    featured.value = onTop
    // Whoever is on top is not repeated below.
    const top = new Set(onTop.map((v) => v.id))
    results.value = (body?.content ?? []).filter((v) => !top.has(v.id))
    totalPages.value = body?.totalPages ?? 1

    if (hasResults.value) baseHasVendors.value = true
    else if (!isFiltered()) baseHasVendors.value = page.value > 0
    // Nothing for these filters: is it the filters, or is the base still empty?
    else if (baseHasVendors.value === null) baseHasVendors.value = await anybodyListed()
    if (turn !== asked) return
    status.value = hasResults.value ? 'ready' : baseHasVendors.value ? 'no-match' : 'empty'
    if (status.value === 'no-match') suggest(wanted, turn)
  } catch {
    if (turn !== asked) return
    results.value = []
    featured.value = []
    status.value = 'error'
  }
}

const isFiltered = () => Boolean(filters.type || filters.city || filters.q || filters.tag || filters.budget || filters.date)

/** What is found with one criterion less; the day leaves nobody out, so it is never the reason. */
const without = ref([])
async function suggest(wanted, turn) {
  const set = ['budget', 'city', 'q', 'tag', 'type'].filter((key) => wanted[key])
  if (set.length < 2) return
  const labels = {
    budget: () => t('directory.budget'), city: () => wanted.city, q: () => `„${wanted.q}“`,
    tag: () => `#${tags.value.find((one) => one.slug === wanted.tag)?.name ?? wanted.tag}`, type: () => t(`vendorType.${wanted.type}`, readable(wanted.type)),
  }
  const found = await Promise.all(set.map(async (key) => {
    try {
      const response = await vendorDirectoryService.search({ ...wanted, [key]: '', date: '', size: 1 })
      return { key, label: labels[key](), count: (response?.data ?? response)?.totalElements ?? 0 }
    } catch {
      return { key, count: 0 }
    }
  }))
  if (turn === asked && status.value === 'no-match') without.value = found.filter((one) => one.count > 0)
}

function drop(key) {
  filters[key] = ''
  search()
}

async function anybodyListed() {
  const response = await vendorDirectoryService.search({ page: 0 })
  return ((response?.data ?? response)?.content ?? []).length > 0
}

function clearFilters() {
  Object.assign(filters, { q: '', type: '', city: '', tag: '', budget: '', date: '' })
  search()
}

/** The list is shown with or without them. */
async function loadFeatured(wanted) {
  try {
    const response = await vendorDirectoryService.featured(wanted)
    return response?.data ?? []
  } catch {
    return []
  }
}

function search() {
  page.value = 0
  pushQuery()
}

function toggleTag(slug) {
  filters.tag = filters.tag === slug ? '' : slug
  search()
}

function goTo(next) {
  page.value = next
  pushQuery()
}

function pushQuery() {
  const query = {}
  if (filters.q) query.q = filters.q
  if (filters.type) query.type = filters.type
  if (filters.city) query.city = filters.city
  if (filters.tag) query.tag = filters.tag
  if (filters.budget) Object.assign(query, { budget: String(filters.budget), unit: filters.unit, currency: filters.currency })
  if (filters.date) query.date = filters.date
  if (page.value > 0) query.page = page.value
  if (route.query.event) query.event = route.query.event
  // A trade in the path is one of the filters: leaving it out of the query takes it away.
  router.push(route.params.category ? { name: 'VendorDirectory', params: { lang: route.params.lang }, query } : { query })
}

function readable(type) {
  return (type || '').toLowerCase().replace(/_/g, ' ')
}
</script>

<style scoped>
.how-to {display:grid;gap:12px;max-width:62ch;margin:16px auto 24px;padding-left:24px;text-align:left}
.directory-page { display: flex; flex-direction: column; min-height: 100vh; }
.directory-page > .directory { flex: 1; }
.directory { max-width: 1080px; margin: 0 auto; padding: 24px 16px; }

.filters { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 24px; }
.filters input, .filters select {
  min-height: 48px; padding: 0 14px; border: 1px solid var(--line-2); border-radius: 10px;
  background: var(--card); color: var(--ink); font: inherit; font-size: 16px;
}
.filters select { flex: 1 1 200px; min-width: 0; }
.search { flex: 1 1 240px; }
.filters .wish { display: flex; flex: 1 1 200px; align-items: center; gap: 8px; min-width: 0; color: var(--ink-2); font-size: 14px; }
.filters .wish input { flex: 1; min-width: 0; }
.filters .wish span { white-space: nowrap; }
.filters .short { flex: 0 1 100px; }
.wish-note { flex-basis: 100%; margin: 0; color: var(--ink-3); font-size: 13px; }
.without { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin: 0 0 18px; padding: 0; list-style: none; }
/* The site styles every button inside `.filters` as a chip; this one searches. */
.filters .btn-primary { min-height: 48px; padding: 0 24px; border-color: var(--ivy); background: var(--ivy); color: var(--on-ivy); font-size: 16px; font-weight: 600; }
.filters .btn-primary:hover { color: var(--on-ivy); }

.tag-filter { list-style: none; margin: -12px 0 24px; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.tag-filter button { padding: 4px 12px; border-radius: 999px; border: 1px solid var(--line-2);
  min-height: 48px; background: var(--surface); color: var(--ink-2); font-size: 16px; cursor: pointer; }
.tag-filter button.active { background: var(--mist); border-color: var(--ivy); color: var(--ink); }
.tag-filter button.active::before { content: '✓ '; }

.cards { list-style: none; margin: 0; padding: 0; display: grid; gap: 16px;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); }

.featured { margin-bottom: 28px; }
.featured h2 { margin: 0 0 12px; font-size: 18px; }

.pager { display: flex; gap: 16px; justify-content: center; align-items: center;
  margin-top: 28px; font-size: 14px; }

.state { text-align: center; padding: 40px 0; color: var(--ink-2); }
.state h2 { margin: 0 0 8px; }
.state p { margin: 0 0 18px; }

.link-btn { border: 0; background: none; color: var(--brand); cursor: pointer; font-size: 14px; }
.link-btn:disabled { opacity: 0.4; cursor: default; }

.join {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 32px;
  padding: 20px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface, #fff);
}

.join h2 { margin: 0; font-size: 20px; }
.join p { margin: 4px 0 0; color: var(--ink-2); }

.join-link {
  display: inline-flex;
  align-items: center;
  min-height: 48px;
  padding: 0 20px;
  border-radius: 999px;
  background: var(--ivy);
  color: var(--on-ivy);
  font-weight: 600;
  text-decoration: none;
}
</style>
