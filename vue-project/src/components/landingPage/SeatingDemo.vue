<template>
  <div class="seating" data-testid="seating-demo">
    <div class="tables">
      <section v-for="table in tables" :key="table" class="group" :data-testid="`demo-table-${tables.indexOf(table) + 1}`">
        <h4>{{ table }} <small>{{ at(table).length }}/{{ SEATS }}</small></h4>
        <div class="people"><button v-for="guest in at(table)" :key="guest.name" type="button" :aria-pressed="chosen === guest.name" @click="pick(guest)">{{ guest.name }}</button></div>
      </section>
    </div>
    <section class="group" data-testid="demo-unseated">
      <h4>{{ $t('seating.unseated') }} <small>{{ at('').length }}</small></h4>
      <div class="people"><button v-for="guest in at('')" :key="guest.name" type="button" :aria-pressed="chosen === guest.name" @click="pick(guest)">{{ guest.name }}</button></div>
    </section>

    <form class="move" @submit.prevent="move">
      <label>
        <span>{{ chosen || $t('home.demo.seating.pick') }}</span>
        <select v-model="target" :disabled="!chosen" data-testid="demo-target">
          <option v-for="table in free" :key="table" :value="table">{{ table }}</option>
        </select>
      </label>
      <button type="submit" class="btn btn-primary" :disabled="!chosen || !target" data-testid="demo-move">{{ $t('seating.move') }}</button>
    </form>
    <p class="said" role="status" aria-live="polite" data-testid="demo-said">{{ said }}</p>

    <div class="under">
      <button type="button" data-testid="demo-seating-reset" @click="reset">{{ $t('home.demo.restart') }}</button>
      <SeatingCsvButton />
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import SeatingCsvButton from '@/components/landingPage/SeatingCsvButton.vue'
import { exampleGuests, exampleTables } from '@/utils/seatingExample'

/** The guide's test event to try: five guests seated, one waiting. Nothing is saved or sent. */
const SEATS = 4
const { t, tm } = useI18n()
const rows = computed(() => tm('seatingGuide.example.rows'))
const tables = computed(() => exampleTables(rows.value))

const guests = ref([])
const chosen = ref('')
const target = ref('')
const said = ref('')

const at = (table) => guests.value.filter((guest) => guest.table === table)
const free = computed(() => {
  const now = guests.value.find((guest) => guest.name === chosen.value)?.table
  return tables.value.filter((table) => table !== now && at(table).length < SEATS)
})

function pick(guest) {
  chosen.value = chosen.value === guest.name ? '' : guest.name
  target.value = chosen.value ? free.value[free.value.length - 1] || '' : ''
}

function move() {
  const guest = guests.value.find((each) => each.name === chosen.value)
  if (!guest || !target.value) return
  guest.table = target.value
  said.value = t('home.demo.seating.moved', { name: guest.name, table: guest.table })
  chosen.value = ''
  target.value = ''
}

function reset() {
  guests.value = exampleGuests(rows.value)
  chosen.value = ''
  target.value = ''
  said.value = ''
}
reset()
</script>

<style scoped>
.seating {display:grid;gap:14px}
.ivy-site .seating .tables {display:grid;grid-template-columns:1fr 1fr;gap:12px}
.group {padding:12px;border:1px solid var(--line);border-radius:14px;min-width:0}
h4 {margin-bottom:8px;font-family:var(--ui);font-size:16px;font-weight:600}
h4 small {color:var(--ink-2);font-weight:400}
.people {display:flex;flex-wrap:wrap;gap:8px;min-height:44px}
.people button {min-height:44px;padding:6px 12px;border:1.5px solid var(--line);border-radius:12px;background:var(--paper,#fff);color:var(--ink);font-size:15px}
.people button[aria-pressed='true'] {border-color:var(--ivy);background:var(--ivy);color:var(--on-ivy)}
.move {display:flex;flex-wrap:wrap;gap:12px;align-items:end}
.move label {flex:1 1 160px;display:grid;gap:4px;font-size:15px;font-weight:600}
.move select {min-height:50px;padding:0 12px;border:1.5px solid var(--line);border-radius:12px;background:var(--paper,#fff);color:var(--ink);font-size:16px}
.move .btn:disabled {opacity:.5;cursor:not-allowed}
.said {min-height:1.5em;font-size:15px;color:var(--ink-2)}
.under {display:flex;flex-wrap:wrap;gap:4px 20px}
.under :deep(button),.under button {min-height:44px;padding:0;border:0;background:none;font-size:15px;font-weight:600;color:var(--ivy);text-decoration:underline;text-underline-offset:3px;text-align:left}
@media (max-width:760px) {
  .ivy-site .seating .tables {gap:8px}
  .group {padding:10px}
}
</style>
