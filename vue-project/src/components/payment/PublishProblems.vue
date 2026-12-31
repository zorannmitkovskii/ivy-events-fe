<template>
  <div ref="root" class="publish-blockers" role="alert" tabindex="-1" data-testid="publish-blockers">
    <p class="publish-blockers__title">{{ title }}</p>
    <ul class="publish-blockers__list">
      <li v-for="n in problems" :key="n.id" class="publish-blockers__item" data-testid="publish-blocker" :data-field="n.field">
        <span>{{ text(n) }}</span>
        <button
          v-if="fixLocation(n)"
          type="button"
          class="publish-blockers__fix"
          data-testid="publish-blocker-fix"
          @click="router.push(fixLocation(n))"
        >{{ t("editSection.prePublish.fix") }}</button>
      </li>
    </ul>
    <p v-if="hint" class="publish-blockers__hint">{{ hint }}</p>
  </div>
</template>

<script setup>
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { editorFixLocation, fixTarget } from "@/utils/prePublishCheck";

/** What blocks publishing (INV-601), each problem with the way to its control in the editor. */
const props = defineProps({
  /** From serverPublishProblems(). */
  problems: { type: Array, required: true },
  title: { type: String, required: true },
  hint: { type: String, default: "" },
  timezone: { type: String, default: "" },
  /** The invitation's address; without it the problems are listed, only without links. */
  invitationUrl: { type: String, default: "" },
});

const { t } = useI18n();
const router = useRouter();
const root = ref(null);
defineExpose({ focus: () => root.value?.focus() });

function text(n) {
  // missingField (INV-601) and publishProblem (INV-603) carry their own message key.
  return t(n.params?.messageKey || "editSection.guestPreview.notes." + n.textKey, { timezone: props.timezone });
}

function fixLocation(n) {
  const fix = fixTarget(n);
  // No control to open (the public link is made on save): no "Fix" button,
  // rather than an editor link built from a URL that may be wrong.
  return fix ? editorFixLocation(props.invitationUrl, fix) : "";
}
</script>

<style scoped>
/* INV-601: what blocks publishing, each with the way to fix it */
.publish-blockers {
  width: 100%;
  margin: 10px 0 0;
  padding: 10px 12px;
  border: 1px solid #f3c5bf;
  border-left: 4px solid #b42318;
  border-radius: 8px;
  background: #fef3f2;
  color: #101828;
  font-size: 13px;
}
.publish-blockers:focus-visible {
  outline: 3px solid var(--brand-gold, #c4956a);
  outline-offset: 2px;
}
.publish-blockers__title {
  margin: 0 0 6px;
  font-weight: 700;
}
.publish-blockers__list {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.publish-blockers__item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
  overflow-wrap: anywhere;
}
.publish-blockers__fix {
  min-height: 36px;
  padding: 4px 12px;
  border: 1px solid rgba(16, 24, 40, 0.25);
  border-radius: 8px;
  background: #fff;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.publish-blockers__fix:focus-visible {
  outline: 3px solid var(--brand-gold, #c4956a);
  outline-offset: 2px;
}
.publish-blockers__hint {
  margin: 8px 0 0;
  color: #475467;
}
</style>
