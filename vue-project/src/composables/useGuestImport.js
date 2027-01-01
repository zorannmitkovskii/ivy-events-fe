import { computed, ref } from "vue";
import { guestImportService } from "@/services/guestImport.service";
import { holdPreview, importOwner } from "@/services/importGuard";

export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;

/** The server's reasons for refusing a whole file; anything else is a failure to say plainly. */
const FILE_CODES = new Set([
  "EMPTY", "TOO_LARGE", "TYPE_UNSUPPORTED", "UNREADABLE",
  "NO_HEADER", "NO_NAME_COLUMN", "MANY_SHEETS", "TOO_MANY_ROWS", "TOO_MANY_PEOPLE", "NO_ROWS",
]);

/** Reasons an agency's draft was not activated for the import (AG-05); nothing was written. */
const PLANNING_CODES = new Set([
  "BR_AGENCY_EVENT_NOT_ACTIVATED", "BR_AGENCY_EVENT_LIMIT", "BR_AGENCY_EVENT_ARCHIVED", "BR_AGENCY_PLANNING_PAUSED",
]);

export function saveBlob(blob, filename) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
}

const newId = () => crypto.randomUUID?.() ?? "";

/**
 * The guest import dialog's state: a file, what it would do, and doing it.
 *
 * @param {import('vue').Ref<string>} eventId
 * @param {import('vue').Ref<string>} lang the language of the screen
 */
export function useGuestImport(eventId, lang) {
  const file = ref(null);
  const preview = ref(null);
  /** What the organizer said a column holds, by its place in the file. */
  const columns = ref({});
  /** What happens to each row the preview asks about, by row number: SKIP, LINK or ADD. */
  const decisions = ref({});
  /** One confirmation, however many times it is sent. */
  let importId = "";
  /** Who read the preview: another account or agency must not confirm it (AST-01). */
  let reader = "";
  /** "" | "reading" | "importing" | "template" | "errors" */
  const busy = ref("");
  /** A code of `guestImport.errors`, or "". */
  const errorCode = ref("");
  /** What to give support when the server could not read or save the file; "" when it said why. */
  const errorReference = ref("");

  function failed(failure, otherwise) {
    const code = failure?.validationErrors?.file;
    const planning = PLANNING_CODES.has(failure?.errorCode) ? failure.errorCode : "";
    errorCode.value = planning || (FILE_CODES.has(code) ? code : otherwise);
    errorReference.value = errorCode.value === otherwise ? failure?.reference ?? "" : "";
  }

  // A file chosen and then replaced (or a dialog closed) must not be
  // overwritten by the first file's late answer.
  let attempt = 0;

  const step = computed(() => (preview.value ? "preview" : "file"));
  const choiceOf = (row) => (row.choice ? decisions.value[row.rowNumber] ?? row.choice : null);
  const importable = computed(() =>
    (preview.value?.rows ?? []).filter((row) => row.status !== "ERROR" && choiceOf(row) !== "SKIP").length);

  function show(result) {
    preview.value = result;
    reader = importOwner();
    holdPreview(reader);
    decisions.value = {};
    importId = newId();
  }

  function decide(rows, choice) {
    const next = { ...decisions.value };
    for (const row of rows) next[row.rowNumber] = choice;
    decisions.value = next;
    // Another decision is another confirmation.
    importId = newId();
  }

  function reset() {
    attempt += 1;
    holdPreview(null);
    file.value = null;
    preview.value = null;
    columns.value = {};
    decisions.value = {};
    busy.value = "";
    errorCode.value = "";
  }

  async function choose(chosen) {
    reset();
    if (!chosen) return;
    if (!/\.(xlsx|csv)$/i.test(chosen.name)) {
      errorCode.value = "TYPE_UNSUPPORTED";
      return;
    }
    if (chosen.size > IMPORT_MAX_BYTES) {
      errorCode.value = "TOO_LARGE";
      return;
    }
    const mine = attempt;
    busy.value = "reading";
    try {
      const result = await guestImportService.preview(eventId.value, chosen, lang.value);
      if (mine !== attempt) return;
      file.value = chosen;
      show(result);
    } catch (failure) {
      if (mine !== attempt) return;
      failed(failure, "FAILED");
    } finally {
      if (mine === attempt) busy.value = "";
    }
  }

  /** Reads the same file again with one column named; "" leaves it out. */
  async function nameColumn(index, field) {
    if (busy.value || !file.value) return;
    const next = { ...columns.value };
    if (field) next[index] = field;
    else delete next[index];
    const mine = attempt;
    busy.value = "reading";
    errorCode.value = "";
    try {
      const result = await guestImportService.preview(eventId.value, file.value, lang.value, next);
      if (mine !== attempt) return;
      columns.value = next;
      show(result);
    } catch (failure) {
      if (mine !== attempt) return;
      failed(failure, "FAILED");
    } finally {
      if (mine === attempt) busy.value = "";
    }
  }

  /** Nothing of the old preview stays on the screen of the new account. */
  function otherAgency() {
    reset();
    errorCode.value = "CONTEXT_CHANGED";
    return null;
  }

  /** @returns the counts of what was written, or null when it failed (nothing was written then). */
  async function confirm() {
    if (busy.value || !file.value || !importable.value) return null;
    if (importOwner() !== reader) return otherAgency();
    busy.value = "importing";
    errorCode.value = "";
    try {
      return await guestImportService.confirm(eventId.value, file.value, lang.value, columns.value, decisions.value, importId, preview.value.context);
    } catch (failure) {
      if (failure?.errorCode === "CONFLICT_IMPORT_CHANGED") return otherAgency();
      failed(failure, "IMPORT_FAILED");
      return null;
    } finally {
      busy.value = "";
    }
  }

  async function download(kind, request, filename) {
    if (busy.value) return;
    busy.value = kind;
    errorCode.value = "";
    try {
      saveBlob(await request(), filename);
    } catch {
      errorCode.value = "DOWNLOAD_FAILED";
    } finally {
      busy.value = "";
    }
  }

  const downloadTemplate = (filename) =>
    download("template", () => guestImportService.template(eventId.value, lang.value), filename);

  const downloadErrors = (filename) =>
    download("errors", () => guestImportService.errors(eventId.value, file.value, lang.value, columns.value), filename);

  return {
    file, preview, columns, decisions, busy, errorCode, errorReference, step, importable,
    reset, choose, nameColumn, decide, confirm, downloadTemplate, downloadErrors,
  };
}
