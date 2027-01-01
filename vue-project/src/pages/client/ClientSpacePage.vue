<template>
  <div class="client-page ivy-site">
    <header>
      <RouterLink :to="`/${locale}/shared`" class="home"><span class="ivy-logo" role="img" aria-label="Ivy Events"></span></RouterLink>
      <button type="button" class="btn btn-ghost btn-sm" @click="leave">{{ t('clientSpace.signOut') }}</button>
    </header>

    <main>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <template v-if="spaceId">
        <p v-if="spaces.length > 1" class="other">
          <label>{{ t('clientSpace.choose') }}
            <select :value="spaceId" data-testid="space-choice" @change="router.push(`/${locale}/shared/${$event.target.value}`)">
              <option v-for="space in spaces" :key="space.id" :value="space.id">{{ [space.title, space.agency].join(' · ') }}</option>
            </select></label>
        </p>
        <div v-if="gone" class="gone" data-testid="space-gone">
          <h1>{{ t('clientSpace.goneTitle') }}</h1>
          <p>{{ t('clientSpace.goneBody') }}</p>
        </div>
        <template v-else-if="view">
          <h1>{{ view.title }}</h1>
          <p v-if="view.date" class="when">{{ dayText(view.date, locale) }}</p>
          <ClientSpaceView :view="view" :busy="busy" @offer="offer" @document="document" @file="file" @price="acceptPrice" @invoice="invoice" @payments="payments" @ask-guest="askGuest" @withdraw-guest="withdrawGuest">
            <template #offer="{ one }"><OfferAnswer :key="one.offer.id" :one="one" :may="view.level === 'DECIDE'" :busy="busy" @accept="accept" @return="giveBack" /></template>
            <template #approval="{ one }"><ApprovalAnswer v-if="one.open" :key="one.id" :may="view.level === 'DECIDE'" :busy="busy" @answer="(yes, comment) => decide(one, yes, comment)" /></template>
            <SpaceTalks :space-id="spaceId" />
          </ClientSpaceView>
        </template>
        <p v-else-if="!error" role="status">{{ t('common.loading') }}</p>
      </template>
      <template v-else>
        <h1>{{ t('clientSpace.sharedWithYou') }}</h1>
        <SharedWithMe v-if="spaces.length" />
        <p v-else-if="loaded">{{ t('clientSpace.noneShared') }}</p>
      </template>
    </main>
  </div>
</template>

<script setup>
/** The page of somebody an agency let in to see their event. It has no panel around it: nothing else is theirs here (AG-76). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import ApprovalAnswer from '@/components/clientspace/ApprovalAnswer.vue'
import ClientSpaceView from '@/components/clientspace/ClientSpaceView.vue'
import OfferAnswer from '@/components/clientspace/OfferAnswer.vue'
import SharedWithMe from '@/components/clientspace/SharedWithMe.vue'
import SpaceTalks from '@/components/clientspace/SpaceTalks.vue'
import { dayText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { saveBlob } from '@/composables/useGuestImport'
import { getErrorMessage } from '@/services/apiError'
import { logout } from '@/services/auth.service'
import { clientSpacesService } from '@/services/clientSpaces.service'
import { formatMoney } from '@/utils/agencyFormat'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()

const spaceId = computed(() => route.params.spaceId)
const spaces = ref([])
const loaded = ref(false)
const view = ref(null)
const gone = ref(false)
const error = ref('')
const busy = ref(false)

watch(spaceId, load, { immediate: true })

async function load() {
  const asked = spaceId.value
  view.value = null
  gone.value = false
  error.value = ''
  try {
    const list = (await clientSpacesService.mine())?.data ?? []
    if (asked !== spaceId.value) return
    spaces.value = list
    loaded.value = true
    if (!asked && list.length === 1) {
      await router.replace(`/${locale.value}/shared/${list[0].id}`)
    } else if (asked) {
      const seen = (await clientSpacesService.open(asked))?.data
      if (asked === spaceId.value) view.value = seen
    }
  } catch (failure) {
    if (asked === spaceId.value) refused(failure)
  }
}

/** Closed while it was open here: what was on the screen goes too. */
function refused(failure) {
  if ((failure?.status ?? failure?.response?.status) === 404) {
    view.value = null
    gone.value = true
  } else {
    error.value = getErrorMessage(failure)
  }
}

