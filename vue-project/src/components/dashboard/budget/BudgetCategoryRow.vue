<template>
  <tr>
    <td>
      <div class="cat-cell">
        <div class="cat-icon">{{ iconChar }}</div>
        <div class="cat-info">
          <div class="cat-name">{{ t(`budget.categoryNames.${code}`) }}</div>
          <div v-if="description" class="cat-desc">{{ description }}</div>
        </div>
      </div>
    </td>

    <td class="money-cell">{{ money(spent) }}</td>

    <td>
      <div class="progress-cell">
        <span class="percent">{{ Math.round(percent) }}%</span>
        <div class="bar">
          <div class="fill" :style="{ width: safePercent + '%' }"></div>
        </div>
      </div>
    </td>
    <td></td>
  </tr>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { formatMoney } from "@/utils/agencyFormat";

const { t, locale } = useI18n();

const props = defineProps({
  currency: { type: String, default: "EUR" },
  code: { type: String, required: true },
  description: { type: String, default: "" },
  spent: { type: Number, default: 0 },
  /** Its share of the whole budget; a category has no budget of its own. */
  percent: { type: Number, default: 0 },
});

const safePercent = computed(() => Math.max(0, Math.min(100, Math.round(props.percent || 0))));

const ICONS = {
  VENUE: "⌂", CATERING: "🍴", TRANSPORTATION: "🚗", ENTERTAINMENT: "🎟", MUSIC: "🎟",
  DECORATION: "🛍", PHOTOGRAPHY: "📷", FLOWERS: "🌸",
};
const iconChar = computed(() => ICONS[props.code] || "●");

const money = (v) => formatMoney(v, props.currency, locale.value);
</script>

<style scoped>
.cat-cell {
  display: flex;
  gap: 12px;
  align-items: center;
  min-width: 0;
}

.cat-icon {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--dash-sage-ghost);
  display: grid;
  place-items: center;
  font-size: 15px;
  flex-shrink: 0;
}

.cat-name {
  font-weight: 600;
  font-size: 13.5px;
  color: var(--dash-ink);
}

.cat-desc {
  margin-top: 2px;
  font-size: 11px;
  color: var(--dash-muted);
}

.money-cell {
  font-weight: 600;
  font-size: 13px;
  color: var(--dash-ink);
  white-space: nowrap;
}

.progress-cell {
  display: flex;
  align-items: center;
  gap: 10px;
}

.percent {
  font-size: 11px;
  font-weight: 600;
  color: var(--dash-gold);
  width: 34px;
  flex-shrink: 0;
}

.bar {
  flex: 1;
  height: 5px;
  border-radius: 999px;
  background: var(--dash-sage-ghost);
  overflow: hidden;
}

.fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--dash-gold), var(--dash-gold-light));
}

</style>
