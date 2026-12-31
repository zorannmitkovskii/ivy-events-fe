<template>
  <section class="collections" data-testid="collections">
    <h2>{{ t('collections.title') }}</h2>
    <p class="quiet">{{ t('collections.lead') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <form v-if="form" novalidate data-testid="collection-form" @submit.prevent="save">
      <label>{{ t('collections.name') }}<input v-model="form.name" type="text" maxlength="160" :disabled="busy" data-testid="collection-name" /></label>
      <label>{{ t('collections.description') }}<textarea v-model="form.description" rows="3" maxlength="2000" :disabled="busy"></textarea></label>
      <fieldset :disabled="busy">
        <legend>{{ t('collections.pick') }}</legend>
        <label v-for="item in items" :key="item.id" class="pick" :class="{ on: form.items.includes(item.id) }">
          <input v-model="form.items" type="checkbox" :value="item.id" />
          <img v-if="item.imageUrl" :src="item.imageUrl" alt="" loading="lazy" />
          <i v-else-if="item.colour" :style="{ background: item.colour }"></i>
          <span>{{ item.note || item.link || item.colour || t('collections.picture') }}</span>
        </label>
      </fieldset>
      <p class="acts"><button type="submit" class="btn btn-primary btn-sm" :disabled="busy || !form.name.trim() || !form.items.length" data-testid="collection-save">{{ t('common.save') }}</button>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="form = null">{{ t('common.cancel') }}</button></p>
    </form>
    <button v-else type="button" class="btn btn-ghost btn-sm" data-testid="collection-new" @click="edit(null)">+ {{ t('collections.add') }}</button>

    <article v-for="one in list" :key="one.id" data-testid="collection">
      <h3>{{ one.name }}</h3>
      <ConceptPieces :description="one.description" :pieces="one.items" />
      <p class="acts">
        <RouterLink v-if="staff && one.items.length" :to="{ path: `/${locale}/dashboard/events/approvals`, query: { concept: one.id } }" class="btn btn-primary btn-sm" data-testid="collection-send">{{ t('collections.send') }}</RouterLink>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="edit(one)">{{ t('common.edit') }}</button>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="remove(one)">{{ t('common.delete') }}</button>
      </p>
    </article>
  </section>
</template>

<script setup>
/** Pieces of the board put together as one idea, which the agency may send to the client to approve (AG-81). */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import ConceptPieces from '@/components/clientspace/ConceptPieces.vue'
import { confirmDialog } from '@/composables/useConfirm'
import { getErrorMessage } from '@/services/apiError'
import { hasRole } from '@/services/auth.service'
import { collectionsService } from '@/services/planning.service'

const props = defineProps({
  eventId: { type: String, required: true },
  /** What is on the board now. */
  items: { type: Array, required: true },
})
const { t, locale } = useI18n()
const staff = hasRole('AGENCY') || hasRole('AGENCY_MEMBER')

const list = ref([])
const form = ref(null)
const busy = ref(false)
const error = ref('')

/** Again when a piece was added, changed or taken off. */
watch(() => [props.eventId, props.items.map((one) => `${one.id}${one.note}`).join()], () => run(() => collectionsService.list(props.eventId)), { immediate: true })

async function run(ask) {
  busy.value = true
  error.value = ''
  try {
    list.value = (await ask()) ?? []
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}

function edit(one) {
  form.value = { id: one?.id ?? '', name: one?.name ?? '', description: one?.description ?? '', items: one?.items.map((item) => item.id) ?? [] }
}

async function save() {
  const { id, name, description, items } = form.value
  const there = props.items.map((one) => one.id)
  const request = { name: name.trim(), description: description.trim() || null, items: items.filter((one) => there.includes(one)) }
  if (await run(() => (id ? collectionsService.change(props.eventId, id, request) : collectionsService.add(props.eventId, request)))) form.value = null
}

async function remove(one) {
  if (await confirmDialog(t('collections.confirmDelete', { name: one.name }), { danger: true, confirmLabel: t('common.delete') })) await run(() => collectionsService.remove(props.eventId, one.id))
}
</script>

<style scoped>
.collections { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; margin-top: 28px; }
.collections h2, .collections h3, .collections p { margin: 0; overflow-wrap: anywhere; }
.collections h2 { font-size: 20px; }
.collections > .btn { justify-self: start; }
.collections article, .collections form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding: 18px; border: 1px solid var(--line, #ddd); border-radius: 16px; background: var(--card); }
.quiet { color: var(--ink-3); font-size: 14px; }
.acts { display: flex; flex-wrap: wrap; gap: 10px; }
form > label { display: grid; gap: 4px; font-size: 14px; font-weight: 600; }
form > label input, form textarea { width: 100%; min-height: 44px; padding: 8px 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
fieldset { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 10px; min-width: 0; max-height: 420px; margin: 0; padding: 0; overflow-y: auto; border: 0; }
legend { padding: 0 0 8px; font-size: 14px; font-weight: 600; }
.pick { position: relative; display: grid; align-content: start; gap: 6px; padding: 8px; border: 2px solid var(--line, #ddd); border-radius: 12px; font-size: 14px; overflow-wrap: anywhere; cursor: pointer; }
.pick.on { border-color: var(--ivy); }
.pick input { width: 20px; height: 20px; }
.pick img, .pick i { display: block; width: 100%; height: 90px; border-radius: 8px; object-fit: cover; }
.error { color: var(--error); font-weight: 600; }
</style>
