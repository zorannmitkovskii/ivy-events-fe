<template>
  <div class="share-apps">
    <a class="share-app" :href="whatsapp" target="_blank" rel="noopener noreferrer" data-testid="share-whatsapp">
      <i class="bi bi-whatsapp" aria-hidden="true"></i> WhatsApp
    </a>
    <a class="share-app" :href="viber" data-testid="share-viber">
      <i class="bi bi-chat-dots" aria-hidden="true"></i> Viber
    </a>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { viberHref, whatsappHref } from '@/utils/guestMessage'

/** Opens the person's own WhatsApp or Viber with the invitation written; they pick who gets it. */
const props = defineProps({ url: { type: String, required: true } })

const { t } = useI18n()
const whatsapp = computed(() => whatsappHref(t('invitationLinks.shareText'), props.url))
const viber = computed(() => viberHref(t('invitationLinks.shareText'), props.url))
</script>

<style scoped>
.share-apps { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 12px; }
.share-app {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px; flex: 1 1 130px;
  min-height: 44px; padding: 8px 16px; border: 1px solid #b9b9b9; border-radius: 12px;
  background: #fff; color: #1a1a1a; font-size: 15px; font-weight: 600; text-decoration: none;
}
.share-app:focus-visible { outline: 3px solid #1a1a1a; outline-offset: 2px; }
</style>
