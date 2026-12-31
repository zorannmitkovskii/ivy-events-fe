<template>
  <div class="seating-editor">
    <!-- Somebody else has the editor. Shown, not hidden: the plan is still
         worth looking at, and a name plus a countdown is an answer you can
         act on where "locked" is not. -->
    <div v-if="lock.readOnly" class="lock-banner" role="status">
      <strong>{{ lock.holderName || t('seating.someone') }}</strong>
      {{ t('seating.isEditing') }}
      <span v-if="lock.secondsRemaining">· {{ lock.secondsRemaining }}s</span>
      <button class="link-btn" @click="retryLock">{{ t('seating.retry') }}</button>
    </div>

    <p v-if="error" class="error-banner" role="alert">{{ errorMessage }}</p>

    <div class="editor-grid">
      <!-- Unassigned. Always present, so a plan cannot look finished while
           twelve people have nowhere to sit. -->
      <section class="pane unseated-pane" :aria-label="t('seating.unseated')">
        <header class="pane-head">
          <h3>{{ t('seating.unseated') }} <span class="badge">{{ unseated.length }}</span></h3>
          <input
            v-model="search"
            class="search"
            type="search"
            :placeholder="t('seating.searchGuests')"
            :aria-label="t('seating.searchGuests')"
          />
        </header>

        <p v-if="unseated.length" class="waiting" data-testid="seating-waiting">
          {{ seatsFree == null ? t('seating.waiting', { people: peopleWaiting }) : t('seating.waitingFree', { people: peopleWaiting, free: seatsFree }) }}
        </p>
        <p v-if="hiddenBySearch" class="hidden-note">
          {{ t('seating.hiddenBySearch', { n: hiddenBySearch }) }}
        </p>

        <draggable
          v-model="draggableUnseated"
          :group="{ name: 'guests' }"
          item-key="id"
          class="guest-list"
          :disabled="lock.readOnly"
          @end="onDragEnd"
        >
          <template #item="{ element }">
            <div
              class="guest"
              :class="{ selected: selectedGuestIds.includes(element.id) }"
              :data-guest-id="element.id"
              tabindex="0"
              role="button"
              :aria-pressed="selectedGuestIds.includes(element.id)"
              @click="toggleSelected(element.id)"
              @keydown.enter.self.prevent="toggleSelected(element.id)"
              @keydown.space.self.prevent="toggleSelected(element.id)"
            >
              <span class="guest-name">{{ element.name }}</span>
              <span v-if="partySize(element) > 1" class="party">×{{ partySize(element) }}</span>

              <!-- The household is a button, not a label: one click picks the
                   whole family. Each member is still selectable on their own,
                   so a family that wants to split can. -->
              <button
                v-if="element.householdName"
                class="household"
                type="button"
                :data-household-key="element.householdKey"
                :aria-label="t('seating.selectHousehold', { name: element.householdName })"
                @click.stop="selectHousehold(element.householdKey)"
                @keydown.enter.stop
              >
                {{ element.householdName }}<template v-if="splitHouseholds.has(element.householdKey)"> · {{ t('seating.split') }}</template>
              </button>
            </div>
          </template>
        </draggable>

        <p v-if="!unseated.length" class="empty">{{ t('seating.allSeated') }}</p>
      </section>

      <!-- The room. -->
      <section class="pane tables-pane" :aria-label="t('seating.tables')">
        <header class="pane-head">
          <h3>{{ t('seating.tables') }} <span class="badge">{{ seatableTables.length }}</span></h3>

          <!-- The keyboard route to the same thing dragging does. Not a
               fallback: somebody working through two hundred guests with a
               keyboard is faster than with a mouse. -->
          <div v-if="selectedGuestIds.length" class="move-bar">
            <label class="move-label" for="move-target">
              {{ t('seating.moveSelected', { n: selectedGuestIds.length }) }}
            </label>
            <select id="move-target" v-model="moveTargetId" class="move-select">
              <option value="">{{ t('seating.chooseTable') }}</option>
              <option v-for="table in seatableTables" :key="table.id" :value="table.id">
                {{ table.title }} ({{ seatsUsed(table) }}/{{ table.maxGuest ?? '∞' }})
              </option>
            </select>
            <button class="btn" :disabled="!moveTargetId || lock.readOnly || saving" @click="moveSelected">
              {{ t('seating.move') }}
            </button>
            <button class="link-btn" @click="clearSelection">{{ t('seating.clear') }}</button>

            <!-- Says which path the move will take. A whole household goes in
                 one call that the backend refuses to apply partially. -->
            <span v-if="isWholeHousehold" class="household-note">
              {{ t('seating.asHousehold') }}
            </span>
          </div>
        </header>

        <div class="tables">
          <article
            v-for="table in seatableTables"
            :key="table.id"
            class="table-card"
            :class="{ overfull: isOverfull(table) }"
          >
            <header class="table-head">
              <h4>{{ table.title }}</h4>
              <span class="seats" :class="{ warn: isOverfull(table) }">
                {{ seatsUsed(table) }}/{{ table.maxGuest ?? '∞' }}
              </span>
            </header>

            <p v-if="isOverfull(table)" class="overflow-note">
              {{ t('seating.overCapacity') }}
            </p>

            <div class="reserved" role="group" :aria-label="t('seating.reservedAt', { table: table.title })">
              <span>{{ t('seating.reserved', { n: table.reservedSeats || 0 }) }}</span>
              <button type="button" class="seat-step" :disabled="lock.readOnly || saving || !table.reservedSeats" :aria-label="t('seating.reserveLess', { table: table.title })"
                      @click="changeReserved(table, -1)">−</button>
              <button type="button" class="seat-step" :disabled="lock.readOnly || saving || (table.maxGuest != null && seatsUsed(table) >= table.maxGuest)"
                      :aria-label="t('seating.reserveMore', { table: table.title })" @click="changeReserved(table, 1)">+</button>
            </div>

            <draggable
              :list="table.guests"
              :group="{ name: 'guests' }"
              item-key="id"
              class="guest-list seated"
              :disabled="lock.readOnly"
              @add="event => onDropOnTable(event, table)"
            >
              <template #item="{ element }">
                <div
                  class="guest seated-guest"
                  :class="{ selected: selectedGuestIds.includes(element.id) }"
                  :data-guest-id="element.id"
                  tabindex="0"
                  role="button"
                  :aria-pressed="selectedGuestIds.includes(element.id)"
                  @click="toggleSelected(element.id)"
                  @keydown.enter.self.prevent="toggleSelected(element.id)"
                  @keydown.space.self.prevent="toggleSelected(element.id)"
                >
                  <span class="guest-name">{{ element.name }}</span>
                  <span v-if="element.inviteStatus === 'DECLINED'" class="declined">{{ t('guestStatus.DECLINED') }}</span>
                  <span v-if="partySize(element) > 1" class="party">×{{ partySize(element) }}</span>
                  <button
                    v-if="element.householdName"
                    class="household"
                    type="button"
                    :data-household-key="element.householdKey"
                    :aria-label="t('seating.selectHousehold', { name: element.householdName })"
                    @click.stop="selectHousehold(element.householdKey)"
                  >
                    {{ element.householdName }}<template v-if="splitHouseholds.has(element.householdKey)"> · {{ t('seating.split') }}</template>
                  </button>
                  <button
                    class="remove"
                    type="button"
                    :disabled="lock.readOnly"
                    :aria-label="t('seating.unseatGuest', { name: element.name })"
                    @click.stop="unseat(element.id)"
                  >×</button>
                </div>
              </template>
            </draggable>
          </article>
        </div>

        <!-- Stage, entrance, dance floor. Shown because a seating plan without
             them is a list, not a room. -->
        <div v-if="fixedElements.length" class="fixed-elements">
          <h4>{{ t('seating.fixedElements') }}</h4>
          <span v-for="element in fixedElements" :key="element.id" class="fixed-chip">
            {{ element.title }}
          </span>
        </div>
      </section>
    </div>

    <!-- Asked, never assumed: squeezing chairs in and splitting a family are
         both real decisions, and the organizer is the one who sees the room. -->
    <BaseModal :open="!!overflowPrompt" :title="t('seating.fullTitle', { table: overflowPrompt?.table })" @close="overflowPrompt = null">
      <template v-if="overflowPrompt">
        <p class="ask" role="alert">{{ t('seating.fullText', { free: overflowPrompt.free, needed: overflowPrompt.needed }) }}</p>
        <fieldset v-if="overflowPrompt.guests.length > 1 && overflowPrompt.free > 0" class="ask-who">
          <legend>{{ t('seating.whoGoes') }}</legend>
          <label v-for="guest in overflowPrompt.guests" :key="guest.id">
            <input v-model="going" type="checkbox" :value="guest.id" />
            <span>{{ guest.name }}<template v-if="partySize(guest) > 1"> ×{{ partySize(guest) }}</template></span>
          </label>
          <p>{{ t('seating.restStays') }}</p>
        </fieldset>
      </template>
      <template #footer>
        <div class="ask-actions">
        <button class="link-btn" type="button" @click="overflowPrompt = null">{{ t('seating.cancel') }}</button>
        <button v-if="overflowPrompt?.guests.length > 1 && overflowPrompt.free > 0" class="btn" type="button" data-testid="seat-some"
                :disabled="!going.length || goingSeats > overflowPrompt.free" @click="seatChosen(going, false)">
          {{ t('seating.seatChosen', { n: going.length }) }}
        </button>
        <button class="btn btn-quiet" type="button" @click="seatChosen(overflowPrompt.guests.map(guest => guest.id), true)">{{ t('seating.seatAnyway') }}</button>
        </div>
      </template>
    </BaseModal>
  </div>
