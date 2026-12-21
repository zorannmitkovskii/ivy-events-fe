<template>
  <div class="household">
    <div class="two">
      <div class="field">
        <label :for="`${id}-name`">{{ t("households.name") }} *</label>
        <input :id="`${id}-name`" v-model="household.name" class="input" maxlength="255" :placeholder="t('households.namePh')" />
        <div v-if="errors.name" class="err" role="alert">{{ t(errors.name) }}</div>
      </div>
      <div class="field">
        <label :for="`${id}-allowance`">{{ t("households.allowance") }}</label>
        <input
          :id="`${id}-allowance`"
          v-model="household.allowance"
          class="input"
          type="number"
          min="1"
          :max="MAX_MEMBERS"
          :placeholder="t('households.allowancePh')"
        />
        <div v-if="errors.allowance" class="err" role="alert">{{ t(errors.allowance, { max: MAX_MEMBERS }) }}</div>
      </div>
    </div>

    <fieldset class="members">
      <legend>{{ t("households.members", { n: household.members.length }) }}</legend>
      <div v-for="(member, i) in household.members" :key="member.uid" class="member" data-testid="household-member">
        <div class="member-row">
          <input
            v-model="member.name"
            class="input member-name"
            maxlength="255"
            :aria-label="t('households.memberName', { n: i + 1 })"
            :placeholder="t('tables.form.namePh')"
          />
          <select v-model="member.dietary" class="select member-diet" :aria-label="t('guests.dietary')">
            <option value="">{{ t("guests.noDietaryRestrictions") }}</option>
            <option v-for="code in DIETARY_CODES" :key="code" :value="code">
              {{ t(`guests.dietaryOptions.${DIETARY_KEYS[code]}`) }}
            </option>
          </select>
          <button
            type="button"
            class="member-remove"
            :disabled="household.members.length === 1"
            :aria-label="t('households.removeMember', { name: member.name || i + 1 })"
            data-testid="household-remove-member"
            @click="onRemove(member)"
          >&times;</button>
        </div>
        <input
          v-if="member.dietary === 'OTHER'"
          v-model="member.dietaryNote"
          class="input"
          maxlength="255"
          :aria-label="t('guests.dietaryDescription')"
          :placeholder="t('guests.dietaryDescriptionPh')"
        />
        <div class="member-options">
          <label class="check"><input v-model="member.child" type="checkbox" /> {{ t("guests.isChild") }}</label>
          <span v-if="member.primary" class="primary">{{ t("households.primary") }}</span>
          <button v-else type="button" class="link" data-testid="household-make-primary" @click="makePrimary(household, member.uid)">
            {{ t("households.makePrimary") }}
          </button>
        </div>
        <div v-if="errors.members?.[member.uid]" class="err" role="alert">{{ t(errors.members[member.uid]) }}</div>
      </div>
      <button
        type="button"
        class="link add"
        :disabled="household.members.length >= MAX_MEMBERS"
        data-testid="household-add-member"
        @click="household.members.push(newMember())"
      >+ {{ t("households.addMember") }}</button>
    </fieldset>

    <p class="hint">{{ t("households.contactHint", { name: primary.name || t("households.primary") }) }}</p>
    <div class="two">
      <div class="field">
        <label :for="`${id}-phone`">{{ t("tables.form.phone") }}</label>
        <input :id="`${id}-phone`" v-model="primary.phone" class="input" maxlength="50" :placeholder="t('tables.form.phonePh')" />
      </div>
      <div class="field">
        <label :for="`${id}-email`">{{ t("tables.form.email") }}</label>
        <input :id="`${id}-email`" v-model="primary.email" class="input" type="email" maxlength="255" :placeholder="t('tables.form.emailPh')" />
        <div v-if="errors.email" class="err" role="alert">{{ t(errors.email) }}</div>
      </div>
    </div>
    <div class="field">
      <label :for="`${id}-note`">{{ t("guests.note") }}</label>
      <textarea :id="`${id}-note`" v-model="primary.note" class="input textarea" rows="2" maxlength="2000" :placeholder="t('guests.notePh')" />
    </div>
  </div>
</template>

<script setup>
import { computed, useId } from "vue";
import { useI18n } from "vue-i18n";
import { confirmDialog } from "@/composables/useConfirm";
import { DIETARY_CODES, MAX_MEMBERS, makePrimary, newMember, primaryOf, removeMember } from "@/utils/householdForm";

const { t } = useI18n();
const id = useId();

/** The form's own object, edited in place; see utils/householdForm. */
const household = defineModel({ type: Object, required: true });
defineProps({ errors: { type: Object, default: () => ({}) } });

const DIETARY_KEYS = {
  VEGETARIAN: "vegetarian", VEGAN: "vegan", GLUTEN_FREE: "glutenFree", FISH: "fish", CHICKEN: "chicken", OTHER: "other",
};

const primary = computed(() => primaryOf(household.value));

async function onRemove(member) {
  // A saved member is a guest with a reply and a seat; saving the form deletes them.
  if (member.id && !(await confirmDialog(t("households.confirmRemoveMember", { name: member.name }),
    { danger: true, confirmLabel: t("common.remove") }))) return;
  removeMember(household.value, member.uid);
}
</script>

<style scoped>
.household { display: grid; gap: 16px; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.field label { display: block; margin-bottom: 6px; font-size: 13px; font-weight: 600; color: var(--brand-main); }
.input, .select {
  width: 100%;
  min-width: 0;
  border: 2px solid var(--neutral-300);
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 14px;
  background: var(--bg-main);
  color: var(--brand-main);
}
.input:focus, .select:focus { border-color: var(--brand-gold); outline: none; }
.textarea { resize: vertical; font-family: inherit; }
.members { display: grid; gap: 10px; margin: 0; padding: 0; border: 0; min-width: 0; }
.members legend { margin-bottom: 6px; font-size: 13px; font-weight: 600; color: var(--brand-main); }
.member { display: grid; gap: 8px; padding: 10px; border: 1px solid var(--neutral-300); border-radius: 12px; }
.member-row { display: grid; grid-template-columns: 1fr minmax(0, 180px) 40px; gap: 8px; align-items: center; }
.member-remove { height: 40px; border: 0; background: none; font-size: 22px; line-height: 1; cursor: pointer; color: var(--error); }
.member-remove:disabled { opacity: 0.3; cursor: not-allowed; }
.member-options { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; font-size: 13px; color: var(--brand-main); }
.check { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
.primary { padding: 2px 10px; border-radius: 999px; font-weight: 600; background: var(--dash-sage-ghost); color: var(--dash-sage); }
.link { border: 0; background: none; padding: 4px 0; font-size: 13px; font-weight: 600; text-decoration: underline; cursor: pointer; color: var(--brand-main); }
.link:disabled { opacity: 0.4; cursor: not-allowed; }
.add { justify-self: start; }
.hint { margin: 0; font-size: 13px; color: var(--ink-2); }
.err { margin-top: 6px; font-size: 12px; font-weight: 600; color: var(--error); }
@media (max-width: 600px) {
  .two { grid-template-columns: 1fr; }
  .member-row { grid-template-columns: 1fr 40px; }
  .member-name { grid-column: 1; }
  .member-diet { grid-column: 1 / -1; grid-row: 2; }
}
</style>
