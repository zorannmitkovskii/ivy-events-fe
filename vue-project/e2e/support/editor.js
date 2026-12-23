/**
 * The invitation editor's one list of sections (TD-06 §3): the editor opens
 * on the list; a section opens in its place, with "Back".
 */

/** Opens a section from wherever the list is (the sidebar, or the phone sheet). */
export async function openSection(root, key) {
  const back = root.getByTestId('section-back')
  if (await back.count()) await back.first().click()
  await root.locator(`[data-section-trigger="${key}"]`).click()
}

/** Opens Info on the desktop sidebar (the names, date and place). */
export function openInfo(page) {
  return openSection(page.locator('aside.edit-sidebar'), 'info')
}
