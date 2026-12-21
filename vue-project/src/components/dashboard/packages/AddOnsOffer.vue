<template>
  <section v-if="offered.length || owned.length" class="add-ons" aria-labelledby="add-ons-offer-title" data-testid="add-ons">
    <template v-if="offered.length">
      <h2 id="add-ons-offer-title" class="title">{{ t('packages.addOns.title') }}</h2>
      <p class="intro">{{ t('packages.addOns.intro') }}</p>
      <p v-if="coupon" class="intro">{{ t('packages.addOns.coupon') }}</p>
      <ul class="list">
        <li v-for="addOn in offered" :key="addOn.id" class="item" :class="{ 'item--chosen': inCart(addOn.id) }" :data-testid="`add-on-${addOn.id}`">
          <div class="text">
            <strong>{{ localized(addOn.nameI18n) }}</strong>
            <p v-if="localized(addOn.descriptionI18n)">{{ localized(addOn.descriptionI18n) }}</p>
          </div>
          <span class="price">{{ priceOf(addOn) }}</span>
          <button type="button" class="add" :aria-pressed="inCart(addOn.id)" @click="$emit('toggle', addOn)">
            {{ inCart(addOn.id) ? t('packages.inCart') : t('packages.addOns.add') }}
          </button>
        </li>
      </ul>
    </template>

    <template v-if="owned.length">
      <h2 :id="offered.length ? undefined : 'add-ons-offer-title'" class="title">{{ t('packages.addOns.owned') }}</h2>
      <ul class="list" data-testid="add-ons-owned">
        <li v-for="bought in owned" :key="bought.id" class="item">
          <strong class="text">{{ localized(bought.nameI18n) }}</strong>
          <span class="status" :class="{ 'status--waiting': bought.status === 'TO_DO' }">{{ t(`packages.addOns.status.${bought.status}`) }}</span>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup>
import { useI18n } from 'vue-i18n'

/** The extra services an event can still buy, and the ones it has. */
defineProps({
  offered: { type: Array, required: true },
  owned: { type: Array, required: true },
  inCart: { type: Function, required: true },
  priceOf: { type: Function, required: true },
  /** A coupon is applied; it does not lower these prices. */
  coupon: Boolean,
})
defineEmits(['toggle'])

const { t, locale } = useI18n()

/** Only Macedonian is required of the administrator, so it stands in for the others. */
function localized(texts) {
  return texts?.[locale.value] || texts?.mk || ''
}
</script>

<style scoped>
.add-ons { margin-top: 32px; }
.title { margin: 0 0 4px; font-family: var(--font-display); font-size: 20px; font-weight: 500; color: var(--dash-charcoal); }
.intro { margin: 0 0 6px; font-size: 14px; color: var(--dash-muted); }
.list { display: flex; flex-direction: column; gap: 10px; margin: 14px 0 28px; padding: 0; list-style: none; }
.item {
  display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; padding: 16px 20px;
  background: var(--dash-cream-card); border: 1px solid var(--dash-cream-border); border-radius: var(--dash-radius);
}
.item--chosen { border-color: var(--dash-gold); }
.text { flex: 1 1 220px; min-width: 0; color: var(--dash-charcoal); font-size: 15px; }
.text p { margin: 2px 0 0; font-size: 14px; color: var(--dash-muted); }
.price { font-size: 16px; font-weight: 700; color: var(--dash-charcoal); white-space: nowrap; }
.add {
  min-height: 44px; padding: 0 18px; border: 1px solid var(--dash-gold); border-radius: 10px;
  background: transparent; color: var(--dash-charcoal); font-size: 14px; font-weight: 600; cursor: pointer;
}
.add[aria-pressed='true'] { background: var(--dash-gold); color: #fff; }
.status { padding: 4px 12px; border-radius: 999px; background: #e7f4ec; color: #1e6b3f; font-size: 13px; font-weight: 600; }
.status--waiting { background: #fdf3dc; color: #7a5410; }
</style>
