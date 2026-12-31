import i18n from "@/i18n";
import axios from "axios";
import backendApi from "@/services/backendApi";
import { api } from "@/services/api";
import { baseUrl } from "@/services/baseUrl";
import { extractApiError } from "@/services/apiError";
import { galleryLinkService } from "@/services/galleryLink.service";
import { withRetry, runInBackgroundWithRetry } from "@/utils/retry";

/** IVA-4.4: the header every /public/media call carries (TD-10 §7). */
export const GALLERY_TOKEN_HEADER = "X-Gallery-Token";

function currentLang() {
  const locale = i18n.global.locale;
  return (typeof locale === "string" ? locale : locale?.value) || "mk";
}

/**
 * What a gallery call needs besides its own arguments: the token (given by
 * the caller, else from the page address, else asked for the signed-in
 * couple) and the language the server should answer errors in.
 */
async function galleryAccess(eventId, token) {
  const resolved = token ?? (await galleryLinkService.resolveToken(eventId));
  return {
    headers: resolved ? { [GALLERY_TOKEN_HEADER]: resolved } : {},
    params: { eventId, lang: currentLang() },
  };
}

function errorCodeOf(error) {
  return error?.errorCode || error?.response?.data?.data?.errorCode || error?.response?.data?.errorCode || "";
}

/** A refused ZIP arrives as a Blob, because a Blob was asked for: read the JSON inside. */
async function readBlobError(error) {
  const body = error?.response?.data;
  if (typeof Blob === "undefined" || !(body instanceof Blob)) return error;
  try {
    error.response.data = JSON.parse(await body.text());
  } catch {
    return error;
  }
  return extractApiError(error) || error;
}

/**
 * Runs a gallery call. When the server says the link is not valid and the
 * token was one the server gave this signed-in person, the link was renewed
 * meanwhile (another tab, the partner): ask once more and repeat.
 */
async function withGallery(eventId, token, call) {
  try {
    return await call(await galleryAccess(eventId, token));
  } catch (raw) {
    const error = await readBlobError(raw);
    if (token == null && errorCodeOf(error) === "GALLERY_LINK_INVALID" && galleryLinkService.canRefresh(eventId)) {
      const before = galleryLinkService.cachedToken(eventId);
      galleryLinkService.forget(eventId);
      const fresh = await galleryLinkService.resolveToken(eventId);
      if (fresh && fresh !== before) {
        try {
          return await call(await galleryAccess(eventId, fresh));
        } catch (again) {
          throw await readBlobError(again);
        }
      }
    }
    throw error;
  }
}

function buildMediaUpload(files, eventId) {
  const fileList = Array.isArray(files) ? files : [files];
  const formData = new FormData();
  fileList.forEach((f) => formData.append("files", f));
  return { formData, fileList };
}

async function postMediaUpload(formData, eventId, fileList, access) {
  try {
    const res = await axios.post(
      `${baseUrl}/public/media/upload`,
      formData,
      {
        params: access.params,
        timeout: 5 * 60 * 1000,
        headers: { "Content-Type": "multipart/form-data", ...access.headers },
      }
    );
    return res.data;
  } catch (err) {
    if (err.code === "ERR_NETWORK" || err.message === "Network Error") {
      const e = new Error(i18n.global.t("galleryUpload.noConnection"));
      e.cause = err;
      throw e;
    }
    if (err.code === "ECONNABORTED") {
      throw new Error(i18n.global.t("errors.uploadTimeout"));
    }
    const detail = err.response?.data?.message || err.response?.data?.data?.detail;
    if (detail) {
      const e = new Error(detail);
      e.response = err.response;
      e.status = err.response?.status;
      e.errorCode = errorCodeOf(err);
      throw e;
    }
    throw err;
  }
}

export const mediaService = {
  /** `token`: leave out to have it found (page address, or the signed-in couple's link). */
  async list(eventId, { page = 0, size = 30, token } = {}) {
    return withGallery(eventId, token, async (access) => {
      const res = await backendApi.get("/public/media", {
        params: { ...access.params, page, size },
        headers: access.headers,
      });
      return res.data;
    });
  },

  /** Whose gallery it is and whether it takes photos now: `{ eventName, closed, uploadUntil }` (US-12). */
  async about(eventId, { token } = {}) {
    return withGallery(eventId, token, async (access) => {
      const res = await backendApi.get("/public/media/gallery", { params: access.params, headers: access.headers });
      return res.data?.data ?? null;
    });
  },

  async upload(files, eventId, { token } = {}) {
    const { formData, fileList } = buildMediaUpload(files, eventId);
    return withGallery(eventId, token, (access) =>
      withRetry(() => postMediaUpload(formData, eventId, fileList, access), { retries: 2 })
    );
  },

  uploadInBackground(files, eventId, { onSuccess, onError, token } = {}) {
    const { formData, fileList } = buildMediaUpload(files, eventId);
    runInBackgroundWithRetry(
      async () => postMediaUpload(formData, eventId, fileList, await galleryAccess(eventId, token)),
      { onSuccess, onError, retries: 2 }
    );
  },

  // Deleting needs the host's token (only whoever manages the event may), so
  // these go through the authenticated client. It is based on /v1/api; an
  // absolute URL takes it to /public/media instead.
  remove(path) {
    return api.del(`${baseUrl}/public/media`, { params: { path } });
  },

  deleteById(id) {
    return api.del(`${baseUrl}/public/media/${encodeURIComponent(id)}`);
  },

  deleteSelected(fileIds) {
    return api.post(`${baseUrl}/public/media/delete/selected`, fileIds);
  },

  /**
   * A plain link cannot send a header, so the token rides in `t`. Synchronous
   * (it sits in a template): it uses the token already found by `list`.
   */
  downloadOneUrl(fileId, eventId, token) {
    const known = token ?? galleryLinkService.cachedToken(eventId);
    const base = `${baseUrl}/public/media/download/${encodeURIComponent(fileId)}?eventId=${encodeURIComponent(eventId)}`;
    return known ? `${base}&t=${encodeURIComponent(known)}` : base;
  },

  async downloadAll(eventId, { token } = {}) {
    return withGallery(eventId, token, async (access) => {
      const res = await backendApi.get("/public/media/download/all", {
        params: access.params,
        headers: access.headers,
        responseType: "blob"
      });
      return res.data;
    });
  },

  async downloadSelected(fileIds, eventId, { token } = {}) {
    return withGallery(eventId, token, async (access) => {
      const res = await backendApi.post("/public/media/download/selected", fileIds, {
        params: access.params,
        headers: access.headers,
        responseType: "blob"
      });
      return res.data;
    });
  }
};

export default mediaService;
