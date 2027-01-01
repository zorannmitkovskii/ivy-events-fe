<template>
  <div class="profile">
    <p v-if="loading" class="state">{{ t('directory.loading') }}</p>
    <p v-else-if="unavailable" class="state" data-testid="vendor-unavailable">{{ t('vendorPlan.unavailable') }}</p>
    <p v-else-if="notFound" class="state">{{ t('vendorProfile.notFound') }}</p>

    <article v-else-if="vendor">
      <header class="head">
        <img v-if="vendor.logoKey" class="logo" :src="mediaSrc(vendor.logoKey)" :alt="vendor.name" />
        <div>
          <h1>{{ vendor.name }}</h1>
          <p v-if="vendor.founder" class="founder-badge" data-testid="founder-badge">★ {{ t('vendorPlan.founder') }}</p>
          <p class="meta">
            {{ t(`vendorType.${vendor.type}`, readable(vendor.type)) }}
            <template v-if="vendor.city"> · {{ vendor.city }}</template>
          </p>
          <p v-if="rating?.average" class="rating">
            ★ {{ rating.average.toFixed(1) }}
            <span class="rating-count">{{ t('vendorProfile.fromReviews', { n: rating.reviewCount }) }}</span>
          </p>
          <ul v-if="vendor.tags?.length" class="tag-chips" :aria-label="t('tags.label')">
            <li v-for="tag in vendor.tags" :key="tag.slug">
              <RouterLink :to="{ name: 'TagPage', params: { lang, slug: tag.slug } }">#{{ tag.name }}</RouterLink>
            </li>
          </ul>
        </div>
      </header>

      <section v-if="vendor.description" class="block">
        <p class="description">{{ vendor.description }}</p>
      </section>

      <section v-if="vendor.services?.length" class="block">
        <h2>{{ t('vendorServices.title') }}</h2>
        <ServicePrices :services="vendor.services" />
      </section>

      <!-- The fields come from the server with the data, so one page renders
           any vendor type and the two cannot drift apart. -->
      <section v-if="detailFields.length" class="block">
        <h2>{{ t('vendorProfile.details') }}</h2>
        <dl class="details">
          <div v-for="field in detailFields" :key="field.key">
            <dt>{{ t(field.labelKey, readable(field.key)) }}</dt>
            <dd>{{ vendor.values[field.key] }}</dd>
          </div>
        </dl>
      </section>

      <!-- The ask. Placed above the links because sending an inquiry is what
           this page is for, and an Instagram link is where a visitor leaves. -->
      <section class="block">
        <button v-if="!inquiryOpen && !inquirySent" class="btn" @click="inquiryOpen = true">
          {{ t('inquiry.contact') }}
        </button>

        <p v-if="inquirySent" class="sent" role="status">{{ t('inquiry.sent') }}
          <RouterLink v-if="event" :to="{ name: 'dashboard.quotes', params: { lang }, query: { eventId: event.id } }">{{ t('inquiry.seeInEvent') }}</RouterLink></p>

        <!-- No account, no detour through sign-in: what they typed would be lost.
             A signed-in client keeps the form whose thread they can follow. -->
        <PublicInquiryForm v-if="inquiryOpen && !signedIn" class="public-inquiry" :slug="String(route.params.slug)" :services="vendor.services ?? []" :date="String(route.query.date || '')" from-directory :came-from="from" />

        <form v-if="inquiryOpen && signedIn && !inquirySent" class="inquiry" @submit.prevent="sendInquiry">
          <label class="field">
            <span>{{ t('inquiry.yourName') }}</span>
            <input v-model="inquiry.organizerName" type="text" required />
          </label>
          <label class="field">
            <span>{{ t('inquiry.email') }}</span>
            <input v-model="inquiry.contactEmail" type="email" />
          </label>
          <label class="field">
            <span>{{ t('inquiry.phone') }}</span>
            <input v-model="inquiry.contactPhone" type="tel" />
          </label>
          <label class="field">
            <span>{{ t('inquiry.date') }}</span>
            <input v-model="inquiry.eventDateLocal" type="date" />
          </label>
          <DateAvailability v-if="inquiry.eventDateLocal" class="wide" :slug="String(route.params.slug)" :date="inquiry.eventDateLocal" />
          <label class="field">
            <span>{{ t('inquiry.guests') }}</span>
            <input v-model.number="inquiry.guestCount" type="number" min="1" />
          </label>
          <label class="field">
            <span>{{ t('inquiry.budget') }}</span>
            <div class="range">
              <input v-model.number="inquiry.budgetMin" type="number" min="0" />
              <input v-model.number="inquiry.budgetMax" type="number" min="0" />
            </div>
          </label>
          <label class="field wide">
            <span>{{ t('inquiry.requirements') }}</span>
            <textarea v-model="inquiry.requirements" rows="3"></textarea>
          </label>

          <p class="hint">{{ t('inquiry.askedOnceHint') }}</p>
          <p class="hint" data-testid="inquiry-shares">{{ event ? t('inquiry.forEvent', { name: event.name }) + ' ' : '' }}{{ t('inquiry.shares') }}</p>

          <button class="btn" type="submit" :disabled="sending">{{ t('inquiry.send') }}</button>
          <p v-if="inquiryError" class="error" role="alert">{{ inquiryError }}</p>
        </form>
      </section>

      <section v-if="vendor.website || vendor.instagramUrl" class="block links">
        <a v-if="vendor.website" :href="vendor.website" target="_blank" rel="noopener">
          {{ t('vendorProfile.website') }}
        </a>
        <a v-if="vendor.instagramUrl" :href="vendor.instagramUrl" target="_blank" rel="noopener">
          Instagram
        </a>
      </section>

      <!-- Articles filed under the same shared tags: how a couple reading
           about this vendor finds the guide about what they do. -->
      <section v-if="vendor.relatedPosts?.length" class="block related-posts">
        <h2>{{ t('tags.relatedPosts') }}</h2>
        <ul>
          <li v-for="post in vendor.relatedPosts" :key="post.slug">
            <RouterLink :to="{ name: 'BlogPost', params: { lang, slug: post.slug } }">{{ post.title }}</RouterLink>
            <p v-if="post.excerpt">{{ post.excerpt }}</p>
          </li>
        </ul>
      </section>

      <section class="block">
        <h2>{{ t('vendorProfile.reviews') }}</h2>

        <p v-if="!reviews.length" class="empty">{{ t('vendorProfile.noReviews') }}</p>

        <ul v-else class="reviews">
          <li v-for="review in reviews" :key="review.id">
            <div class="review-head">
              <ReviewStars :rating="review.rating" />
              <span class="author">{{ review.authorName || t('vendorProfile.anonymous') }}</span>
              <!-- Said out loud which reviews a person vouched for rather than
                   the system verifying a booking. -->
              <span v-if="review.source === 'VERIFIED_IMPORT'" class="badge">
                {{ t('vendorProfile.verifiedByAdmin') }}
              </span>
            </div>
            <p v-if="review.comment" class="review-text">{{ review.comment }}</p>
            <p v-if="review.vendorResponse" class="response">
              <strong>{{ vendor.name }}:</strong> {{ review.vendorResponse }}
            </p>
            <span v-if="reported.has(review.id)" role="status">{{ t('reviews.report.sent') }}</span>
            <button v-else-if="signedIn" type="button" class="link-btn" @click="reporting = review.id">{{ t('vendorProfile.report') }}</button>
          </li>
        </ul>

        <p v-if="reviews.length" class="how">{{ t('reviews.how') }}</p>
        <ReviewReport :review-id="reporting" @close="reporting = ''" @sent="(id) => { reported.add(id); reporting = '' }" />
      </section>
    </article>
  </div>
