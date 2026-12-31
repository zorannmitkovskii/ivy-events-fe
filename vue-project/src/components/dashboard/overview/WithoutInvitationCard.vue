<template>
  <section class="card without" aria-labelledby="without-invitation-title" data-testid="without-invitation">
    <div>
      <h2 id="without-invitation-title">{{ t('withoutInvitation.title') }}</h2>
      <p>{{ t('withoutInvitation.body') }}</p>
      <p v-if="client">{{ t('withoutInvitation.client', { name: client }) }}</p>
    </div>
    <div class="without__do">
      <template v-if="offerGuests">
        <router-link class="btn btn-primary btn-sm" :to="guests('add')" data-testid="without-add-guest">{{ t('guests.addGuest') }}</router-link>
        <router-link class="btn btn-ghost btn-sm" :to="guests('import')" data-testid="without-import">{{ t('guests.importGuests') }}</router-link>
      </template>
      <router-link
        v-if="mayAddInvitation"
        class="btn btn-ghost btn-sm"
        :to="{ name: 'dashboard.invitations', params: { lang }, query: { from: 'dashboard', then: 'edit' } }"
        data-testid="without-add-invitation"
      >{{ t('agencyWork.invitation.add') }}</router-link>
    </div>
  </section>
</template>

<script setup>
/** An event the agency plans without an invitation (AG-08): what works anyway, and the way to its guests. */
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'

defineProps({
  client: { type: String, default: '' },
  /** Nobody on the list yet, and the viewer may write it. */
  offerGuests: { type: Boolean, default: false },
  mayAddInvitation: { type: Boolean, default: false },
})

const { t } = useI18n()
const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')
const guests = (action) => ({ path: `/${lang.value}/dashboard/events/guests`, query: { action } })
</script>

<style scoped>
.without {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 20px;
}

.without h2 {
  margin: 0 0 4px;
  font-size: 17px;
}

.without p {
  max-width: 60ch;
  margin: 0;
  color: var(--ink-2);
  font-size: 14px;
}

.without__do {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
