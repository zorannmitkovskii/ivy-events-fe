<template>
  <div>
    <PageHead :title="t('vendorAgencies.title')" :subtitle="t('vendorAgencies.subtitle')" />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="!partners && !error" class="muted">{{ t('common.loading') }}</p>
    <button v-if="!partners && error" type="button" class="btn btn-ghost btn-sm" @click="load">{{ t('directory.retry') }}</button>

    <template v-if="partners">
      <section class="card group" aria-labelledby="agencies-partners">
        <h2 id="agencies-partners">{{ t('vendorAgencies.partners') }}</h2>
        <p v-if="!partners.length" class="muted">{{ t('vendorAgencies.none') }}</p>
        <ul>
          <li v-for="one in partners" :key="one.id" data-testid="partner">
            <div>
              <b>{{ one.agencyName }}</b>
              <small>{{ one.status === 'INVITED' ? t('vendorAgencies.invited', { date: momentText(one.invitedAt, locale) }) : t('vendorAgencies.since', { date: momentText(one.answeredAt, locale) }) }}</small>
              <small v-if="one.status === 'INVITED'">{{ t('vendorAgencies.means') }}</small>
            </div>
            <div class="tools">
              <template v-if="one.status === 'INVITED'">
                <button type="button" class="btn btn-primary btn-sm" :disabled="busy" data-testid="partner-accept" @click="run(() => vendorAgenciesService.answer(one.id, true))">{{ t('vendorAgencies.accept') }}</button>
                <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" data-testid="partner-decline" @click="run(() => vendorAgenciesService.answer(one.id, false))">{{ t('vendorAgencies.decline') }}</button>
              </template>
              <template v-else>
                <button type="button" class="btn btn-ghost btn-sm" data-testid="partner-prices" @click="pricing = one">{{ t('partnerPrices.open') }}</button>
                <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" data-testid="partner-end" @click="end(one)">{{ t('vendorAgencies.end') }}</button>
              </template>
            </div>
          </li>
        </ul>
      </section>
    </template>
    <PartnerPricesDialog :partner="pricing" @close="pricing = null" />
  </div>
</template>

<script setup>
/** The agencies this business works with. Nothing here says what an agency wrote about it (VD-46). */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import PartnerPricesDialog from '@/components/vendor/PartnerPricesDialog.vue'
import { momentText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { getErrorMessage } from '@/services/apiError'
import { vendorAgenciesService } from '@/services/vendorAgencies.service'

const { t, locale } = useI18n()
const partners = ref(null)
const pricing = ref(null)
const error = ref('')
const busy = ref(false)

onMounted(load)

async function load() {
  error.value = ''
  try {
    partners.value = await vendorAgenciesService.list()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}

async function run(action) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    partners.value = await action()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

async function end(one) {
  if (await confirmDialog(t('vendorAgencies.confirmEnd', { name: one.agencyName }), { danger: true })) await run(() => vendorAgenciesService.end(one.id))
}
</script>

<style scoped>
.card { padding: 16px 18px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
.group { margin-bottom: 14px; }
.group h2 { margin: 0 0 4px; font-size: 18px; }
.group ul { margin: 0; padding: 0; list-style: none; }
.group li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; min-height: 52px; padding: 10px 0; border-top: 1px solid var(--line); }
.group li > :first-child { flex: 1 1 240px; min-width: 0; overflow-wrap: anywhere; }
.group small { display: block; color: var(--ink-3); font-size: 14px; }
.tools { display: flex; flex-wrap: wrap; gap: 8px; }
.tools .btn { min-height: 44px; }
.muted { color: var(--ink-3); }
.error { color: var(--rose-ink); }
</style>
