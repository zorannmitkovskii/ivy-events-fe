import { computed, ref } from "vue";
import { guestImportService } from "@/services/guestImport.service";

export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;

/** The server's reasons for refusing a whole file; anything else is a failure to say plainly. */
const FILE_CODES = new Set([
  "EMPTY", "TOO_LARGE", "TYPE_UNSUPPORTED", "UNREADABLE",
  "NO_HEADER", "NO_NAME_COLUMN", "TOO_MANY_ROWS", "NO_ROWS",
]);

/** Reasons an agency's draft was not activated for the import (AG-05); nothing was written. */
const PLANNING_CODES = new Set([
  "BR_AGENCY_EVENT_NOT_ACTIVATED", "BR_AGENCY_EVENT_LIMIT", "BR_AGENCY_EVENT_ARCHIVED",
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
  /** "" | "reading" | "importing" | "template" | "errors" */
  const busy = ref("");
  /** A code of `guestImport.errors`, or "". */
  const errorCode = ref("");

  // A file chosen and then replaced (or a dialog closed) must not be
  // overwritten by the first file's late answer.
  let attempt = 0;

  const step = computed(() => (preview.value ? "preview" : "file"));
  const importable = computed(() => (preview.value ? preview.value.newCount + preview.value.existingCount : 0));

  function reset() {
    attempt += 1;
    file.value = null;
    preview.value = null;
    columns.value = {};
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
      preview.value = result;
    } catch (failure) {
      if (mine !== attempt) return;
      const code = failure?.validationErrors?.file;
      errorCode.value = FILE_CODES.has(code) ? code : "FAILED";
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
      preview.value = result;
    } catch (failure) {
      if (mine !== attempt) return;
      const code = failure?.validationErrors?.file;
      errorCode.value = FILE_CODES.has(code) ? code : "FAILED";
    } finally {
      if (mine === attempt) busy.value = "";
    }
  }

  /** @returns the counts of what was written, or null when it failed (nothing was written then). */
  async function confirm() {
    if (busy.value || !file.value || !importable.value) return null;
    busy.value = "importing";
    errorCode.value = "";
    try {
      return await guestImportService.confirm(eventId.value, file.value, lang.value, columns.value);
    } catch (failure) {
      errorCode.value = PLANNING_CODES.has(failure?.errorCode) ? failure.errorCode : "IMPORT_FAILED";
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
    file, preview, columns, busy, errorCode, step, importable,
    reset, choose, nameColumn, confirm, downloadTemplate, downloadErrors,
  };
}
