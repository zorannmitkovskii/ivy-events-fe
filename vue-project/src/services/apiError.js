import i18n from "@/i18n";

/**
 * Structured API error that preserves the backend error contract.
 *
 * Backend shape (inside axios error.response.data):
 *   { success: false, message: "...", data: ApiError }
 *
 * ApiError fields: status, errorCode, type, message, detail,
 *                  timestamp, validationErrors?
 */
export class ApiError extends Error {
  constructor(apiData, originalError) {
    const userMessage = apiData.detail || apiData.message || "Unknown error";
    super(userMessage);
    this.name = "ApiError";
    this.status = apiData.status;
    this.errorCode = apiData.errorCode;
    this.type = apiData.type;
    this.detail = apiData.detail || null;
    this.validationErrors = apiData.validationErrors || null;
    this.timestamp = apiData.timestamp;
    /** Eight signs to read out to support; on the server's log lines too (AG-129). */
    this.reference = apiData.reference || null;
    this.originalError = originalError;
  }
}

/**
 * Attempts to extract an ApiError from an axios error.
 * Returns an ApiError instance if the response matches the backend contract,
 * or null if it doesn't.
 */
export function extractApiError(axiosError) {
  const responseData = axiosError?.response?.data;
  if (!responseData) return null;

  // Backend wraps errors in ApiResponse: { success, message, data: ApiError }
  const apiErrorData = responseData.data;

  if (apiErrorData && apiErrorData.errorCode) {
    return new ApiError(apiErrorData, axiosError);
  }

  // Fallback: error might be at root level (some endpoints)
  if (responseData.errorCode) {
    return new ApiError(responseData, axiosError);
  }

  return null;
}

/** Codes with their own text in every language (`errors.codes`). */
const CODES = [
  "BR_DESIGN_NEEDS_HIGHER_PACKAGE",
  "CONFLICT_IMPORT_CHANGED",
  "AUTHN_FAILED",
  "AUTHZ_ACCESS_DENIED",
  "VAL_REQUEST_BODY_INVALID",
  "VAL_UNSUPPORTED_MEDIA_TYPE",
  "NF_OBJECT_NOT_FOUND",
  "CONFLICT_OBJECT_ALREADY_EXISTS",
  "CONFLICT_EVENT_ALREADY_PUBLISHED",
  "CONFLICT_PRICE_CHANGED",
  "CONFLICT_TERM_TAKEN",
  "FEATURED_FULL",
  "CONFLICT_PAYMENT_IN_PROGRESS",
  "CONFLICT_PAYMENT_ALREADY_SETTLED",
  "BR_PAYMENT_NO_PACKAGES",
  "BR_PACKAGE_NOT_AVAILABLE",
  "BR_DISCOUNT_CODE_INVALID",
  "BR_UNIQUE_CONSTRAINT_VIOLATED",
  "EMAIL_NOT_VERIFIED",
  "BR_GIFTS_UNAVAILABLE",
  "BR_GIFT_SALES_CLOSED",
  "BR_GALLERY_TWICE",
  "BR_PACKAGE_BY_AGREEMENT",
  "BR_NEEDS_PLANNING_PACKAGE",
  "BR_AGENCY_EVENT_NOT_ACTIVATED",
  "BR_AGENCY_EVENT_LIMIT",
  "BR_AGENCY_EVENT_NOT_FINISHED",
  "BR_AGENCY_EVENT_ARCHIVED",
  "BR_AGENCY_PLANNING_PAUSED",
  "BR_SCHEDULE_OVERLAP",
  "BR_TASK_CIRCLE",
  "BR_TASK_BLOCKED",
];

/** Errors the server wrote for the person reading them, not for a developer. */
const WRITTEN_FOR_PEOPLE = /^(BR_|CONFLICT_|AUTHZ_|VAL_INVALID_ARGUMENT|VAL_UNSUPPORTED_MEDIA_TYPE)/;

const t = (key) => i18n.global.t(`errors.${key}`);

