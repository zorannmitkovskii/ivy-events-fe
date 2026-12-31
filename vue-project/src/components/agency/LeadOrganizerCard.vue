<template>
  <section v-if="team?.members.length || team?.others.length" class="s-card s-card-pad lead" data-testid="lead-organizer">
    <h2>{{ t("leadOrganizer.title") }}</h2>
    <p class="lead__hint">{{ t("leadOrganizer.hint") }}</p>
    <label>
      <span>{{ t("leadOrganizer.label") }}</span>
      <select v-model="picked" :disabled="busy" data-testid="lead-pick">
        <option v-if="!lead" value="">{{ t("leadOrganizer.none") }}</option>
        <option v-for="person in everybody" :key="person.id" :value="person.id">{{ person.name }}</option>
      </select>
    </label>
    <template v-if="picked && picked !== lead?.id">
      <fieldset v-if="lead?.openTasks.length" class="lead__tasks" data-testid="lead-tasks">
        <legend>{{ t("eventTeam.leadTasks", { name: lead.name, n: lead.openTasks.length }) }}</legend>
        <label class="lead__choice"><input v-model="moveTasks" type="radio" :value="true" /> {{ t("eventTeam.moveToLead") }}</label>
        <label class="lead__choice"><input v-model="moveTasks" type="radio" :value="false" /> {{ t("eventTeam.keepWithLead", { name: lead.name }) }}</label>
      </fieldset>
      <ButtonMain variant="main" :disabled="busy" data-testid="lead-save" @click="saveLead">{{ t("leadOrganizer.save") }}</ButtonMain>
    </template>
    <p v-if="saved" role="status">{{ saved }}</p>
    <p v-if="error && !leaving" class="lead__error" role="alert">{{ error }}</p>

    <h3>{{ t("eventTeam.title") }}</h3>
    <p v-if="!helpers.length" class="lead__hint">{{ t("eventTeam.empty") }}</p>
    <ul v-else class="lead__people">
      <li v-for="person in helpers" :key="person.id" data-testid="event-helper">
        <div>
          <b>{{ person.name }}</b>
          <small>{{ t("eventTeam.openTasks", { n: person.openTasks.length }) }}</small>
        </div>
        <select :value="person.work || ''" :disabled="busy" :aria-label="t('eventTeam.workOf', { name: person.name })" @change="setWork(person.id, $event.target.value)">
          <option v-if="!person.work" value="" disabled>{{ t("eventTeam.work.OTHER") }}</option>
          <option v-for="work in WORK" :key="work" :value="work">{{ t(`eventTeam.work.${work}`) }}</option>
        </select>
        <ButtonMain variant="outline" :disabled="busy" @click="askToRemove(person)">{{ t("eventTeam.remove") }}</ButtonMain>
      </li>
    </ul>

    <form v-if="team.others.length" class="lead__add" @submit.prevent="add">
      <label>
        <span>{{ t("eventTeam.person") }}</span>
        <select v-model="joining" :disabled="busy" data-testid="helper-pick">
          <option value="">{{ t("eventTeam.pick") }}</option>
          <option v-for="person in team.others" :key="person.id" :value="person.id">{{ person.name }}</option>
        </select>
      </label>
      <label>
        <span>{{ t("eventTeam.does") }}</span>
        <select v-model="joiningWork" :disabled="busy" data-testid="helper-work">
          <option v-for="work in WORK" :key="work" :value="work">{{ t(`eventTeam.work.${work}`) }}</option>
        </select>
      </label>
      <ButtonMain type="submit" variant="outline" :disabled="busy || !joining" data-testid="helper-add">{{ t("eventTeam.add") }}</ButtonMain>
    </form>

    <BaseModal :open="!!leaving" :title="t('eventTeam.removeTitle', { name: leaving?.name })" @close="leaving = null">
      <div v-if="leaving" class="lead__leave">
        <p>{{ t("eventTeam.removeHint") }}</p>
        <template v-if="leaving.openTasks.length">
          <b>{{ t("eventTeam.remaining", { n: leaving.openTasks.length }) }}</b>
          <ul data-testid="leaving-tasks">
            <li v-for="task in leaving.openTasks" :key="task.id">{{ task.title }}<small v-if="task.date"> · {{ day(task.date) }}</small></li>
          </ul>
          <label>
            <span>{{ t("eventTeam.transfer") }}</span>
            <select v-model="takesOver" data-testid="takes-over">
              <option value="">{{ t("eventTeam.pick") }}</option>
              <option v-for="person in others(leaving)" :key="person.id" :value="person.id">{{ person.name }}</option>
              <option :value="NOBODY">{{ t("eventTeam.nobody") }}</option>
            </select>
          </label>
        </template>
        <p v-if="error" class="lead__error" role="alert">{{ error }}</p>
      </div>
      <template #footer>
        <ButtonMain variant="outline" @click="leaving = null">{{ t("common.cancel") }}</ButtonMain>
        <ButtonMain variant="main" :disabled="busy || (!!leaving?.openTasks.length && !takesOver)" data-testid="remove-confirm" @click="remove">
          {{ t("eventTeam.removeConfirm") }}
        </ButtonMain>
      </template>
    </BaseModal>
  </section>
