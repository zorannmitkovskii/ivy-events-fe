<template>
  <AuthShell>
    <AuthCard>
      <AuthCardTitle
        :eyebrow="designLine || $t('auth.login.eyebrow')"
        :title="$t(forAgency ? 'auth.login.agencyHeading' : draftFirst ? 'auth.login.draftHeading' : 'auth.login.heading')"
        :subtitle="$t(forAgency ? 'auth.login.agencySubtitle' : draftFirst ? 'auth.login.draftSubtitle' : 'auth.login.subtitle')"
      />

      <!-- The agency's sign-in has nothing to do with an invitation or a price
           this browser remembers (AG-38). -->
      <template v-if="!forAgency">
        <ChosenPlan v-if="!draftFirst" />
        <DraftAuthNotice />
        <ChosenPlan v-if="draftFirst" />
      </template>

      <AuthLoginForm />

      <template #footer>
        {{ $t('auth.login.noAccount') }}
        <RouterLink :to="{ name: 'signup', params: { lang }, query: internalRedirect(route.query) }">
          {{ $t('auth.login.createAccount') }}
        </RouterLink>
      </template>
    </AuthCard>
  </AuthShell>
</template>

<script setup>
import { computed } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import AuthShell from '@/components/auth/AuthShell.vue';
import AuthCard from '@/components/auth/AuthCard.vue';
import AuthCardTitle from '@/components/auth/AuthCardTitle.vue';
import DraftAuthNotice from '@/components/auth/DraftAuthNotice.vue';
import ChosenPlan from '@/components/landingPage/ChosenPlan.vue';
import { useDraftHeading } from '@/composables/useDraftHeading';
import AuthLoginForm from '@/components/auth/AuthLoginForm.vue';
import { internalRedirect } from '@/utils/internalRedirect';

const route = useRoute();
const lang = computed(() => route.params.lang || 'mk');
/** They built an invitation as a guest and came here to keep it. */
const { draftFirst, designLine, forAgency } = useDraftHeading();
</script>

<style>
@import "@/assets/styles/auth/auth.css";
</style>
