<template>
  <SitePage>
    <section class="page-hero">
      <div class="wrap">
        <Breadcrumb :current="$t('faq.title')" />
        <h1>{{ $t('faq.heroTitle') }}</h1>
        <p class="lead">{{ $t('faq.heroLead') }}</p>
      </div>
    </section>

    <section
      v-for="group in groups"
      :key="group.key"
      class="section"
      style="padding: 0 0 56px"
    >
      <div class="wrap">
        <div class="split">
          <div class="section-head" style="margin: 0">
            <h2>{{ groupTitle(group.key) }}</h2>
          </div>
          <div>
            <FaqItem
              v-for="item in group.items"
              :key="item.id"
              :item-id="item.id"
              :question="item.question"
              :answer="item.answer"
              :open="opened.has(item.id)"
              @toggle="toggle(item.id)"
            >
              <router-link v-if="item.link" class="answer-link" data-testid="answer-link" :to="answerTo(item.link)">{{ item.link.text }}</router-link>
              <!-- The sums are never typed here: they are read from the same
                   packages the price cards show. -->
              <div v-if="item.prices" class="prices" data-testid="faq-prices">
                <b>{{ $t('faq.pricesFor') }}</b>
                <ul>
                  <li v-for="category in item.prices" :key="category">
                    <router-link :to="{ name: 'packages', params: { lang }, query: { category: categorySlug(category) } }">
                      <span>{{ $t(categoryLabelKey(category)) }}</span>
                      <span v-if="cheapestPackage(category)" class="amount">{{ priceLabel(category) }}</span>
                    </router-link>
                  </li>
                </ul>
              </div>
            </FaqItem>
          </div>
        </div>
      </div>
    </section>

    <section class="section final">
      <div class="wrap">
        <div>
          <h2>{{ $t('faq.noAnswerTitle') }}</h2>
          <p>{{ $t('faq.noAnswerBody') }}</p>
        </div>
        <router-link class="btn btn-primary" :to="{ name: 'contact', params: { lang } }">
          {{ $t('faq.noAnswerCta') }}
        </router-link>
      </div>
    </section>
  </SitePage>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import SitePage from '@/layouts/SitePage.vue'
import Breadcrumb from '@/components/ui/Breadcrumb.vue'
import FaqItem from '@/components/cards/FaqItem.vue'
import { faqService } from '@/services/faq.service'
import { cheapestPackage, loadPackages, packagesOf, priceText } from '@/composables/usePackagePrices'
import { answeredQuestions, generalValues, PARTY_CATEGORIES, withGalleryQuestion } from '@/utils/packagePrice'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'
import { categorySlug } from '@/utils/designSeo.js'

/** The three people ask first, above the groups they belong to. */
const TOP = ['payment', 'edit-after-sending', 'photos']
/** The order the design lists them in; anything else follows, in place. */
const GROUP_ORDER = ['invitations', 'pricing', 'guests']

const { tm, t, te } = useI18n()
const route = useRoute()
const router = useRouter()
const lang = computed(() => route.params.lang || 'mk')

const builtIn = computed(() => tm('faqPageFaqs') || [])

/** Two packages bought together: the sum is worked out, so it is here once both prices are read. */
const withGallery = computed(() => {
  const item = withGalleryQuestion(tm('priceOverview.withGallery'), packagesOf('WEDDING'), packagesOf('GALLERY'), lang.value)
  return item ? [{ ...item, id: 'wedding-with-gallery', group: 'pricing', link: { path: 'packages', text: t('priceOverview.title') } }] : []
})

/** What it costs and what is in which package; each is here once its sums are read. */
const priceQuestions = computed(() => {
  const values = generalValues(packagesOf, lang.value)
  return (tm('faqPagePrices') || []).flatMap((item) => answeredQuestions([item], values)
    .map((answered) => ({ ...answered, id: item.id, group: 'pricing', link: { path: 'packages', text: t('priceOverview.title') } })))
})

/** What the packages' functions do and which package has them, with the prices of the packages. */
const featureQuestions = computed(() => {
  const values = generalValues(packagesOf, lang.value)
  return (tm('faqPageFeatures') || []).flatMap((item) => answeredQuestions([item], values)
    .map((answered) => ({ ...answered, id: item.id, group: 'guests', link: item.link })))
})

