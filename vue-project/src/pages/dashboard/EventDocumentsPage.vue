<template>
  <div class="papers">
    <PageHeader :title="t('eventPapers.title')" :subtitle="t('eventPapers.subtitle')">
      <template v-if="desk" #actions><button type="button" class="btn btn-primary" data-testid="paper-new" @click="edit(null)">{{ t('eventPapers.add') }}</button></template>
    </PageHeader>
    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <form v-if="form" class="card form" novalidate data-testid="paper-form" @submit.prevent="save">
      <label>{{ t('eventPapers.name') }}<input v-model="form.title" type="text" maxlength="200" :disabled="busy" data-testid="paper-title" /></label>
      <label>{{ t('eventPapers.category') }}
        <select v-model="form.category" :disabled="busy"><option v-for="one in CATEGORIES" :key="one" :value="one">{{ t(`eventPapers.kind.${one}`) }}</option></select></label>
      <label>{{ t('eventPapers.until') }}<input v-model="form.openUntil" type="date" :disabled="busy" /></label>
      <label v-if="!form.id">{{ t('eventPapers.file') }}<input type="file" :accept="ACCEPT" :disabled="busy" data-testid="paper-file" @change="form.file = $event.target.files[0] ?? null" /></label>
      <p class="quiet wide">{{ t('eventPapers.hint') }}</p>
      <p class="acts wide"><button type="submit" class="btn btn-primary btn-sm" :disabled="busy || !form.title.trim() || (!form.id && !form.file)" data-testid="paper-save">{{ t('common.save') }}</button>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="form = null">{{ t('common.cancel') }}</button></p>
    </form>

    <section v-for="group in groups" :key="group.kind" class="card">
      <h2>{{ t(`eventPapers.kind.${group.kind}`) }}</h2>
      <article v-for="paper in group.papers" :key="paper.id" data-testid="paper">
        <h3>{{ paper.title }}</h3>
        <p v-if="paper.openUntil" class="quiet">{{ t('eventPapers.openUntil', { date: dayText(paper.openUntil, locale) }) }}</p>
        <ul>
          <li v-for="one in paper.versions" :key="one.id" data-testid="paper-version">
            <p><b>{{ t('offers.version', { n: one.version }) }}</b> <button type="button" class="file" :disabled="busy" @click="open(one)">{{ one.fileName }}</button></p>
            <p :class="one.sharedWith.length ? 'seen' : 'quiet'">{{ one.sharedWith.length ? t('eventPapers.seenBy', { names: names(one.sharedWith) }) : t('eventPapers.internal') }}</p>
            <button v-if="desk.mayShare && desk.recipients.length && sharing?.id !== one.id" type="button" class="btn btn-ghost btn-sm" :disabled="busy" data-testid="paper-share" @click="sharing = { id: one.id, spaces: [...one.sharedWith] }">{{ t('eventPapers.share') }}</button>
            <form v-if="sharing?.id === one.id" data-testid="paper-sharing" @submit.prevent="share(paper, one)">
              <fieldset :disabled="busy">
                <legend>{{ t('eventPapers.who', { title: paper.title, n: one.version }) }}</legend>
                <label v-for="person in desk.recipients" :key="person.spaceId" class="tick"><input v-model="sharing.spaces" type="checkbox" :value="person.spaceId" />{{ person.name }}{{ person.waiting ? ` (${t('approvals.notInside')})` : '' }}</label>
              </fieldset>
              <p class="quiet">{{ t('eventPapers.replaces') }}</p>
              <p class="acts"><button type="submit" class="btn btn-primary btn-sm" :disabled="busy" data-testid="paper-share-save">{{ t('common.confirm') }}</button>
                <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="sharing = null">{{ t('common.cancel') }}</button></p>
            </form>
          </li>
        </ul>
        <p class="acts">
          <label class="btn btn-ghost btn-sm upload">{{ t('eventPapers.newVersion') }}<input type="file" :accept="ACCEPT" :disabled="busy" data-testid="paper-version-file" @change="addVersion(paper, $event)" /></label>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="edit(paper)">{{ t('common.edit') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="remove(paper)">{{ t('common.delete') }}</button>
        </p>
      </article>
    </section>
    <EmptyState v-if="desk && !desk.documents.length && !form" :title="t('eventPapers.empty')" :body="t('eventPapers.emptyBody')" />
    <p v-if="desk && !desk.recipients.length && desk.documents.length" class="quiet">{{ t('eventPapers.nobody') }}</p>
  </div>
</template>

<script setup>
/** An event's papers: the team's own until one version is shared with somebody at the client (AG-80). */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { dayText } from '@/composables/useAdminNames'
import { useAuthUser } from '@/composables/useAuthUser'
import { confirmDialog } from '@/composables/useConfirm'
import { saveBlob } from '@/composables/useGuestImport'
import { getErrorMessage } from '@/services/apiError'
import { eventPapersService } from '@/services/eventPapers.service'

const CATEGORIES = ['CONTRACT', 'VENUE', 'VENDOR', 'DESIGN', 'GUESTS', 'OTHER']
const ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.csv,.txt,.jpg,.jpeg,.png,.webp,.heic'
const MAX_BYTES = 15 * 1024 * 1024

const { t, locale } = useI18n()
const eventId = useAuthUser().eventId.value

const desk = ref(null)
const form = ref(null)
const sharing = ref(null)
const busy = ref(false)
const error = ref('')
const groups = computed(() => CATEGORIES.map((kind) => ({ kind, papers: desk.value?.documents.filter((one) => one.category === kind) ?? [] })).filter((one) => one.papers.length))
const names = (spaces) => desk.value.recipients.filter((one) => spaces.includes(one.spaceId)).map((one) => one.name).join(', ')

onMounted(() => run(() => eventPapersService.all(eventId)))

/** True when it went through; the answer is the whole list. */
async function run(ask, done = (data) => { desk.value = data }) {
  busy.value = true
  error.value = ''
  try {
    done(await ask())
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}

const fits = (file) => {
  if (file.size <= MAX_BYTES) return true
  error.value = t('eventPapers.tooLarge')
  return false
}

function edit(paper) {
  form.value = { id: paper?.id ?? '', title: paper?.title ?? '', category: paper?.category ?? 'CONTRACT', openUntil: paper?.openUntil ?? '', file: null }
}

async function save() {
  const { id, title, category, openUntil, file } = form.value
  const details = { title: title.trim(), category, openUntil: openUntil || null }
  if (!id && !fits(file)) return
  if (await run(() => (id ? eventPapersService.change(eventId, id, details) : eventPapersService.add(eventId, details, file)))) form.value = null
}

async function addVersion(paper, event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (file && fits(file)) await run(() => eventPapersService.addVersion(eventId, paper.id, file))
}

async function remove(paper) {
  if (!await confirmDialog(t('eventPapers.confirmDelete', { title: paper.title }), { danger: true, confirmLabel: t('common.delete') })) return
  await run(() => eventPapersService.remove(eventId, paper.id))
}

async function share(paper, version) {
  if (await run(() => eventPapersService.share(eventId, version.id, sharing.value.spaces))) sharing.value = null
}

const open = (version) => run(() => eventPapersService.file(eventId, version.id), (blob) => saveBlob(blob, version.fileName))
</script>

<style scoped>
.papers { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.papers p, .papers h2, .papers h3 { margin: 0; overflow-wrap: anywhere; }
.papers h2 { font-size: 18px; }
.papers h3 { font-size: 16px; }
.card { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; padding: 18px; border: 1px solid var(--line, #ddd); border-radius: 16px; background: var(--card); }
article { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
article + article { padding-top: 14px; border-top: 1px solid var(--line, #ddd); }
.papers ul { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.papers li { display: grid; gap: 6px; justify-items: start; padding: 12px; border: 1px solid var(--line, #ddd); border-radius: 12px; }
.file { min-height: 40px; padding: 0 4px; border: 0; background: none; color: var(--ivy); font: inherit; text-align: left; text-decoration: underline; overflow-wrap: anywhere; cursor: pointer; }
.quiet { color: var(--ink-3); font-size: 14px; }
.seen { color: var(--ivy); font-size: 14px; font-weight: 600; }
.acts { display: flex; flex-wrap: wrap; gap: 10px; }
.upload { position: relative; overflow: hidden; }
.upload input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.upload:focus-within { outline: 2px solid var(--ivy); outline-offset: 2px; }
.form { grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); }
.wide { grid-column: 1 / -1; }
.form label { display: grid; align-content: start; gap: 4px; font-size: 14px; font-weight: 600; }
.form input, .form select { width: 100%; min-width: 0; min-height: 44px; padding: 8px 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
li form { display: grid; gap: 8px; width: 100%; }
fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
legend { padding: 0; font-weight: 600; }
.tick { display: flex; align-items: center; gap: 10px; min-height: 44px; }
.tick input { width: 20px; height: 20px; }
.error { color: var(--error); font-weight: 600; }
</style>
