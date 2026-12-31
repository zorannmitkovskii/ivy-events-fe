<template>
  <div class="fields">
    <div class="pair">
      <label><span>{{ t('resources.space.max') }} *</span><input v-model.number="space.maxGuests" type="number" min="1" max="100000" required data-testid="space-max" /></label>
      <label><span>{{ t('resources.space.min') }}</span><input v-model.number="space.minGuests" type="number" min="1" max="100000" /></label>
      <label><span>{{ t('resources.space.prep') }}</span><input v-model.number="space.prep" type="number" min="0" max="1440" /></label>
    </div>
    <fieldset>
      <legend>{{ t('resources.space.layouts') }}</legend>
      <div v-for="(layout, index) in space.layouts" :key="index" class="pair">
        <label><span>{{ t('resources.name') }}</span><input v-model.trim="layout.name" maxlength="60" required :placeholder="t('resources.space.layoutHint')" /></label>
        <label><span>{{ t('resources.space.max') }}</span><input v-model.number="layout.maxGuests" type="number" min="1" max="100000" /></label>
        <button type="button" class="btn btn-ghost btn-sm" @click="space.layouts.splice(index, 1)">{{ t('common.remove') }}</button>
      </div>
      <button v-if="space.layouts.length < 12" type="button" class="btn btn-ghost btn-sm" data-testid="add-layout" @click="space.layouts.push({ name: '', maxGuests: null })">+ {{ t('resources.space.addLayout') }}</button>
    </fieldset>
    <fieldset>
      <legend>{{ t('resources.space.shifts') }}</legend>
      <div v-for="(shift, index) in space.shifts" :key="index" class="pair">
        <label><span>{{ t('resources.name') }}</span><input v-model.trim="shift.name" maxlength="60" required :placeholder="t('resources.space.shiftHint')" /></label>
        <label><span>{{ t('resources.space.from') }}</span><input v-model="shift.from" type="time" required /></label>
        <label><span>{{ t('resources.space.to') }}</span><input v-model="shift.to" type="time" required /></label>
        <button type="button" class="btn btn-ghost btn-sm" @click="space.shifts.splice(index, 1)">{{ t('common.remove') }}</button>
      </div>
      <button v-if="space.shifts.length < 6" type="button" class="btn btn-ghost btn-sm" @click="space.shifts.push({ name: '', from: '12:00', to: '17:00' })">+ {{ t('resources.space.addShift') }}</button>
    </fieldset>
  </div>
</template>

<script setup>
/** What a hall takes: guests, ways to set it up, hours and the time to clear it (VD-39). */
import { useI18n } from 'vue-i18n'

const space = defineModel({ type: Object, required: true })
const { t } = useI18n()
</script>

<style scoped src="./fields.css"></style>