</template>

<script setup>
import { getErrorMessage } from '@/services/apiError'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { vendorDirectoryService } from '@/services/vendorDirectory.service'
import { inquiriesService } from '@/services/inquiries.service'
import { isAuthenticated } from '@/services/auth.service'
import { eventsService } from '@/services/events.service'
import { vendorSearchEvent } from '@/composables/useVendorSearch'
import ServicePrices from '@/components/vendor/ServicePrices.vue'
import ReviewStars from '@/components/deals/ReviewStars.vue'
import ReviewReport from '@/components/vendor/ReviewReport.vue'
import DateAvailability from '@/components/vendor/DateAvailability.vue'
import PublicInquiryForm from '@/components/vendor/PublicInquiryForm.vue'
import { publicImageUrl } from '@/utils/publicImage'
import { cameFrom, tellSeen } from '@/services/vendorReach.service'
import { applySeo } from '@/composables/useDocumentSeo'
import { SITE_NAME } from '@/composables/useSeo'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const lang = computed(() => route.params.lang || 'mk')

const vendor = ref(null)
const reviews = ref([])
const rating = ref(null)
const loading = ref(true)
const notFound = ref(false)
/** TD-12: hidden for an unpaid plan (410 VENDOR_UNAVAILABLE) — "not available right now". */
const unavailable = ref(false)

