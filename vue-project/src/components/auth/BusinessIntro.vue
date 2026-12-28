<template>
  <!-- Before the long form: what comes out of it and what happens after. -->
  <section class="intro" :data-testid="`business-intro-${role}`">
    <p class="result">{{ $t(`auth.signup.${role}.result`) }}</p>
    <b>{{ $t('auth.signup.nextSteps') }}</b>
    <ol>
      <li v-for="n in signedIn ? [2, 3] : [1, 2, 3]" :key="n">{{ $t(`auth.signup.${role}.step${n}`) }}</li>
    </ol>
    <BusinessExample v-if="role === 'vendor'" class="small-screen" role="vendor" />
  </section>
</template>

<script setup>
import BusinessExample from '@/components/auth/BusinessExample.vue'

defineProps({
  /** `vendor` or `agency` */
  role: { type: String, required: true },
  /** Somebody with an account already: the confirmed e-mail is behind them. */
  signedIn: { type: Boolean, default: false },
})
</script>

<style scoped>
.intro {
  display: grid;
  gap: 8px;
  margin: 0 0 20px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--mist-2);
  font-size: 16px;
  color: var(--ink);
}

.intro p,
.intro ol {
  margin: 0;
}

.intro ol {
  display: grid;
  gap: 6px;
  padding-left: 22px;
  color: var(--ink-2);
}

/* The wide layout draws the example beside the form. */
.small-screen {
  display: none;
}

@media (max-width: 900px) {
  .small-screen {
    display: grid;
    margin-top: 8px;
  }
}
</style>
