<template>
  <section v-if="orders.length" class="job-card" aria-labelledby="agency-orders">
    <h2 id="agency-orders">{{ t('agencyOrders.title') }}</h2>
    <ul>
      <li v-for="order in orders" :key="order.serviceId" data-testid="agency-order">
        <div>
          <b>{{ order.service }}</b> · {{ order.agency }}
          <small>{{ [order.event, dayText(order.date, locale), [order.arrivesAt, order.endsAt].filter(Boolean).map((time) => time.slice(0, 5)).join(' – '), order.place].filter(Boolean).join(' · ') }}</small>
          <small v-if="!order.open">{{ t('agencyOrders.withdrawn') }}</small>
        </div>
        <RouterLink v-if="order.bookingId" class="btn btn-ghost btn-sm" :to="{ name: 'vendor.job', params: { lang: locale, bookingId: order.bookingId } }">{{ t('agencyOrders.open') }}</RouterLink>
        <button v-else-if="order.open && can('vendor:calendar')" type="button" class="btn btn-primary btn-sm" data-testid="order-receive" @click="start(order)">{{ t('agencyOrders.receive') }}</button>
      </li>
    </ul>
    <BaseModal :open="!!taking" :title="t('agencyOrders.receive')" @close="taking = null">
      <form v-if="taking" id="order-receive" class="fields" @submit.prevent="receive">
        <p>{{ t('agencyOrders.means') }}</p>
        <label>{{ t('agencyOrders.which') }}
          <select v-model="bookingId" data-testid="order-booking">
            <option :value="null">{{ t('agencyOrders.newOne') }}</option>
            <option v-for="one in sameDay" :key="one.id" :value="one.id">{{ one.title || t('deals.booking') }} · {{ termText(one.startsAt, one.endsAt, locale) }}</option>
          </select>
        </label>
        <label v-if="!bookingId && !taking.endsAt">{{ t('agencyOrders.until') }}<input v-model="endsAt" type="time" required data-testid="order-ends" /></label>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
      </form>
      <template #footer>
        <button type="button" class="dialog-btn" @click="taking = null">{{ t('common.cancel') }}</button>
        <button type="submit" form="order-receive" class="dialog-btn dialog-btn--main" :disabled="busy" data-testid="order-take">{{ t('agencyOrders.receive') }}</button>
      </template>
    </BaseModal>
  </section>
</template>

<script setup>
/** Work orders agencies sent, each taken into the calendar once (VD-52). */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import BaseModal from '@/components/ui/BaseModal.vue'
import { dayText } from '@/composables/useAdminNames'
import { usePrivileges } from '@/composables/usePrivileges'
import { getErrorMessage } from '@/services/apiError'
import { vendorJobsService } from '@/services/vendorJobs.service'
import { vendorPortalService } from '@/services/vendorPortal.service'
import { termText } from '@/utils/termText'

const { t, locale } = useI18n()
const router = useRouter()
const { can } = usePrivileges()
const orders = ref([])
const taking = ref(null)
const sameDay = ref([])
const bookingId = ref(null)
const endsAt = ref('')
const busy = ref(false)
const error = ref('')

/** Beside the partners and requests: without them the page still stands. */
onMounted(async () => { orders.value = await vendorJobsService.agencyOrders().catch(() => []) })

async function start(order) {
  bookingId.value = null
  endsAt.value = ''
  error.value = ''
  sameDay.value = []
  taking.value = order
  const day = new Date(`${order.date}T00:00:00`)
  const next = new Date(day)
  next.setDate(next.getDate() + 1)
  const there = await vendorPortalService.calendar(day.toISOString(), next.toISOString()).catch(() => null)
  const taken = new Set(orders.value.map((one) => one.bookingId))
  const found = [there?.data, there?.bookings, there].find(Array.isArray) ?? []
  sameDay.value = found.filter((one) => one.status === 'CONFIRMED' && !taken.has(one.id))
}

async function receive() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const job = await vendorJobsService.receive(taking.value.serviceId, { bookingId: bookingId.value, endsAt: endsAt.value || null, plan: null })
    taking.value = null
    router.push({ name: 'vendor.job', params: { lang: locale.value, bookingId: job.bookingId } })
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped src="./job.css"></style>
<style scoped>
.job-card { margin-bottom: 16px; }
ul { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
li > div { flex: 1 1 220px; min-width: 0; overflow-wrap: anywhere; }
small { display: block; color: var(--ink-3); }
</style>