</template>

<script setup>
import { getErrorMessage } from '@/services/apiError'
import { computed, onMounted, ref } from 'vue'
import draggable from 'vuedraggable'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import useSeatingEditor from '@/composables/useSeatingEditor'

const props = defineProps({
  eventId: { type: String, required: true },
})

const { t } = useI18n()

const {
  unseated, error,
  seatableTables, fixedElements, visibleUnseated, hiddenBySearch, search,
  selectedGuestIds, toggleSelected, clearSelection,
  lock, acquireLock,
  load, seatSelection, reserve, unseat,
  selectedGuests, membersOf, splitHouseholds, peopleWaiting, seatsFree, seatsUsed,
  partySize, isOverfull,
} = useSeatingEditor(props.eventId)

const moveTargetId = ref('')
const overflowPrompt = ref(null)
/** Whom of the refused group goes after all; the rest stay where they are. */
const going = ref([])
const saving = ref(false)

/**
 * vuedraggable writes back to whatever it is bound to, and the filtered list is
 * computed. Binding it directly would either throw or silently drop the filter,
 * so the setter is a no-op — the real move happens in the drop handler.
 */
const draggableUnseated = computed({
  get: () => visibleUnseated.value,
  set: () => {},
})

onMounted(async () => {
  await load()
  await acquireLock()
})

