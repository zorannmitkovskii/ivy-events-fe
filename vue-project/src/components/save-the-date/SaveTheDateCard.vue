<template>
  <!-- Only for somebody who has made one; also before their first event. -->
  <section v-if="pages.length" class="std-overview" data-testid="std-overview">
    <p v-if="notice" class="std-notice" role="status">{{ notice }}</p>
    <p v-if="failure" class="std-failure" role="alert">{{ failure }}</p>
    <SaveTheDateList v-model:pages="pages" :lang="locale" @edit="edit" @said="notice = $event" @failed="failure = $event" />
  </section>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import SaveTheDateList from '@/components/save-the-date/SaveTheDateList.vue'
import { saveTheDateService } from '@/services/saveTheDate.service'

/** The "Save the Date" pages on the dashboard (TD-19 §5). */
const { locale } = useI18n()
const router = useRouter()
const pages = ref([])
const notice = ref('')
const failure = ref('')

const edit = (page) => router.push({ path: `/${locale.value}/save-the-date`, query: { edit: page.id } })

onMounted(async () => {
  // An extra on the dashboard: without it the rest is shown as always.
  try { pages.value = await saveTheDateService.mine() || [] } catch { pages.value = [] }
})
</script>

<style scoped>
.std-overview { margin: 24px 0; }
.std-overview :deep(.std-list > h2) { font-size: 22px; }
</style>
