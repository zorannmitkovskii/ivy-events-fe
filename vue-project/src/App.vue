<template>
  <RouteLoader />
  <!-- Not inside the design catalogue's preview frame (INV-202): the page around it already asks.
       Nor while the invitation is filmed (TD-20): nothing is counted then.
       Before the page: while an invitation is made it sits above it (CookieConsent's styles). -->
  <CookieConsent v-if="!embedded && !filmed" />
  <router-view v-slot="{ Component, route: shown }">
    <component :is="Component" :key="invitationPageKey(shown)" />
  </router-view>
  <LoadFailed />
  <AppToast />
  <AppConfirm />
  <EmailVerifyDialog />
</template>

<script setup>
import { computed, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import RouteLoader from "@/components/ui/RouteLoader.vue";
import LoadFailed from "@/components/ui/LoadFailed.vue";
import AppToast from "@/components/generic/AppToast.vue";
import AppConfirm from "@/components/generic/AppConfirm.vue";
import EmailVerifyDialog from "@/components/auth/EmailVerifyDialog.vue";
import CookieConsent from "@/components/ui/CookieConsent.vue";
import { useSeo } from "@/composables/useSeo";
import { useToast } from "@/composables/useToast";
import { wasImportInterrupted } from "@/services/importGuard";
import { invitationPageKey } from "@/utils/invitationPageKey";
import { isVideoVisit } from "@/utils/videoVisit";

useSeo();

const route = useRoute();
const embedded = computed(() => route.query.embed === "1");
const filmed = computed(() => isVideoVisit(route));

// Another tab signed in for another agency while a file was being looked at (AST-01).
const { t } = useI18n();
const router = useRouter();
onMounted(async () => {
  if (!wasImportInterrupted()) return;
  await router.isReady();
  useToast().show({ message: t("errors.codes.CONFLICT_IMPORT_CHANGED"), type: "warning", duration: 15000 });
});
</script>