const inquiryOpen = ref(false)
/** Read once, before the address is put right: that keeps the page before, but a language change does not. */
const from = cameFrom()
watch(inquiryOpen, (open) => { if (open) tellSeen(vendor.value?.slug, 'FORM', from) })
const signedIn = isAuthenticated()
const inquirySent = ref(false)
const inquiryError = ref('')
const sending = ref(false)

// Asked once, up front. The first reply is otherwise always the same four
// questions, and a three-day exchange becomes one answer.
const inquiry = reactive({
  organizerName: '',
  contactEmail: '',
  contactPhone: '',
  eventDateLocal: String(route.query.date || ''),
  guestCount: null,
  budgetMin: null,
  budgetMax: null,
  requirements: '',
})

async function sendInquiry() {
  sending.value = true
  inquiryError.value = ''
  try {
    await inquiriesService.send(vendor.value.id, {
      eventId: event.value?.id ?? null,
      organizerName: inquiry.organizerName,
      contactEmail: inquiry.contactEmail || null,
      contactPhone: inquiry.contactPhone || null,
      // Sent with the browser's own offset: a wedding on the 12th must not
      // become the 11th because the server runs in UTC.
      eventDate: inquiry.eventDateLocal
        ? new Date(`${inquiry.eventDateLocal}T12:00`).toISOString()
        : null,
      guestCount: inquiry.guestCount,
      budgetMin: inquiry.budgetMin,
      budgetMax: inquiry.budgetMax,
      location: event.value?.location || vendor.value.city,
      requirements: inquiry.requirements,
      cameFrom: from,
    })
    inquirySent.value = true
    inquiryOpen.value = false
  } catch (e) {
    inquiryError.value = getErrorMessage(e)
  } finally {
    sending.value = false
  }
}

/** The event they came to ask for, when they run one; its date fills the form (VD-14). */
const event = ref(null)
onMounted(async () => {
  const id = signedIn ? vendorSearchEvent(route.query) : null
  if (!id) return
  try {
    const answer = await eventsService.getById(id)
    const found = answer?.data?.data ?? answer?.data ?? answer
    if (!found?.id) return
    event.value = found
    inquiry.eventDateLocal ||= String(found.date || '').slice(0, 10)
  } catch {
    // Not theirs, or gone: the request is sent without an event.
  }
})

onMounted(load)
watch(() => route.params.slug, load)
// Tag names, related articles and the search copy are all per language.
watch(() => route.params.lang, load)

async function load() {
  loading.value = true
  notFound.value = false
  unavailable.value = false

  try {
    const response = await vendorDirectoryService.bySlug(route.params.slug, lang.value)
    vendor.value = response?.data ?? response
    if (movedOn()) return
    tellSeen(vendor.value.slug, 'VIEW', from)
    applyMetadata()
    await loadReviews()
  } catch (e) {
    // 404 covers suspended and rejected as well as never-existed. Saying "this
    // exists but you may not see it" tells a competitor more than it tells
    // anybody else. 410 is a vendor whose plan lapsed: back once it is paid.
    const status = e?.status ?? e?.response?.status
    if (status === 410 || e?.errorCode === 'VENDOR_UNAVAILABLE') unavailable.value = true
    else notFound.value = true
    // Nobody is here, and a search engine is told so (VD-70).
    applySeo({ title: SITE_NAME, noindex: true, type: 'website' })
  } finally {
    loading.value = false
  }
}

/** An address from before, or another trade in it: the same vendor, under the one address they have now. */
function movedOn() {
  const category = (vendor.value?.type || 'OTHER').toLowerCase().replace(/_/g, '-')
  const slug = vendor.value?.slug
  if (!slug || (slug === route.params.slug && category === route.params.category)) return false
  const same = slug === route.params.slug
  router.replace({ name: route.name, params: { ...route.params, category, slug }, query: route.query })
  return !same
}

async function loadReviews() {
  if (!vendor.value?.id) return
  try {
    const [list, summary] = await Promise.all([
      vendorDirectoryService.reviews(vendor.value.id),
      vendorDirectoryService.rating(vendor.value.id),
    ])
    reviews.value = list?.data ?? list ?? []
    rating.value = summary?.data ?? summary ?? null
  } catch {
    reviews.value = []
  }
}

/**
 * Sets the page's title, description and canonical from the server.
 *
 * <p>Read rather than assembled here, so this and the build-time prerender
 * cannot disagree about what the page is called.
 */
async function applyMetadata() {
  try {
    const response = await vendorDirectoryService.seo(route.params.slug, route.params.lang)
    const seo = response?.data ?? response
    if (!seo) return

    applySeo({ ...seo, type: 'website' })
  } catch {
    // A missing title is not worth failing the page over.
  }
}