async function retryLock() {
  await acquireLock()
  if (!lock.readOnly) await load()
}

/** A drop is a move of exactly the dragged guest. */
async function onDropOnTable(event, table) {
  const guestId = event.item?.dataset?.guestId
  if (!guestId) return

  selectedGuestIds.value = [guestId]
  await attemptSeat(table.id)
}

function onDragEnd() {
  // Dropping back on the unassigned pane is handled by the backend reload;
  // nothing to do here beyond letting the list settle.
}

async function moveSelected() {
  await attemptSeat(moveTargetId.value)
}

/** The selection is one family, all of it: said beside the button. */
const isWholeHousehold = computed(() => {
  const picked = selectedGuests.value
  const key = picked[0]?.householdKey
  return !!key && picked.every(guest => guest.householdKey === key)
    && membersOf(key).every(member => selectedGuestIds.value.includes(member.id))
})

/** Picks a whole family, wherever its members sit now. */
function selectHousehold(key) {
  if (!key) return
  clearSelection()
  membersOf(key).forEach(guest => toggleSelected(guest.id))
}

/**
 * Tries the move, and asks rather than assumes when the table is full.
 *
 * <p>The backend decides whether it fits; this only turns its refusal into a
 * question. Re-implementing the capacity rule here would give two answers to
 * one question.
 */
