<template>
  <section v-if="report" class="menu-report" data-testid="menu-report">
    <header class="menu-report__head">
      <div>
        <h2>{{ t("menuReport.title") }}</h2>
        <p>{{ t("menuReport.basis") }}</p>
      </div>
      <div v-if="counts.meals" class="menu-report__files">
        <ButtonMain v-for="format in ['pdf', 'xlsx']" :key="format" variant="outline" :disabled="busy" :data-testid="`menu-${format}`" @click="download(format)">
          {{ t(`menuReport.${format}`) }}
        </ButtonMain>
      </div>
    </header>
    <p v-if="error" role="alert" class="menu-report__error">{{ error }}</p>

    <p v-if="!counts.meals">{{ t("menuReport.empty") }}</p>
    <template v-else>
      <dl class="menu-report__totals">
        <div><dt>{{ t("menuReport.meals") }}</dt><dd data-testid="menu-meals">{{ counts.meals }}</dd></div>
        <div><dt>{{ t("guests.adults") }}</dt><dd>{{ counts.adults }}</dd></div>
        <div><dt>{{ t("guests.children") }}</dt><dd>{{ counts.children }}</dd></div>
        <div><dt>{{ t("menuReport.unknown") }}</dt><dd data-testid="menu-unknown">{{ counts.undecided }}</dd></div>
      </dl>
      <p v-if="counts.undecided && report.names">
        {{ t("menuReport.unknownHint") }}
        <RouterLink :to="{ name: 'dashboard.guests', params: { lang: locale } }">{{ t("menuReport.toGuests") }}</RouterLink>
      </p>

      <table>
        <caption class="sr-only">{{ t("menuReport.byTable") }}</caption>
        <thead>
          <tr>
            <th scope="col">{{ t("menuReport.table") }}</th>
            <th scope="col">{{ t("guests.adults") }}</th>
            <th scope="col">{{ t("guests.children") }}</th>
            <th scope="col">{{ t("menuReport.choice") }}</th>
            <th scope="col">{{ t("menuReport.unknown") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="line in tables" :key="line.table" data-testid="menu-table">
            <th scope="row">{{ tableName(line.table) }}</th>
            <td :data-label="t('guests.adults')">{{ line.adults }}</td>
            <td :data-label="t('guests.children')">{{ line.children }}</td>
            <td :data-label="t('menuReport.choice')">{{ choices(line) }}</td>
            <td :data-label="t('menuReport.unknown')" :class="{ 'is-unknown': line.unknown }">{{ line.unknown }}</td>
          </tr>
        </tbody>
      </table>

      <template v-if="requests.length">
        <h3>{{ t("menuReport.requests") }}</h3>
        <p v-if="!report.names">{{ t("menuReport.noNames") }}</p>
        <ul data-testid="menu-requests">
          <li v-for="(request, i) in requests" :key="i">
            <b>{{ request.guestName || tableName(request.table) }}</b><template v-if="request.guestName"> · {{ tableName(request.table) }}</template>:
            {{ request.detail }}
          </li>
        </ul>
      </template>
    </template>
  </section>
</template>

<script setup>
/** The menu by table: confirmed people, what they chose, who has not said, and what to watch out for (AG-101). */
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import { menuReportService } from "@/services/menuReport.service";
import { getErrorMessage } from "@/services/apiError";
import { saveBlob } from "@/composables/useGuestImport";
import { dietaryLabel } from "@/utils/dietary";

const props = defineProps({ eventId: { type: String, required: true } });
const { t, locale } = useI18n();

const report = ref(null);
const busy = ref(false);
const error = ref("");

watch(() => props.eventId, async (id) => {
  report.value = null;
  // Who may not read the menu sees the rest of the page as before.
  const found = await menuReportService.get(id).catch(() => null);
  if (id === props.eventId && found?.counts) report.value = found;
}, { immediate: true });

const counts = computed(() => report.value.counts);
const tables = computed(() => [...(report.value.byTable ?? [])]
  .sort((a, b) => (a.table === "—") - (b.table === "—") || a.table.localeCompare(b.table, undefined, { numeric: true })));
const requests = computed(() => (report.value.exceptions ?? []).filter((one) => ["Алергија", "Диета"].includes(one.kind)));

const tableName = (table) => (table === "—" ? t("menuReport.noTable") : table);
const choices = (line) => Object.entries(line.choices ?? {})
  .map(([choice, people]) => `${report.value.dishes ? choice : dietaryLabel(t, choice)} ${people}`).join(", ") || "—";

async function download(format) {
  busy.value = true;
  error.value = "";
  try {
    const file = await menuReportService.download(props.eventId, format);
    saveBlob(file?.data ?? file, `menu.${format}`);
  } catch (failure) {
    error.value = getErrorMessage(failure);
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.menu-report { display: grid; gap: 14px; margin-top: 28px; padding: 20px; border: 1px solid var(--line); border-radius: 14px; background: var(--card); }
.menu-report h2 { margin: 0 0 4px; font-size: 18px; }
.menu-report h3 { margin: 6px 0 0; font-size: 15px; }
.menu-report p { margin: 0; color: var(--ink-2); }
.menu-report a { text-decoration: underline; }
.menu-report ul { margin: 0; padding-left: 20px; overflow-wrap: anywhere; }
.menu-report__head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; }
.menu-report__files { display: flex; flex-wrap: wrap; gap: 8px; }
.menu-report .menu-report__error { color: var(--danger, #a4312a); }
.menu-report__totals { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 10px; margin: 0; }
.menu-report__totals div { padding: 10px 12px; border-radius: 10px; background: var(--sunken); }
.menu-report__totals dt { font-size: 13px; }
.menu-report__totals dd { margin: 0; font-size: 22px; font-weight: 700; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 10px 8px; border-bottom: 1px solid var(--line); text-align: left; vertical-align: top; overflow-wrap: anywhere; }
.is-unknown { font-weight: 700; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 640px) {
  .menu-report { padding: 16px; }
  thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  tr { display: block; padding: 10px 0; border-bottom: 1px solid var(--line); }
  th, td { display: flex; justify-content: space-between; gap: 16px; padding: 4px 0; border: 0; }
  td { text-align: right; }
  td::before { content: attr(data-label); flex: none; color: var(--ink-2); }
}
</style>
