/**
 * Calls `fn` inside every tap in a drawn frame of this origin. Inside, not
 * after a message from it: phones start a sound only while a tap is handled.
 */
export function onFrameTap(frame, fn) {
  // "click" is a finger's tap, the mouse and the keyboard on a button.
  frame?.contentDocument?.addEventListener('click', fn, { capture: true });
}

/**
 * Passes key presses made inside a drawn frame on to the page around it: with
 * the focus in there, the page's own keys (Escape closes a dialog, Ctrl+Z in
 * the editor) would do nothing. `only`: just these keys, for a page with fields.
 */
export function passKeysOn(frame, only = null) {
  frame?.contentDocument?.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || (only && !only.includes(e.key))) return;
    const { key, code, ctrlKey, metaKey, shiftKey, altKey } = e;
    const same = new KeyboardEvent('keydown', { key, code, ctrlKey, metaKey, shiftKey, altKey, bubbles: true, cancelable: true });
    if (!frame.dispatchEvent(same)) e.preventDefault();
  });
}
