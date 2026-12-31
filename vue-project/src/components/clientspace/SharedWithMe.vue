<template>
  <section v-if="spaces.length" class="shared" data-testid="shared-with-me">
    <h2>{{ t('clientSpace.sharedWithYou') }}</h2>
    <ul>
      <li v-for="space in spaces" :key="space.id">
        <RouterLink :to="`/${locale}/shared/${space.id}`"><b>{{ space.title }}</b><small>{{ [space.date && dayText(space.date, locale), space.agency].filter(Boolean).join(' · ') }}</small></RouterLink>
      </li>
    </ul>
  </section>
</template>

<script setup>
/** The events an agency shares with the signed-in person; nothing at all when there are none (AG-75). */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { dayText } from '@/composables/useAdminNames'
import { clientSpacesService } from '@/services/clientSpaces.service'

const { t, locale } = useI18n()
const spaces = ref([])

onMounted(async () => {
  try {
    const found = (await clientSpacesService.mine())?.data
    spaces.value = Array.isArray(found) ? found : []
  } catch {
    /* A shortcut only: the page it stands on works without it. */
  }
})
</script>

<style scoped>
.shared { display: grid; gap: 10px; margin-bottom: 20px; }
.shared h2 { margin: 0; font-size: 18px; }
.shared ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: 10px; margin: 0; padding: 0; list-style: none; }
.shared a { display: grid; gap: 4px; min-height: 44px; padding: 14px 16px; border: 1px solid var(--line, #ddd); border-radius: 14px; background: var(--card); color: inherit; text-decoration: none; overflow-wrap: anywhere; }
.shared a:hover, .shared a:focus-visible { border-color: var(--brand); }
.shared small { color: var(--ink-3); font-size: 14px; }
</style>
