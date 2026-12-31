<template>
  <div>
    <PageHead :title="t('gift.admin.title')" :subtitle="t('gift.admin.subtitle')" />

    <p v-if="offer" class="muted intro" data-testid="gift-sales">
      {{ t(!offer.enabled ? 'gift.admin.off' : offer.salesOpen ? 'gift.admin.open' : 'gift.admin.closed') }}
      <router-link v-if="offer.canBuy" :to="{ name: 'gift', params: { lang } }">{{ t('gift.admin.buy') }} →</router-link>
    </p>

    <div class="toolbar">
      <div class="filters-row" role="group" :aria-label="t('gift.admin.th.status')">
        <button v-for="option in SHOW" :key="option" type="button" :aria-pressed="show === option" :data-testid="`show-${option}`" @click="choose(option)">
          {{ t(`gift.admin.show.${option}`) }}
        </button>
      </div>
      <form class="find" role="search" @submit.prevent="search">
        <input v-model="email" type="search" maxlength="254" :placeholder="t('gift.admin.search')" :aria-label="t('gift.admin.search')" data-testid="gift-search" />
      </form>
    </div>

    <p class="notice" role="status" data-testid="gift-notice">{{ notice }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <p v-if="loading" class="empty">{{ t('common.loading') }}</p>
    <p v-else-if="!rows.length" class="empty">{{ t('gift.admin.empty') }}</p>

    <template v-else>
      <div class="card tbl-card">
        <table class="tbl" data-testid="gifts-table">
          <caption class="sr-only">{{ t('gift.admin.title') }}</caption>
          <thead>
            <tr>
              <th v-for="column in COLUMNS" :key="column" scope="col">{{ t(`gift.admin.th.${column}`) }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="gift in rows" :key="gift.id" :data-testid="`gift-${gift.id}`">
              <td>{{ gift.buyerName || '—' }}<span class="block small muted">{{ gift.buyerEmail }}</span><span v-if="gift.paidAt" class="block small muted">{{ t('gift.admin.th.bought') }}: {{ giftDay(gift.paidAt) }}</span></td>
              <td>{{ gift.recipientNames || '—' }}<span class="block small muted">{{ gift.recipientEmail }}</span><span v-if="gift.sentAt || gift.sendOn" class="block small muted">{{ sentText(gift) }}</span></td>
              <td>{{ packageName(gift.packageType) }}<span class="block small muted">{{ giftMoney(gift.amount, gift.currency, locale) }}</span></td>
              <td class="nowrap"><code v-if="gift.codeEndsIn">••••{{ gift.codeEndsIn }}</code><template v-else>—</template></td>
              <td><span class="chip" :class="tone(gift.status)">{{ t(`gift.admin.status.${gift.status}`) }}</span><span v-if="gift.usedAt" class="block small muted">{{ giftDay(gift.usedAt) }}</span></td>
              <td class="nowrap">{{ giftDay(gift.validUntil) || '—' }}</td>
              <td class="actions">
                <button v-if="gift.codeEndsIn && gift.buyerEmail" type="button" class="act" :disabled="busy === gift.id" data-testid="send-buyer" @click="send(gift, 'BUYER')">{{ t('gift.admin.sendBuyer') }}</button>
                <button v-if="gift.status === 'ACTIVE' && gift.recipientEmail" type="button" class="act" :disabled="busy === gift.id" data-testid="send-couple" @click="send(gift, 'COUPLE')">{{ t('gift.admin.sendCouple') }}</button>
                <button v-if="OPEN.includes(gift.status)" type="button" class="act" :disabled="busy === gift.id" data-testid="extend" @click="openExtend(gift)">{{ t('gift.admin.extend') }}</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="pages > 1" class="pager">
        <button type="button" :disabled="page === 0" @click="go(page - 1)">{{ t('adminPayments.previous') }}</button>
        <span>{{ t('adminPayments.pageOf', { page: page + 1, pages }) }}</span>
        <button type="button" :disabled="page + 1 >= pages" @click="go(page + 1)">{{ t('adminPayments.next') }}</button>
      </div>
    </template>

    <BaseModal :open="Boolean(extending)" :title="t('gift.admin.extendTitle')" @close="extending = null">
      <form id="gift-extend" class="extend" novalidate @submit.prevent="extend">
        <label for="gift-until">{{ t('gift.admin.extendUntil') }}</label>
        <input id="gift-until" v-model="until" type="date" :min="extending?.validUntil" data-testid="gift-until" />
        <p v-if="extendError" class="error" role="alert">{{ extendError }}</p>
      </form>
      <template #footer>
        <button type="button" class="act" @click="extending = null">{{ t('gift.admin.cancel') }}</button>
        <button type="submit" form="gift-extend" class="act act--main" :disabled="Boolean(busy)" data-testid="gift-extend-save">{{ t('gift.admin.save') }}</button>
      </template>
    </BaseModal>
  </div>
</template>

<script setup>
import { useAdminNames } from '@/composables/useAdminNames'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useGiftOffer } from '@/composables/useGiftOffer'
import { giftsService } from '@/services/gifts.service'
import { getErrorMessage } from '@/services/apiError'
import { giftDay, giftMoney } from '@/utils/gift'

/** The gifts bought (TD-21 §4.4). The server sends only the end of a code, never the whole. */
const SHOW = ['ALL', 'ACTIVE', 'SENT', 'USED', 'EXPIRED', 'UNPAID']
const COLUMNS = ['buyer', 'couple', 'package', 'code', 'status', 'until', 'actions']
/** An unused code, whose last day can be moved. */
const OPEN = ['ACTIVE', 'HELD', 'EXPIRED']
const PAGE_SIZE = 25

const { t, locale } = useI18n()
const { packageName } = useAdminNames()
const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')
const { offer, load: loadOffer } = useGiftOffer()

const show = ref('ALL')
const email = ref('')
const rows = ref([])
const page = ref(0)
const total = ref(0)
const loading = ref(true)
const error = ref('')
const notice = ref('')
const busy = ref('')
const pages = computed(() => Math.ceil(total.value / PAGE_SIZE) || 1)

onMounted(() => {
  loadOffer()
  load()
})

async function load() {
  loading.value = true
  error.value = ''
  try {
    const body = await giftsService.list({ show: show.value, email: email.value.trim(), page: page.value, size: PAGE_SIZE })
    rows.value = body?.content ?? []
    total.value = body?.totalElements ?? body?.page?.totalElements ?? rows.value.length
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    loading.value = false
  }
}

function choose(option) {
  show.value = option
  search()
}

function search() {
  page.value = 0
  notice.value = ''
  load()
}

function go(next) {
  page.value = next
  load()
}

function put(gift) {
  rows.value = rows.value.map((row) => (row.id === gift.id ? gift : row))
}

async function send(gift, to) {
  busy.value = gift.id
  notice.value = ''
  error.value = ''
  try {
    put(await giftsService.send(gift.id, to))
    notice.value = t('gift.admin.sentAgain')
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = ''
  }
}

const extending = ref(null)
const until = ref('')
const extendError = ref('')

function openExtend(gift) {
  extending.value = gift
  until.value = gift.validUntil || ''
  extendError.value = ''
}

async function extend() {
  const gift = extending.value
  if (!until.value || until.value <= gift.validUntil) {
    extendError.value = t('gift.admin.badDay')
    return
  }
  busy.value = gift.id
  try {
    const moved = await giftsService.extend(gift.id, until.value)
    put(moved)
    notice.value = t('gift.admin.extended', { day: giftDay(moved.validUntil) })
    extending.value = null
  } catch (failure) {
    extendError.value = failure?.validationErrors?.until ? t('gift.admin.badDay') : getErrorMessage(failure)
  } finally {
    busy.value = ''
  }
}

function sentText(gift) {
  return gift.sentAt ? `${t('gift.admin.th.sent')}: ${giftDay(gift.sentAt)}` : t('gift.admin.planned', { day: giftDay(gift.sendOn) })
}

function tone(status) {
  if (status === 'ACTIVE' || status === 'USED') return 'ok'
  return status === 'WAITING_PAYMENT' || status === 'HELD' ? 'wait' : 'no'
}
</script>

<style scoped>
.intro { margin: 0 0 14px; font-size: 14px; }
.intro a { color: var(--brand); text-decoration: underline; }
.toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
.filters-row { display: flex; flex-wrap: wrap; gap: 8px; }
.filters-row button { min-height: 44px; padding: 7px 14px; border: 1px solid var(--line); border-radius: 999px; background: var(--card); color: var(--ink-2); font-size: 14px; }
.filters-row button[aria-pressed='true'] { border-color: var(--ivy); background: var(--ivy); color: var(--on-ivy); }
.filters-row button:focus-visible, .act:focus-visible { outline: 2px solid var(--ivy); outline-offset: 2px; }
.find input { min-height: 44px; min-width: 240px; box-sizing: border-box; padding: 8px 12px; border: 1px solid var(--line); border-radius: 9px; background: var(--surface); color: var(--ink); font: inherit; font-size: 14px; }
.notice { margin: 0 0 12px; font-size: 14px; color: var(--moss); }
.notice:empty { display: none; }
.error { font-size: 14px; color: var(--error); }
.tbl-card { overflow-x: auto; }
.nowrap { white-space: nowrap; }
.block { display: block; }
.small { font-size: 12.5px; }
.tbl .actions { display: table-cell; width: 215px; }
.actions .act { width: 100%; }
.act { display: block; min-height: 34px; margin: 0 0 4px; padding: 5px 12px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--ink); font: inherit; font-size: 13px; cursor: pointer; }
.act:disabled { opacity: 0.55; cursor: progress; }
.act--main { background: var(--ivy); border-color: var(--ivy); color: var(--on-ivy); }
.extend { display: grid; gap: 8px; }
.extend input { min-height: 44px; padding: 8px 12px; border: 1px solid var(--line); border-radius: 9px; font: inherit; }
.pager { display: flex; align-items: center; justify-content: center; gap: 14px; margin-top: 16px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
