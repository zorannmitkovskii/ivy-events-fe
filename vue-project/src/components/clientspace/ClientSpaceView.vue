<template>
  <div class="space" :class="{ branded: view.brand }" :style="look" data-testid="client-space">
    <div v-if="view.brand" class="agency-band" data-testid="space-brand"><AgencyMark :logo="view.brand.logoUrl" :name="view.agency.name" /></div>
    <p v-if="view.cancelled" class="warn">{{ t('clientSpace.cancelled') }}</p>

    <section v-if="waiting.length || asked.length" class="card waiting">
      <h2>{{ t('clientSpace.waiting') }}</h2>
      <ul><li v-for="one in waiting" :key="one.offer.id">{{ offerName(one) }}<small v-if="one.offer.validUntil">{{ t('offers.validUntil') }}: {{ dayText(one.offer.validUntil, locale) }}</small></li>
        <li v-for="one in asked" :key="one.id">{{ approvalName(one) }}<small v-if="one.dueDate">{{ t('approvals.dueOn', { date: dayText(one.dueDate, locale) }) }}</small></li></ul>
    </section>

    <section v-for="one in approvals" :key="one.id" class="card" data-testid="space-approval">
      <h2>{{ approvalName(one) }}</h2>
      <p class="quiet">{{ [t('offers.version', { n: one.version }), t(`approvals.status${one.status}`), one.answeredAt && momentText(one.answeredAt, locale), one.open && one.dueDate && t('approvals.dueOn', { date: dayText(one.dueDate, locale) })].filter(Boolean).join(' · ') }}</p>
      <p v-if="one.note" class="long">{{ one.note }}</p>
      <ApprovalContent v-if="one.open && one.content" :kind="one.kind" :content="one.content" :approval="one.id" :space="preview ? null : view.id" />
      <details v-else-if="one.content"><summary>{{ t('approvals.look') }}</summary><ApprovalContent :kind="one.kind" :content="one.content" :approval="one.id" :space="preview ? null : view.id" /></details>
      <p v-if="one.comment" class="comment">{{ one.comment }}</p>
      <slot name="approval" :one="one" />
    </section>

    <section v-if="view.tasks.length" class="card">
      <h2>{{ t('clientSpace.dates') }}</h2>
      <ul>
        <li v-for="task in tasks" :key="task.id" :class="{ done: task.done }">
          <span>{{ task.title }}</span>
          <small>{{ task.done ? t('clientSpace.done') : task.date ? dayText(task.date, locale) : t('clientSpace.noDate') }}</small>
        </li>
      </ul>
    </section>

    <section v-for="one in view.offers" :key="one.offer.id" class="card" data-testid="space-offer">
      <h2>{{ offerName(one) }}</h2>
      <p class="quiet">{{ [t('offers.version', { n: one.offer.version }), t(one.status === 'DECLINED' ? 'clientSpace.returned' : `offers.status.${one.status}`), one.offer.validUntil && `${t('offers.validUntil')}: ${dayText(one.offer.validUntil, locale)}`].filter(Boolean).join(' · ') }}</p>
      <p v-if="one.offer.scope" class="long">{{ one.offer.scope }}</p>
      <ul>
        <li v-for="(line, index) in one.offer.lines" :key="index">
          <span>{{ line.name }}<small v-if="line.extra"> · {{ t('clientSpace.extra') }}</small></span>
          <b>{{ formatMoney(line.amount, one.offer.currency, locale) }}</b>
        </li>
      </ul>
      <p class="total"><span>{{ t('offers.total') }}</span><b>{{ formatMoney(one.offer.total, one.offer.currency, locale) }}</b></p>
      <p v-if="one.offer.terms" class="long quiet">{{ one.offer.terms }}</p>
      <button v-if="!preview" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="$emit('offer', one.offer)">{{ t('offers.download') }}</button>
      <slot name="offer" :one="one" />
    </section>

    <section v-if="view.documents.length" class="card">
      <h2>{{ t('clientSpace.documents') }}</h2>
      <ul>
        <li v-for="paper in view.documents" :key="paper.id" class="paper">
          <span>{{ paper.title }}<small>{{ [paper.annex && t('contracts.annex'), t(`contracts.status.${paper.status}`), paper.signedOn && dayText(paper.signedOn, locale), paper.endsOn && `${t('contracts.endsOn')}: ${dayText(paper.endsOn, locale)}`].filter(Boolean).join(' · ') }}</small></span>
          <span v-if="!preview" class="acts">
            <button v-if="paper.fileName" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="$emit('document', paper, false)">{{ paper.fileName }}</button>
            <button v-if="paper.signedName" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="$emit('document', paper, true)">{{ t('contracts.signedCopy') }}</button>
          </span>
        </li>
      </ul>
    </section>

    <ClientMoney v-if="view.payments" :payments="view.payments" :may="!preview && view.level === 'DECIDE'" :preview="preview" :busy="busy" @accept="$emit('price', $event)" @invoice="$emit('invoice', $event)" @table="$emit('payments')" />

    <section v-if="view.files?.length" class="card" data-testid="space-files">
      <h2>{{ t('clientSpace.files') }}</h2>
      <ul>
        <li v-for="paper in view.files" :key="paper.id" class="paper">
          <span>{{ paper.title }}<small>{{ [t(`eventPapers.kind.${paper.category}`), t('offers.version', { n: paper.version }), paper.openUntil && t('eventPapers.openUntil', { date: dayText(paper.openUntil, locale) })].filter(Boolean).join(' · ') }}</small></span>
          <button v-if="!preview" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="$emit('file', paper)">{{ paper.fileName }}</button>
        </li>
      </ul>
    </section>

    <section v-if="view.gallery" class="card" data-testid="space-gallery">
      <h2>{{ t('handover.gallery') }}</h2>
      <p v-if="view.gallery.until" class="quiet">{{ t('eventFinish.galleryUntil', { date: dayText(view.gallery.until, locale) }) }}</p>
      <a v-if="!preview" class="btn btn-ghost btn-sm" :href="view.gallery.url" target="_blank" rel="noopener">{{ t('handover.openGallery') }}</a>
    </section>

    <ClientGuestList v-if="view.guests" :guests="view.guests" :may="!preview && view.level === 'DECIDE'" :busy="busy" @ask="(id, wish) => $emit('askGuest', id, wish)" @withdraw="$emit('withdrawGuest', $event)" />

    <slot />

    <section class="card" data-testid="space-contact">
      <h2>{{ empty ? t('clientSpace.nothing') : t('clientSpace.contact') }}</h2>
      <p v-if="empty" class="quiet">{{ t('clientSpace.nothingYet') }}</p>
      <p><b>{{ view.agency.name }}</b><template v-if="view.organizer"> · {{ view.organizer }}</template></p>
      <p class="reach">
        <a v-if="view.agency.phone" :href="`tel:${view.agency.phone.replace(/[^+\d]/g, '')}`">{{ view.agency.phone }}</a>
        <a v-if="view.agency.email" :href="`mailto:${view.agency.email}`">{{ view.agency.email }}</a>
      </p>
    </section>
  </div>
