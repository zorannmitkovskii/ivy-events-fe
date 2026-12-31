<template>
  <div class="answer" data-testid="approval-answer">
    <p v-if="!may" class="quiet">{{ t('clientSpace.onlyLook') }}</p>
    <form v-else-if="changing" novalidate @submit.prevent="$emit('answer', false, comment.trim())">
      <label>{{ t('clientSpace.whatToChange') }}<textarea v-model="comment" rows="4" maxlength="1000" :disabled="busy" data-testid="approval-comment"></textarea></label>
      <p class="acts"><button type="submit" class="btn btn-primary btn-sm" :disabled="busy || !comment.trim()" data-testid="approval-send-change">{{ t('approvals.sendChange') }}</button>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="changing = false">{{ t('common.cancel') }}</button></p>
    </form>
    <p v-else class="acts">
      <button type="button" class="btn btn-primary btn-sm" :disabled="busy" data-testid="approval-yes" @click="$emit('answer', true, null)">{{ t('approvals.approve') }}</button>
      <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" data-testid="approval-change" @click="changing = true">{{ t('approvals.askChange') }}</button>
    </p>
  </div>
</template>

<script setup>
/** A yes to one version, or what to change in it (AG-77). */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

defineProps({ may: { type: Boolean, default: false }, busy: { type: Boolean, default: false } })
defineEmits(['answer'])
const { t } = useI18n()
const changing = ref(false)
const comment = ref('')
</script>

<style scoped>
.answer, .answer form { display: grid; gap: 10px; }
.answer p { margin: 0; }
.acts { display: flex; flex-wrap: wrap; gap: 10px; }
.quiet { color: var(--ink-3); font-size: 14px; }
.answer label { display: grid; gap: 6px; font-weight: 600; }
.answer textarea { width: 100%; padding: 10px 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
</style>
