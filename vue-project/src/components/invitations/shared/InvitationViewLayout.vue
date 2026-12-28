<template>
  <!-- The same two boxes InvitationEditLayout draws around an invitation that is only looked at. -->
  <div class="inv-layout" :class="{ 'inv-layout--demo': demo }">
    <DemoBar v-if="demo" />
    <div class="inv-layout__preview">
      <div class="preview-frame" :class="{ 'preview-frame--covered': demo && covered }"><slot /></div>
    </div>
  </div>
</template>

<script setup>
import DemoBar from '@/components/invitations/shared/DemoBar.vue';

/**
 * In place of InvitationEditor on a page that is not the editor (a guest's
 * invitation, a design's demo): the editor's panels, dialogs and forms are not
 * downloaded there. Which of the two a page is never changes while it is open
 * (utils/invitationPageKey.js).
 */
defineProps({
  inv: { type: Object, default: null },
  editor: { type: Object, default: null },
  /** A design's demo page: the bar on top, the invitation in the rest of the screen. */
  demo: { type: Boolean, default: false },
  /** The opening still covers the invitation: nothing under it scrolls. */
  covered: { type: Boolean, default: false },
});
</script>

<style scoped>
.inv-layout--demo {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  grid-template-columns: minmax(0, 1fr);
  height: 100vh;
  height: 100dvh;
}
/* What is `fixed` in an invitation (the opening, the language switch, the
   song's button) is fixed to this box, so under the bar. */
.inv-layout--demo .inv-layout__preview {
  position: relative;
  min-height: 0;
  overflow: hidden;
  transform: translateZ(0);
}
.inv-layout--demo .preview-frame {
  height: 100%;
  overflow-x: hidden;
  overflow-y: auto;
}
.inv-layout--demo .preview-frame--covered { overflow-y: hidden; }
.inv-layout--demo :deep(.unified-invitation),
.inv-layout--demo :deep(.loading-overlay) { min-height: 100%; }
</style>
