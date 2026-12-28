/**
 * The invitation's editor, downloaded only for the editor's addresses.
 *
 * The router waits for it before it opens one, so the page draws at once, with
 * the editor around the invitation: what the page does when it is mounted
 * (sections appearing on scroll, a field to focus) finds everything in place.
 */
let editor = null;

export async function loadInvitationEditor() {
  editor ??= (await import('@/components/invitations/editor/InvitationEditor.vue')).default;
  return editor;
}

/** The editor once downloaded, or null. */
export const loadedInvitationEditor = () => editor;
