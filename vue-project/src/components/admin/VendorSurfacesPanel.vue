<template>
  <section class="panel" data-testid="vendor-surfaces">
    <h3>{{ t('vendorSurfaces.title') }}</h3>
    <p class="explain">{{ t('vendorSurfaces.explain') }}</p>
    <label v-for="one in SURFACES" :key="one.name" class="switch">
      <input type="checkbox" :checked="state?.[one.key]" :disabled="!state || busy" :data-testid="`surface-${one.key}`" @change="turn(one, $event.target)" />
      <span>{{ t(`vendorSurfaces.${one.key}`) }}<small>{{ t(`vendorSurfaces.${one.key}Hint`) }}</small></span>
    </label>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup>
/** The two switches of the vendor side: search, and sign-up of new vendors (VD-31). */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { vendorSurfacesService } from '@/services/vendorSurfaces.service'
import { getErrorMessage } from '@/services/apiError'

const SURFACES = [{ name: 'DIRECTORY', key: 'directory' }, { name: 'INTAKE', key: 'intake' }]

const { t } = useI18n()
const state = ref(null)
const busy = ref(false)
const error = ref('')

async function run(work) {
  busy.value = true
  error.value = ''
  try {
    state.value = await work()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
onMounted(() => run(vendorSurfacesService.state))

async function turn(one, box) {
  await run(() => vendorSurfacesService.set(one.name, box.checked))
  // A refused change leaves the box as the server has it.
  box.checked = Boolean(state.value?.[one.key])
}
</script>

<style scoped>
.panel { padding: 1.25rem; border: 1px solid var(--line, #e1e6e1); border-radius: 12px; }
.explain { color: var(--ink-3); font-size: 14px; }
.switch { display: flex; align-items: flex-start; gap: 10px; min-height: 44px; margin-top: 12px; }
.switch input { width: 20px; height: 20px; }
.switch small { display: block; color: var(--ink-3); font-size: 13px; }
.error { color: var(--rose-ink, #9b2c2c); }
</style>
