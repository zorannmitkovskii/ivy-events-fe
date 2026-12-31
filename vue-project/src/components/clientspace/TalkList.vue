<template>
  <ul class="talks">
    <li v-for="talk in talks" :key="talk.id" data-testid="talk">
      <button type="button" class="talk" :class="{ unread: talk.unread }" :aria-expanded="opened === talk.id" @click="$emit('open', opened === talk.id ? null : talk.id)">
        <span>{{ t(`clientTalks.kind.${talk.kind}`) }}: {{ talk.title }}<small>{{ [talk.people.map((one) => one.name).join(', '), talk.lastAt && momentText(talk.lastAt, locale)].filter(Boolean).join(' · ') }}</small></span>
        <b v-if="talk.unread">{{ t('clientTalks.new') }}</b>
      </button>
      <slot v-if="opened === talk.id" :talk="talk" />
    </li>
  </ul>
</template>

<script setup>
/** Conversations by what they are about, the one spoken in last first (AG-78). */
import { useI18n } from 'vue-i18n'
import { momentText } from '@/composables/useAdminNames'

defineProps({ talks: { type: Array, required: true }, opened: { type: String, default: null } })
defineEmits(['open'])
const { t, locale } = useI18n()
</script>

<style scoped>
.talks { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; width: 100%; margin: 0; padding: 0; list-style: none; }
.talks > li { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding: 6px 12px; border: 1px solid var(--line, #ddd); border-radius: 12px; }
.talk { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; padding: 4px 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.talk.unread span { font-weight: 600; }
.talk small { display: block; color: var(--ink-3); font-size: 13.5px; font-weight: 400; }
.talk b { flex: none; padding: 2px 10px; border-radius: 999px; background: var(--brand); color: var(--on-ivy); font-size: 13px; }
</style>
