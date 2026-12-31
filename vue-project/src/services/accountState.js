/**
 * What the page remembers in memory about the signed-in person: their
 * permissions, their agency's settings, their vendor profile.
 *
 * <p>Signing out does not reload the page, so without this the next person to
 * sign in was drawn with the previous one's (AG-125). Whoever keeps such state
 * registers how to drop it. Free of imports: session.js uses it.
 */
const resets = new Set()

export function onAccountChange(reset) {
  resets.add(reset)
}

export function resetAccountState() {
  for (const reset of resets) {
    try { reset() } catch { /* one of them failing must not keep the rest */ }
  }
}
