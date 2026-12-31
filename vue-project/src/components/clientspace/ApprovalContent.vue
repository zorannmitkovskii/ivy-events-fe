<template>
  <div class="content" data-testid="approval-content">
    <template v-if="kind === 'MENU'">
      <p v-if="content.text" class="long">{{ content.text }}</p>
      <ul v-if="content.dishes.length">
        <li v-for="(dish, index) in content.dishes" :key="index">
          <span>{{ dish.nameI18n?.[locale] || dish.name }}<small v-if="dish.description" class="under">{{ dish.description }}</small></span>
          <small>{{ [t(`catering.course.${dish.course}`), !dish.adults && t('approvals.forChildren')].filter(Boolean).join(' · ') }}</small>
        </li>
      </ul>
    </template>

    <ol v-else-if="kind === 'PROGRAMME'">
      <li v-for="(moment, index) in content.moments" :key="index">
        <span>{{ moment.titleI18n?.[locale] || moment.title || (te(`agenda.types.${moment.type}`) ? t(`agenda.types.${moment.type}`) : '') }}<small v-if="moment.space" class="under">{{ moment.space }}</small></span>
        <b>{{ [moment.time, moment.endTime].filter(Boolean).join(' – ') }}<small v-if="moment.nextDay"> {{ t('approvals.nextDay') }}</small></b>
      </li>
    </ol>

    <InvitationVersion v-else-if="kind === 'INVITATION'" :content="content" :approval="approval" :space="space" />

    <template v-else-if="kind === 'CONCEPT'">
      <p><b>{{ content.name }}</b></p>
      <ConceptPieces :description="content.description" :pieces="content.pieces" />
    </template>

    <template v-else-if="kind === 'BUDGET'">
      <section v-for="(plan, index) in content.plans" :key="index">
        <p class="total"><span>{{ plan.name }}</span><b>{{ money(plan.amount, plan) }}</b></p>
        <ul>
          <li v-for="(item, at) in plan.items" :key="at">
            <span>{{ item.name || t(`budget.categoryNames.${item.category}`) }}<small v-if="item.name" class="under">{{ t(`budget.categoryNames.${item.category}`) }}</small></span>
            <span class="sums"><small v-if="item.planned != null">{{ t('budget.planned') }}: {{ money(item.planned, plan) }}</small><b v-if="item.agreed != null">{{ t('budget.agreed') }}: {{ money(item.agreed, plan) }}</b></span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<script setup>
/** One version of what is approved, as it was when it was sent (AG-77). */
import { useI18n } from 'vue-i18n'
import ConceptPieces from '@/components/clientspace/ConceptPieces.vue'
import InvitationVersion from '@/components/clientspace/InvitationVersion.vue'
import { formatMoney } from '@/utils/agencyFormat.js'

defineProps({
  kind: { type: String, default: null },
  content: { type: Object, required: true },
  /** Which request, for what is drawn by a page of its own. */
  approval: { type: String, default: 'draft' },
  space: { type: String, default: null },
})
const { t, te, locale } = useI18n()
const money = (amount, plan) => (amount == null ? '' : formatMoney(amount, plan.currency, locale.value))
</script>

<style scoped>
.content, .content section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
.content p { margin: 0; overflow-wrap: anywhere; }
.long { white-space: pre-line; }
.content ul, .content ol { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.content li { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; padding-bottom: 8px; border-bottom: 1px solid var(--line, #ddd); overflow-wrap: anywhere; }
.content li:last-child { padding-bottom: 0; border-bottom: 0; }
.under { display: block; }
.sums { display: grid; justify-items: end; }
.total { display: flex; justify-content: space-between; gap: 12px; font-size: 17px; }
.content small { color: var(--ink-3); font-size: 14px; font-weight: 400; }
</style>
