<template>
  <AnimatedInvitation
    v-if="ready"
    :design="design.id"
    :intro="design.intro"
    :intro-visible="closed"
    :scratch="design.opens === 'scratch' && !seen"
    :lang="lang"
    :content="content"
    :dear="greetingFor([], lang)"
    :hide="STD_HIDDEN"
    :title="title"
    :note="note"
    :send="nothing"
    @enter="closed = false"
    @date-seen="onDateSeen"
  />
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AnimatedInvitation from '@/components/invitations/animated/AnimatedInvitation.vue'
import { greetingFor } from '@/animated/content.js'
import { loadLook } from '@/animated/designs.js'
import { STD_HIDDEN, stdCalendar, stdContent, stdDesign } from '@/utils/saveTheDate'
import { dateSeen, rememberDateSeen } from '@/utils/dateSeen'

/** One "Save the Date" on the screen: an invitation's opening and cover, a sentence and the calendar. */
const props = defineProps({
  /** `{ design, firstName, secondName, date, city, message }` */
  page: { type: Object, required: true },
  lang: { type: String, default: 'mk' },
  /** The link's code; '' in the couple's own preview, where nothing is remembered. */
  code: { type: String, default: '' },
})
const emit = defineEmits(['opened'])
const { t } = useI18n()

const nothing = async () => {}
const design = computed(() => stdDesign(props.page.design))
const content = computed(() => stdContent(props.page, props.lang, t))
const title = computed(() => t('std.title', { one: props.page.firstName, other: props.page.secondName }))
const closed = ref(true)
const ready = ref(false)
const seen = ref(props.code ? dateSeen(`std_${props.code}`) : false)
const uncovered = ref(seen.value)

watch(() => design.value.id, async (id) => {
  ready.value = false
  // Without its colours it still opens, in the design's own.
  await loadLook(id).catch(() => {})
  if (id !== design.value.id) return
  closed.value = true
  uncovered.value = seen.value
  ready.value = true
}, { immediate: true })
watch(closed, (is) => { if (!is) emit('opened') })

function onDateSeen() {
  uncovered.value = true
  if (props.code) rememberDateSeen(`std_${props.code}`)
}

const note = computed(() => ({
  text: props.page.message || t('std.sentence'),
  // The calendar would tell the date before it is scratched off.
  button: props.page.date && (design.value.opens !== 'scratch' || uncovered.value) ? t('std.calendar') : '',
  press: toCalendar,
}))

function toCalendar() {
  const url = URL.createObjectURL(new Blob([stdCalendar(props.page, title.value, props.code || 'std')], { type: 'text/calendar' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: 'save-the-date.ics' })
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
</script>
