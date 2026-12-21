<template>
  <section class="final section">
    <div class="wrap">
      <div>
        <h2>{{ $t('home.finalCta.title') }}</h2>
        <p>{{ $t('home.finalCta.subtitle') }}</p>
      </div>
      <router-link :to="createTo" class="btn btn-primary">
        {{ $t('home.finalCta.primaryCta') }}
      </router-link>
    </div>
  </section>
</template>

<script setup>
import { useCreateInvitationLink } from '@/composables/useCreateInvitationLink'

const createTo = useCreateInvitationLink()
</script>
