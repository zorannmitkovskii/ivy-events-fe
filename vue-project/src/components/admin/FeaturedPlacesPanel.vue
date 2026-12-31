<template>
  <section class="featured-places" data-testid="featured-places">
    <p class="muted">{{ t('vendorPlan.admin.featured.intro') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="notice" class="notice" role="status">{{ notice }}</p>

    <form class="grant" data-testid="grant-form" @submit.prevent="grant">
      <h2>{{ t('vendorPlan.admin.featured.grantTitle') }}</h2>
      <label class="field">
        <span>{{ t('vendorPlan.admin.vendor') }}</span>
        <select v-model="vendorId" required>
          <option value="" disabled>{{ t('vendorPlan.admin.featured.pick') }}</option>
          <option v-for="v in vendors" :key="v.vendorId" :value="v.vendorId">{{ v.name }}<template v-if="v.city"> · {{ v.city }}</template></option>
        </select>
      </label>
      <label class="field"><span>{{ t('vendorPlan.admin.until') }}</span><input v-model="until" type="date" required /></label>
      <label class="field"><span>{{ t('vendorPlan.admin.note') }}</span><input v-model.trim="note" maxlength="500" /></label>
      <button type="submit" class="btn btn-primary" :disabled="busy">{{ t('vendorPlan.admin.featured.grant') }}</button>
    </form>

    <p v-if="loading" class="muted">{{ t('vendorPlan.loading') }}</p>
    <p v-else-if="!groups.length" class="muted" data-testid="featured-empty">{{ t('vendorPlan.admin.featured.empty') }}</p>

    <article v-for="group in groups" :key="`${group.type}:${group.cityKey}`" class="group"
             :data-testid="`featured-group-${group.type}-${group.cityKey}`">
      <h2>{{ typeName(group.type) }} · {{ group.city }}
        <small class="muted">{{ t('vendorPlan.featured.free', { free: group.free, places: 3 }) }}</small></h2>
      <ul v-if="group.places.length" class="rows">
        <li v-for="place in group.places" :key="place.place">
          <span><b>{{ place.place }}.</b> {{ place.name }}</span>
          <span class="muted small">{{ placeText(place) }}</span>
          <span class="actions">
            <button v-if="place.status === 'ACTIVE'" type="button" class="btn" @click="startExtend(place)">{{ t('vendorPlan.admin.extend') }}</button>
            <button type="button" class="btn" :disabled="busy" @click="release(place)">{{ t('vendorPlan.admin.featured.release') }}</button>
          </span>
        </li>
      </ul>
      <template v-if="group.waiting.length">
        <h3>{{ t('vendorPlan.admin.featured.waiting') }}</h3>
        <ol class="rows">
          <li v-for="(entry, i) in group.waiting" :key="entry.id">
            <span><b>{{ i + 1 }}.</b> {{ entry.name }} <template v-if="entry.founder">★</template></span>
            <span class="small" :class="entry.paid ? 'error' : 'muted'">
              {{ entry.paid ? t('vendorPlan.admin.featured.paidLate') : day(entry.joinedAt) }}
            </span>
            <span class="actions">
              <button type="button" class="btn" :disabled="busy" @click="remove(entry)">{{ t('vendorPlan.admin.featured.remove') }}</button>
            </span>
          </li>
        </ol>
      </template>
    </article>
  </section>
</template>

<script setup>
/** TD-13 §5: Admin → Vendor plans → "Featured places": who has them, who waits, give, extend and take away. */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { adminVendorPlanService, unwrapPlan } from '@/services/vendorPlan.service'
import { getErrorMessage } from '@/services/apiError'
import { endOfSkopjeDay, skopjeDate } from '@/utils/skopjeDay'

const { t, te, locale } = useI18n()
const groups = ref([])
const vendors = ref([])
const loading = ref(true)
const busy = ref(false)
const error = ref('')
const notice = ref('')
const vendorId = ref('')
const until = ref('')
const note = ref('')

const day = (iso) => skopjeDate(iso, locale.value)
const typeName = (type) => (te(`vendorType.${type}`) ? t(`vendorType.${type}`) : type)

function placeText(place) {
  if (place.status === 'ACTIVE') {
    return `${t('vendorPlan.featured.until', { date: day(place.endsAt) })} · ${t(`vendorPlan.source.${place.source}`)}`
  }
  return t(`vendorPlan.admin.featured.held.${place.holdReason}`, { date: skopjeDate(place.holdUntil, locale.value, true) })
}

async function load() {
  loading.value = true
  try {
    groups.value = unwrapPlan(await adminVendorPlanService.featured()) ?? []
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    loading.value = false
  }
}

async function loadVendors() {
  try {
    vendors.value = (unwrapPlan(await adminVendorPlanService.list({})) ?? []).filter((v) => v.approvalStatus === 'APPROVED')
  } catch (e) {
    error.value = getErrorMessage(e)
  }
}

async function act(run, done) {
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    await run()
    notice.value = done
    await load()
    return true
  } catch (e) {
    error.value = getErrorMessage(e)
    return false
  } finally {
    busy.value = false
  }
}

function startExtend(place) {
  vendorId.value = place.vendorId
  until.value = ''
  note.value = ''
}

async function grant() {
  const name = vendors.value.find((v) => v.vendorId === vendorId.value)?.name ?? ''
  const ok = await act(() => adminVendorPlanService.grantFeatured(vendorId.value, { until: endOfSkopjeDay(until.value), note: note.value }),
    t('vendorPlan.admin.changed', { name }))
  if (ok) {
    vendorId.value = ''
    until.value = ''
    note.value = ''
  }
}

function release(place) {
  const why = window.prompt(t('vendorPlan.admin.featured.releaseAsk', { name: place.name }))
  if (why === null) return
  act(() => adminVendorPlanService.releaseFeatured(place.vendorId, { note: why }), t('vendorPlan.admin.changed', { name: place.name }))
}

function remove(entry) {
  if (!window.confirm(t('vendorPlan.admin.featured.removeAsk', { name: entry.name }))) return
  act(() => adminVendorPlanService.removeFromFeaturedList(entry.id), t('vendorPlan.admin.changed', { name: entry.name }))
}

onMounted(() => {
  load()
  loadVendors()
})
</script>

<style scoped>
.featured-places { display: grid; gap: 16px; }
.muted { color: var(--ink-3); }
.small { font-size: 13px; }
.grant, .group { display: grid; gap: 10px; padding: 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); min-width: 0; }
.grant { grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); align-items: end; }
.grant h2 { grid-column: 1 / -1; }
h2 { margin: 0; font-size: 17px; }
h3 { margin: 6px 0 0; font-size: 14px; }
h2 small { font-size: 13px; font-weight: 400; margin-left: 6px; }
.field { display: grid; gap: 4px; min-width: 0; }
.field select, .field input { width: 100%; min-width: 0; box-sizing: border-box; }
.rows { list-style: none; margin: 0; padding: 0; }
.rows li { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) auto; gap: 10px; align-items: center;
  padding: 8px 0; border-top: 1px solid var(--sunken); overflow-wrap: anywhere; }
.actions { display: flex; flex-wrap: wrap; gap: 6px; }
.error { color: #b00020; }
.notice { color: var(--brand-main); font-weight: 600; }
@media (max-width: 640px) { .rows li { grid-template-columns: minmax(0, 1fr); gap: 4px; } }
</style>