/** Where an answer's link leads: a page (`qr-galerija`) or a place on the home page (`#demo`). */
const answerTo = ({ path }) => (path.startsWith('#') ? { path: `/${lang.value}`, hash: path } : `/${lang.value}/${path}`)

const priceLabel = (category) => t('faq.from', { price: priceText(cheapestPackage(category), lang.value) })

/*
  The questions written in the admin's FAQ (for this language or for every
  language) follow the built-in ones, each in the section the admin chose.
  Until now the admin's list was saved and shown nowhere. If the call fails
  the page still has its built-in questions, so a failure stays quiet.
*/
const adminItems = ref([])

async function loadAdminItems() {
  try {
    const data = await faqService.listActive(lang.value)
    adminItems.value = (Array.isArray(data) ? data : [])
      .filter((item) => item?.question && item?.answer)
      .map((item, index) => ({
        id: `q-${item.id ?? index}`, question: item.question, answer: item.answer, group: item.groupKey || undefined,
      }))
  } catch {
    adminItems.value = []
  }
}

function groupTitle(key) {
  if (key === 'top') return t('faq.top')
  return te(`faq.groups.${key}`) ? t(`faq.groups.${key}`) : t('faq.groups.other')
}

const groups = computed(() => {
  const all = [...builtIn.value, ...featureQuestions.value, ...priceQuestions.value, ...withGallery.value, ...adminItems.value]
  const top = TOP.map((id) => all.find((item) => item.id === id)).filter(Boolean)
  const byKey = new Map()

  for (const item of all) {
    if (top.includes(item)) continue
    const key = item.group || GROUP_ORDER[0]
    if (!byKey.has(key)) byKey.set(key, [])
    byKey.get(key).push(item)
  }

  // A question tagged with a group nobody listed still has to appear, so the
  // known order comes first and whatever is left follows rather than vanishing.
  const keys = [...GROUP_ORDER.filter((k) => byKey.has(k)), ...[...byKey.keys()].filter((k) => !GROUP_ORDER.includes(k))]

  return [
    ...(top.length ? [{ key: 'top', items: top }] : []),
    ...keys.map((key) => ({ key, items: byKey.get(key) })),
  ]
})

/** The question a link leads to, if it is one of ours. */
const linked = computed(() => {
  const id = decodeURIComponent((route.hash || '').slice(1))
  return groups.value.some((group) => group.items.some((item) => item.id === id)) ? id : null
})

const opened = ref(new Set([linked.value || TOP[0]]))

function toggle(id) {
  const next = new Set(opened.value)
  const closed = next.delete(id)
  if (!closed) next.add(id)
  opened.value = next
  // The address follows what is read, so a reload opens the same answer. The
  // page stays where it is (`keepPlace`, router scrollBehavior).
  if (closed && linked.value !== id) return
  router.replace({ query: route.query, hash: closed ? '' : `#${id}`, state: { keepPlace: true } })
}

let mounted = false
async function showLinked() {
  if (!linked.value || (mounted && opened.value.has(linked.value))) return
  opened.value = new Set([...opened.value, linked.value])
  await nextTick()
  // Honours the question's scroll-margin-top, so the sticky header is clear of it.
  document.getElementById(linked.value)?.scrollIntoView?.({ block: 'start' })
}

watch(linked, showLinked)
watch(lang, loadAdminItems)
onMounted(() => {
  showLinked()
  mounted = true
  loadAdminItems()
  // Without a price the link still leads to the packages.
  new Set(['WEDDING', 'GALLERY', ...PARTY_CATEGORIES, ...builtIn.value.flatMap((item) => item.prices || [])]).forEach((category) => loadPackages(category).catch(() => {}))
})
</script>

<style scoped>
.answer-link {
  display: inline-block;
  margin-top: 10px;
  font-weight: 600;
  color: var(--ivy);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.prices {
  margin-top: 16px;
  color: var(--ink);
}

.prices b {
  font-weight: 600;
}

.prices ul {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}

.prices a {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 0 16px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--card);
  color: var(--ink);
  font-weight: 600;
  text-decoration: none;
}

.prices a:hover {
  border-color: var(--ivy);
}

.prices .amount {
  color: var(--ink-2);
  font-weight: 400;
}
</style>
