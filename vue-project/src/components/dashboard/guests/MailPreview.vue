<template>
  <div class="mail-preview" data-testid="mail-preview">
    <p><b>{{ t('guestMail.reach', { n: preview.withEmail }) }}</b></p>
    <ul v-if="preview.withoutEmail || preview.off || preview.recentlyReminded">
      <li v-if="preview.withoutEmail">{{ t('guestMail.withoutEmail', { n: preview.withoutEmail }) }}</li>
      <li v-if="preview.off">{{ t('guestMail.off', { n: preview.off }) }}</li>
      <li v-if="preview.recentlyReminded">{{ t('guestLink.remind.recently', { n: preview.recentlyReminded }) }}</li>
    </ul>
    <template v-if="shown">
      <div v-if="preview.samples.length > 1" class="langs" role="group" :aria-label="t('guestMail.language')">
        <button v-for="one in preview.samples" :key="one.language" type="button" :aria-pressed="one === shown" @click="language = one.language">
          {{ t(`guestMail.lang.${one.language}`) }} ({{ one.guests }})
        </button>
      </div>
      <p class="subject">{{ t('guestMail.subject') }}: <b>{{ shown.subject }}</b></p>
      <iframe sandbox="" :srcdoc="shown.html" :title="t('guestMail.content')"></iframe>
    </template>
  </div>
</template>

<script setup>
/** Who a mail goes to and what they read, before it goes (AG-102). */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps({ preview: { type: Object, required: true } })
const { t } = useI18n()
const language = ref('')
const shown = computed(() => props.preview.samples.find((one) => one.language === language.value) || props.preview.samples[0])
</script>

<style scoped>
.mail-preview { display: grid; gap: 10px; min-width: 0; width: 100%; font-size: 14px; }
p, ul { margin: 0; overflow-wrap: anywhere; }
ul { padding-left: 18px; }
.langs { display: flex; flex-wrap: wrap; gap: 8px; }
.langs button { min-height: 44px; padding: 0 14px; border: 1px solid var(--line, #ddd); border-radius: 999px; background: none; color: inherit; font: inherit; cursor: pointer; }
.langs button[aria-pressed='true'] { border-color: currentColor; font-weight: 700; }
iframe { width: 100%; height: 240px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: #fff; }
</style>