/** Only the type-specific fields — name, city and description already have
 *  their own place on the page. */
const SHOWN_ELSEWHERE = ['name', 'description', 'city', 'logoKey', 'website', 'instagramUrl']

const detailFields = computed(() => {
  if (!vendor.value) return []
  return vendor.value.fields.filter(field =>
    !SHOWN_ELSEWHERE.includes(field.key) && vendor.value.values[field.key])
})

const reporting = ref('')
const reported = reactive(new Set())

function mediaSrc(key) {
  return publicImageUrl(key)
}

function readable(value) {
  return (value || '').toLowerCase().replace(/_/g, ' ')
}
</script>

<style scoped>
.profile { max-width: 760px; margin: 0 auto; padding: 24px 16px; }

.head { display: flex; gap: 18px; align-items: center; margin-bottom: 24px; }
.head h1 { margin: 0; font-size: 26px; }
.logo { width: 88px; height: 88px; border-radius: 14px; object-fit: cover; }
.meta { margin: 4px 0 0; color: #8a8a8a; font-size: 14px; }
.rating { margin: 6px 0 0; color: #b8954e; font-size: 15px; }
.founder-badge {
  display: inline-block; margin: 6px 0 0; padding: 3px 10px; border-radius: 999px;
  background: #f5ecd7; color: #7a5a12; font-size: 13px; font-weight: 600;
}
.rating-count { color: #8a8a8a; font-size: 12.5px; margin-left: 6px; }

.block { margin-top: 26px; }
.block h2 { margin: 0 0 10px; font-size: 13px; text-transform: uppercase;
  letter-spacing: 0.06em; color: #8a8a8a; }
.description { margin: 0; line-height: 1.6; }

.details { margin: 0; display: grid; gap: 10px 24px; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }
.details dt { font-size: 12px; color: #8a8a8a; }
.details dd { margin: 2px 0 0; }

.tag-chips { display: flex; flex-wrap: wrap; gap: 6px; list-style: none; margin: 8px 0 0; padding: 0; }
.tag-chips a { display: inline-block; padding: 2px 10px; border-radius: 999px; background: #f0efe9;
  color: #4a4a4a; font-size: 12.5px; text-decoration: none; }
.tag-chips a:hover { background: #e6e3d8; }

.related-posts ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.related-posts a { color: var(--brand); font-weight: 600; }
.related-posts p { margin: 2px 0 0; font-size: 14px; color: #6b6b6b; }

.links { display: flex; gap: 16px; }
.links a { color: var(--brand); }

.reviews { list-style: none; margin: 0; padding: 0; }
.reviews li { padding: 14px 0; border-bottom: 1px solid #f0eee8; }
.review-head { display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap; }
.author { font-weight: 600; font-size: 14px; }
.badge { font-size: 11px; padding: 2px 8px; border-radius: 999px; background: #f0efe9; color: #6b6b6b; }
.review-text { margin: 6px 0 0; }
.response { margin: 8px 0 0; padding: 8px 12px; border-radius: 8px; background: #faf8f4; font-size: 14px; }
.how { margin-top: 14px; font-size: 11.5px; color: #8a8a8a; }

.inquiry { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); margin-top: 12px; }
.inquiry .wide { grid-column: 1 / -1; }
.field { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; }
.field input, .field textarea {
  padding: 8px 10px; border: 1px solid #ddd8cf; border-radius: 8px;
  font-size: 14px; font-family: inherit;
}
/* The form takes its colours from the microsite's theme; here, from Ivy's. */
.public-inquiry { --rule: #ddd8cf; --ground: #fff; --ink: #1f2a24; --soft: #6b6b6b; --accent: var(--brand);
  --display: inherit; color: var(--ink); }
.range { display: flex; gap: 8px; }
.range input { width: 100%; }
.hint { grid-column: 1 / -1; margin: 0; font-size: 11.5px; color: #8a8a8a; }
.sent { padding: 10px 14px; border-radius: 8px; background: #e6f2e2; color: #2f6b28; font-size: 14px; }

.btn { padding: 10px 18px; border: 0; border-radius: 10px; background: var(--brand);
  color: var(--on-ivy); font-size: 15px; cursor: pointer; }
.btn:disabled { opacity: 0.5; cursor: default; }
.error { grid-column: 1 / -1; margin: 0; font-size: 13px; color: #a3271f; }

.empty, .state { color: #6b6b6b; text-align: center; padding: 20px 0; }
.link-btn { border: 0; background: none; color: #a09585; cursor: pointer; font-size: 12px; padding: 6px 0 0; }
</style>
