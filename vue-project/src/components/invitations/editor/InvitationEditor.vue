<template>
  <InvitationEditLayout
    ref="layoutRef"
    :class="{ 'inv-no-rights': noEditRights }"
    :edit-mode="isEditMode && !noEditRights"
    :sections="editorSections"
    :active-section="activeRootSection"
    :dirty="dirty"
    :preview-mode="previewMode"
    :section-visibility="sectionVisibility"
    :save-status="saveStatus"
    :save-status-detail="saveStatusDetail"
    :last-synced-at="lastSyncedAt"
    :info-focus="infoFocus"
    :done-label="t(isNewUnsaved ? 'editSection.saveToAccount' : 'editSection.saveAndExit')"
    :guest-device="isGuestPreview ? previewDevice : null"
    :history="isEditMode ? historyState : null"
    @undo="undoEdit"
    @redo="redoEdit"
    @preview-guest="openGuestPreview"
    @retry-save="retrySave"
    @back="onSectionBack"
    @toggle-visibility="(k) => { toggleVisibility(k); markDirty(); }"
    @save="onDone"
    @set-preview="previewMode = $event"
    @select-section="openSection"
  >
  <!-- INV-602: the final preview as a guest — its bar, above the invitation -->
  <template v-if="isGuestPreview" #toolbar>
    <GuestPreviewBar
      :notes="previewNotes"
      :device="previewDevice"
      :private-link="isPrivate"
      :timezone="config.eventTimezone"
      :checks="previewChecks"
      :next="previewNext"
      :can-save="previewCanSave"
      :busy="saveStatus === 'saving'"
      :focus-next="checksReturn"
      @check-action="onPreviewCheck"
      @next="onPreviewNext"
      @focused="checksReturn = false"
      @back="backToEditor"
      @set-device="previewDevice = $event"
      @set-private="setPreviewPrivate"
      @note-action="editFromPreview"
    >
      <template v-if="showStepper" #steps>
        <CreationStepper compact :steps="creationSteps" @go="goToStep" />
      </template>
    </GuestPreviewBar>
  </template>
  <!-- TD-06 §10: no right to edit — the invitation as a preview, said why -->
  <p v-if="noEditRights" class="no-rights-note" role="status" data-testid="editor-no-rights">
    {{ t('editSection.noEditRights') }}
  </p>
  <!-- INV-104: what happened to the draft -->
  <DraftNotice
    :failed="resumeMode === 'failed'"
    :saved="isEditMode && savedNotice"
    :next-to="{ name: 'dashboard.invitation-saved', params: { lang: route.params.lang || 'mk' } }"
    :photos="isEditMode ? photosToReAdd : 0"
    :busy="saveStatus === 'saving'"
    :editor="isEditMode"
    @retry="saveDraftAsNewEvent"
    @dismiss-photos="dismissPhotosNotice"
    @dismiss-saved="dismissSavedNotice"
  />
  <InvitationAuthDialog
    :open="authGateOpen || resumeMode === 'choose'"
    :mode="authGateOpen ? 'gate' : 'choose'"
    :photo-count="authGateOpen ? unsavedPhotoCount : photosToReAdd"
    :busy="saveStatus === 'saving'"
    :conflict="resumeConflict"
    @signup="continueToAuth('signup')"
    @login="continueToAuth('login')"
    @cancel="authGateOpen ? closeAuthGate() : keepDraftForLater()"
    @save-new="saveDraftAsNewEvent"
    @discard="discardDraft"
  />
  <!-- INV-502: the one "unsaved changes" question when the editor is left -->
  <UnsavedChangesDialog
    :open="leavePrompt.open"
    :kind="leavePrompt.kind"
    :busy="leavePrompt.busy"
    :failed="leavePrompt.failed"
    :photo-count="unsavedPhotoCount"
    @save="saveAndLeave"
    @discard="discardAndLeave"
    @stay="stayInEditor"
    @leave="leaveKeepingDraft"
    @signup="authInsteadOfLeaving('signup')"
    @login="authInsteadOfLeaving('login')"
  />

  <!-- The invitation itself (UnifiedWeddingInvitation) -->
  <slot />

    <!-- Steps of a new invitation (INV-102) -->
    <template v-if="isEditMode && showStepper" #stepper>
      <CreationStepper :steps="creationSteps" @go="goToStep" />
      <!-- The occasion came with the design, so it was never asked (IVY-R30-04). -->
      <button v-if="isNewUnsaved" type="button" class="change-occasion" data-testid="change-occasion" @click="changeOccasion">
        {{ t('editSection.changeOccasion') }}
      </button>
    </template>

    <!-- Info: names, date, time, place, and the invitation's language -->
    <template v-if="isEditMode" #section-info>
      <!-- INV-403: the event could not be read — its names, date and place are
           not offered for editing (the design's demo would be saved over them). -->
      <SectionStateNotice
        v-if="eventLoad === 'failed'"
        kind="event"
        state="failed"
        :busy="saveStatus === 'saving'"
        @retry="retrySave"
      />
      <!-- A design taken straight from its example: what was chosen, and what comes first. -->
      <div v-if="showStepper && eventLoad !== 'failed'" class="chosen-design" data-testid="editor-chosen-design">
        <p>{{ t('editSection.chosenDesign', { design: currentDesignName }) }}</p>
        <p class="invitation-lang__hint">{{ t('editSection.enterYourBasics') }}</p>
      </div>
      <EditInfoPanel
        v-if="eventLoad !== 'failed'"
        :bride-name="config.brideName"
        :groom-name="config.groomName"
        :wedding-date="config.weddingDateTime ? config.weddingDateTime.slice(0, 10) : ''"
        :wedding-time="weddingTimeValue"
        :timezone="config.eventTimezone"
        :title-mode="titleMode"
        :asks-age="asksAge"
        :celebrated-age="config.celebratedAge"
        :location="backendData?.event?.location || (config.venue ? { name: config.venue, address: config.location, lat: config.locationLat ?? null, lng: config.locationLng ?? null } : null)"
        :invalid-fields="showStepper ? infoInvalidFields : []"
        @change="onInfoChange"
      />
      <label v-if="takesScratch(designId) && config.weddingDateTime" class="scratch-date">
        <input type="checkbox" data-testid="scratch-date" :checked="scratchDate" @change="onScratchDateChange($event.target.checked)" />
        <span>
          <strong>{{ t('editSection.scratchDate.label') }}</strong>
          <span class="invitation-lang__hint">{{ t('editSection.scratchDate.hint') }}</span>
        </span>
      </label>
      <!-- TD-06 §7: what guests first see; they can still switch it themselves -->
      <div class="invitation-lang" data-info-field="lang">
        <label class="invitation-lang__label" :for="langFieldId">{{ t('editSection.invitationLang.label') }}</label>
        <select
          :id="langFieldId"
          class="invitation-lang__select"
          data-testid="invitation-lang"
          :value="invitationLang"
          :aria-describedby="langFieldId + '-hint'"
          @change="setInvitationLang($event.target.value)"
        >
          <option v-for="code in INVITATION_LANGS" :key="code" :value="code">{{ t('editSection.invitationLang.' + code) }}</option>
        </select>
        <p :id="langFieldId + '-hint'" class="invitation-lang__hint">{{ t('editSection.invitationLang.hint') }}</p>
      </div>
    </template>

    <!-- A corporate event's company, kind, tagline and speakers -->
    <template v-if="isEditMode" #section-company>
      <SectionStateNotice v-if="eventLoad === 'failed'" kind="event" state="failed" :busy="saveStatus === 'saving'" @retry="retrySave" />
      <EditCompanyPanel v-else :model-value="config.companyInfo" @change="onCompanyChange" />
    </template>

    <!-- A prom's school, class and generation -->
    <template v-if="isEditMode" #section-school>
      <SectionStateNotice v-if="eventLoad === 'failed'" kind="event" state="failed" :busy="saveStatus === 'saving'" @retry="retrySave" />
      <EditSchoolPanel v-else :model-value="config.schoolInfo" @change="onSchoolChange" />
    </template>

    <!-- Opening animation -->
    <template v-if="isEditMode" #section-entry>
      <IntroPicker :intros="entryOptions" :current="currentEntry" @select="pickEntry" />
    </template>

    <!-- Hero -->
    <template v-if="isEditMode" #section-hero>
      <div class="story-images-panel" data-testid="photo-panel-hero">
        <SectionStateNotice v-if="eventLoad === 'failed'" kind="event" state="failed" :busy="saveStatus === 'saving'" @retry="retrySave" />
        <template v-else>
          <PhotoSlot
            wide
            :photo="photoSlot('hero', 0)"
            :label="t('editSection.photos.hero')"
            :placeholder="t('editSection.photos.choose')"
            :removable-saved="false"
            @pick="pickPhoto('hero', 0, $event)"
            @remove="removePhoto('hero', 0)"
            @retry="retrySave"
            @broken="brokenPhoto('hero', 0)"
          />
          <p class="photo-limits">{{ t('editSection.photos.limits') }}</p>
        </template>
      </div>
    </template>

    <!-- Details -->
    <template v-if="isEditMode" #section-details>
      <EditDetailsModal
        v-if="activeModal === 'details'"
        :open="true"
        :items="eventDetails.items.value"
        :max-items="2"
        no-add
        :hidden="!isSectionVisible('details')"
        :load-state="sectionLoad.eventDetails"
        :busy="saveStatus === 'saving'"
        @close="closeSection"
        @add="addListItem('eventDetails')"
        @delete="onDetailsDelete"
        @update="handleEventDetailUpdate"
        @skip="setSectionShown('details', false)"
        @show="setSectionShown('details', true)"
        @retry-load="retrySave"
      />
      <AddEventDetailModal
        :key="editingItem?.id"
        v-else-if="activeModal === 'eventDetail' && editingItem"
        :open="true"
        sub-modal
        autosave
        :is-new="newItem?.id === editingItem.id"
        :item="editingItem"
        :items="eventDetails.items.value"
        @close="closeListItem"
        @change="(p) => changeListItem('eventDetails', p)"
        @delete="(id) => deleteListItem('eventDetails', id)"
      />
    </template>

    <!-- Programme -->
    <template v-if="isEditMode" #section-agendaList>
      <!-- TD-06 О5: the programme is on the personal links only -->
      <p class="section-note" data-testid="agenda-private-note">{{ t('editSection.agendaPrivateNote') }}</p>
      <EditAgendaModal
        v-if="activeModal === 'agendaList'"
        :open="true"
        :items="agenda.items.value"
        :hidden="!isSectionVisible('agendaList')"
        :load-state="sectionLoad.agenda"
        :busy="saveStatus === 'saving'"
        @close="closeSection"
        @add="addListItem('agenda')"
        @delete="onAgendaDelete"
        @update="handleAgendaUpdate"
        @skip="setSectionShown('agendaList', false)"
        @show="setSectionShown('agendaList', true)"
        @retry-load="retrySave"
      />
      <AddAgendaItemModal
        :key="editingItem?.id"
        v-else-if="activeModal === 'agendaItem' && editingItem"
        :open="true"
        sub-modal
        autosave
        :is-new="newItem?.id === editingItem.id"
        :item="editingItem"
        :items="agenda.items.value"
        @close="closeListItem"
        @change="(p) => changeListItem('agenda', p)"
        @delete="(id) => deleteListItem('agenda', id)"
      />
    </template>

    <!-- Our Story -->
    <template v-if="isEditMode" #section-ourStoryList>
      <EditOurStoryModal
        v-if="activeModal === 'ourStoryList'"
        :open="true"
        :items="ourStory.items.value"
        :field-config="storyFieldConfig"
        :max-items="storyMaxItems"
        :hidden="!isSectionVisible('ourStoryList')"
        :load-state="sectionLoad.ourStory"
        :busy="saveStatus === 'saving'"
        @close="closeSection"
        @add="addListItem('ourStory')"
        @delete="onOurStoryDelete"
        @update="handleOurStoryUpdate"
        @skip="setSectionShown('ourStoryList', false)"
        @show="setSectionShown('ourStoryList', true)"
        @retry-load="retrySave"
      />
      <AddOurStoryModal
        :key="editingItem?.id"
        v-else-if="activeModal === 'ourStoryItem' && editingItem"
        :open="true"
        sub-modal
        autosave
        :is-new="newItem?.id === editingItem.id"
        :field-config="storyFieldConfig"
        :item="editingItem"
        :items="ourStory.items.value"
        @close="closeListItem"
        @change="(p, file) => changeListItem('ourStory', p, file)"
        @delete="(id) => deleteListItem('ourStory', id)"
      />
    </template>

    <!-- Our Story Images (listed only where the design draws them) -->
    <template v-if="isEditMode" #section-ourStoryImages>
      <div class="story-images-panel" data-testid="photo-panel-story">
        <!-- INV-403: the story photos come with the story; unread, they are not offered. -->
        <SectionStateNotice
          v-if="sectionLoad.ourStory === 'failed' || sectionLoad.ourStory === 'loading'"
          kind="story"
          :state="sectionLoad.ourStory"
          :busy="saveStatus === 'saving'"
          @retry="retrySave"
        />
        <template v-else>
          <p class="photo-limits" data-testid="photo-limits">{{ t('editSection.photos.limits') }}</p>
          <!-- Single image for Parisian: the first story photo -->
          <div v-if="storyFamily === 'parisian'" class="story-image-upload">
            <PhotoSlot
              wide
              :photo="photoSlot('story', 0)"
              :label="t('editSection.photos.storySingle')"
              :placeholder="t('editSection.photos.choose')"
              @pick="pickPhoto('story', 0, $event)"
              @remove="removePhoto('story', 0)"
              @restore="restorePhoto('story', 0)"
              @retry="retrySave"
              @broken="brokenPhoto('story', 0)"
            />
          </div>

          <!-- Multi-image grid — always shows all slots -->
          <template v-else>
            <div class="story-images-header-row">
              <span class="story-image-label">{{ t('editOurStory.photos') }}</span>
            </div>
            <div class="story-images-grid-edit">
              <PhotoSlot
                v-for="idx in storyImageMax"
                :key="'slot-' + idx"
                :photo="photoSlot('story', idx - 1)"
                :label="t('editSection.photos.storySlot', { n: idx })"
                :placeholder="String(idx)"
                @pick="pickPhoto('story', idx - 1, $event)"
                @remove="removePhoto('story', idx - 1)"
                @restore="restorePhoto('story', idx - 1)"
                @retry="retrySave"
                @broken="brokenPhoto('story', idx - 1)"
              />
            </div>
          </template>
        </template>
      </div>
    </template>

    <!-- Collage (shown when gallery entry selected) -->
    <template v-if="isEditMode" #section-collage>
      <div class="story-images-panel" data-testid="photo-panel-collage">
        <SectionStateNotice v-if="eventLoad === 'failed'" kind="event" state="failed" :busy="saveStatus === 'saving'" @retry="retrySave" />
        <template v-else>
          <div class="story-images-header-row">
            <span class="story-image-label">{{ isAnimated ? t('animated.gallery') : t('editSection.collage') }} ({{ collageOwnCount }}/{{ COLLAGE_MAX }})</span>
          </div>
          <p class="photo-limits">{{ t('editSection.photos.limits') }}</p>
          <div class="story-images-grid-edit">
            <PhotoSlot
              v-for="idx in COLLAGE_MAX"
              :key="'collage-' + idx"
              :photo="photoSlot('collage', idx - 1)"
              :label="t('editSection.photos.collageSlot', { n: idx })"
              :placeholder="String(idx)"
              @pick="pickPhoto('collage', idx - 1, $event)"
              @remove="removePhoto('collage', idx - 1)"
              @restore="restorePhoto('collage', idx - 1)"
              @retry="retrySave"
              @broken="brokenPhoto('collage', idx - 1)"
            />
          </div>
        </template>
      </div>
    </template>

    <!-- RSVP -->
    <template v-if="isEditMode" #section-rsvp>
      <EditRsvpModal
        :open="true"
        :live-edit="true"
        :rsvp-deadline="rsvpConfig.deadline"
        :event-date-time="config.weddingDateTime"
        :event-timezone="config.eventTimezone"
        :guest-message="config.rsvpMessage"
        :max-guests="rsvpConfig.maxGuests"
        :show-dietary="rsvpConfig.showDietary"
        :allow-plus-one="rsvpConfig.allowPlusOne"
        :show-child="rsvpConfig.showChild"
        :contact-method="rsvpConfig.contactMethod"
        :custom-questions="rsvpConfig.customQuestions"
        :require-last-name="rsvpConfig.requireLastName"
        :hidden="!isSectionVisible('rsvp')"
        @show="setSectionShown('rsvp', true)"
        @close="toggleSection('rsvp')"
        @change="onRsvpChange"
      />
    </template>

    <!-- "Изглед": the design, colours, fonts, the opening animation, and the
         builder's layout of each section (TD-06 §3, О1) -->
    <template v-if="isEditMode" #section-look>
      <div class="look-panel" data-testid="look-panel">
        <!-- INV-203: another design, the same content -->
        <DesignSwitcher
          :current-id="designId"
          :current-name="currentDesignName"
          :designs="switchDesigns"
          :loading="designsLoading"
          :error="designsError"
          :busy="designSwitching"
          :hidden="hiddenContent"
          :confirm-leaving="isBuilder"
          :existing-event="!isNewUnsaved"
          :announcement="designAnnouncement"
          :premium-note="notPublishedYet"
          :needs-package="designNeedsPackage"
          @packages="goToPackages"
          @keep="designNeedsPackage = null"
          @open="onDesignSwitchOpen"
          @retry="loadDesigns"
          @switch="switchDesign"
        />

        <h3 class="look-panel__heading">{{ t('editSection.controls.colors') }}</h3>
        <PackageLock v-if="extrasLocked" data-testid="colors-locked" />
        <VariantPicker v-else-if="isAnimated" :variants="animatedVariants" :current="animatedVariant" @select="applyVariant" />
        <div v-else class="theme-palette-picker">
          <!-- Preset palettes -->
          <p :id="paletteHeadingId" class="palette-picker-label">{{ t('editSection.chooseTheme') }}</p>
          <!-- INV-503: the chosen theme is pressed and ticked, not only outlined -->
          <div class="palette-grid" role="group" :aria-labelledby="paletteHeadingId">
            <button
              v-for="p in THEME_PALETTES"
              :key="p.name"
              type="button"
              :aria-pressed="activePaletteName === p.name ? 'true' : 'false'"
              :data-palette="p.name"
              class="palette-card"
              :class="{
                'palette-card--active': activePaletteName === p.name,
                'palette-card--dark': p.dark,
                'palette-card--original': p.original,
              }"
              :style="{ background: p.rootBg }"
              @click="applyThemePalette(p)"
            >
              <span class="palette-accent" :style="{ background: p.accent }" aria-hidden="true"></span>
              <span class="palette-info">
                <span class="palette-name" :style="{ color: p.text }">{{ p.original ? (preset.name + ' (Default)') : p.name }}</span>
                <span class="palette-tag" :style="{ color: p.secondary }">{{ p.original ? 'Original' : (p.dark ? 'Dark Luxe' : 'Pastel') }}</span>
              </span>
              <span v-if="activePaletteName === p.name" class="palette-selected" data-testid="palette-selected">✓ {{ t('editSection.a11y.selected') }}</span>
            </button>
          </div>

          <!-- Individual color overrides -->
          <div class="color-overrides">
            <p class="palette-picker-label" style="margin-top:20px">{{ t('editSection.customColors') || 'Custom Colors' }}</p>
            <div class="color-field" v-for="f in individualColorFields" :key="f.key" :data-color-field="f.key">
              <label class="color-field-label" :for="colorInputId(f.key)">{{ f.label }}</label>
              <div class="color-field-input">
                <input :id="colorInputId(f.key)" type="color" :value="f.value" @input="onIndividualColorChange(f.key, $event.target.value)" class="color-input" />
                <input
                  type="text"
                  :value="hexDrafts[f.key] ?? f.value"
                  class="hex-input"
                  maxlength="7"
                  spellcheck="false"
                  :aria-label="t('editSection.a11y.hexLabel', { color: f.label })"
                  :aria-invalid="hexErrors[f.key] ? 'true' : undefined"
                  :aria-describedby="hexErrors[f.key] ? colorInputId(f.key) + '-error' : undefined"
                  @input="hexDrafts[f.key] = $event.target.value"
                  @change="onHexChange(f.key, $event.target.value)"
                />
              </div>
              <p v-if="hexErrors[f.key]" :id="colorInputId(f.key) + '-error'" class="hex-error" data-testid="hex-error">
                {{ t('editSection.a11y.hexInvalid') }}
              </p>
            </div>

            <!-- INV-503: readability of the chosen colours (WCAG 4.5:1), in words -->
            <div class="color-contrast" data-testid="color-contrast">
              <p class="palette-picker-label">{{ t('editSection.readability') }}</p>
              <ul class="color-contrast__list">
                <li v-for="c in colorContrastChecks" :key="c.key" class="color-contrast__row" :data-contrast="c.key" :data-passes="c.passes ? 'true' : 'false'">
                  <span class="color-contrast__label">{{ c.label }}</span>
                  <span class="color-contrast__ratio">{{ c.ratio === null ? '—' : c.ratio + ':1' }}</span>
                  <StatusPill :tone="c.passes ? 'ok' : 'warn'" :label="(c.passes ? '✓ ' : '! ') + (c.passes ? t('editSection.readabilityPass') : t('editSection.readabilityFail'))" />
                </li>
              </ul>
              <p v-if="colorContrastChecks.some((c) => !c.passes)" class="color-contrast__hint" role="status" data-testid="contrast-hint">
                {{ t('editSection.readabilityHint') }}
              </p>
            </div>
          </div>
        </div>

        <h3 v-if="!isAnimated" class="look-panel__heading">{{ t('editSection.controls.fonts') }}</h3>
        <PackageLock v-if="!isAnimated && extrasLocked" data-testid="fonts-locked" />
        <EditFontsModal
          v-else-if="!isAnimated"
          :open="true"
          :live-edit="true"
          :current-heading="extractFontName(fonts.heading)"
          :current-body="extractFontName(fonts.body)"
          @close="closeSection"
          @change="onFontsChange"
        />

        <h3 class="look-panel__heading">{{ t('editSection.controls.entry') }}</h3>
        <button type="button" class="look-panel__link" data-testid="look-open-entry" @click="openSection('entry')">
          {{ t('editSection.look.editEntry') }}
        </button>

        <template v-if="takesSign(designId)">
          <h3 class="look-panel__heading">{{ t('sign.title') }}</h3>
          <SignPicker :current="signLook" :initials="initialsOf(config.brideName || '', config.groomName || '')" @select="onSignChange" />
        </template>

        <h3 class="look-panel__heading">{{ t('music.title') }}</h3>
        <PackageLock v-if="extrasLocked" data-testid="music-locked" />
        <MusicPicker v-else :current="musicTrack" @select="onMusicChange" />

        <!-- Only the forms built from components have them (an animated design draws its own). -->
        <template v-if="!isAnimated">
          <h3 class="look-panel__heading">{{ t('editSection.borderRadius') }}</h3>
          <RadiusPicker :current="rsvpConfig.borderRadius" @select="onRsvpChange({ borderRadius: $event })" />
        </template>

        <!-- The builder: how each section is laid out -->
        <template v-if="isBuilder">
          <h3 class="look-panel__heading">{{ t('editSection.look.layouts') }}</h3>
          <div class="family-picker-wrap" data-testid="look-layouts">
            <p class="family-picker-label">{{ t('editSection.controls.hero') }}</p>
            <SectionLayoutPicker :layouts="HERO_FAMILY_OPTIONS" :current="heroFamily" @select="onHeroFamilyChange($event)" />
            <p class="family-picker-label">{{ t('editSection.controls.details') }}</p>
            <SectionLayoutPicker :layouts="DETAILS_FAMILY_OPTIONS" :current="detailsFamily" @select="onDetailsFamilyChange($event)" />
            <p class="family-picker-label">{{ t('editSection.controls.agendaList') }}</p>
            <SectionLayoutPicker :layouts="SCHEDULE_FAMILY_OPTIONS" :current="scheduleFamily" @select="onScheduleFamilyChange($event)" />
            <p class="family-picker-label">{{ t('editSection.controls.ourStoryList') }}</p>
            <SectionLayoutPicker :layouts="STORY_FAMILY_OPTIONS" :current="storyFamily" @select="onStoryFamilyChange($event)" />
          </div>
        </template>
      </div>
    </template>
  </InvitationEditLayout>
