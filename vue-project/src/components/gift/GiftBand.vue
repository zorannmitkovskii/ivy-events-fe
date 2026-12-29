<template>
  <!-- "Give an invitation", where people read about prices and weddings; only
       while gifts can be bought. -->
  <aside v-if="canBuy" class="gift-band" data-testid="gift-band">
    <div>
      <h2>{{ $t('gift.band.title') }}</h2>
      <p>{{ $t('gift.band.text') }}</p>
    </div>
    <router-link class="btn btn-ghost" :to="{ name: 'gift', params: { lang } }">{{ $t('gift.link') }}</router-link>
  </aside>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useGiftOffer } from '@/composables/useGiftOffer'

const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')
const { canBuy, load } = useGiftOffer()
onMounted(load)
</script>

<style scoped>
.gift-band {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 18px 32px;
  padding: 26px 28px;
  border: 1px solid var(--gold);
  border-radius: 18px;
  background: var(--card);
}

.gift-band div {
  flex: 1 1 320px;
}

.gift-band h2 {
  font-size: 26px;
}

.gift-band p {
  margin-top: 8px;
  color: var(--ink-2);
}
</style>
