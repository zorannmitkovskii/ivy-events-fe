<template>
  <div>
    <PageHead :title="t('resources.title')" :subtitle="t('resources.subtitle')" />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="!all && !error" class="muted">{{ t('common.loading') }}</p>
    <button v-if="!all && error" type="button" class="btn btn-ghost btn-sm" @click="load">{{ t('directory.retry') }}</button>

    <template v-if="all">
      <p v-if="!all.length" class="card empty">{{ t('resources.none') }}</p>
      <section v-for="group in groups" :key="group.kind" class="card group">
        <h2>{{ t(`resources.kinds.${group.kind}`) }}</h2>
        <ul>
          <li v-for="one in group.list" :key="one.id" data-testid="resource">
            <div><b>{{ one.name }}</b><small>{{ about(one) }}</small></div>
            <div class="tools">
              <button type="button" class="btn btn-ghost btn-sm" @click="edit(one)">{{ t('vendorServices.edit') }}</button>
              <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="run(() => vendorResourcesService.archive(one.id))">{{ t('vendorServices.archive') }}</button>
            </div>
          </li>
        </ul>
      </section>

      <div class="add">
        <button v-for="{ kind } in RESOURCE_KINDS" :key="kind" type="button" class="btn btn-ghost btn-sm" :data-testid="`add-${kind}`" @click="start(kind)">+ {{ t(`resources.one.${kind}`) }}</button>
      </div>

      <MemberTimes v-if="people.length" :people="people" />

      <details v-if="archived.length" class="card group">
        <summary>{{ t('vendorServices.archived', { n: archived.length }) }}</summary>
        <ul>
          <li v-for="one in archived" :key="one.id">
            <div><b>{{ one.name }}</b><small>{{ t(`resources.one.${one.kind}`) }}</small></div>
            <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="run(() => vendorResourcesService.archive(one.id, false))">{{ t('vendorServices.restore') }}</button>
          </li>
        </ul>
      </details>
    </template>

    <BaseModal :open="!!form" :title="form ? t(`resources.one.${form.kind}`) : ''" @close="form = null">
      <form v-if="form" id="resource-form" class="resource-form" @submit.prevent="save">
        <label><span>{{ t('resources.name') }} *</span><input v-model.trim="form.name" maxlength="120" required data-testid="resource-name" /></label>
        <component :is="setup.fields" v-if="setup.fields" v-model="form.more" />
        <fieldset v-if="partsFor.length">
          <legend>{{ t(`resources.parts.${form.kind}`) }}</legend>
          <label v-for="part in partsFor" :key="part.id" class="tick"><input v-model="form.parts" type="checkbox" :value="part.id" /> {{ part.name }}</label>
        </fieldset>
        <p v-else-if="form.kind === 'TEAM'" class="muted">{{ t('resources.noPeople') }}</p>
        <label v-if="form.kind === 'PERSON' && form.id && members.length"><span>{{ t('myWork.account') }}</span>
          <select v-model="form.userId" data-testid="resource-member">
            <option :value="null">{{ t('myWork.noAccount') }}</option>
            <option v-for="member in members" :key="member.id" :value="member.id">{{ [member.firstName, member.lastName].filter(Boolean).join(' ') || member.email }} ({{ member.email }})</option>
          </select><small class="muted">{{ t('myWork.accountHint') }}</small>
        </label>
        <p v-if="formError" class="error" role="alert">{{ formError }}</p>
      </form>
      <template #footer>
        <button type="button" class="btn btn-ghost btn-sm" @click="form = null">{{ t('common.cancel') }}</button>
        <button type="submit" form="resource-form" class="btn btn-primary btn-sm" :disabled="busy" data-testid="resource-save">{{ t('common.save') }}</button>
      </template>
    </BaseModal>
  </div>
</template>

<script setup>
/** The vendor's own people, teams, halls and equipment (VD-38, VD-39, VD-41). */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import MemberTimes from '@/components/vendor/resources/MemberTimes.vue'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import { RESOURCE_KINDS } from '@/config/resourceKinds'
import { getErrorMessage } from '@/services/apiError'
import { vendorResourcesService } from '@/services/vendorResources.service'
import { vendorTeamService } from '@/services/vendorTeam.service'
import { hasRole } from '@/services/auth.service'
import { unwrap, vendorWorkspaceService } from '@/services/vendorWorkspace.service'

const { t } = useI18n()
const all = ref(null)
const form = ref(null)
const busy = ref(false)
const error = ref('')
const formError = ref('')