</template>

<script setup>
/*
 * The editor around the invitation (TD-06 §9, moved from
 * UnifiedWeddingInvitation): the edit layout, its bars and dialogs, and the
 * content of the sidebar's sections. The page renders the invitation into the
 * default slot. Always rendered — in the guest view and the preview too, as
 * the layout always was — and the editor's parts show only in edit mode.
 *
 * The state is the page's: `inv` (useWeddingInvitation) and `editor`
 * (useInvitationEditor), created in the page's setup.
 */
import { ref, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import InvitationEditLayout from '@/components/invitations/shared/InvitationEditLayout.vue';

// Edit modal imports
import IntroPicker from '@/components/invitations/animated/IntroPicker.vue';
import PackageLock from '@/components/ui/PackageLock.vue';
import { invitationExtrasLocked, loadEventPackages } from '@/store/eventPackages.store';
import MusicPicker from '@/components/invitations/shared/MusicPicker.vue';
import RadiusPicker from '@/components/invitations/shared/RadiusPicker.vue';
import SignPicker from '@/components/invitations/shared/SignPicker.vue';
import { takesScratch, takesSign } from '@/animated';
import { initialsOf } from '@/animated/content.js';
import VariantPicker from '@/components/invitations/animated/VariantPicker.vue';
import EditFontsModal from '@/components/modals/EditFontsModal.vue';
import EditDetailsModal from '@/components/modals/EditDetailsModal.vue';
import AddEventDetailModal from '@/components/modals/AddEventDetailModal.vue';
import EditAgendaModal from '@/components/modals/EditAgendaModal.vue';
import AddAgendaItemModal from '@/components/modals/AddAgendaItemModal.vue';
import EditOurStoryModal from '@/components/modals/EditOurStoryModal.vue';
import AddOurStoryModal from '@/components/modals/AddOurStoryModal.vue';
import EditRsvpModal from '@/components/modals/EditRsvpModal.vue';
import SectionLayoutPicker from '@/components/invitations/shared/SectionLayoutPicker.vue';
import EditInfoPanel from '@/components/invitations/shared/EditInfoPanel.vue';
import EditCompanyPanel from '@/components/invitations/shared/EditCompanyPanel.vue';
import EditSchoolPanel from '@/components/invitations/shared/EditSchoolPanel.vue';
import InvitationAuthDialog from '@/components/invitations/shared/InvitationAuthDialog.vue';
import DraftNotice from '@/components/invitations/shared/DraftNotice.vue';
import GuestPreviewBar from '@/components/invitations/shared/GuestPreviewBar.vue';
import UnsavedChangesDialog from '@/components/invitations/shared/UnsavedChangesDialog.vue';
import CreationStepper from '@/components/onboarding/CreationStepper.vue';
import DesignSwitcher from '@/components/invitations/shared/DesignSwitcher.vue';
import PhotoSlot from '@/components/invitations/shared/PhotoSlot.vue';
import SectionStateNotice from '@/components/invitations/shared/SectionStateNotice.vue';
import StatusPill from '@/components/ui/StatusPill.vue';
import { setStartChoice } from '@/utils/creationDraft';
import { demoBasicsLeft } from '@/utils/demoBasics';
import { useToast } from '@/composables/useToast';

const props = defineProps({
  /** The invitation's state (useWeddingInvitation), the page's. */
  inv: { type: Object, required: true },
  /** The editor's state (useInvitationEditor), the page's. */
  editor: { type: Object, required: true },
});

const route = useRoute();
const router = useRouter();

/** To the occasions, which ask first whether to go on with this invitation or start another: nothing in it changes by itself. */
function changeOccasion() {
  setStartChoice(null);
  router.push({ name: 'EventCategoryPage', params: { lang: route.params.lang || 'mk' } });
}

// INV-103: the page opens a section through the layout ("Edit entry", a
// preview note's "Edit").
const layoutRef = ref(null);
defineExpose({
  requestSection: (...args) => layoutRef.value?.requestSection(...args),
});

// The objects never change for the page's life: read once, as the page did.
const {
  config, fonts, rsvpConfig,
  heroFamily, detailsFamily, scheduleFamily, storyFamily,
  onHeroFamilyChange, onDetailsFamilyChange, onScheduleFamilyChange, onStoryFamilyChange,
  isEditMode, activeModal, activeRootSection, editingItem,
  selectSection,
  dirty, previewMode, markDirty,
  saveStatus, saveStatusDetail, lastSyncedAt, retrySave,
  savedNotice, dismissSavedNotice,
  authGateOpen, closeAuthGate, continueToAuth, unsavedPhotoCount,
  resumeMode, resumeConflict, photosToReAdd, saveDraftAsNewEvent, keepDraftForLater, discardDraft, dismissPhotosNotice,
  openGuestPreview, backToEditor, isNewUnsaved,
  leavePrompt, saveAndLeave, discardAndLeave, stayInEditor, leaveKeepingDraft, authInsteadOfLeaving,
  historyState, undoEdit, redoEdit,
  editorSections, sectionVisibility,
  isSectionVisible, toggleVisibility, toggleSection,
  setSectionShown, sectionLoad,
  isPrivate, backendData,
  agenda, eventDetails, ourStory,
  eventLoad, pickPhoto, removePhoto, restorePhoto, brokenPhoto,
  onInfoChange, onCompanyChange, onSchoolChange,
  onFontsChange, onRsvpChange, musicTrack, onMusicChange, signLook, onSignChange, scratchDate, onScratchDateChange,
  onGlobalSave,
  onDetailsDelete, onAgendaDelete, onOurStoryDelete,
  t, extractFontName,
  handleEventDetailUpdate, handleAgendaUpdate, handleOurStoryUpdate,
  newItem, addListItem, changeListItem, closeListItem, deleteListItem,
  invitationLang, setInvitationLang,
  canEditInvitation,
} = props.inv;

// TD-06 §10: the server refused an edit — this person may only look.
const noEditRights = computed(() => isEditMode.value && canEditInvitation?.value === false);

const {
  preset, designId, isBuilder, isGuestPreview,
  titleMode, asksAge, weddingTimeValue,
  previewDevice, setPreviewPrivate, previewNotes, editFromPreview,
  previewChecks, onPreviewCheck, checksReturn, previewNext, previewCanSave, onPreviewNext,
  showStepper, infoFocus, creationSteps, goToStep, infoInvalidFields,
  switchDesigns, designsLoading, designsError, designSwitching, designAnnouncement,
  loadDesigns, onDesignSwitchOpen, currentDesignName, switchDesign, hiddenContent,
  notPublishedYet, designNeedsPackage, goToPackages,
  storyImageMax, COLLAGE_MAX, photoSlot, collageOwnCount,
  THEME_PALETTES, activePaletteName, hexDrafts, hexErrors, applyThemePalette,
  individualColorFields, colorInputId, paletteHeadingId, onHexChange, colorContrastChecks, onIndividualColorChange,
  HERO_FAMILY_OPTIONS, DETAILS_FAMILY_OPTIONS, SCHEDULE_FAMILY_OPTIONS, STORY_FAMILY_OPTIONS,
  storyFieldConfig, storyMaxItems,
  isAnimated, animatedVariants, animatedVariant, applyVariant, entryOptions, currentEntry, pickEntry,
} = props.editor;

// The editor has no menu, which is what reads the event's packages elsewhere.
if (isEditMode.value && route.query.eventId) loadEventPackages(String(route.query.eventId));
const extrasLocked = computed(invitationExtrasLocked);

/* ---- Opening and closing sections (TD-06 §3) ---------------------- */
// The open section's entry (the second level): an item of a list.
const ITEM_MODALS = new Set(['agendaItem', 'eventDetail', 'ourStoryItem']);
const itemOpen = () => ITEM_MODALS.has(activeModal.value);

/** A section from the list or the invitation; an open entry is closed first. */
async function openSection(key) {
  if (itemOpen()) await closeListItem();
  selectSection(key);
}

async function closeSection() {
  if (itemOpen()) await closeListItem();
  if (activeRootSection.value) toggleSection(activeRootSection.value);
}

/** "Back": from an entry to its list; from a section to the list of sections. */
function onSectionBack() {
  if (itemOpen()) return closeListItem();
  return closeSection();
}

/** "Done" (TD-06 §4): saving is automatic; this closes the editor. */
// FD-06a §3: example names, date or place left in an invitation not published
// yet — "Done" shows them in Info first, once. The next "Done" goes on: a
// couple may really share a name with the example.
const toast = useToast();
let demoBasicsShown = false;
function showDemoBasics() {
  const status = backendData.value?.event?.status;
  if (demoBasicsShown || (status && status !== 'DRAFT') || (!isNewUnsaved.value && !status)) return false;
  const [field] = demoBasicsLeft(config, designId.value);
  if (!field) return false;
  demoBasicsShown = true;
  infoFocus.value = { field: field === 'brideName' && titleMode.value ? 'title' : field, n: Date.now() };
  toast.info(t('editSection.demoEdit.basicsLeft'));
  return true;
}

async function onDone() {
  if (itemOpen()) await closeListItem();
  if (showDemoBasics()) return;
  await onGlobalSave();
}

/* ---- The invitation's language (TD-06 §7) -------------------------- */
const INVITATION_LANGS = ['mk', 'sq', 'en'];
const langFieldId = 'invitation-lang-field';
</script>

<style scoped>
.no-rights-note { position: sticky; top: 0; z-index: 30; margin: 0; padding: 12px 16px; background: #fff8e6; border-bottom: 1px solid #e0b252; color: #4a3a12; font-size: 14px; font-weight: 600; text-align: center; }
.inv-no-rights :deep(.section-edit-btn) { display: none; }
@keyframes spin { to { transform: rotate(360deg); } }
.section-note { margin: 0 0 10px; padding: 8px 10px; border-radius: 8px; background: var(--sunken); font-size: 12px; line-height: 1.45; color: var(--ink-2); }
.scratch-date { margin-top: 16px; min-height: 44px; display: flex; align-items: flex-start; gap: 10px; font-size: 14px; color: var(--ink); cursor: pointer; }
.scratch-date input { flex: none; width: 20px; height: 20px; margin: 1px 0 0; accent-color: var(--moss, #5e7f58); }
.scratch-date strong { display: block; margin-bottom: 4px; font-weight: 600; }
.chosen-design { margin-bottom: 14px; padding: 10px 12px; border-radius: 10px; background: var(--sunken); }
.chosen-design p { margin: 0; font-size: 14px; font-weight: 600; color: var(--ink); }
.chosen-design .invitation-lang__hint { margin-top: 2px; font-size: 13px; font-weight: 400; }
.invitation-lang { margin-top: 16px; display: grid; gap: 6px; }
.invitation-lang__label { font-size: 12px; font-weight: 700; color: var(--neutral-500, var(--ink-3)); letter-spacing: 0.03em; text-transform: uppercase; }
.invitation-lang__select { width: 100%; padding: 8px 10px; border: 1px solid var(--line-2); border-radius: 8px; background: #fff; font: inherit; font-size: 14px; color: var(--ink); }
.invitation-lang__hint { margin: 0; font-size: 12px; color: var(--ink-3); line-height: 1.4; }
.look-panel { display: grid; gap: 12px; }
.look-panel__heading { margin: 12px 0 0; padding-top: 12px; border-top: 1px solid var(--line); font-family: inherit; font-size: 13px; font-weight: 700; color: var(--ink); }
.look-panel__link { justify-self: start; padding: 8px 12px; border: 1px solid var(--line-2); border-radius: 8px; background: #fff; font: inherit; font-size: 13px; font-weight: 600; color: var(--ink-2); cursor: pointer; }
.invitation-lang__select:focus-visible, .look-panel__link:focus-visible { outline: 3px solid var(--moss, #5e7f58); outline-offset: 2px; }
.family-picker-wrap { padding: 0; }
.family-picker-label { font-size: 13px; font-weight: 600; color: var(--ink-2); margin: 0 0 8px; }

/* Story image upload (Parisian single image) */
.story-image-upload { padding: 0 0 12px; border-bottom: 1px solid var(--line); margin-bottom: 4px; }
.story-image-label { font-size: 12px; font-weight: 700; color: var(--neutral-500, var(--ink-3)); text-transform: uppercase; letter-spacing: 0.03em; margin: 0 0 8px; }
.story-image-preview-wrap { border-radius: 10px; overflow: hidden; border: 1px solid var(--line); }
.story-image-preview { width: 100%; max-height: 160px; object-fit: cover; display: block; }
.story-image-change-btn { display: block; width: 100%; padding: 8px; border: none; background: var(--sunken); font-size: 12px; font-weight: 600; color: var(--brand-main, var(--ink)); cursor: pointer; font-family: inherit; }
.story-image-change-btn:hover { background: var(--sunken); }
.story-image-drop { border: 2px dashed var(--line-2); border-radius: 10px; padding: 24px 16px; display: flex; flex-direction: column; align-items: center; gap: 6px; cursor: pointer; color: var(--ink-4); transition: border-color 0.2s, color 0.2s; font-size: 13px; font-weight: 600; }
.story-image-drop:hover { border-color: var(--brand-gold, var(--brand-gold)); color: var(--brand-gold, var(--brand-gold)); }

/* Story images button (Persian gallery) */
.story-images-btn-wrap { padding: 0 0 8px; border-bottom: 1px solid var(--line); margin-bottom: 4px; }
.story-images-btn { width: 100%; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 16px; border: 1px solid var(--line); border-radius: 10px; background: #fff; font-size: 13px; font-weight: 600; color: var(--ink-2); cursor: pointer; font-family: inherit; transition: all 0.15s; }
.story-images-btn:hover { background: var(--sunken); border-color: var(--line-2); }

/* Story Images panel (separate section) */
.story-images-panel { padding: 12px 16px; }
.story-images-header-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.story-images-add-btn { display: flex; align-items: center; gap: 4px; padding: 6px 12px; border: 1px solid var(--line); border-radius: 8px; background: #fff; font-size: 12px; font-weight: 600; color: var(--ink-2); cursor: pointer; font-family: inherit; transition: all 0.15s; }
.story-images-add-btn:hover { background: var(--sunken); border-color: var(--line-2); }
.story-images-add-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.story-images-grid-edit { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 10px; }
.photo-limits { font-size: 12px; color: var(--ink-3); line-height: 1.45; margin: 0 0 10px; }
.story-img-thumb { position: relative; aspect-ratio: 1; border-radius: 8px; overflow: hidden; border: 1px solid var(--line); }
.story-img-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.story-img-remove { position: absolute; top: 4px; right: 4px; width: 22px; height: 22px; border-radius: 50%; border: none; background: rgba(0,0,0,0.55); color: #fff; cursor: pointer; display: flex; align-items: center; justify-content: center; opacity: 0; transition: opacity 0.15s; }
.story-img-thumb:hover .story-img-remove { opacity: 1; }
.story-img-remove:hover { background: rgba(220,38,38,0.85); }
.story-img-progress { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; font-size: 13px; color: var(--ink-3); }
.story-img-spinner { width: 16px; height: 16px; border: 2px solid var(--line); border-top-color: var(--brand-gold, var(--brand-gold)); border-radius: 50%; animation: spin 0.6s linear infinite; }
.story-images-empty { font-size: 13px; color: var(--ink-4); text-align: center; padding: 16px 0; }
.story-img-thumb--empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; background: var(--sunken); border: 2px dashed var(--line-2); cursor: pointer; transition: border-color 0.15s, color 0.15s; color: var(--ink-4); }
.story-img-thumb--empty:hover { border-color: var(--brand-gold, var(--brand-gold)); color: var(--brand-gold, var(--brand-gold)); }
.placeholder-label { font-size: 10px; font-weight: 600; text-align: center; }
.story-img-badge { position: absolute; bottom: 4px; right: 4px; width: 18px; height: 18px; border-radius: 50%; background: #059669; color: #fff; display: flex; align-items: center; justify-content: center; }
.story-img-thumb { cursor: pointer; }
.story-img-thumb img { pointer-events: none; }
.story-images-info { padding: 8px 0; }
.story-images-info-text { font-size: 13px; color: var(--ink-3); line-height: 1.5; margin: 0; }

/* Theme palette picker */
.theme-palette-picker { padding: 0; }
.palette-picker-label { font-size: 13px; font-weight: 600; color: var(--ink-2); margin: 0 0 12px; }
.palette-grid { display: flex; flex-direction: column; gap: 6px; }
.palette-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border: 2px solid var(--line);
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.15s;
}
.palette-card:hover { border-color: var(--ink-4); }
.palette-card--active { border-color: var(--ink); box-shadow: 0 0 0 1px var(--ink); }
.palette-card--dark { border-color: #2a2a2a; }
.palette-card--dark:hover { border-color: #555; }
.palette-card--dark.palette-card--active { border-color: var(--brand-gold); box-shadow: 0 0 0 1px var(--brand-gold); }
.palette-card--original { border-style: dashed; }
.palette-accent { width: 28px; height: 28px; border-radius: 50%; flex-shrink: 0; }
.palette-info { display: flex; flex-direction: column; gap: 1px; }
.palette-name { font-size: 13px; font-weight: 600; line-height: 1.2; }
.palette-tag { font-size: 10px; font-weight: 500; text-transform: uppercase; letter-spacing: 0.5px; }

/* Individual color overrides */
.color-overrides { margin-top: 4px; }
.color-field { display: flex; align-items: center; justify-content: space-between; padding: 6px 0; }
.change-occasion { min-height: 44px; padding: 0 4px; border: 0; background: none; font: inherit; font-size: 14px; font-weight: 600; color: var(--ivy, #1e3d30); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.change-occasion:focus-visible { outline: 3px solid var(--moss, #5e7f58); outline-offset: 2px; }
.color-field-label { font-size: 12px; font-weight: 500; color: var(--ink-2); }
.color-field-input { display: flex; align-items: center; gap: 6px; }
.color-input { width: 28px; height: 28px; border: 1px solid var(--line-2); border-radius: 6px; cursor: pointer; padding: 0; background: none; }
.color-input::-webkit-color-swatch-wrapper { padding: 2px; }
.color-input::-webkit-color-swatch { border-radius: 4px; border: none; }
.hex-input { width: 72px; padding: 4px 8px; border: 1px solid var(--line); border-radius: 6px; font-size: 11px; font-family: monospace; color: var(--ink-2); text-align: center; }

/* INV-503: chosen in words, wrong hex in words, readability in words */
.color-field { flex-wrap: wrap; }
.palette-selected { margin-left: auto; padding: 1px 8px; border-radius: 999px; background: #fff; color: #1f2937; border: 1px solid #1f2937; font-size: 11px; font-weight: 700; white-space: nowrap; }
.hex-input[aria-invalid="true"] { border-color: #b91c1c; border-width: 2px; }
.hex-error { flex-basis: 100%; margin: 4px 0 0; font-size: 12px; color: #b91c1c; }
.color-contrast { margin-top: 16px; }
.color-contrast__list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.color-contrast__row { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--ink-2); }
.color-contrast__label { flex: 1; min-width: 0; }
.color-contrast__ratio { font-variant-numeric: tabular-nums; color: var(--ink-3); }
.color-contrast__hint { margin: 8px 0 0; font-size: 12px; line-height: 1.4; color: var(--ink-2); }
.palette-card:focus-visible, .color-input:focus-visible, .hex-input:focus-visible { outline: 3px solid var(--moss, #5e7f58); outline-offset: 2px; }
</style>
