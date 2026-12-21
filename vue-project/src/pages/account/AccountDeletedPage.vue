<template>
  <AuthShell>
    <AuthCard>
      <AuthCardTitle :title="t('account.deleted.title')" :subtitle="t('account.deleted.body')" />
      <RouterLink class="btn btn-primary home" :to="`/${route.params.lang || 'mk'}`">{{ t('account.deleted.home') }}</RouterLink>
    </AuthCard>
  </AuthShell>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import AuthShell from '@/components/auth/AuthShell.vue'
import AuthCard from '@/components/auth/AuthCard.vue'
import AuthCardTitle from '@/components/auth/AuthCardTitle.vue'

const { t } = useI18n()
const route = useRoute()
</script>

<style scoped>
.home { justify-content: center; }
</style>