async function attemptSeat(tableId) {
  const guests = selectedGuests.value
  const { failure } = await once(() => seatSelection(tableId))
  if (failure?.errorCode === 'BR_SEATING_TABLE_FULL') {
    const { free, needed, table } = failure.validationErrors || {}
    going.value = []
    overflowPrompt.value = { tableId, guests, table, free: Number(free) || 0, needed: Number(needed) || 0 }
    error.value = null
  } else {
    moveTargetId.value = ''
  }
}

const goingSeats = computed(() => (overflowPrompt.value?.guests ?? [])
  .filter(guest => going.value.includes(guest.id)).reduce((sum, guest) => sum + partySize(guest), 0))

async function seatChosen(guestIds, allowOverflow) {
  const { tableId } = overflowPrompt.value
  overflowPrompt.value = null
  await once(() => seatSelection(tableId, { guestIds, allowOverflow }))
  moveTargetId.value = ''
}

const changeReserved = (table, by) => once(() => reserve(table.id, (table.reservedSeats || 0) + by))

/** One change at a time: a second one would carry the version the first has just used up. */
async function once(change) {
  if (saving.value) return { failure: null }
  saving.value = true
  try {
    return await change()
  } finally {
    saving.value = false
  }
}

const errorMessage = computed(() =>
  error.value ? getErrorMessage(error.value) : '')
</script>

<style scoped>
.seating-editor { display: flex; flex-direction: column; gap: 14px; }

.lock-banner {
  padding: 10px 14px; border-radius: 8px; font-size: 13.5px;
  background: #fff4e5; border: 1px solid #ffd8a8; color: #8a5a00;
}
.error-banner {
  margin: 0; padding: 10px 14px; border-radius: 8px; font-size: 13.5px;
  background: #fdecea; border: 1px solid #f5c2c0; color: #a3231b;
}

.editor-grid { display: grid; grid-template-columns: 280px 1fr; gap: 16px; align-items: start; }
@media (max-width: 900px) { .editor-grid { grid-template-columns: 1fr; } }

.pane { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 14px; }
.pane-head { display: flex; flex-direction: column; gap: 8px; margin-bottom: 10px; }
.pane-head h3 { margin: 0; font-size: 14px; display: flex; align-items: center; gap: 8px; }
.badge {
  background: var(--sunken); border-radius: 10px; padding: 1px 8px;
  font-size: 11.5px; font-weight: 600; color: var(--ink-3);
}

.search {
  width: 100%; height: 34px; padding: 0 10px; font-size: 13px;
  border: 1px solid var(--line); border-radius: 8px;
}
.hidden-note { margin: 0 0 8px; font-size: 11.5px; color: var(--ink-3); }

