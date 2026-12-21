<template>
  <main class="pass">
    <p v-if="loading" role="status">{{ t('common.loading') }}</p>

    <section v-else-if="pass" class="card" data-testid="entry-pass">
      <p class="event">{{ pass.eventName }}</p>
      <h1>{{ pass.names.join(', ') }}</h1>
      <img v-if="qr" :src="qr" :alt="t('entryPass.qrAlt')" data-testid="entry-qr" />
      <p>{{ t('entryPass.hint') }}</p>
    </section>

    <section v-else class="card" role="alert" data-testid="entry-refused">
      <h1>{{ t('entryPass.refusedTitle') }}</h1>
      <p>{{ t('entryPass.refused') }}</p>
    </section>
  </main>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { guestLinksService } from '@/services/guestLinks.service'

/** The guest's QR code for the door. A screenshot of it works just as well. */
const { t } = useI18n()
const route = useRoute()

const loading = ref(true)
const pass = ref(null)
const qr = ref('')

onMounted(async () => {
  try {
    const opened = await guestLinksService.entry(String(route.query.c || ''))
    const QRCode = await import('qrcode')
    qr.value = await QRCode.toDataURL(opened.token, { width: 640, margin: 3 })
    pass.value = opened
  } catch {
    pass.value = null
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.pass {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 20px;
  background: #faf7f2;
  color: #2f2b26;
}
.card { width: min(420px, 100%); text-align: center; }
.card h1 { margin: 4px 0 16px; font-size: 24px; }
.card p { margin: 0; }
.event { color: #6f665c; }
.card img { width: 100%; height: auto; margin-bottom: 12px; border-radius: 14px; }
</style>
