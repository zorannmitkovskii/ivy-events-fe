<template>
  <div v-if="draftWaiting" class="draft-auth-notice" role="note" data-testid="draft-auth-notice">
    <p class="draft-auth-notice__text">{{ $t(draftFirst ? 'auth.draftNotice.text' : 'auth.draftNotice.kept') }}</p>
    <RouterLink v-if="draftFirst" class="draft-auth-notice__link" :to="backTo">
      {{ $t('auth.draftNotice.back') }}
    </RouterLink>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { pendingDraftDesign } from "@/composables/useDraftSync";
import { useDraftHeading } from "@/composables/useDraftHeading";

/**
 * On sign-up and sign-in, when the person arrived with an invitation built as
 * a guest (INV-104): says plainly that it is only in this browser until the
 * account exists, and offers the way back to it — leaving here keeps it.
 * When they came for a package of something else, only that it is kept.
 */
const route = useRoute();
const lang = computed(() => route.params.lang || "mk");

const { draftWaiting, draftFirst } = useDraftHeading();
const backTo = computed(() => ({
  path: `/${lang.value}/invitations/${pendingDraftDesign()}`,
  query: { edit: "true", new: "1" },
}));
</script>

<style scoped>
.draft-auth-notice {
  display: grid;
  gap: 6px;
  margin: 0 0 16px;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--mist);
  color: var(--ink);
  font-size: 16px;
}

.draft-auth-notice__text {
  margin: 0;
  line-height: 1.45;
}

.draft-auth-notice__link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  justify-self: start;
  font-weight: 600;
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
}
</style>
