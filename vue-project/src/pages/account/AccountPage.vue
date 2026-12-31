<template>
  <section class="account-page">
    <PageHead :title="t('account.title')" />
    <SharedWithMe />
    <p v-if="loadError" class="load-error" role="alert">
      {{ loadError }}
      <button type="button" class="btn btn-ghost btn-sm" @click="load">{{ t('account.retry') }}</button>
    </p>
    <template v-if="account">
      <ProfileForm :account="account" @saved="account = $event" />
      <PasswordForm :account="account" />
      <DeleteAccountSection :email="account.email" />
    </template>
  </section>
</template>

<script setup>
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import SharedWithMe from '@/components/clientspace/SharedWithMe.vue'
import ProfileForm from '@/components/account/ProfileForm.vue'
import PasswordForm from '@/components/account/PasswordForm.vue'
import DeleteAccountSection from '@/components/account/DeleteAccountSection.vue'
import { accountService } from '@/services/account.service'
import { getErrorMessage } from '@/services/apiError'

const { t } = useI18n()
const account = ref(null)
const loadError = ref('')

async function load() {
  loadError.value = ''
  try {
    account.value = await accountService.get()
  } catch (failure) {
    loadError.value = getErrorMessage(failure)
  }
}

load()
</script>

<style src="@/assets/styles/account.css"></style>
