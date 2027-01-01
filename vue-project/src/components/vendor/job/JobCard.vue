<template>
  <section class="job-card" aria-labelledby="job-what" data-testid="job-card">
    <div class="head">
      <h2 id="job-what">{{ t('job.card') }}</h2>
      <button v-if="job.manages && !job.cancelled && !closed" type="button" class="btn btn-ghost btn-sm" data-testid="job-edit" @click="$emit('edit')">{{ t(fromAgency ? 'job.editSchedule' : 'common.edit') }}</button>
    </div>
    <p v-if="!job.written" class="muted">{{ t('job.notWritten') }}</p>
    <dl>
      <template v-if="job.arrivesAt"><dt>{{ t('job.arrives') }}</dt><dd>{{ momentText(job.arrivesAt, locale) }}</dd></template>
      <template v-if="job.address"><dt>{{ t('job.address') }}</dt><dd><a :href="mapHref" target="_blank" rel="noopener">{{ job.address }}</a></dd></template>
      <template v-if="job.contactName || job.contactPhone"><dt>{{ t('job.contact') }}</dt><dd>{{ job.contactName }} <a v-if="job.contactPhone" :href="`tel:${job.contactPhone.replace(/[^+\\d]/g, '')}`">{{ job.contactPhone }}</a></dd></template>
      <template v-if="job.guests"><dt>{{ t('job.guests') }}</dt><dd>{{ job.guests }}</dd></template>
      <template v-if="job.with.length"><dt>{{ t('job.with') }}</dt><dd>{{ job.with.join(', ') }}</dd></template>
      <template v-if="job.services.length"><dt>{{ t('job.services') }}</dt><dd><ul><li v-for="(one, i) in job.services" :key="i">{{ one.name }}{{ one.quantity ? ` × ${Number(one.quantity)}` : '' }}</li></ul></dd></template>
      <template v-if="job.duties"><dt>{{ t('job.duties') }}</dt><dd class="words">{{ job.duties }}</dd></template>
      <template v-if="job.schedule"><dt>{{ t('job.schedule') }}</dt><dd class="words">{{ job.schedule }}</dd></template>
    </dl>

    <template v-if="job.files.length || job.manages">
      <h3>{{ t('job.files') }}</h3>
      <ul v-if="job.files.length" class="files">
        <li v-for="file in job.files" :key="file.id">
          <button type="button" class="name" @click="$emit('download', file)">{{ file.name }}</button>
          <button v-if="job.manages && !job.cancelled && !closed" type="button" class="btn btn-ghost btn-sm" :disabled="busy" :aria-label="`${t('common.remove')}: ${file.name}`" @click="$emit('detach', file)">{{ t('common.remove') }}</button>
        </li>
      </ul>
      <label v-if="job.manages && !job.cancelled && !closed && job.files.length < 10" class="btn btn-ghost btn-sm attach">{{ t('job.attach') }}<input type="file" :disabled="busy" data-testid="job-file" @change="attach" /></label>
    </template>

    <template v-if="!job.cancelled && !closed && job.firm">
      <div v-if="job.mine !== true" class="receipt">
        <p v-if="job.mine === false" class="changed" role="status" data-testid="job-changed">{{ t('job.changed') }}</p>
        <button type="button" class="btn btn-primary" :disabled="busy" data-testid="job-confirm" @click="$emit('confirm')">{{ t('job.confirm') }}</button>
      </div>
      <p v-else class="ok" data-testid="job-confirmed">{{ t('job.confirmed') }}</p>
    </template>
    <ul v-if="job.manages && job.receipts.length" class="who">
      <li v-for="(one, i) in job.receipts" :key="i">{{ t(one.current ? 'job.readBy' : 'job.readOld', { name: one.name, when: momentText(one.at, locale) }) }}</li>
    </ul>
  </section>
</template>

<script setup>
/** What one job asks for, as the whole team reads it; amounts are never here (VD-52). */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { momentText } from '@/composables/useAdminNames'

const props = defineProps({ job: { type: Object, required: true }, closed: { type: Boolean, default: false }, busy: { type: Boolean, default: false } })
const emit = defineEmits(['edit', 'attach', 'detach', 'download', 'confirm'])

const { t, locale } = useI18n()
const fromAgency = computed(() => !!props.job.agency)
const mapHref = computed(() => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(props.job.address)}`)

function attach(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (file) emit('attach', file)
}
</script>

<style scoped src="./job.css"></style>
<style scoped>
dl { display: grid; gap: 10px 18px; grid-template-columns: minmax(90px, 150px) 1fr; margin: 0; }
dt { color: var(--ink-3); font-size: 14px; }
dd { min-width: 0; margin: 0; overflow-wrap: anywhere; }
dd ul { margin: 0; padding-left: 18px; }
.files, .who { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.files li { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.files .name { min-height: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; text-decoration: underline; cursor: pointer; overflow-wrap: anywhere; }
.attach { position: relative; justify-self: start; cursor: pointer; }
.attach input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.attach:focus-within { outline: 2px solid var(--ivy); outline-offset: 2px; }
.receipt { display: grid; gap: 8px; justify-items: start; }
.receipt .btn { min-height: 48px; }
.who { color: var(--ink-3); font-size: 14px; }
@media (max-width: 480px) { dl { grid-template-columns: 1fr; gap: 2px; } dd { margin-bottom: 10px; } }
</style>
