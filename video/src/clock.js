/**
 * Runs in every frame before its own scripts: timers, requestAnimationFrame,
 * performance.now, Date and the CSS and Web animations stand still, and move
 * only when `__clock.step(ms)` says so. A picture may then take as long as it
 * takes, and the video is smooth all the same.
 *
 * Passed to the page as text: nothing from outside the function is seen here.
 */
export function installClock() {
  if (window.__clock) return;
  let now = 0;
  const started = Date.now();
  const RealDate = Date;

  const timers = new Map();
  let lastTimer = 0;
  const addTimer = (fn, ms, args, again) => {
    timers.set(++lastTimer, { fn, at: now + ms, args, every: again ? ms : 0 });
    return lastTimer;
  };
  window.setTimeout = (fn, ms = 0, ...args) => addTimer(fn, Math.max(0, +ms || 0), args, false);
  window.setInterval = (fn, ms = 0, ...args) => addTimer(fn, Math.max(4, +ms || 0), args, true);
  window.clearTimeout = window.clearInterval = (id) => { timers.delete(id); };

  let frames = [];
  let lastFrame = 0;
  window.requestAnimationFrame = (fn) => { frames.push({ id: ++lastFrame, fn }); return lastFrame; };
  window.cancelAnimationFrame = (id) => { frames = frames.filter((frame) => frame.id !== id); };

  performance.now = () => now;
  window.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [started + now])); }
    static now() { return started + now; }
  };

  const run = (fn, args) => {
    try {
      if (typeof fn === 'function') fn(...args);
    } catch (e) {
      console.error(e);
    }
  };

  // An animation goes on by our clock from the moment it is first seen.
  const seen = new WeakMap();
  const heldByCss = (animation) => {
    if (!(animation instanceof CSSAnimation) || !animation.effect?.target) return false;
    const style = getComputedStyle(animation.effect.target, animation.effect.pseudoElement || null);
    const states = style.animationPlayState.split(',');
    const at = style.animationName.split(',').findIndex((name) => name.trim() === animation.animationName);
    return states[Math.max(0, at) % states.length].trim() === 'paused';
  };
  function moveAnimations(ms) {
    for (const animation of document.getAnimations()) {
      try {
        let mine = seen.get(animation);
        if (!mine) {
          // What ran by the real clock meanwhile does not count.
          mine = { at: animation.playState === 'paused' ? animation.currentTime || 0 : 0, over: false };
          seen.set(animation, mine);
          animation.pause();
        } else if (!mine.over && !heldByCss(animation)) {
          mine.at += ms * (animation.playbackRate || 1);
        }
        if (mine.over) continue;
        const end = animation.effect?.getComputedTiming().endTime;
        if (Number.isFinite(end) && mine.at >= end) {
          mine.over = true;
          animation.finish(); // so that whoever waits for its end hears of it
        } else {
          animation.currentTime = mine.at;
        }
      } catch {
        // One that cannot be moved stays where it is.
      }
    }
  }

  window.__clock = {
    step(ms) {
      const target = now + ms;
      for (let guard = 0; guard < 5000; guard++) {
        let id = null;
        let due = null;
        for (const [key, timer] of timers) {
          if (timer.at <= target && (!due || timer.at < due.at)) { id = key; due = timer; }
        }
        if (!due) break;
        now = Math.max(now, due.at);
        if (due.every) due.at += due.every;
        else timers.delete(id);
        run(due.fn, due.args);
      }
      now = target;
      const asked = frames;
      frames = [];
      for (const frame of asked) run(frame.fn, [now]);
      moveAnimations(ms);
    },
  };
}

/** Moves the clock of the page and of every frame in it. Runs in the page. */
export function stepAll(ms) {
  const step = (view) => {
    view.__clock?.step(ms);
    for (let i = 0; i < view.frames.length; i++) {
      try { step(view.frames[i]); } catch { /* a frame being replaced */ }
    }
  };
  step(window);
}
