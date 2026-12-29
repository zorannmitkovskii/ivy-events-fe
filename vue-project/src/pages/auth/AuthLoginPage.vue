<template>
  <AuthShell>
    <AuthCard>
      <AuthCardTitle
        :eyebrow="designLine || $t('auth.login.eyebrow')"
        :title="$t(draftFirst ? 'auth.login.draftHeading' : 'auth.login.heading')"
        :subtitle="$t(draftFirst ? 'auth.login.draftSubtitle' : 'auth.login.subtitle')"
      />

      <ChosenPlan v-if="!draftFirst" />
      <DraftAuthNotice />
      <ChosenPlan v-if="draftFirst" />

      <AuthLoginForm />

      <template #footer>
        {{ $t('auth.login.noAccount') }}
        <RouterLink :to="{ name: 'signup', params: { lang } }">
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

const route = useRoute();
const lang = computed(() => route.params.lang || 'mk');
/** They built an invitation as a guest and came here to keep it. */
const { draftFirst, designLine } = useDraftHeading();
</script>

<style>
@import "@/assets/styles/auth/auth.css";
</style>
