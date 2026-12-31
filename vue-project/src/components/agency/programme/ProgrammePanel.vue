<template>
  <div class="dash-page" data-testid="day-programme">
    <PageHeader :title="t('agenda.title')" :subtitle="t('dayProgramme.subtitle')">
      <template #actions>
        <a v-if="design" class="btn btn-outline btn-sm" :href="editorHref('agendaList')" data-testid="edit-in-invitation" @click.prevent="openEditor('agendaList')">{{ t('dashboardPreview.editInInvitation') }}</a>
        <ButtonMain variant="main" type="button" :disabled="ordering" data-testid="line-add" @click="open(null)">{{ t('dayProgramme.add') }}</ButtonMain>
      </template>
    </PageHeader>

    <div class="tools">
      <div class="views" role="group" :aria-label="t('dayProgramme.viewLabel')">
        <button v-for="one in ['team', 'live', 'guests']" :key="one" type="button" :class="{ on: view === one }" :aria-pressed="view === one" :disabled="ordering" :data-testid="`view-${one}`" @click="view = one">{{ t(`dayProgramme.${one}`) }}</button>
      </div>
      <button v-if="view === 'team' && lines.length > 1 && !ordering" type="button" class="tool" data-testid="order-start" @click="startOrder">{{ t('dayProgramme.reorder') }}</button>
      <button v-if="shown.length && !ordering && view !== 'live'" type="button" class="tool" data-testid="programme-print-button" @click="print">{{ t('dayProgramme.print') }}</button>
    </div>
    <p class="hint">{{ t(`dayProgramme.${view}Hint`) }}</p>

    <p v-if="problem" class="err" role="alert">{{ problem }}</p>
    <p v-if="loading" class="hint">{{ t('common.loading') }}</p>

    <section v-if="ordering" class="order" aria-live="polite" data-testid="order-bar">
      <div>
        <b>{{ t('dayProgramme.orderTitle') }}</b>
        <p>{{ changedCount ? t('dayProgramme.orderChanged', { n: changedCount }) : t('dayProgramme.orderHint') }}</p>
      </div>
      <div class="order-actions">
        <ButtonMain variant="outline" type="button" @click="order = null">{{ t('common.cancel') }}</ButtonMain>
        <ButtonMain variant="main" type="button" :disabled="!changedCount" :loading="busy" data-testid="order-confirm" @click="confirmOrder">{{ t('dayProgramme.orderConfirm') }}</ButtonMain>
      </div>
    </section>

    <section v-if="view === 'team' && warnings.length" class="warnings" data-testid="programme-overlaps">
      <b>{{ t('dayProgramme.overlaps') }}</b>
      <ul><li v-for="(one, i) in warnings" :key="i">{{ one }}</li></ul>
    </section>

    <LiveDay v-if="view === 'live'" :event-id="eventId" @moved="refresh" />
    <div v-else-if="!loading && !shown.length && !problem" class="empty">{{ view === 'team' ? t('dayProgramme.empty') : t('dayProgramme.emptyGuests') }}</div>

    <ol v-else class="lines">
      <li v-for="(line, index) in shown" :key="line.id" class="line" :class="{ changed: line.changed }" data-testid="programme-line">
        <div class="when">
          <strong>{{ timeOf(line) }}</strong>
          <s v-if="line.changed">{{ timeOf(byId(line.id)) }}</s>
          <small v-if="line.nextDay">{{ t('dayProgramme.afterMidnight') }}</small>
          <small v-else-if="pastMidnight(line)">{{ t('dayProgramme.untilNextDay') }}</small>
        </div>
        <div class="what">
          <b>{{ nameOf(line) }}</b>
          <p v-if="moreOf(line)">{{ moreOf(line) }}</p>
          <p v-if="line.space">{{ line.space }}</p>
          <template v-if="view === 'team'">
            <p v-if="line.responsible || line.contactPhone">{{ t('dayProgramme.responsible') }}: {{ line.responsible }} <a v-if="line.contactPhone" :href="callLink(line.contactPhone)">{{ line.contactPhone }}</a></p>
            <p v-if="line.vendor">{{ t('dayProgramme.vendor') }}: {{ line.vendor }}</p>
            <p v-if="line.preparation" class="text">{{ t('dayProgramme.preparation') }}: {{ line.preparation }}</p>
            <p v-if="line.note" class="text">{{ t('dayProgramme.note') }}: {{ line.note }}</p>
          </template>
        </div>
        <span v-if="view === 'team'" class="badge" :class="{ guests: line.visibility !== 'TEAM' }">{{ line.visibility === 'TEAM' ? t('dayProgramme.forTeam') : t('dayProgramme.forGuests') }}</span>
        <div v-if="ordering" class="moves">
          <button type="button" :disabled="index === 0" :aria-label="t('dayProgramme.earlier', { name: nameOf(line) })" data-testid="line-up" @click="shift(index, -1)">↑</button>
          <button type="button" :disabled="index === shown.length - 1" :aria-label="t('dayProgramme.later', { name: nameOf(line) })" data-testid="line-down" @click="shift(index, 1)">↓</button>
        </div>
        <button v-else-if="view === 'team'" type="button" class="tool" :aria-label="t('dayProgramme.editLine', { name: nameOf(line) })" data-testid="line-edit" @click="open(line)">{{ t('common.edit') }}</button>
      </li>
    </ol>

    <DayPack v-if="!loading && !ordering && view !== 'live'" :event-id="eventId" :changes="lines" />

    <ProgrammeLineDialog :open="dialog" :event-id="eventId" :line="editing" :people="people" :vendors="vendors" :spaces="spaces" @close="dialog = false" @saved="saved" @remove="remove" />
    <ProgrammePrint :lines="shown" :view="view" :event-name="event?.name || ''" :event-date="event?.date || ''" />
  </div>
