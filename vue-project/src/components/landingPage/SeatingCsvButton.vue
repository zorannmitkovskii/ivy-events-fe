<template>
  <button type="button" data-testid="seating-csv" @click="download">{{ $t('seatingGuide.example.download') }}</button>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { saveBlob } from '@/composables/useGuestImport'
import { exampleCsv } from '@/utils/seatingExample'

/** The guide's six test guests as a file the import reads. Made here, nothing is asked of the server. */
const { t, tm } = useI18n()

function download() {
  const csv = exampleCsv(tm('seatingGuide.example.head'), tm('seatingGuide.example.rows'))
  saveBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${t('seatingGuide.example.file')}.csv`)
}
</script>
