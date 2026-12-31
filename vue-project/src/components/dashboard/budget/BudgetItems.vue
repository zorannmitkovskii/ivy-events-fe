<template>
  <section v-if="budget.overruns.length" class="overrun" :class="{ total: budget.overBy > 0 }" role="status" data-testid="budget-overruns">
    <h3>{{ budget.overBy > 0 ? t('budget.overTitle', { amount: money(budget.overBy) }) : t('budget.itemsOverTitle') }}</h3>
    <ul>
      <li v-for="one in budget.overruns" :key="one.reason">
        {{ t(`budget.reason.${one.reason}`, { amount: money(one.amount) }) }}
        <template v-for="(id, i) in one.items" :key="id"><button type="button" class="link" @click="find(id)">{{ nameOf(id) }}</button>{{ i < one.items.length - 1 ? ', ' : '' }}</template>
      </li>
    </ul>
  </section>

  <section class="list" :aria-label="t('budget.items')">
    <p v-if="!budget.items.length" class="none">{{ t('budget.noItems') }}</p>
    <div v-for="group in groups" :key="group.code" class="group">
      <header>
        <h3>{{ t(`budget.categoryNames.${group.code}`) }}</h3>
        <span>{{ t('budget.groupSums', { agreed: money(group.agreed), paid: money(group.paid) }) }}</span>
      </header>
      <article v-for="item in group.items" :id="`budget-item-${item.id}`" :key="item.id" class="item" tabindex="-1" data-testid="budget-item">
        <div class="who">
          <b>{{ item.name }}</b>
          <small v-if="item.vendorName && item.vendorName !== item.name">{{ t('budget.vendor') }}: {{ item.vendorName }}</small>
          <small v-if="item.responsible">{{ t('budget.responsible') }}: {{ item.responsible }}</small>
          <small v-if="item.dueDate" :class="{ late: item.overdue }">{{ t(item.overdue ? 'budget.lateSince' : 'budget.dueBy', { date: dayText(item.dueDate, locale) }) }}</small>
          <small v-if="item.note" class="note">{{ item.note }}</small>
        </div>
        <dl>
          <div><dt>{{ t('budget.plan') }}</dt><dd>{{ amount(item.planned) }}</dd></div>
          <div :class="{ more: overPlanned(item) }"><dt>{{ t('budget.agreed') }}</dt><dd>{{ amount(item.agreed) }}</dd></div>
          <div><dt>{{ t('budget.paid') }}</dt><dd>{{ amount(item.paid) }}</dd></div>
          <div><dt>{{ t('budget.debt') }}</dt><dd>{{ item.agreed == null ? '—' : money(item.debt) }}</dd></div>
        </dl>
        <div v-if="mayEdit" class="do">
          <button v-if="item.debt > 0 && !item.fromBooking" type="button" class="act act--main" @click="$emit('pay', item)">{{ t('budget.pay') }}</button>
          <button type="button" class="act" :aria-label="`${t('crm.form.change')}: ${item.name}`" @click="$emit('edit', item)">{{ t('crm.form.change') }}</button>
          <button type="button" class="act" :aria-label="`${t('common.delete')}: ${item.name}`" @click="$emit('remove', item)">{{ t('common.delete') }}</button>
        </div>
        <details v-if="item.payments.length" class="payments">
          <summary>{{ t('budget.payments', { n: item.payments.length }) }}</summary>
          <ul>
            <li v-for="one in item.payments" :key="one.id">
              <span>{{ [t(`budget.kinds.${one.kind}`), money(one.amount), one.paidOn && dayText(one.paidOn, locale), one.note].filter(Boolean).join(' · ') }}</span>
              <button v-if="mayEdit && !item.fromBooking" type="button" class="link" @click="$emit('take-back', item, one)">{{ t('common.delete') }}</button>
            </li>
          </ul>
          <small v-if="item.fromBooking">{{ t('budget.fromBooking') }}</small>
        </details>
      </article>
    </div>
  </section>