</template>

<script setup>
/**
 * "Програма" for the agency (AG-103): the same activities the invitation shows,
 * with who, where, which vendor and what to prepare, beside the ones only the
 * team knows about.
 *
 * <p>The guests' view and its print are made from the lines meant for guests
 * and hold only what a guest may read. A new order is shown with the times it
 * gives before anything is saved.
 */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/ui/PageHeader.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import DayPack from './DayPack.vue'
import LiveDay from './LiveDay.vue'
import ProgrammeLineDialog from './ProgrammeLineDialog.vue'
import ProgrammePrint from './ProgrammePrint.vue'
import { useLineText } from './useLineText'
import { useInvitationEditorLink } from '@/composables/useInvitationEditorLink'
import { confirmDialog } from '@/composables/useConfirm'
import { programmeService } from '@/services/programme.service'
import { agencyVendorsService } from '@/services/agencyVendors.service'
import { eventsService } from '@/services/events.service'
import { taskBoardService } from '@/services/taskBoard.service'
import { getErrorMessage } from '@/services/apiError'
import { designOfEvent } from '@/utils/invitationEditorLink'
import { callLink } from '@/utils/callLink'
import { byTime, overlaps, retimed } from '@/utils/programme'

const props = defineProps({ eventId: { type: String, required: true } })

const { t } = useI18n()
const { nameOf, moreOf, timeOf, pastMidnight } = useLineText()
const { editorHref, openEditor } = useInvitationEditorLink()

const lines = ref([])
const event = ref(null)
const people = ref([])
const vendors = ref([])
const view = ref('team')
const loading = ref(true)
const busy = ref(false)
const problem = ref('')
const dialog = ref(false)
const editing = ref(null)
/** The ids in the order being tried; null while nothing is being moved. */
const order = ref(null)

const design = computed(() => designOfEvent(event.value))
const ordering = computed(() => order.value !== null)
const planned = computed(() => (order.value ? retimed(lines.value, order.value) : lines.value))
const changedCount = computed(() => planned.value.filter((line) => line.changed).length)
const spaces = computed(() => [...new Set(lines.value.map((line) => line.space).filter(Boolean))])
const byId = (id) => lines.value.find((line) => line.id === id)

/** A guest's line carries nothing but what a guest may read, on the screen and on paper. */
const shown = computed(() => (view.value !== 'guests'
  ? planned.value
  : lines.value.filter((line) => line.visibility !== 'TEAM')
      .map(({ id, title, type, startsAt, endsAt, nextDay, space }) => ({ id, title, type, startsAt, endsAt, nextDay, space }))))

const warnings = computed(() => overlaps(planned.value).map(({ kind, value, a, b }) =>
  t(`dayProgramme.overlap.${kind}`, { value, a: `${nameOf(a)} (${timeOf(a)})`, b: `${nameOf(b)} (${timeOf(b)})` })))

async function load() {
  lines.value = [...await programmeService.list(props.eventId)].sort(byTime)
}

