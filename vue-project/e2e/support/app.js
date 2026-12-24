/**
 * Reaching the running Vue application from a spec.
 *
 * <p>The app does not mount the moment the page loads: `main.js` first downloads
 * the language on screen (IVA-16.1), so right after `page.goto` the `#app`
 * element is still empty and has no `__vue_app__`. Anything that needs the
 * app's own router waits for the mount here, in one place.
 */

/** Resolves once the application is mounted on `#app`. */
export function appMounted(page) {
  return page.waitForFunction(() => Boolean(document.querySelector('#app')?.__vue_app__))
}

/**
 * An in-app navigation, as a link in the app would make it. The push is not
 * awaited (a guard may hold it open with a dialog) and a refused navigation is
 * not an error for the spec.
 */
export async function pushInApp(page, path) {
  await appMounted(page)
  await page.evaluate(async (to) => {
    const router = document.querySelector('#app').__vue_app__.config.globalProperties.$router
    // The first navigation finishes with a replace; push after it.
    await router.isReady()
    router.push(to).catch(() => {})
  }, path)
}
