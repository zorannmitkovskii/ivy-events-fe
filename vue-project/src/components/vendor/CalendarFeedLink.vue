<template>
  <section class="feed-link" data-testid="calendar-feed-link">
    <h2 class="feed-title">{{ t('vendorPortal.feed.title') }}</h2>
    <p class="feed-desc">{{ t('vendorPortal.feed.description') }}</p>

    <p v-if="loading" class="muted">{{ t('vendorPortal.feed.loading') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <div v-if="url" class="url-row">
      <input class="url" :value="url" readonly :aria-label="t('vendorPortal.feed.title')" @focus="$event.target.select()" />
      <ButtonMain class="copy-btn" variant="secondary" @click="copy">
        {{ copied ? t('vendorPortal.feed.copied') : t('vendorPortal.feed.copy') }}
      </ButtonMain>
      <ButtonMain class="rotate-btn" variant="outline" :disabled="rotating" @click="rotate">
        {{ t('vendorPortal.feed.rotate') }}
      </ButtonMain>
      <ButtonMain class="stop-btn" variant="outline" :disabled="rotating" @click="stop">
        {{ t('vendorPortal.feed.stop') }}
      </ButtonMain>
    </div>
    <ButtonMain v-else-if="!loading && !error" class="make-btn" variant="secondary" :disabled="rotating" @click="change(() => vendorAvailabilityService.rotateFeedLink(), 'rotateFailed')">
      {{ t('vendorPortal.feed.make') }}
    </ButtonMain>
    <p v-if="url" class="hint">{{ t('vendorPortal.feed.privateHint') }}</p>
  </section>
</template>

<script setup>
import { confirmDialog } from "@/composables/useConfirm";
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import { baseUrl } from "@/services/baseUrl";
import { vendorAvailabilityService } from "@/services/vendorPortal.service";

const { t } = useI18n();

const url = ref("");
const loading = ref(true);
const rotating = ref(false);
const copied = ref(false);
const error = ref("");

function toUrl(response) {
  const link = response?.data ?? response;
  return link?.path ? `${baseUrl}${link.path}` : "";
}

async function load() {
  loading.value = true;
  error.value = "";
  try {
    url.value = toUrl(await vendorAvailabilityService.feedLink());
  } catch {
    error.value = t('vendorPortal.feed.loadFailed');
  } finally {
    loading.value = false;
  }
}

async function copy() {
  try {
    await navigator.clipboard.writeText(url.value);
    copied.value = true;
    error.value = "";
    setTimeout(() => { copied.value = false; }, 2000);
  } catch {
    error.value = t('vendorPortal.feed.copyFailed');
  }
}

async function rotate() {
  if (!(await confirmDialog(t('vendorPortal.feed.rotateConfirm'), { confirmLabel: t('vendorPortal.feed.rotate') }))) return;
  await change(() => vendorAvailabilityService.rotateFeedLink(), 'rotateFailed');
}

async function stop() {
  if (!(await confirmDialog(t('vendorPortal.feed.stopConfirm'), { confirmLabel: t('vendorPortal.feed.stop') }))) return;
  await change(() => vendorAvailabilityService.withdrawFeedLink(), 'stopFailed');
}

async function change(action, failed) {
  rotating.value = true;
  error.value = "";
  try {
    url.value = toUrl(await action());
    copied.value = false;
  } catch {
    error.value = t(`vendorPortal.feed.${failed}`);
  } finally {
    rotating.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.feed-link {
  margin-top: 1.5rem;
  padding: 1rem 1.25rem;
  border: 1px solid var(--border, rgba(0, 0, 0, 0.1));
  border-radius: 12px;
}
.feed-title {
  font-size: 1rem;
  margin: 0 0 0.25rem;
}
.feed-desc,
.hint,
.muted {
  margin: 0 0 0.75rem;
  opacity: 0.8;
  font-size: 0.9rem;
}
.hint {
  margin: 0.5rem 0 0;
}
.url-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
}
.url {
  flex: 1 1 18rem;
  min-width: 0;
  font-family: ui-monospace, monospace;
  font-size: 0.8rem;
  padding: 10px 14px;
  border: 1px solid var(--dash-cream-border);
  border-radius: 9px;
  background: var(--dash-cream);
  color: var(--dash-ink);
}
.error {
  color: var(--danger, #b42318);
}
</style>