const active = computed(() => all.value.filter((one) => !one.archived))
const people = computed(() => active.value.filter((one) => one.kind === 'PERSON'))
const archived = computed(() => all.value.filter((one) => one.archived))
const groups = computed(() => RESOURCE_KINDS.map(({ kind }) => ({ kind, list: active.value.filter((one) => one.kind === kind) })).filter((group) => group.list.length))
const setup = computed(() => RESOURCE_KINDS.find((one) => one.kind === form.value?.kind) ?? {})
/** People go in a team; plain halls make a combined one. */
const partsFor = computed(() => {
  if (form.value?.kind === 'TEAM') return active.value.filter((one) => one.kind === 'PERSON')
  if (form.value?.kind !== 'SPACE' || all.value.some((one) => one.parts.includes(form.value.id))) return []
  return active.value.filter((one) => one.kind === 'SPACE' && one.id !== form.value.id && !one.parts.length)
})
const nameOf = (id) => all.value.find((one) => one.id === id)?.name

const about = (one) => [
  one.parts.map(nameOf).filter(Boolean).join(', '),
  one.space && t(one.space.minGuests ? 'resources.space.fromTo' : 'resources.space.upTo', { min: one.space.minGuests, max: one.space.maxGuests }),
  one.space?.layouts.map((layout) => layout.name).join(', '),
  one.space?.shifts.map((shift) => `${shift.name} ${shift.from}–${shift.to}`).join(', '),
  one.stock && t('resources.stock.usable', { n: one.stock.total - one.stock.outOfUse, total: one.stock.total }),
  one.stock?.outOfUse && t('resources.stock.outOf', { n: one.stock.outOfUse }),
].filter(Boolean).join(' · ')

/** Only the owner says which account a person is. */
const members = ref([])
async function loadMembers() {
  if (!hasRole('VENDOR')) return
  members.value = await vendorWorkspaceService.team().then((answer) => unwrap(answer) ?? [], () => [])
}

onMounted(() => {
  load()
  loadMembers()
})

async function load() {
  error.value = ''
  try {
    take(await vendorResourcesService.list())
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}

function take(response) {
  const list = unwrap(response)
  all.value = Array.isArray(list) ? list : []
}

function start(kind) {
  formError.value = ''
  form.value = { kind, name: '', parts: [], more: RESOURCE_KINDS.find((one) => one.kind === kind).blank?.() }
}

function edit(one) {
  formError.value = ''
  const { key, blank } = RESOURCE_KINDS.find((kind) => kind.kind === one.kind)
  form.value = { id: one.id, kind: one.kind, name: one.name, userId: one.userId ?? null, parts: [...one.parts], more: key ? { ...blank(), ...JSON.parse(JSON.stringify(one[key])) } : undefined }
}

/** An emptied number box holds '' and would be refused. */
const clean = (value) => JSON.parse(JSON.stringify(value ?? null, (key, one) => (one === '' ? null : one)))

async function save() {
  const { id, kind, name, parts, more } = form.value
  const body = { kind, name, parts, space: null, stock: null }
  if (setup.value.key) body[setup.value.key] = clean(more)
  const { userId } = form.value
  const linked = all.value.find((one) => one.id === id)?.userId ?? null
  if (!(await run(() => (id ? vendorResourcesService.change(id, body) : vendorResourcesService.add(body)), formError))) return
  if (id && userId !== undefined && userId !== linked && !(await run(() => vendorTeamService.link(id, userId), formError))) return
  form.value = null
}

async function run(action, where = error) {
  busy.value = true
  where.value = ''
  try {
    take(await action())
    return true
  } catch (failure) {
    where.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.card { padding: 16px 18px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
.empty { color: var(--ink-2); }
.group { margin-bottom: 14px; }
.group h2 { margin: 0 0 4px; font-size: 18px; }
.group ul { margin: 0; padding: 0; list-style: none; }
.group li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; min-height: 52px; padding: 8px 0; border-top: 1px solid var(--line); }
.group li > :first-child { min-width: 0; overflow-wrap: anywhere; }
.group small { display: block; color: var(--ink-3); font-size: 13px; }
.group summary { min-height: 44px; line-height: 44px; cursor: pointer; }
.tools, .add { display: flex; flex-wrap: wrap; gap: 8px; }
.add { margin: 14px 0; }
.add .btn, .tools .btn { min-height: 44px; }
.muted { color: var(--ink-3); }
.error { color: var(--rose-ink); }
.resource-form { display: grid; gap: 14px; }
.resource-form fieldset { margin: 0; padding: 0; border: 0; }
.resource-form legend { padding: 0; font-weight: 600; }
.resource-form > label:not(.tick) { display: grid; gap: 5px; }
.resource-form > label > span { font-size: 12.5px; font-weight: 600; color: var(--ink-3); }
.resource-form > label > input, .resource-form > label > select { box-sizing: border-box; width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; }
.resource-form .tick { display: flex; flex-direction: row; align-items: center; gap: 8px; min-height: 44px; }
</style>