onMounted(async () => {
  try {
    await load()
  } catch (error) {
    problem.value = getErrorMessage(error)
  } finally {
    loading.value = false
  }
  // Suggestions and the heading on paper: the programme works without them.
  eventsService.getById(props.eventId).then((res) => { event.value = res?.data && !res?.id ? res.data : res }).catch(() => {})
  taskBoardService.assignable(props.eventId).then((res) => { people.value = (res?.data?.data ?? res?.data ?? []).map((one) => one.name).filter(Boolean) }).catch(() => {})
  agencyVendorsService.taken(props.eventId).then((list) => { vendors.value = [...new Set(list.map((one) => one.vendorName).filter(Boolean))] }).catch(() => {})
})

function open(line) {
  editing.value = line
  dialog.value = true
}

async function refresh() {
  try {
    await load()
  } catch (error) {
    problem.value = getErrorMessage(error)
  }
}

async function saved() {
  dialog.value = false
  problem.value = ''
  await refresh()
}

async function remove(line) {
  const text = t(line.visibility === 'TEAM' ? 'dayProgramme.removeConfirm' : 'dayProgramme.removeGuestsConfirm', { name: nameOf(line) })
  if (!(await confirmDialog(text, { danger: true }))) return
  try {
    await programmeService.remove(props.eventId, line.id)
    await saved()
  } catch (error) {
    dialog.value = false
    problem.value = getErrorMessage(error)
  }
}

function startOrder() {
  problem.value = ''
  order.value = lines.value.map((line) => line.id)
}

function shift(index, step) {
  const next = [...order.value]
  const [id] = next.splice(index, 1)
  next.splice(index + step, 0, id)
  order.value = next
}

async function confirmOrder() {
  busy.value = true
  try {
    await programmeService.retime(props.eventId, planned.value.filter((line) => line.changed)
      .map(({ id, was, startsAt, endsAt, nextDay }) => ({ id, was, startsAt, endsAt, nextDay })))
  } catch (error) {
    problem.value = error?.errorCode === 'CONFLICT_PROGRAMME_CHANGED' ? t('dayProgramme.changedMeanwhile') : getErrorMessage(error)
  } finally {
    busy.value = false
    order.value = null
  }
  await refresh()
}

const print = () => window.print()
</script>

<style scoped>
.tools { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin: 4px 0 8px; }
.views { display: inline-flex; border: 1px solid var(--line); border-radius: 9px; overflow: hidden; }
.views button { min-height: 40px; padding: 0 16px; border: 0; background: var(--card); color: var(--ink-2); font: inherit; font-size: 14px; }
.views button.on { background: var(--ivy); color: var(--on-ivy, #fff); }
.tool { min-height: 40px; padding: 0 14px; border: 1px solid var(--line); border-radius: 9px; background: var(--card); color: var(--ink); font: inherit; font-size: 14px; }
.hint { margin: 0 0 14px; color: var(--ink-3); font-size: 13.5px; }
.err { color: var(--rose-ink); font-weight: 600; }
.empty { padding: 24px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); text-align: center; color: var(--ink-3); }
.order, .warnings { margin-bottom: 12px; padding: 12px 16px; border: 1px solid var(--gold); border-radius: 12px; background: var(--card); font-size: 14px; }
.order { position: sticky; top: 8px; z-index: 2; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.order p { margin: 2px 0 0; }
.order-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.warnings ul { margin: 6px 0 0; padding-left: 18px; }
.lines { margin: 0; padding: 0; list-style: none; border: 1px solid var(--line); border-radius: 12px; background: var(--card); overflow: hidden; }
.line { display: flex; align-items: flex-start; gap: 16px; padding: 14px 18px; border-top: 1px solid var(--line); }
.line:first-child { border-top: 0; }
.line.changed { background: var(--mist-2); }
.when { flex: 0 0 104px; font-variant-numeric: tabular-nums; }
.when strong, .when small, .when s { display: block; }
.when small, .when s { color: var(--ink-3); font-size: 12.5px; }
.what { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.what p { margin: 3px 0 0; color: var(--ink-2); font-size: 13.5px; }
.what .text { white-space: pre-line; }
.badge { flex: none; padding: 3px 10px; border-radius: 999px; background: var(--mist-2); color: var(--ink-2); font-size: 12px; font-weight: 600; }
.badge.guests { background: var(--mist); color: var(--ink); }
.moves { display: flex; gap: 6px; }
.moves button { width: 44px; height: 44px; border: 1px solid var(--line); border-radius: 9px; background: var(--card); color: var(--ink); font-size: 18px; }
.moves button:disabled { opacity: 0.35; }
@media (max-width: 600px) {
  .line { flex-wrap: wrap; gap: 8px 12px; padding: 14px; }
  .when { flex-basis: 100%; display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; }
  .what { flex-basis: 100%; }
}
</style>
