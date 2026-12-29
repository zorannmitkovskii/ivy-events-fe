<template>
  <RouteLoader />
  <!-- Not inside the design catalogue's preview frame (INV-202): the page around it already asks.
       Nor while the invitation is filmed (TD-20): nothing is counted then.
       Before the page: while an invitation is made it sits above it (CookieConsent's styles). -->
  <CookieConsent v-if="!embedded && !filmed" />
  <router-view v-slot="{ Component, route: shown }">
    <component :is="Component" :key="invitationPageKey(shown)" />
  </router-view>
  <AppToast />
  <AppConfirm />
  <EmailVerifyDialog />
</template>

<script setup>
import { computed } from "vue";
import { useRoute } from "vue-router";
import RouteLoader from "@/components/ui/RouteLoader.vue";
import AppToast from "@/components/generic/AppToast.vue";
import AppConfirm from "@/components/generic/AppConfirm.vue";
import EmailVerifyDialog from "@/components/auth/EmailVerifyDialog.vue";
import CookieConsent from "@/components/ui/CookieConsent.vue";
import { useSeo } from "@/composables/useSeo";
import { invitationPageKey } from "@/utils/invitationPageKey";
import { isVideoVisit } from "@/utils/videoVisit";

useSeo();

const route = useRoute();
const embedded = computed(() => route.query.embed === "1");
const filmed = computed(() => isVideoVisit(route));
</script>
