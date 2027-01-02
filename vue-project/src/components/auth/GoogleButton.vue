<template>
  <!-- Google refuses a sign-in inside an app's own browser: the way on is said before the click (ST-04). -->
  <InAppNotice v-if="inApp" :where="inApp" />
  <button v-else class="social" type="button" @click="$emit('click')">
    <span class="social-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none">
        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
      </svg>
    </span>
    {{ label || $t('auth.common.continueWithGoogle') }}
  </button>
</template>

<script setup>
import InAppNotice from "@/components/auth/InAppNotice.vue";
import { inAppBrowser } from "@/utils/inAppBrowser";

const inApp = inAppBrowser();
defineEmits(["click"]);
defineProps({
  label: { type: String, default: "" }
});
</script>

<style scoped>
/*
  `.social` is the design's full-width outlined button. The mock draws its
  Google mark as a bare "G"; the real four-colour glyph is kept, because it is
  the one part of a sign-in row people scan for rather than read.
*/
.social {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  transition: border-color 0.2s, transform 0.2s;
}

.social:hover {
  border-color: var(--ink-4);
  transform: translateY(-1px);
}

.social-icon {
  display: inline-grid;
  place-items: center;
  width: 18px;
  height: 18px;
}

.social-icon svg {
  width: 18px;
  height: 18px;
}
</style>
