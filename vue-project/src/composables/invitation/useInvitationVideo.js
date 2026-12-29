import { onBeforeUnmount, ref } from 'vue';

/**
 * What the video shows when, in ms from its start (TD-20 §3.1): the opening is
 * tapped, the invitation's first screen, a slow look down at the programme,
 * and the closing card.
 */
export const VIDEO_PLAN = Object.freeze({
  tap: 500,
  scroll: 6800,
  scrollFor: 3000,
  end: 11000,
  length: 14000,
});
/** After a long opening the first screen gets this long all the same, and the look down is quicker. */
const FIRST_SCREEN_MS = 3000;
const STANDS_MS = 200;

// Slow at both ends.
const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2);

/**
 * Plays the invitation for the camera.
 *
 * The renderer goes frame by frame, so everything here runs on the page's own
 * clock (requestAnimationFrame), which the renderer moves. It sets
 * `window.__ivyRecorder` before the page loads and calls `__ivyVideo.start()`
 * itself; in an ordinary browser the video starts on its own.
 *
 * @param {object} p
 * @param {Function} p.stage    AnimatedInvitation's { begin, page, opened }
 * @param {Function} p.staysUp  the date waits to be scratched off: no look further down
 */
export function useInvitationVideo({ stage, staysUp }) {
  const ended = ref(false);
  const address = window.__ivyRecorder?.address || '';
  const state = { ready: false, length: VIDEO_PLAN.length, start };
  let began = null;
  let frame = 0;
  let tapped = false;
  let look = null;

  window.__ivyVideo = state;

  /** The opening and the invitation under it are drawn. */
  function onReady() {
    if (state.ready) return;
    state.ready = true;
    if (!window.__ivyRecorder) setTimeout(start, 800);
  }

  function start() {
    if (began !== null) return;
    began = performance.now();
    frame = requestAnimationFrame(play);
  }

  function play() {
    const at = performance.now() - began;
    if (!tapped && at >= VIDEO_PLAN.tap) {
      tapped = true;
      stage()?.begin();
    }
    if (!look && !staysUp()) look = lookDown(at);
    if (look) scrollTo(look, at);
    if (at >= VIDEO_PLAN.end) {
      ended.value = true;
      return;
    }
    frame = requestAnimationFrame(play);
  }

  /** From where to where, once it is time; null = not yet, or there is nothing further down. */
  function lookDown(at) {
    const opened = stage()?.opened();
    if (at < VIDEO_PLAN.scroll || !opened || performance.now() - opened < FIRST_SCREEN_MS) return null;
    const page = stage().page()?.contentWindow;
    const doc = page?.document;
    const part = ['program', 'greet'].map((sec) => doc?.querySelector(`[data-sec="${sec}"]`))
      .find((el) => el?.getClientRects().length);
    if (!part) return null;
    const box = part.getBoundingClientRect();
    // A part lower than the screen stands in its middle, a taller one starts at the top.
    const room = Math.max(0, (page.innerHeight - box.height) / 2);
    const last = doc.scrollingElement.scrollHeight - page.innerHeight;
    return { page, from: page.scrollY, to: Math.min(last, Math.max(0, page.scrollY + box.top - room)), at,
      lasts: Math.min(VIDEO_PLAN.scrollFor, Math.max(1, VIDEO_PLAN.end - STANDS_MS - at)) };
  }

  function scrollTo({ page, from, to, at: since, lasts }, at) {
    const part = Math.min(1, (at - since) / lasts);
    page.scrollTo({ top: from + (to - from) * ease(part), behavior: 'instant' });
  }

  onBeforeUnmount(() => {
    cancelAnimationFrame(frame);
    if (window.__ivyVideo === state) delete window.__ivyVideo;
  });

  return { ended, address, onReady };
}