.guest-list { display: flex; flex-direction: column; gap: 6px; min-height: 40px; }
.guest {
  display: flex; align-items: center; gap: 6px;
  padding: 7px 10px; border: 1px solid var(--line); border-radius: 8px;
  background: var(--sunken); font-size: 13px; cursor: grab;
}
.guest:focus-visible { outline: 2px solid var(--brand); outline-offset: 1px; }
.guest.selected { background: var(--mist); border-color: var(--brand); }
.guest-name { flex: 1; }
.declined { font-size: 11px; font-weight: 700; color: #b3261e; }
.party { font-size: 11px; font-weight: 700; color: var(--ink-3); }
/* A button, but it reads as the label it replaced. */
.household {
  font-size: 10.5px; color: #b8954e;
  background: none; border: 0; padding: 0 2px; cursor: pointer;
  border-bottom: 1px dashed rgba(184, 149, 78, 0.5);
}
.household:hover, .household:focus-visible { color: #8f7134; }

.household-note { font-size: 11.5px; color: #b8954e; }

.remove {
  border: none; background: transparent; color: var(--ink-4);
  font-size: 16px; line-height: 1; cursor: pointer; padding: 0 2px;
}
.remove:hover { color: #c9372c; }

.move-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.move-label { font-size: 12.5px; color: var(--ink-2); }
.move-select { height: 32px; border: 1px solid var(--line); border-radius: 8px; padding: 0 8px; font-size: 13px; }

.btn {
  height: 32px; padding: 0 14px; border: none; border-radius: 8px;
  background: var(--brand); color: var(--on-ivy); font-size: 13px; font-weight: 600; cursor: pointer;
}
.btn:disabled { opacity: .5; cursor: not-allowed; }
.link-btn {
  border: none; background: transparent; color: var(--ink-3);
  font-size: 12.5px; text-decoration: underline; cursor: pointer;
}

.tables { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
.table-card { border: 1px solid var(--line); border-radius: 10px; padding: 10px; }
.table-card.overfull { border-color: #f5c2c0; }
.table-head { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 8px; }
.table-head h4 { margin: 0; font-size: 13.5px; }
.seats { font-size: 11.5px; font-weight: 700; color: var(--ink-3); font-variant-numeric: tabular-nums; }
.seats.warn { color: #c9372c; }
.overflow-note { margin: 0 0 8px; font-size: 11.5px; color: #c9372c; }

.fixed-elements { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line); }
.fixed-elements h4 { margin: 0 0 8px; font-size: 12px; color: var(--ink-3); }
.fixed-chip {
  display: inline-block; margin: 0 6px 6px 0; padding: 3px 10px;
  background: var(--sunken); border-radius: 12px; font-size: 11.5px; color: var(--ink-2);
}

.empty { font-size: 12.5px; color: var(--ink-3); text-align: center; padding: 12px 0; }

.waiting { margin: 0 0 8px; font-size: 13px; color: var(--ink-2); }
.reserved { display: flex; align-items: center; gap: 4px; margin-bottom: 8px; font-size: 12.5px; color: var(--ink-2); }
.reserved span { flex: 1; }
.seat-step {
  width: 32px; height: 32px; border: 1px solid var(--line); border-radius: 8px;
  background: var(--card); color: inherit; font-size: 16px; cursor: pointer;
}
.seat-step:disabled { opacity: .4; cursor: not-allowed; }
.seated-guest { flex-wrap: wrap; }
.ask { margin: 0 0 14px; line-height: 1.5; }
.ask-who { min-width: 0; margin: 0; padding: 10px 14px; border: 1px solid var(--line); border-radius: 10px; }
.ask-who legend { padding: 0 6px; font-weight: 700; }
.ask-who label { display: flex; align-items: center; gap: 10px; min-height: 44px; cursor: pointer; }
.ask-who input { width: 20px; height: 20px; }
.ask-who p { margin: 6px 0 0; font-size: 13px; color: var(--ink-2); }
.ask-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 10px; width: 100%; }
.btn-quiet { background: var(--card); color: var(--brand); border: 1px solid var(--brand); }
@media (pointer: coarse), (max-width: 900px) {
  .seat-step, .remove { min-width: 44px; min-height: 44px; }
  .ask-actions .btn { flex: 1 1 100%; }
  .btn, .link-btn, .move-select, .household { min-height: 44px; }
}
</style>
