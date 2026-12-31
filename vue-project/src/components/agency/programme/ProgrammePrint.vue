<template>
  <Teleport to="body">
    <div class="programme-print" aria-hidden="true" data-testid="programme-print">
      <h1>{{ eventName || t('agenda.title') }}</h1>
      <p>{{ [eventDate && dayText(eventDate, locale), view === 'team' ? t('dayProgramme.team') : t('dayProgramme.guests')].filter(Boolean).join(' · ') }}</p>
      <table>
        <thead>
          <tr>
            <th>{{ t('agenda.form.time') }}</th>
            <th>{{ t('dayProgramme.name') }}</th>
            <th>{{ t('dayProgramme.space') }}</th>
            <template v-if="view === 'team'">
              <th>{{ t('dayProgramme.responsible') }}</th>
              <th>{{ t('dayProgramme.vendor') }}</th>
              <th>{{ t('dayProgramme.preparation') }}</th>
              <th>{{ t('dayProgramme.note') }}</th>
            </template>
          </tr>
        </thead>
        <tbody>
          <tr v-for="line in lines" :key="line.id">
            <td class="when">{{ timeOf(line) }}<small v-if="line.nextDay"><br />{{ t('dayProgramme.afterMidnight') }}</small></td>
            <td><b>{{ nameOf(line) }}</b><template v-if="moreOf(line)"><br />{{ moreOf(line) }}</template></td>
            <td>{{ line.space }}</td>
            <template v-if="view === 'team'">
              <td>{{ line.responsible }}<template v-if="line.contactPhone"><br />{{ line.contactPhone }}</template></td>
              <td>{{ line.vendor }}</td>
              <td class="text">{{ line.preparation }}</td>
              <td class="text">{{ line.note }}</td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
  </Teleport>
</template>

<script setup>
/** What goes on paper: the view that is chosen on the screen, and nothing the other one holds (AG-103). */
import { useI18n } from 'vue-i18n'
import { dayText } from '@/composables/useAdminNames'
import { useLineText } from './useLineText'

defineProps({
  lines: { type: Array, required: true },
  /** `team` or `guests` */
  view: { type: String, required: true },
  eventName: { type: String, default: '' },
  eventDate: { type: String, default: '' },
})

const { t, locale } = useI18n()
const { nameOf, moreOf, timeOf } = useLineText()
</script>

<style>
.programme-print { display: none; }
@media print {
  body:has(> .programme-print) > *:not(.programme-print) { display: none !important; }
  .programme-print { display: block; color: #000; background: #fff; font-size: 11pt; }
  .programme-print h1 { margin: 0 0 2mm; font-size: 18pt; }
  .programme-print table { width: 100%; border-collapse: collapse; }
  .programme-print th, .programme-print td { padding: 2mm; border-bottom: 1px solid #bbb; text-align: left; vertical-align: top; }
  .programme-print th { font-size: 9pt; }
  .programme-print tr { break-inside: avoid; }
  .programme-print .when { white-space: nowrap; }
  .programme-print .text { white-space: pre-line; }
}
</style>
