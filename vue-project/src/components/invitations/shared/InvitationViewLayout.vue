<template>
  <!-- The same two boxes InvitationEditLayout draws around an invitation that is only looked at. -->
  <div class="inv-layout">
    <div class="inv-layout__preview">
      <div class="preview-frame"><slot /></div>
    </div>
  </div>
</template>

<script setup>
/**
 * In place of InvitationEditor on a page that is not the editor (a guest's
 * invitation, a design's demo): the editor's panels, dialogs and forms are not
 * downloaded there. Which of the two a page is never changes while it is open
 * (utils/invitationPageKey.js).
 */
defineProps({ inv: { type: Object, default: null }, editor: { type: Object, default: null } });
</script>