function byStatus(status) {
  if (status === 401) return t("codes.AUTHN_FAILED");
  if (status === 403) return t("codes.AUTHZ_ACCESS_DENIED");
  if (status === 404) return t("codes.NF_OBJECT_NOT_FOUND");
  if (status === 409) return t("codes.CONFLICT_OBJECT_ALREADY_EXISTS");
  if (status === 413) return t("tooLarge");
  if (status === 429) return t("tooMany");
  if (status >= 500) return t("server");
  if (status >= 400) return t("invalid");
  return t("unknown");
}

/** The date is somebody else's; the next free start is said when the server found one (VD-18). */
function termTaken(nextStart) {
  const start = nextStart ? new Date(nextStart) : null;
  if (!start || Number.isNaN(start.getTime())) return t("codes.CONFLICT_TERM_TAKEN");
  const when = start.toLocaleString(i18n.global.locale.value, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Skopje" });
  return `${t("codes.CONFLICT_TERM_TAKEN")} ${i18n.global.t("errors.nextFreeStart", { when })}`;
}

/** Whose or what's fault it is that a job cannot be planned that way (VD-45). */
function whoIsTaken(why, { resource = "", limit = "", instead }) {
  const text = i18n.global.t(`resources.refused.${why}`, { name: resource, n: limit });
  return instead ? `${text} ${i18n.global.t("resources.instead", { names: instead })}` : text;
}

/** For a fault of ours the person can do nothing but ask, so they get what to ask with. */
export function withReference(text, error) {
  return error?.reference && error.status >= 500 ? `${text} ${i18n.global.t("errors.reference", { reference: error.reference })}` : text;
}

/** The server writes in Macedonian or in English; anybody else gets the translated text. */
function inReadersLanguage(text) {
  if (!text) return false;
  const written = /[\u0400-\u04FF]/.test(text) ? "mk" : "en";
  return written === i18n.global.locale.value;
}

/**
 * What to show a person for a given error, in their language.
 *
 * The server's own sentence wins when it is a business answer in the reader's
 * language, because it names the reason. Otherwise the text for the error code,
 * then for the HTTP status. A technical message ("Request failed with status
 * code 500", "Network Error") is never shown.
 *
 * @param texts what a form knows better, by HTTP status: `{ 401: "Wrong password." }`
 */
export function getErrorMessage(error, texts = {}) {
  const status = error?.status ?? error?.response?.status;
  if (status && texts[status]) return texts[status];
  if (error instanceof ApiError) {
    if (WRITTEN_FOR_PEOPLE.test(error.errorCode || "") && inReadersLanguage(error.detail)) return error.detail;
    const why = error.validationErrors?.why;
    if (error.errorCode === "CONFLICT_TERM_TAKEN" && why) return whoIsTaken(why, error.validationErrors);
    if (error.errorCode === "CONFLICT_TERM_TAKEN") return termTaken(error.validationErrors?.nextStart);
    if (CODES.includes(error.errorCode)) return t(`codes.${error.errorCode}`, error.validationErrors ?? {});
    return withReference(byStatus(error.status), error);
  }
  if (error?.response) {
    const apiError = extractApiError(error);
    return apiError ? getErrorMessage(apiError) : byStatus(error.response.status);
  }
  if (error?.isAxiosError || error?.request || /^ERR_|^ECONN/.test(error?.code || "")) return t("network");
  // A TypeError is either fetch without a connection or a bug: neither message is for people.
  if (error instanceof TypeError || error instanceof SyntaxError) {
    return typeof navigator !== "undefined" && navigator.onLine === false ? t("network") : t("unknown");
  }
  // Our own messages are already translated; an English one is a developer's.
  const text = error?.message || "";
  if (i18n.global.locale.value === "mk" && !/[\u0400-\u04FF]/.test(text)) return t("unknown");
  return text || t("unknown");
}

/**
 * Returns field-level validation errors map, or null.
 */
export function getValidationErrors(error) {
  if (error instanceof ApiError && error.errorCode === "VAL_REQUEST_BODY_INVALID") {
    return error.validationErrors || null;
  }
  return null;
}
