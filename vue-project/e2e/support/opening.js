/** The opening over an invitation (TD-07 §7): the envelope, doors, curtain and waves are a page of their own in a frame. */

export function openingIn(root) {
  return root.locator('[data-testid="entry-intro"] iframe').contentFrame()
}

/** A tap anywhere on it opens the invitation. Waits for it to be drawn: before that there is nothing to tap. */
export async function tapOpening(root) {
  await openingIn(root).locator('#skip').waitFor()
  await openingIn(root).locator('body').click({ force: true })
}
