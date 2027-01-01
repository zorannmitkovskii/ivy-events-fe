<template>
  <div class="look" data-testid="studio-look">
    <div class="look__part">
      <b>{{ t('studioLook.logo') }}</b>
      <img v-if="logoKey" :src="publicImageUrl(logoKey)" :alt="t('studioLook.logo')" class="look__logo" />
      <div class="look__buttons">
        <label class="btn btn-ghost btn-sm look__pick">{{ busy ? t('studioLook.uploading') : t('studioLook.upload') }}
          <input type="file" accept="image/png,image/jpeg" :disabled="busy" data-testid="logo-file" @change="pick" />
        </label>
        <button v-if="logoKey" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="remove">{{ t('studioLook.remove') }}</button>
      </div>
      <small>{{ t('studioLook.logoHint') }}</small>
      <small v-if="waits" data-testid="logo-waits">{{ t('studioLook.waits') }}</small>
    </div>
    <div class="look__part">
      <b>{{ t('studioLook.color') }}</b>
      <div class="look__buttons">
        <input type="color" :value="color || '#1d4533'" :aria-label="t('studioLook.color')" data-testid="own-color" @change="emit('color', $event.target.value)" />
        <span v-if="color" class="look__sample" :style="{ background: color, color: textOn(color) }">{{ t('studioLook.sample') }}</span>
        <button v-if="color" type="button" class="btn btn-ghost btn-sm" @click="emit('color', '')">{{ t('studioLook.model') }}</button>
      </div>
      <small v-if="weak" role="status" data-testid="color-weak">{{ t('studioLook.weak') }}</small>
      <small v-else>{{ t('studioLook.colorHint') }}</small>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<script setup>
/** The studio's own logo and button colour (VD-76). */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { contrastRatio, textOn } from '@/composables/useBrandContrast'
import { getErrorMessage } from '@/services/apiError'
import { vendorWorkspaceService } from '@/services/vendorWorkspace.service'
import { publicImageUrl } from '@/utils/publicImage'

/** A button needs less contrast than words do. */
const MIN_SHAPE = 3
const props = defineProps({
  logoKey: { type: String, default: '' },
  /** A public profile shows a new logo only after approval. */
  waits: { type: Boolean, default: false },
  color: { type: String, default: '' },
})
const emit = defineEmits(['color', 'logo'])
const { t } = useI18n()
const busy = ref(false)
const error = ref('')
const weak = computed(() => Boolean(props.color) && contrastRatio(props.color, '#ffffff') < MIN_SHAPE)

async function change(action) {
  busy.value = true
  error.value = ''
  try {
    await action()
    emit('logo')
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

function pick(event) {
  const [file] = event.target.files
  event.target.value = ''
  if (file) change(() => vendorWorkspaceService.setLogo(file))
}

const remove = () => change(() => vendorWorkspaceService.removeLogo())
</script>

<style scoped src="../agency/agency-panels.css"></style>
<style scoped>
.look { border-top: 1px solid var(--line); display: grid; gap: 20px; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); margin-top: 18px; padding-top: 16px; }
.look__part { align-content: start; display: grid; gap: 8px; }
.look__part small { color: var(--ink-3); font-size: 13px; }
.look__logo { background: #fff; border: 1px solid var(--line); border-radius: 8px; height: 64px; max-width: 200px; object-fit: contain; padding: 8px; }
.look__buttons { align-items: center; display: flex; flex-wrap: wrap; gap: 10px; }
.look__pick { position: relative; }
.look__pick:focus-within { outline: 2px solid var(--moss); outline-offset: 2px; }
.look__pick input { cursor: pointer; inset: 0; opacity: 0; position: absolute; width: 100%; }
.look__buttons input[type='color'] { background: none; border: 1px solid var(--line); border-radius: 8px; height: 44px; padding: 3px; width: 60px; }
.look__sample { border-radius: 4px; font-size: 13px; font-weight: 700; padding: 11px 16px; }
</style>
