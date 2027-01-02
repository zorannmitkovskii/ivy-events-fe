<template>
  <section v-if="failedPage" class="load-failed" role="alert" data-testid="load-failed">
    <h1>{{ words.title }}</h1>
    <p>{{ words.body }}</p>
    <div class="load-failed__actions">
      <button type="button" class="again" @click="openAnew(failedPage)">{{ words.again }}</button>
      <!-- Plain links: a new document, whatever did not load in this one. -->
      <a v-if="isDesign" :href="`/${lang}/designs`">{{ words.designs }}</a>
      <a v-else-if="!isGuest" :href="`/${lang}`">{{ words.home }}</a>
    </div>
  </section>
</template>

<script setup>
/** A page's files did not come, also after one reload (utils/chunkReload.js, ST-01). */
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { failedPage, openAnew } from '@/utils/chunkReload'
import { isGuestPage } from '@/utils/invitationPageKey'

// Written here, not in the language files: those may be what did not load.
const WORDS = {
  mk: { title: 'Страницата не се вчита', body: 'Ова обично трае кратко. Зачуваните нацрти се на своето место.', again: 'Обиди се повторно', designs: 'Назад кон дизајните', home: 'Кон почетната' },
  en: { title: 'The page did not load', body: 'This is usually brief. Your saved drafts are where you left them.', again: 'Try again', designs: 'Back to the designs', home: 'To the home page' },
  sq: { title: 'Faqja nuk u ngarkua', body: 'Zakonisht zgjat pak. Draftet e ruajtura janë në vendin e tyre.', again: 'Provo përsëri', designs: 'Kthehu te dizajnet', home: 'Te faqja kryesore' },
}
const router = useRouter()
const route = computed(() => router.resolve(failedPage.value))
const lang = computed(() => (Object.hasOwn(WORDS, route.value.params.lang || '') ? route.value.params.lang : 'mk'))
const words = computed(() => WORDS[lang.value])
/** Somebody's own invitation leads its guests nowhere else; a design's example leads to the others. */
const isGuest = computed(() => isGuestPage(route.value))
const isDesign = computed(() => route.value.name === 'weddingInvitation' && !route.value.query.eventId)
</script>

<style scoped>
.load-failed {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 12px;
  padding: 24px;
  overflow: auto;
  background: var(--paper, #fafaf5);
  color: var(--ink, #142019);
  text-align: center;
}

.load-failed h1 { margin: 0; font-size: 28px; line-height: 1.2; }
.load-failed p { margin: 0; max-width: 40ch; line-height: 1.5; }
.load-failed__actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-top: 12px; }

.load-failed__actions > * {
  display: inline-flex;
  align-items: center;
  min-height: 48px;
  padding: 0 22px;
  border: 1px solid var(--ivy, #1e3d30);
  border-radius: 999px;
  background: none;
  color: inherit;
  font: inherit;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}

.load-failed__actions .again { background: var(--ivy, #1e3d30); color: var(--on-ivy, #fff); }
</style>