</template>

<script setup>
/** What a client sees of their event. The agency looks at the same thing before sharing it (AG-76). */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AgencyMark from '@/components/agency/AgencyMark.vue'
import ApprovalContent from '@/components/clientspace/ApprovalContent.vue'
import ClientGuestList from '@/components/clientspace/ClientGuestList.vue'
import ClientMoney from '@/components/clientspace/ClientMoney.vue'
import { textOn } from '@/composables/useBrandContrast'
import { dayText, momentText } from '@/composables/useAdminNames'
import { formatMoney } from '@/utils/agencyFormat.js'

const props = defineProps({
  view: { type: Object, required: true },
  /** Only looked at by the agency: nothing to press. */
  preview: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
})
defineEmits(['offer', 'document', 'file', 'price', 'invoice', 'payments', 'askGuest', 'withdrawGuest'])
const { t, locale } = useI18n()

/** The agency's colours where its plan includes them; without them the page keeps the standard look (AG-114). */
const look = computed(() => {
  const brand = props.view.brand
  return brand && {
    '--agency': brand.primaryColor,
    '--on-agency': textOn(brand.primaryColor),
    '--agency-accent': brand.accentColor || brand.primaryColor,
    '--agency-ground': brand.surfaceColor,
    '--agency-text': brand.textColor,
  }
})
const waiting = computed(() => props.view.offers.filter((one) => one.open))
const approvals = computed(() => props.view.approvals ?? [])
const asked = computed(() => approvals.value.filter((one) => one.open))
const empty = computed(() => !approvals.value.length && !props.view.tasks.length && !props.view.offers.length && !props.view.documents.length && !props.view.files?.length && !props.view.guests && !props.view.gallery && !props.view.payments)
/** What is ahead first, by day; what is finished last. */
const tasks = computed(() => [...props.view.tasks].sort((a, b) => a.done - b.done || (a.date ?? '9').localeCompare(b.date ?? '9')))
const approvalName = (one) => (one.kind === 'CONCEPT' ? `${t('approvals.kind.CONCEPT')}: ${one.title}` : one.kind ? t(`approvals.kind.${one.kind}`) : one.title)
const offerName = (one) => one.offer.title || t('clientSpace.offer')
</script>

<style scoped>
.space { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.space p { margin: 0; overflow-wrap: anywhere; }
.card { display: grid; gap: 12px; padding: 18px; border: 1px solid var(--line, #ddd); border-radius: 16px; background: var(--card); }
.waiting { border-color: var(--brand); }
.agency-band { padding: 16px 18px; border-radius: 16px; border-bottom: 3px solid var(--agency-accent); background: var(--agency-ground); color: var(--agency-text); font-size: 20px; }
.branded :deep(.btn-primary) { border-color: var(--agency); background: var(--agency); color: var(--on-agency); }
.card h2 { margin: 0; font-size: 18px; overflow-wrap: anywhere; }
.card ul { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.card li { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; padding-bottom: 8px; border-bottom: 1px solid var(--line, #ddd); overflow-wrap: anywhere; }
.card li:last-child { padding-bottom: 0; border-bottom: 0; }
.card li.done > span { color: var(--ink-3); }
.paper > span:first-child small { display: block; }
.card .btn { justify-self: start; max-width: 100%; overflow-wrap: anywhere; }
.acts, .reach { display: flex; flex-wrap: wrap; gap: 8px 16px; }
.reach a { display: inline-flex; align-items: center; min-height: 40px; }
.total { display: flex; justify-content: space-between; gap: 12px; font-size: 17px; }
.long { white-space: pre-line; }
.comment { padding-left: 12px; border-left: 3px solid var(--line, #ddd); white-space: pre-line; }
details summary { min-height: 44px; padding: 10px 0; font-weight: 600; cursor: pointer; }
.quiet, small { color: var(--ink-3); font-size: 14px; }
.warn { padding: 12px 16px; border: 1px solid var(--error); border-radius: 12px; color: var(--error); font-weight: 600; }
</style>
