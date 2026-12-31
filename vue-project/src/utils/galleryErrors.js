import i18n from "@/i18n";
import { getErrorMessage } from "@/services/apiError";

/**
 * IVA-4.4 — the answers the gallery gives besides "here are the photos"
 * (TD-10 §7), in the reader's language, with the general wording for the rest.
 */
export const GALLERY_ERROR_CODES = ["GALLERY_LINK_INVALID", "RATE_LIMITED", "GALLERY_ZIP_BUSY", "BR_GALLERY_ZIP_TOO_LARGE",
  "BR_GALLERY_FULL", "BR_GALLERY_UPLOAD_CLOSED",
  "BR_GALLERY_EXPIRED", "BR_GALLERY_NOT_OPEN"];

export function galleryErrorCode(error) {
  const code = error?.errorCode || error?.response?.data?.data?.errorCode || error?.response?.data?.errorCode || "";
  return GALLERY_ERROR_CODES.includes(code) ? code : "";
}

function megabytes(value) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  const gb = bytes / 1024 ** 3;
  return gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`;
}

/** `host`: the reader is the couple, who cannot "ask the hosts" for a link. */
export function galleryErrorMessage(error, { host = false } = {}) {
  const t = i18n.global.t;
  switch (galleryErrorCode(error)) {
    case "GALLERY_LINK_INVALID":
      return t(host ? "galleryAccess.linkInvalidHost" : "galleryAccess.linkInvalid");
    case "RATE_LIMITED":
      return t("galleryAccess.rateLimited");
    case "GALLERY_ZIP_BUSY":
      return t("galleryAccess.zipBusy");
    case "BR_GALLERY_FULL":
      return t("galleryAccess.full");
    case "BR_GALLERY_UPLOAD_CLOSED":
      return t("galleryAccess.uploadClosed");
    case "BR_GALLERY_EXPIRED":
      return t("galleryAccess.expired");
    case "BR_GALLERY_NOT_OPEN":
      return t("galleryAccess.notOpen");
    case "BR_GALLERY_ZIP_TOO_LARGE": {
      const details = error?.validationErrors || error?.response?.data?.data?.validationErrors || {};
      const max = megabytes(details.maxBytes);
      const requested = megabytes(details.requestedBytes);
      return max && requested
        ? t("galleryAccess.zipTooLargeSizes", { max, requested })
        : t("galleryAccess.zipTooLarge");
    }
    default:
      return getErrorMessage(error);
  }
}
