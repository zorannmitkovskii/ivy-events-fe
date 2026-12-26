<template>
  <section class="publish-callout" :aria-labelledby="titleId" data-testid="publish-callout">
    <div class="publish-callout__text">
      <component :is="headingTag" :id="titleId" class="publish-callout__title">{{ title || t('publishStep.title') }}</component>
      <p>{{ t('publishStep.body') }}</p>
      <p v-if="price" class="publish-callout__price" data-testid="publish-price">{{ t('publishStep.from', { price }) }}</p>
    </div>
    <div class="publish-callout__actions">
      <router-link class="btn btn-primary" :to="{ name: 'dashboard.packages', params: { lang } }" data-testid="publish-cta">
        {{ t('publishStep.cta') }}
      </router-link>
      <slot />
    </div>
  </section>
</template>

<script setup>
import { computed, useId } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { usePublishPrice } from '@/composables/usePublishPrice'

/** The step after saving: the invitation is not public until it is published. */
const props = defineProps({
  title: { type: String, default: '' },
  headingTag: { type: String, default: 'h2' },
  /** The event's category: its packages give the price. */
  category: { type: String, default: '' },
})

const { t, locale } = useI18n()
const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')
const titleId = `${useId()}-title`
const price = usePublishPrice(locale, () => props.category)
</script>

<style scoped>
.publish-callout {
  display: flex;
  flex-wrap: wrap;
  gap: 16px 24px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
  padding: 20px 22px;
  border: 1px solid var(--gold, #c99b4a);
  border-radius: 14px;
  background: var(--gold-soft, #f6ecd4);
  color: var(--ink, #142019);
}

.publish-callout__text {
  flex: 1 1 300px;
  min-width: 0;
}

.publish-callout__title {
  margin: 0 0 4px;
  font-size: 20px;
  color: inherit;
}

.publish-callout p {
  margin: 0;
  color: inherit;
  line-height: 1.5;
}

.publish-callout .publish-callout__price {
  margin-top: 6px;
  font-weight: 600;
}

.publish-callout__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

@media (max-width: 640px) {
  .publish-callout__actions,
  .publish-callout__actions > * {
    width: 100%;
    justify-content: center;
  }
}
</style>
