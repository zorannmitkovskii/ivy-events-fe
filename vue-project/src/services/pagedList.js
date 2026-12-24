/**
 * Lists a page at a time (IVA-12.4).
 *
 * <p>The server grew a `…/page` sibling beside every long list, all with one
 * answer: `content`, `page` (from zero), `size`, `totalElements`,
 * `totalPages`. The frontend and the server do not go live in the same minute,
 * so a screen cannot assume the sibling is there: where it is missing, the
 * old whole list is loaded once and paged here, as the screens did before.
 */

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;

/** Statuses a server without the endpoint answers with (`/events/page` reads as the event "page" there). */
const NOT_THERE = [400, 404, 405];
/** Never a reason to try the old list: the person is signed out, not allowed, or asked too often. */
const NEVER_FALL_BACK = [401, 403, 429];

const statusOf = (error) => error?.status ?? error?.response?.status ?? null;

/** True when the paged endpoint does not exist on the server that answered. */
export function isMissingEndpoint(error) {
  return NOT_THERE.includes(statusOf(error));
}

/** True when the old list is worth trying instead: the endpoint is missing, or the server failed on it. */
export function shouldFallBack(error) {
  const status = statusOf(error);
  return Boolean(status) && !NEVER_FALL_BACK.includes(status);
}

/** The page out of an `ApiResponse`, or null when the answer is not a page. */
export function unwrapPage(response) {
  const body = Array.isArray(response?.content) ? response : response?.data;
  if (!body || !Array.isArray(body.content)) return null;
  const size = Number(body.size) || body.content.length || DEFAULT_PAGE_SIZE;
  const totalElements = Number(body.totalElements ?? body.content.length) || 0;
  return {
    ...body,
    content: body.content,
    page: Number(body.page) || 0,
    size,
    totalElements,
    totalPages: Number(body.totalPages ?? Math.ceil(totalElements / size)) || 0,
  };
}

/** One page cut out of a whole list, in the server's shape. */
export function pageOfList(list, page = 0, size = DEFAULT_PAGE_SIZE) {
  const rows = Array.isArray(list) ? list : [];
  const perPage = Math.min(Math.max(Number(size) || DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);
  const totalPages = Math.ceil(rows.length / perPage);
  const index = Math.min(Math.max(Number(page) || 0, 0), Math.max(totalPages - 1, 0));
  return {
    content: rows.slice(index * perPage, (index + 1) * perPage),
    page: index,
    size: perPage,
    totalElements: rows.length,
    totalPages,
  };
}

/** Query parameters without the empty ones: a blank enum reaches Spring as a 400. */
export function compactParams(params) {
  return Object.fromEntries(
    Object.entries(params || {}).filter(([, value]) => value !== undefined && value !== null && value !== ""),
  );
}

/**
 * A list that pages on the server when it can and here when it cannot.
 *
 * @param fetchPage  (params) => the `…/page` call
 * @param fetchAll   (params) => the old whole-list call
 * @param toList     the rows out of the old call's answer
 * @param narrow     (rows, params) => the rows the filters keep, for the old list
 * @param extras     (answer, rows) => more fields for the page (tab counts, for one)
 * @param keyOf      (params) => what the old call depends on; it is asked again when this changes
 * @param paginate   (rows, params) => one page of the kept rows, where a page is not simply rows
 */
export function createPagedSource({ fetchPage, fetchAll, toList, narrow, extras, keyOf, paginate }) {
  let legacy = false;
  let held = null;

  async function fromWholeList(params) {
    const key = keyOf ? keyOf(params) : "";
    if (!held || held.key !== key) {
      const answer = await fetchAll(params);
      held = { key, answer, rows: toList ? toList(answer) : answer };
    }
    const rows = Array.isArray(held.rows) ? held.rows : [];
    const kept = narrow ? narrow(rows, params) : rows;
    return {
      ...(paginate ? paginate(kept, params) : pageOfList(kept, params.page, params.size)),
      ...(extras ? extras(held.answer, rows) : {}),
      legacy: true,
    };
  }

  return {
    /** True once the server has shown it has no paged endpoint. */
    get legacy() {
      return legacy;
    },

    /** Something changed on the server: the held whole list is stale. */
    invalidate() {
      held = null;
    },

    async load(params = {}) {
      if (!legacy) {
        try {
          const page = unwrapPage(await fetchPage(params));
          if (page) return { ...page, legacy: false };
          legacy = true;
        } catch (error) {
          if (!shouldFallBack(error)) throw error;
          // A missing endpoint stays missing; a failure is tried again next time.
          legacy = isMissingEndpoint(error);
          held = legacy ? held : null;
        }
      }
      return fromWholeList(params);
    },
  };
}