</template>

<script setup>
/**
 * Who works on this event, set by the agency's owner: one person answers for it
 * (AG-06), the others help with the part they were given, and nobody leaves
 * with open tasks unnoticed (AG-53). Somebody invited who has not accepted is
 * not on the list.
 */
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import BaseModal from "@/components/ui/BaseModal.vue";
import { leadOrganizerService } from "@/services/leadOrganizer.service";
import { getErrorMessage } from "@/services/apiError";
import { workspaceHeader } from "@/store/workspaceHeader.store";
import { dateLocaleOf } from "@/utils/date";

const WORK = ["PLANNER", "GUEST_MANAGER", "CHECK_IN_STAFF", "VIEWER"];
const NOBODY = "nobody";

const props = defineProps({ eventId: { type: String, required: true } });
const { t, locale } = useI18n();

const team = ref(null);
const picked = ref("");
const moveTasks = ref(true);
const joining = ref("");
const joiningWork = ref("PLANNER");
const leaving = ref(null);
const takesOver = ref("");
const busy = ref(false);
const saved = ref("");
const error = ref("");

/** Nobody also when the lead has left the team since. */
const lead = computed(() => team.value?.members.find((person) => person.lead) ?? null);
const helpers = computed(() => team.value.members.filter((person) => !person.lead));
const everybody = computed(() => [...team.value.members, ...team.value.others]);
const others = (person) => team.value.members.filter((one) => one.id !== person.id);
const day = (at) => new Date(at).toLocaleDateString(dateLocaleOf(locale.value), { day: "numeric", month: "long" });

function show(found) {
  team.value = found;
  picked.value = lead.value?.id ?? "";
}

watch(() => props.eventId, async (id) => {
  team.value = null;
  leaving.value = null;
  saved.value = "";
  error.value = "";
  const found = await leadOrganizerService.eventTeam(id).catch(() => null);
  if (id === props.eventId && found) show(found);
}, { immediate: true });

async function run(change, message) {
  const id = props.eventId;
  busy.value = true;
  saved.value = "";
  error.value = "";
  try {
    const now = await change(id);
    if (id !== props.eventId) return false;
    show(now);
    saved.value = message;
    return true;
  } catch (failure) {
    error.value = getErrorMessage(failure);
    return false;
  } finally {
    busy.value = false;
  }
}

async function saveLead() {
  const done = await run(async (id) => {
    await leadOrganizerService.assign(id, picked.value, !!lead.value?.openTasks.length && moveTasks.value);
    return leadOrganizerService.eventTeam(id);
  }, t("leadOrganizer.saved"));
  // The strip above names the lead as well.
  if (done) workspaceHeader.lead = lead.value?.name ?? "";
}

const setWork = (person, work) => run((id) => leadOrganizerService.setWork(id, person, work), t("eventTeam.saved"));

async function add() {
  if (await setWork(joining.value, joiningWork.value)) joining.value = "";
}

function askToRemove(person) {
  error.value = "";
  takesOver.value = "";
  leaving.value = person;
}

async function remove() {
  const nobody = takesOver.value === NOBODY;
  const { id: person } = leaving.value;
  if (await run((id) => leadOrganizerService.removeFromEvent(id, person, nobody ? null : takesOver.value || null, nobody), t("eventTeam.removed"))) {
    leaving.value = null;
  }
}
</script>

<style scoped>
.lead { display: grid; gap: 10px; justify-items: start; margin-top: 16px; }
.lead h2, .lead h3, .lead p { margin: 0; }
.lead h2 { font-size: 18px; }
.lead h3 { margin-top: 10px; font-size: 16px; }
.lead__hint { color: var(--ink-2); }
.lead label, .lead__leave label { display: grid; gap: 6px; width: min(100%, 360px); }
.lead select, .lead__leave select { min-height: 44px; max-width: 100%; padding: 0 12px; border: 1px solid var(--line-2); border-radius: 10px; background: var(--card); color: inherit; font: inherit; }
.lead__error { color: var(--danger, #a4312a); }
.lead__tasks { display: grid; gap: 4px; margin: 0; padding: 10px 14px; border: 1px solid var(--line); border-radius: 10px; }
.lead .lead__choice { display: flex; align-items: center; gap: 8px; width: auto; min-height: 40px; }
.lead__people { display: grid; width: 100%; margin: 0; padding: 0; list-style: none; }
.lead__people li { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 10px 0; border-bottom: 1px solid var(--line); }
.lead__people li > div { display: grid; flex: 1 1 180px; min-width: 0; overflow-wrap: anywhere; }
.lead__people small, .lead__leave small { color: var(--ink-2); }
.lead__add { display: flex; flex-wrap: wrap; align-items: end; gap: 12px; width: 100%; }
.lead__add label { flex: 1 1 200px; }
.lead__leave { display: grid; gap: 12px; }
.lead__leave p, .lead__leave ul { margin: 0; }
</style>
