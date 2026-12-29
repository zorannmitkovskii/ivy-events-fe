import { setTimeout as sleep } from 'node:timers/promises';

const TIMEOUT_MS = 60_000;

/** The backend refused the call; trying again would change nothing. */
export class Refused extends Error {}

/** The backend's queue of videos (/internal/video), over the inner network. */
export function videoApi({ api, key }, { fetch = globalThis.fetch, retryMs = 5000 } = {}) {
  async function post(path, { type = 'application/json', body } = {}) {
    const response = await fetch(`${api}/internal/video${path}`, {
      method: 'POST',
      headers: { 'X-Ivy-Video-Key': key, ...(body ? { 'Content-Type': type } : {}) },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 401) throw new Refused('401: IVY_VIDEO_INTERNAL_KEY here and in the backend are not the same');
    if (response.status === 404) throw new Refused('404: videos are off in the backend (no IVY_VIDEO_INTERNAL_KEY), or the video is gone');
    if (response.status >= 400 && response.status < 500) throw new Refused(`${path} was refused with ${response.status}`);
    if (!response.ok) throw new Error(`${path} answered ${response.status}`);
    return response;
  }

  /** The backend may be restarting just then; a finished video is worth a few tries. */
  async function insist(call) {
    for (let left = 4; ; left--) {
      try {
        return await call();
      } catch (e) {
        if (e instanceof Refused || left === 0) throw e;
        await sleep(retryMs);
      }
    }
  }

  return {
    /** @returns the next video to make, or null */
    async next() {
      const response = await post('/next');
      return response.status === 204 ? null : response.json();
    },
    done: ({ id, attempt }, mp4) =>
      insist(() => post(`/${id}/done?attempt=${attempt}`, { type: 'video/mp4', body: mp4 })),
    failed: ({ id, attempt }, reason) =>
      insist(() => post(`/${id}/failed?attempt=${attempt}`, { body: JSON.stringify({ reason: String(reason).slice(0, 2000) }) })),
  };
}

/** Whether the site has time for us: a slow answer means guests are waiting too. */
export async function siteIsQuick(site, { fetch = globalThis.fetch, limitMs = 1000 } = {}) {
  try {
    const response = await fetch(`${site}/mk`, { signal: AbortSignal.timeout(limitMs) });
    await response.arrayBuffer();
    return response.ok;
  } catch {
    return false;
  }
}
