import { computed, watch } from 'vue';
import { useSectionState } from '@/composables/useSectionState';
import { photoSectionsDrawn } from '@/utils/designSwitch';
import { ANIMATED_FAMILY } from '@/animated';
import { ANIMATED_DESIGNS } from '@/animated/catalog.js';

/**
 * The invitation's sections (TD-06 §9): the editor's list of them, their
 * order, visibility and layouts, and what each holds.
 *
 * @param ctx the invitation's shared context (useWeddingInvitation)
 */
export function createInvitationSections(ctx) {
  const {
    t, route, preset, config, serverStoryImageCount, markDirty,
    showEntry, entryType, storyFamily, isEditMode, toggleSection, activeRootSection,
  } = ctx;

  /* ---- The invitation's sections (saved order and visibility) ---- */
  // Each key is in the saved `sectionOrder` and `sectionVisibility` (never
  // renamed: invitations keep them on the server).
  // `mandatory` — always shown (no show/hide switch); `switch: false` — no
  // switch either: the invitation does not draw that visibility (story photos
  // follow the story, collage photos the gallery opening).
  const SIDEBAR_SECTIONS = [
    { key: 'entry',        get label() { return t('editSection.controls.entry'); }, tab: 'sections', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>' },
    { key: 'hero',         get label() { return t('editSection.controls.hero'); }, tab: 'sections', mandatory: true, icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>' },
    { key: 'details',      get label() { return t('editSection.controls.details'); }, tab: 'sections', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>' },
    { key: 'agendaList',   get label() { return t('editSection.controls.agendaList'); }, tab: 'sections', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>' },
    { key: 'ourStoryList', get label() { return t('editSection.controls.ourStoryList'); }, tab: 'sections', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>' },
    { key: 'ourStoryImages', get label() { return t('editSection.controls.ourStoryImages'); }, tab: 'sections', switch: false, icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>' },
    { key: 'collage',      get label() { return t('editSection.controls.collage'); }, tab: 'sections', switch: false, icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>' },
    { key: 'rsvp',         get label() { return t('editSection.controls.rsvp'); }, tab: 'sections', mandatory: true, icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>' },
  ];

  /* ---- The editor's list of sections (TD-06 §3) ------------------- */
  // One ordered list, as the invitation reads: Info, the sections, then the
  // look ("Изглед": colours, fonts, the design, the builder's layouts). A photo
  // section the current design does not draw is not listed — the same rule as
  // the design switch's warning (photoSectionsDrawn / hiddenContentFor).
  const INFO_SECTION = { key: 'info', get label() { return t('editSection.controls.info'); }, mandatory: true, icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>' };
  const LOOK_SECTION = { key: 'look', get label() { return t('editSection.controls.look'); }, mandatory: true, icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r="2.5"/><circle cx="19" cy="13" r="2.5"/><circle cx="14.5" cy="19.5" r="2.5"/><circle cx="6" cy="17" r="2.5"/><circle cx="4.5" cy="9.5" r="2.5"/></svg>' };
  // Drawn by the corporate designs only.
  const COMPANY_SECTION = { key: 'company', get label() { return t('editSection.controls.company'); }, mandatory: true, icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="3" y1="13" x2="21" y2="13"/></svg>' };
  // Drawn by the prom designs only.
  const SCHOOL_SECTION = { key: 'school', get label() { return t('editSection.controls.school'); }, mandatory: true, icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>' };
  const designCategory = () => ANIMATED_DESIGNS[route?.params?.design || route?.query?.design || preset?.id]?.category;
  const EDITOR_SECTION_ORDER = ['info', 'company', 'school', 'hero', 'entry', 'details', 'agendaList', 'ourStoryList', 'ourStoryImages', 'collage', 'rsvp', 'look'];
  const sectionDef = (key) => (key === 'info' ? INFO_SECTION : key === 'company' ? COMPANY_SECTION : key === 'school' ? SCHOOL_SECTION : key === 'look' ? LOOK_SECTION : SIDEBAR_SECTIONS.find((s) => s.key === key));

  const editorSections = computed(() => {
    const drawn = photoSectionsDrawn({
      storyFamily: storyFamily.value,
      entryType: entryType.value,
      entryVisible: sectionVisibility.value.entry !== false,
    });
    return EDITOR_SECTION_ORDER
      .filter((key) => (key === 'company' ? designCategory() === 'CORPORATE' : key === 'school' ? designCategory() === 'PROM' : key === 'ourStoryImages' ? drawn.storyPhotos : key === 'collage' ? drawn.collagePhotos : true))
      .map(sectionDef);
  });

  /* ---- Section layout definitions -------------------------------- */
  const SECTION_LAYOUTS = {
    hero: [
      { key: 'centered', label: t('editSection.layoutCentered'), diagram: '<svg viewBox="0 0 64 48"><rect x="16" y="4" width="32" height="6" rx="1" fill="#9ca3af"/><rect x="8" y="14" width="48" height="14" rx="1" fill="#d1d5db"/><rect x="20" y="34" width="24" height="6" rx="1" fill="#9ca3af"/></svg>' },
      { key: 'left', label: t('editSection.layoutLeftAligned'), diagram: '<svg viewBox="0 0 64 48"><rect x="4" y="4" width="28" height="6" rx="1" fill="#9ca3af"/><rect x="4" y="14" width="36" height="14" rx="1" fill="#d1d5db"/><rect x="4" y="34" width="20" height="6" rx="1" fill="#9ca3af"/></svg>' },
      { key: 'split', label: t('editSection.layoutSplit'), diagram: '<svg viewBox="0 0 64 48"><rect x="2" y="2" width="28" height="44" rx="2" fill="#d1d5db"/><rect x="34" y="8" width="26" height="6" rx="1" fill="#9ca3af"/><rect x="34" y="18" width="26" height="10" rx="1" fill="#e5e7eb"/><rect x="34" y="34" width="18" height="6" rx="1" fill="#9ca3af"/></svg>' },
    ],
    details: [
      { key: 'cards', label: t('editSection.layoutCards'), diagram: '<svg viewBox="0 0 64 48"><rect x="2" y="4" width="18" height="18" rx="2" fill="#d1d5db"/><rect x="23" y="4" width="18" height="18" rx="2" fill="#d1d5db"/><rect x="44" y="4" width="18" height="18" rx="2" fill="#d1d5db"/><rect x="12" y="28" width="40" height="6" rx="1" fill="#e5e7eb"/></svg>' },
      { key: 'list', label: t('editSection.layoutList'), diagram: '<svg viewBox="0 0 64 48"><rect x="4" y="4" width="56" height="10" rx="2" fill="#d1d5db"/><rect x="4" y="18" width="56" height="10" rx="2" fill="#d1d5db"/><rect x="4" y="32" width="56" height="10" rx="2" fill="#d1d5db"/></svg>' },
    ],
    agendaList: [
      { key: 'timeline', label: t('editSection.layoutTimeline'), diagram: '<svg viewBox="0 0 64 48"><line x1="32" y1="4" x2="32" y2="44" stroke="#9ca3af" stroke-width="2"/><circle cx="32" cy="10" r="3" fill="#d1d5db"/><circle cx="32" cy="24" r="3" fill="#d1d5db"/><circle cx="32" cy="38" r="3" fill="#d1d5db"/><rect x="38" y="7" width="22" height="6" rx="1" fill="#e5e7eb"/><rect x="4" y="21" width="22" height="6" rx="1" fill="#e5e7eb"/><rect x="38" y="35" width="22" height="6" rx="1" fill="#e5e7eb"/></svg>' },
      { key: 'cards', label: t('editSection.layoutCards'), diagram: '<svg viewBox="0 0 64 48"><rect x="4" y="2" width="56" height="12" rx="2" fill="#d1d5db"/><rect x="4" y="18" width="56" height="12" rx="2" fill="#d1d5db"/><rect x="4" y="34" width="56" height="12" rx="2" fill="#d1d5db"/></svg>' },
    ],
    ourStoryList: [
      { key: 'gallery', label: t('editSection.layoutGrid'), diagram: '<svg viewBox="0 0 64 48"><rect x="2" y="2" width="28" height="20" rx="2" fill="#d1d5db"/><rect x="34" y="2" width="28" height="20" rx="2" fill="#d1d5db"/><rect x="2" y="26" width="28" height="20" rx="2" fill="#d1d5db"/><rect x="34" y="26" width="28" height="20" rx="2" fill="#d1d5db"/></svg>' },
      { key: 'timeline', label: t('editSection.layoutTimeline'), diagram: '<svg viewBox="0 0 64 48"><line x1="32" y1="4" x2="32" y2="44" stroke="#9ca3af" stroke-width="2"/><rect x="4" y="6" width="24" height="14" rx="2" fill="#d1d5db"/><rect x="36" y="28" width="24" height="14" rx="2" fill="#d1d5db"/></svg>' },
    ],
    rsvp: [
      { key: 'card', label: t('editSection.layoutCards'), diagram: '<svg viewBox="0 0 64 48"><rect x="8" y="4" width="48" height="40" rx="4" fill="#d1d5db"/><rect x="14" y="12" width="36" height="6" rx="1" fill="#9ca3af"/><rect x="14" y="22" width="36" height="6" rx="1" fill="#9ca3af"/><rect x="20" y="34" width="24" height="6" rx="2" fill="#6b7280"/></svg>' },
      { key: 'compact', label: t('editSection.layoutCompact'), diagram: '<svg viewBox="0 0 64 48"><rect x="4" y="10" width="56" height="28" rx="2" fill="#d1d5db"/><rect x="8" y="16" width="24" height="5" rx="1" fill="#9ca3af"/><rect x="8" y="24" width="24" height="5" rx="1" fill="#9ca3af"/><rect x="36" y="16" width="20" height="14" rx="2" fill="#6b7280"/></svg>' },
    ],
  };

  /* ---- Section state (order, visibility, layouts, overrides) ----- */
  const {
    sectionOrder, sectionVisibility, sectionLayouts, sectionOverrides,
    orderedSections, isSectionVisible, toggleVisibility,
    reorder, setLayout, getSectionStatus,
    getState: getSectionState, loadState: loadSectionState,
  } = useSectionState(SIDEBAR_SECTIONS);

  /* ---- Section statuses computed --------------------------------- */
  const sectionStatuses = computed(() => {
    const result = {};
    SIDEBAR_SECTIONS.filter(s => s.tab === 'sections').forEach(s => {
      result[s.key] = getSectionStatus(s.key, config);
    });
    return result;
  });

  /* ---- Optional sections: empty, hidden, skipped (INV-402) -------- */
  // Whether a list section has anything for the guests. An empty one is left
  // out of the invitation guests open rather than drawn as an empty block.
  const sectionHasContent = computed(() => ({
    agendaList:   (config.scheduleEvents?.length || 0) > 0,
    ourStoryList: (config.stories?.length || 0) > 0 || serverStoryImageCount.value > 0,
  }));

  /**
   * Shows or hides an optional section ("Skip this section" / "Show it
   * again"). Only the visibility changes: the entries stay in the editor and
   * in every save, so showing it again brings them back.
   */
  function setSectionShown(key, shown) {
    if (isSectionVisible(key) !== shown) toggleVisibility(key);
    markDirty();
  }

  /* ---- Entry active computed ------------------------------------- */
  const entryActive = computed(() => showEntry.value && isSectionVisible('entry'));

  /**
   * The watchers of the entry overlay's section. Registered by
   * useWeddingInvitation at their place in the setup order.
   */
  function watchEntrySection() {
    // The opening's section stays open while an opening plays to its end: that is
    // how they are compared.
    // The collage section shows with the gallery opening, and with the
    // animated designs, whose own gallery draws the same photos.
    watch([entryType, storyFamily], ([type, family]) => {
      sectionVisibility.value = { ...sectionVisibility.value, collage: type === 'gallery' || family === ANIMATED_FAMILY };
    }, { immediate: true });
  }

  return {
    SIDEBAR_SECTIONS, SECTION_LAYOUTS, editorSections,
    sectionOrder, sectionVisibility, sectionLayouts, sectionOverrides,
    orderedSections, isSectionVisible, toggleVisibility,
    reorder, setLayout, getSectionStatus, getSectionState, loadSectionState,
    sectionStatuses, sectionHasContent, setSectionShown, entryActive,
    watchEntrySection,
  };
}