async function run(ask, done) {
  busy.value = true
  error.value = ''
  try {
    done(await ask())
  } catch (failure) {
    refused(failure)
  } finally {
    busy.value = false
  }
}

const take = (ask, name) => run(ask, (blob) => saveBlob(blob, name))
const answered = (answer) => { view.value = answer.data }

/** A newer version may have come meanwhile: then this one is refused and the page shows the new one. */
async function answer(ask) {
  const asked = spaceId.value
  await run(async () => {
    try {
      return await ask()
    } catch (failure) {
      const now = await clientSpacesService.open(asked)
      if (asked === spaceId.value) view.value = now.data
      throw Object.assign(new Error(t('clientSpace.changedMeanwhile')), { cause: failure })
    }
  }, (data) => { if (asked === spaceId.value) answered(data) })
}

async function accept(one) {
  if (await confirmDialog(t('clientSpace.confirmAccept', { n: one.version }), { confirmLabel: t('clientSpace.accept') })) await answer(() => clientSpacesService.acceptOffer(spaceId.value, one.id))
}
const giveBack = (one, comment) => answer(() => clientSpacesService.returnOffer(spaceId.value, one.id, comment))

const decide = (one, yes, comment) => answer(() => clientSpacesService.decide(spaceId.value, one.id, yes, comment))

const offer = (one) => take(() => clientSpacesService.offerPdf(spaceId.value, one.id), `ponuda-v${one.version}.pdf`)
const document = (paper, signed) => take(() => clientSpacesService.document(spaceId.value, paper.id, signed), signed ? paper.signedName : paper.fileName)

const file = (paper) => take(() => clientSpacesService.file(spaceId.value, paper.id), paper.fileName)

const invoice = (paper) => take(() => clientSpacesService.invoice(spaceId.value, paper.id), paper.fileName)
const payments = () => take(() => clientSpacesService.exportPayments(spaceId.value), 'uplati.csv')
async function acceptPrice(price) {
  const total = formatMoney(price.total, price.currency, locale.value, { cents: true })
  if (await confirmDialog(t('finance.client.confirm', { total }), { confirmLabel: t('finance.client.accept') })) await answer(() => clientSpacesService.acceptPrice(spaceId.value, price.version))
}

const askGuest = (id, wish) => run(() => clientSpacesService.askGuest(spaceId.value, id, wish), answered)
const withdrawGuest = (id) => answer(() => clientSpacesService.withdrawGuest(spaceId.value, id))

function leave() {
  logout()
  router.push(`/${locale.value}/auth/login`)
}
</script>

<style scoped>
.client-page { min-height: 100vh; background: var(--bg); color: var(--ink); }
.client-page header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 20px; border-bottom: 1px solid var(--line, #ddd); background: var(--card); }
.home { display: inline-flex; align-items: center; min-height: 44px; }
.client-page main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; max-width: 760px; margin: 0 auto; padding: 24px 16px 48px; }
.client-page h1 { margin: 0; font-size: clamp(24px, 6vw, 32px); overflow-wrap: anywhere; }
.client-page main > p, .gone p { margin: 0; }
.when { color: var(--ink-2); font-size: 17px; }
.gone { display: grid; gap: 10px; }
.other label { display: grid; gap: 6px; color: var(--ink-2); font-size: 14px; font-weight: 600; }
.other select { width: 100%; min-height: 48px; padding: 0 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
.error { color: var(--error); font-weight: 600; }
</style>