</template>

<script setup>
/** The items by category, and why the plan is not enough when it is not (AG-91). */
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { formatMoney } from "@/utils/agencyFormat";
import { dayText } from "@/composables/useAdminNames";
import { BUDGET_CATEGORIES } from "@/enums/BudgetCategory";

const props = defineProps({
  budget: { type: Object, required: true },
  currency: { type: String, default: "MKD" },
  mayEdit: { type: Boolean, default: true },
});
defineEmits(["pay", "edit", "remove", "take-back"]);
const { t, locale } = useI18n();

const money = (value) => formatMoney(value, props.currency, locale.value);
const amount = (value) => (value == null ? "—" : money(value));
const overPlanned = (item) => item.planned != null && item.agreed > item.planned;
const nameOf = (id) => props.budget.items.find((item) => item.id === id)?.name;
const sum = (items, key) => items.reduce((all, item) => all + Number(item[key] || 0), 0);

const groups = computed(() => BUDGET_CATEGORIES
  .map((code) => ({ code, items: props.budget.items.filter((item) => item.category === code) }))
  .filter((group) => group.items.length)
  .map((group) => ({ ...group, agreed: sum(group.items, "agreed"), paid: sum(group.items, "paid") })));

function find(id) {
  const row = document.getElementById(`budget-item-${id}`);
  row?.scrollIntoView({ block: "center" });
  row?.focus({ preventScroll: true });
}
</script>

<style scoped>
.overrun { padding: 14px 18px; border: 1px solid var(--gold-deep, #8a6420); border-radius: 12px; background: var(--card); }
.overrun.total { border-color: var(--rose-ink, #a4312a); }
.overrun h3 { margin: 0 0 6px; font-size: 17px; }
.overrun ul { margin: 0; padding-left: 20px; }
.link { padding: 4px 0; border: 0; background: none; color: inherit; font: inherit; font-weight: 600; text-decoration: underline; cursor: pointer; }
.list { display: grid; gap: 16px; }
.none { margin: 0; padding: 24px; border: 1px solid var(--dash-cream-border); border-radius: 14px; background: var(--dash-cream-card); }
.group { border: 1px solid var(--dash-cream-border); border-radius: 14px; background: var(--dash-cream-card); overflow: hidden; }
.group header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 16px; padding: 12px 18px; background: var(--dash-sage-ghost); }
.group header h3 { margin: 0; font-size: 17px; }
.group header span { font-size: 14px; }
.item { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px 20px; padding: 14px 18px; border-top: 1px solid var(--dash-cream-border); }
.item:focus { outline: 2px solid var(--brand); outline-offset: -2px; }
.who { min-width: 0; overflow-wrap: anywhere; }
.who small { display: block; font-size: 14px; opacity: 0.85; }
.who .late { color: var(--rose-ink, #a4312a); font-weight: 600; opacity: 1; }
.who .note { white-space: pre-line; }
.item dl { grid-column: 1 / -1; grid-row: 2; display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 0; }
.item dt { font-size: 13px; opacity: 0.8; }
.item dd { margin: 0; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.item .more dd { color: var(--rose-ink, #a4312a); }
.do { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: flex-end; gap: 8px; }
.act { min-height: 40px; padding: 0 14px; border: 1px solid var(--dash-cream-border); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
.act--main { background: var(--brand); border-color: var(--brand); color: var(--on-ivy); }
.payments { grid-column: 1 / -1; font-size: 14px; }
.payments summary { min-height: 32px; cursor: pointer; font-weight: 600; }
.payments ul { margin: 0; padding: 0; list-style: none; }
.payments li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 16px; padding: 4px 0; }
@media (max-width: 760px) {
  .item { grid-template-columns: minmax(0, 1fr); }
  .do { justify-content: flex-start; }
  .item dl { grid-template-columns: 1fr 1fr; }
}
</style>
